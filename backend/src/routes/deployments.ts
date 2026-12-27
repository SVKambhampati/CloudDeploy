import { Router, Response } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { PassThrough } from "stream";
import { NAME_RE, appPods, followLogs, rollout, teardown } from "../lib/k8s";
import { requireAuth, AuthedRequest } from "../middleware/auth";

const router = Router();

// All deployment routes require auth
router.use(requireAuth);

const image = z.string().min(1).max(255).regex(/^[\w.\-/:@]+$/, "invalid image reference");
const createBody = z.object({
  name: z.string().regex(NAME_RE, "lowercase letters, digits and '-', max 42 chars"),
  image,
  port: z.coerce.number().int().min(1).max(65535),
  replicas: z.coerce.number().int().min(1).max(10).default(2),
});

async function currentUser(req: AuthedRequest) {
  return prisma.user.findUnique({ where: { clerkId: req.userId } });
}

async function ownedDeployment(req: AuthedRequest) {
  const user = await currentUser(req);
  if (!user) return null;
  return prisma.deployment.findFirst({ where: { id: req.params.id, userId: user.id } });
}

/** Runs a release in the background and records the measured outcome. */
async function startRelease(dep: { id: string; name: string; namespace: string; port: number; replicas: number }, img: string) {
  const previous = await prisma.release.findFirst({
    where: { deploymentId: dep.id, status: "succeeded" },
    orderBy: { createdAt: "desc" },
  });
  const release = await prisma.release.create({ data: { deploymentId: dep.id, image: img } });
  await prisma.deployment.update({ where: { id: dep.id }, data: { status: "pending", image: img } });

  rollout({ ...dep, image: img }, { previousImage: previous?.image })
    .catch((e: Error) => ({ status: "failed" as const, durationMs: Date.now() - release.createdAt.getTime(), reason: e.message, rollbackMs: undefined }))
    .then(async (r) => {
      await prisma.release.update({
        where: { id: release.id },
        data: { status: r.status, reason: r.reason, durationMs: r.durationMs, rollbackMs: r.rollbackMs, finishedAt: new Date() },
      });
      await prisma.deployment.update({
        where: { id: dep.id },
        data:
          r.status === "succeeded"
            ? { status: "running" }
            : r.status === "rolled_back"
              ? { status: "running", image: previous!.image } // last good version is what's serving
              : { status: "failed" },
      });
    })
    .catch((e) => console.error(`release ${release.id} bookkeeping failed`, e));

  return release;
}

// GET /api/deployments — the signed-in user's deployments, each with its latest release
router.get("/", async (req: AuthedRequest, res: Response) => {
  const user = await currentUser(req);
  if (!user) {
    res.json({ success: true, data: [] });
    return;
  }
  const deployments = await prisma.deployment.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
    include: { releases: { orderBy: { createdAt: "desc" }, take: 1 } },
  });
  res.json({ success: true, data: deployments });
});

// GET /api/deployments/:id
router.get("/:id", async (req: AuthedRequest, res: Response) => {
  const deployment = await ownedDeployment(req);
  if (!deployment) {
    res.status(404).json({ success: false, error: "Deployment not found" });
    return;
  }
  res.json({ success: true, data: deployment });
});

// GET /api/deployments/:id/releases — release history with measured timings
router.get("/:id/releases", async (req: AuthedRequest, res: Response) => {
  const deployment = await ownedDeployment(req);
  if (!deployment) {
    res.status(404).json({ success: false, error: "Deployment not found" });
    return;
  }
  const releases = await prisma.release.findMany({
    where: { deploymentId: deployment.id },
    orderBy: { createdAt: "desc" },
    take: 50,
  });
  res.json({ success: true, data: releases });
});

// POST /api/deployments — create and roll out to the cluster
router.post("/", async (req: AuthedRequest, res: Response) => {
  const body = createBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ success: false, error: body.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ") });
    return;
  }

  // Upsert the user record in case the webhook hasn't fired yet
  const user = await prisma.user.upsert({
    where: { clerkId: req.userId! },
    update: {},
    create: { clerkId: req.userId!, email: `${req.userId}@pending.local` }, // email is unique; webhook fills the real one
  });

  const taken = await prisma.deployment.findFirst({ where: { name: body.data.name, namespace: "default" } });
  if (taken) {
    res.status(409).json({ success: false, error: `"${body.data.name}" is already in use` });
    return;
  }

  const deployment = await prisma.deployment.create({
    data: { ...body.data, status: "pending", userId: user.id },
  });
  const release = await startRelease(deployment, deployment.image);
  res.status(202).json({ success: true, data: { ...deployment, releases: [release] } });
});

