import { Router, Response } from "express";
import { requireAuth, AuthedRequest } from "../middleware/auth";
import { k8sService } from "../services/kubernetes";

const router = Router();

router.use(requireAuth);

// GET /api/cluster — live cluster state: nodes, pods, events, summary counts
router.get("/", async (_req: AuthedRequest, res: Response) => {
  try {
    const summary = await k8sService.getClusterSummary();
    res.json({ success: true, data: summary });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message ?? "Failed to fetch cluster data" });
  }
});

export default router;
