import { Router, Response } from "express";
import { prisma } from "../lib/prisma";
import { clusterSnapshot } from "../lib/k8s";
import { requireAuth, AuthedRequest } from "../middleware/auth";

const router = Router();
router.use(requireAuth);

// GET /api/cluster — live node/pod state straight from the Kubernetes API
router.get("/cluster", async (_req, res: Response) => {
  try {
    res.json({ success: true, data: await clusterSnapshot() });
  } catch (e) {
    res.status(502).json({ success: false, error: `Cluster unreachable: ${(e as Error).message}` });
  }
});

// GET /api/stats — the signed-in user's real numbers, computed from recorded releases
router.get("/stats", async (req: AuthedRequest, res: Response) => {
  const user = await prisma.user.findUnique({ where: { clerkId: req.userId } });
  const where = { deployment: { userId: user?.id ?? "__none__" } };
  const [byStatus, releases] = await Promise.all([
    prisma.deployment.groupBy({ by: ["status"], where: { userId: user?.id ?? "__none__" }, _count: true }),
    prisma.release.findMany({ where: { ...where, status: { not: "in_progress" } }, select: { status: true, durationMs: true, rollbackMs: true } }),
  ]);
  const median = (xs: number[]) => {
    if (!xs.length) return null;
    const s = [...xs].sort((a, b) => a - b);
    return s[Math.floor((s.length - 1) / 2)];
  };
  const ok = releases.filter((r) => r.status === "succeeded");
  const rolledBack = releases.filter((r) => r.status === "rolled_back");
  res.json({
    success: true,
    data: {
      deployments: Object.fromEntries(byStatus.map((g) => [g.status, g._count])),
      releases: releases.length,
      successRate: releases.length ? ok.length / releases.length : null,
      medianDeployMs: median(ok.map((r) => r.durationMs!)),
      autoRollbacks: rolledBack.length,
      medianRecoveryMs: median(rolledBack.map((r) => r.durationMs! + r.rollbackMs!)),
    },
  });
});

export default router;