// POST /api/deployments/:id/releases — roll to a new image; auto-rolls back if it never becomes healthy
router.post("/:id/releases", async (req: AuthedRequest, res: Response) => {
  const img = image.safeParse(req.body?.image);
  if (!img.success) {
    res.status(400).json({ success: false, error: "image is required" });
    return;
  }
  const deployment = await ownedDeployment(req);
  if (!deployment) {
    res.status(404).json({ success: false, error: "Deployment not found" });
    return;
  }
  const busy = await prisma.release.findFirst({ where: { deploymentId: deployment.id, status: "in_progress" } });
  if (busy) {
    res.status(409).json({ success: false, error: "A release is already in progress" });
    return;
  }
  const release = await startRelease(deployment, img.data);
  res.status(202).json({ success: true, data: release });
});

// GET /api/deployments/:id/pods — the app's pods, live from the cluster
router.get("/:id/pods", async (req: AuthedRequest, res: Response) => {
  const deployment = await ownedDeployment(req);
  if (!deployment) {
    res.status(404).json({ success: false, error: "Deployment not found" });
    return;
  }
  try {
    res.json({ success: true, data: await appPods(deployment.name, deployment.namespace) });
  } catch (e) {
    res.status(502).json({ success: false, error: `Cluster unreachable: ${(e as Error).message}` });
  }
});

// GET /api/deployments/:id/logs?pod=<name>&lines=200 — Server-Sent Events stream of one of the app's pods
router.get("/:id/logs", async (req: AuthedRequest, res: Response) => {
  const deployment = await ownedDeployment(req);
  if (!deployment) {
    res.status(404).json({ success: false, error: "Deployment not found" });
    return;
  }
  const pod = String(req.query.pod ?? "");
  const lines = Math.min(Math.max(parseInt(String(req.query.lines ?? "200"), 10) || 200, 1), 5000);
  // Only stream pods that belong to this deployment — the pod name comes from the client.
  let pods;
  try {
    pods = await appPods(deployment.name, deployment.namespace);
  } catch (e) {
    res.status(502).json({ success: false, error: `Cluster unreachable: ${(e as Error).message}` });
    return;
  }
  if (!pods.some((p) => p.name === pod)) {
    res.status(404).json({ success: false, error: "Pod not found for this deployment" });
    return;
  }

  res.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
    Connection: "keep-alive",
    "X-Accel-Buffering": "no",
  });
  const send = (event: string, data: unknown) => res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  const heartbeat = setInterval(() => res.write(": ping\n\n"), 15_000);
  const out = new PassThrough();
  let partial = "";
  out.on("data", (chunk: Buffer) => {
    const parts = (partial + chunk.toString()).split("\n");
    partial = parts.pop() ?? "";
    for (const line of parts) if (line) send("line", line);
  });

  let ctrl: AbortController | undefined;
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    clearInterval(heartbeat);
    ctrl?.abort();
    res.end();
  };
  req.on("close", close);
  out.on("end", () => {
    if (closed) return; // we aborted because the client left
    if (partial) send("line", partial);
    send("end", {});
    close();
  });
  out.on("error", (e: Error) => {
    if (closed) return;
    send("error", { message: e.message });
    close();
  });

  try {
    ctrl = await followLogs(deployment.namespace, pod, lines, out);
    if (closed) ctrl.abort(); // client left while we were connecting
  } catch (e) {
    send("error", { message: (e as Error).message });
    close();
  }
});

// DELETE /api/deployments/:id — removes the Kubernetes objects, then the record
router.delete("/:id", async (req: AuthedRequest, res: Response) => {
  const deployment = await ownedDeployment(req);
  if (!deployment) {
    res.status(404).json({ success: false, error: "Deployment not found" });
    return;
  }
  try {
    await teardown(deployment.name, deployment.namespace);
  } catch (e) {
    res.status(502).json({ success: false, error: `Cluster refused delete: ${(e as Error).message}` });
    return;
  }
  await prisma.deployment.delete({ where: { id: deployment.id } });
  res.json({ success: true, message: "Deployment deleted" });
});

export default router;
