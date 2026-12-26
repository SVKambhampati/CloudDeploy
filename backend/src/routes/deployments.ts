import { Router, Response } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { NAME_RE, rollout, teardown } from "../lib/k8s";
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
