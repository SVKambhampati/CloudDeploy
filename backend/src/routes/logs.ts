import { Router, Response } from "express";
import { requireAuth, AuthedRequest } from "../middleware/auth";
import { k8sService } from "../services/kubernetes";

const router = Router();

router.use(requireAuth);

// GET /api/logs/:namespace/:pod — SSE stream of pod logs
router.get("/:namespace/:pod", async (req: AuthedRequest, res: Response) => {
  const { namespace, pod }  = req.params;
  const container           = (req.query.container as string) ?? "";
  const tailLines           = parseInt((req.query.lines as string) ?? "200", 10);

  // SSE headers
  res.setHeader("Content-Type",    "text/event-stream");
  res.setHeader("Cache-Control",   "no-cache");
  res.setHeader("Connection",      "keep-alive");
  res.setHeader("X-Accel-Buffering", "no"); // disable nginx/proxy buffering
  res.flushHeaders();

  const heartbeat = setInterval(() => res.write(": ping\n\n"), 15_000);
  let abortStream: (() => void) | null = null;

  const cleanup = () => {
    clearInterval(heartbeat);
    abortStream?.();
    res.end();
  };

  req.on("close", cleanup);

  try {
    const { stream, abort } = await k8sService.streamPodLogs(namespace, pod, container, tailLines);
    abortStream = abort;

    stream.on("data", (chunk: Buffer) => {
      const text = chunk.toString();
      for (const line of text.split("\n").filter(Boolean)) {
        res.write(`data: ${JSON.stringify(line)}\n\n`);
      }
    });

    stream.on("end", () => {
      res.write("event: end\ndata: {}\n\n");
      cleanup();
    });

    stream.on("error", (err: Error) => {
      res.write(`event: error\ndata: ${JSON.stringify({ message: err.message })}\n\n`);
      cleanup();
    });
  } catch (err: any) {
    res.write(`event: error\ndata: ${JSON.stringify({ message: err.message ?? "Failed to stream logs" })}\n\n`);
    cleanup();
  }
});

export default router;
