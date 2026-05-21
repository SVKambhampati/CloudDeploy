import "dotenv/config";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";

import healthRouter from "./routes/health";
import deploymentsRouter from "./routes/deployments";
import webhooksRouter from "./routes/webhooks";
import clusterRouter from "./routes/cluster";
import logsRouter    from "./routes/logs";
import podsRouter    from "./routes/pods";
import { errorHandler } from "./middleware/errorHandler";

const app = express();
const PORT = process.env.PORT || 3001;

// Security headers
app.use(helmet());

// Request logging
app.use(morgan(process.env.NODE_ENV === "production" ? "combined" : "dev"));

// CORS — allow frontend origin
app.use(
  cors({
    origin: process.env.CORS_ORIGIN || "http://localhost:3000",
    credentials: true,
  })
);

// Parse JSON bodies
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Routes
app.use("/api/health", healthRouter);
app.use("/api/deployments", deploymentsRouter);
app.use("/api/webhooks", webhooksRouter);
app.use("/api/cluster", clusterRouter);
app.use("/api/logs",    logsRouter);
app.use("/api/pods",    podsRouter);

// 404 handler
app.use((_req, res) => {
  res.status(404).json({ success: false, error: "Route not found" });
});

// Global error handler (must be last)
app.use(errorHandler);

app.listen(PORT, () => {
  console.log(`🚀 CloudDeploy API running on http://localhost:${PORT}`);
  console.log(`   Environment: ${process.env.NODE_ENV || "development"}`);
});

export default app;
