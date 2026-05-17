import { Router, Response } from "express";
import { prisma } from "../lib/prisma";
import { requireAuth, AuthedRequest } from "../middleware/auth";

const router = Router();

// All deployment routes require auth
router.use(requireAuth);

// GET /api/deployments — list deployments belonging to the signed-in user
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

  res.json({ success: true, data: deployments });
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

// POST /api/deployments — create deployment for the signed-in user
router.post("/", async (req: AuthedRequest, res: Response) => {
  const { name, image, port } = req.body;

  if (!name || !image || !port) {
    res.status(400).json({
      success: false,
      error: "name, image, and port are required",
    });
    return;
  }

  // Upsert the user record in case the webhook hasn't fired yet
  const user = await prisma.user.upsert({
    where: { clerkId: req.userId! },
    update: {},
    create: { clerkId: req.userId!, email: "" },
  });

  const deployment = await prisma.deployment.create({
    data: {
      name,
      image,
      port: Number(port),
      status: "pending",
      userId: user.id,
    },
  });

  res.status(201).json({ success: true, data: deployment });
});

// DELETE /api/deployments/:id
router.delete("/:id", async (req: AuthedRequest, res: Response) => {
  const user = await prisma.user.findUnique({ where: { clerkId: req.userId } });

  const deployment = await prisma.deployment.findFirst({
    where: { id: req.params.id, userId: user?.id },
  });

  if (!deployment) {
    res.status(404).json({ success: false, error: "Deployment not found" });
    return;
  }

  await prisma.deployment.delete({ where: { id: req.params.id } });
  res.json({ success: true, message: "Deployment deleted" });
});

export default router;
