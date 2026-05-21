import { Router, Response } from "express";
import { requireAuth, AuthedRequest } from "../middleware/auth";
import { k8sService } from "../services/kubernetes";

const router = Router();

router.use(requireAuth);

// GET /api/pods — list all pods managed by CloudDeploy across namespaces
router.get("/", async (_req: AuthedRequest, res: Response) => {
  try {
    const pods = await k8sService.listAllPods();
    res.json({ success: true, data: pods });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message ?? "Failed to list pods" });
  }
});

export default router;
