import { Router, Response } from "express";
import { prisma } from "../lib/prisma";
import { clusterSnapshot, warningEvents } from "../lib/k8s";
import { requireAuth, AuthedRequest } from "../middleware/auth";

const router = Router();
router.use(requireAuth);

// GET /api/cluster — live node/pod state straight from the Kubernetes API
router.get("/cluster", async (req: AuthedRequest, res: Response) => {
  try {
    const user = await prisma.user.findUnique({ where: { clerkId: req.userId } });
    const deps = user ? await prisma.deployment.findMany({ where: { userId: user.id }, select: { name: true, namespace: true } }) : [];
    const byNs = new Map<string, string[]>();
    for (const d of deps) byNs.set(d.namespace, [...(byNs.get(d.namespace) ?? []), d.name]);
    const [snapshot, ...perNs] = await Promise.all([
      clusterSnapshot(),
      // Only the signed-in user's apps — other tenants' warnings aren't theirs to see.
      ...[...byNs].map(([ns, names]) => warningEvents(ns, names).catch(() => [])),
    ]);
    const events = perNs.flat().sort((a, b) => b.lastSeen.localeCompare(a.lastSeen)).slice(0, 10);
    res.json({ success: true, data: { ...snapshot, events } });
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
