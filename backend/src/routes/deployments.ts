import { Router, Request, Response } from "express";
import { prisma } from "../lib/prisma";

const router = Router();

// GET /api/deployments — list all deployments
router.get("/", async (_req: Request, res: Response) => {
  const deployments = await prisma.deployment.findMany({
    orderBy: { createdAt: "desc" },
  });
  res.json({ success: true, data: deployments });
});

// GET /api/deployments/:id — get single deployment
router.get("/:id", async (req: Request, res: Response) => {
  const deployment = await prisma.deployment.findUnique({
    where: { id: req.params.id },
  });

  if (!deployment) {
    res.status(404).json({ success: false, error: "Deployment not found" });
    return;
  }

  res.json({ success: true, data: deployment });
});

// POST /api/deployments — create deployment (stub for Stage 3)
router.post("/", async (req: Request, res: Response) => {
  const { name, image, port } = req.body;

  if (!name || !image || !port) {
    res.status(400).json({
      success: false,
      error: "name, image, and port are required",
    });
    return;
  }

  const deployment = await prisma.deployment.create({
    data: {
      name,
      image,
      port: Number(port),
      status: "pending",
    },
  });

  res.status(201).json({ success: true, data: deployment });
});

// DELETE /api/deployments/:id — delete deployment
router.delete("/:id", async (req: Request, res: Response) => {
  const deployment = await prisma.deployment.findUnique({
    where: { id: req.params.id },
  });

  if (!deployment) {
    res.status(404).json({ success: false, error: "Deployment not found" });
    return;
  }

  await prisma.deployment.delete({ where: { id: req.params.id } });
  res.json({ success: true, message: "Deployment deleted" });
});

export default router;
