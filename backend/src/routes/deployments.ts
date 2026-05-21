import { Router, Response } from "express";
import { prisma } from "../lib/prisma";
import { requireAuth, AuthedRequest } from "../middleware/auth";
import { k8sService } from "../services/kubernetes";

const router = Router();

router.use(requireAuth);

// GET /api/deployments — list deployments, syncing status from k8s
router.get("/", async (req: AuthedRequest, res: Response) => {
  const user = await prisma.user.findUnique({ where: { clerkId: req.userId } });

  if (!user) {
    res.json({ success: true, data: [] });
    return;
  }

  const deployments = await prisma.deployment.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
  });

  // Sync k8s status for non-deleting deployments in parallel
  const synced = await Promise.all(
    deployments.map(async (dep) => {
      if (dep.status === "deleting" || dep.status === "stopped") return dep;
      try {
        const k8sStatus = await k8sService.getDeploymentStatus(dep.name, dep.namespace);
        if (k8sStatus !== dep.status) {
          return prisma.deployment.update({
            where: { id: dep.id },
            data: { status: k8sStatus },
          });
        }
      } catch {}
      return dep;
    })
  );

  res.json({ success: true, data: synced });
});

// GET /api/deployments/:id
router.get("/:id", async (req: AuthedRequest, res: Response) => {
  const user = await prisma.user.findUnique({ where: { clerkId: req.userId } });
  const deployment = await prisma.deployment.findFirst({
    where: { id: req.params.id, userId: user?.id },
  });

  if (!deployment) {
    res.status(404).json({ success: false, error: "Deployment not found" });
    return;
  }

  res.json({ success: true, data: deployment });
});

// POST /api/deployments — create in k8s then persist to DB
router.post("/", async (req: AuthedRequest, res: Response) => {
  const { name, image, port, replicas = 1, namespace = "default" } = req.body;

  if (!name || !image || !port) {
    res.status(400).json({ success: false, error: "name, image, and port are required" });
    return;
  }

  if (!/^[a-z0-9][a-z0-9-]*[a-z0-9]$|^[a-z0-9]$/.test(name)) {
    res.status(400).json({
      success: false,
      error: "Name must be lowercase alphanumeric with hyphens (e.g. my-app)",
    });
    return;
  }

  const user = await prisma.user.upsert({
    where: { clerkId: req.userId! },
    update: {},
    create: { clerkId: req.userId!, email: "" },
  });

  // Create in DB as pending first so we have an ID
  const deployment = await prisma.deployment.create({
    data: {
      name,
      image,
      port: Number(port),
      replicas: Number(replicas),
      namespace,
      status: "pending",
      userId: user.id,
    },
  });

  // Fire k8s create — update status on result
  try {
    await k8sService.createDeployment({ name, image, port: Number(port), replicas: Number(replicas), namespace });
  } catch (err: any) {
    await prisma.deployment.update({ where: { id: deployment.id }, data: { status: "failed" } });
    res.status(500).json({ success: false, error: err.message ?? "Failed to create Kubernetes deployment" });
    return;
  }

  res.status(201).json({ success: true, data: deployment });
});

// DELETE /api/deployments/:id — remove from k8s then DB
router.delete("/:id", async (req: AuthedRequest, res: Response) => {
  const user = await prisma.user.findUnique({ where: { clerkId: req.userId } });
  const deployment = await prisma.deployment.findFirst({
    where: { id: req.params.id, userId: user?.id },
  });

  if (!deployment) {
    res.status(404).json({ success: false, error: "Deployment not found" });
    return;
  }

  // Mark as deleting immediately
  await prisma.deployment.update({ where: { id: deployment.id }, data: { status: "deleting" } });

  try {
    await k8sService.deleteDeployment(deployment.name, deployment.namespace);
  } catch {
    // Best-effort — delete from DB regardless
  }

  await prisma.deployment.delete({ where: { id: deployment.id } });
  res.json({ success: true });
});

export default router;
