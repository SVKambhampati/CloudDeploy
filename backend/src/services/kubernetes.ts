import * as k8s from "@kubernetes/client-node";
import { PassThrough } from "stream";

export type K8sStatus = "running" | "pending" | "failed" | "stopped";

interface DeployParams {
  name: string;
  image: string;
  port: number;
  replicas?: number;
  namespace?: string;
}

export interface NodeInfo {
  name: string;
  status: "ready" | "not-ready";
  role: "control-plane" | "worker";
  cpuCapacity: number;      // millicores
  memoryCapacity: number;   // bytes
  cpuUsed: number | null;   // millicores, null if metrics-server unavailable
  memoryUsed: number | null;
  cpuPercent: number | null;
  memoryPercent: number | null;
}

export interface PodInfo {
  name: string;
  namespace: string;
  deploymentName: string;
  phase: string;
  ready: number;
  total: number;
  restarts: number;
  age: string;
}

export interface EventInfo {
  reason: string;
  message: string;
  type: "Warning" | "Normal";
  involvedObject: string;
  count: number;
  lastTimestamp: string;
  namespace: string;
}

export interface ClusterSummary {
  nodes: NodeInfo[];
  pods: PodInfo[];
  events: EventInfo[];
  totalNodes: number;
  readyNodes: number;
  totalPods: number;
  runningPods: number;
  available: boolean;
}

// ─── Parsing helpers ────────────────────────────────────────────────────────

function parseCpu(cpu: string): number {
  if (!cpu) return 0;
  if (cpu.endsWith("m")) return parseInt(cpu, 10);
  return Math.round(parseFloat(cpu) * 1000);
}

function parseMemory(mem: string): number {
  if (!mem) return 0;
  if (mem.endsWith("Ki")) return parseInt(mem, 10) * 1024;
  if (mem.endsWith("Mi")) return parseInt(mem, 10) * 1024 ** 2;
  if (mem.endsWith("Gi")) return parseInt(mem, 10) * 1024 ** 3;
  if (mem.endsWith("Ti")) return parseInt(mem, 10) * 1024 ** 4;
  if (mem.endsWith("k"))  return parseInt(mem, 10) * 1000;
  if (mem.endsWith("M"))  return parseInt(mem, 10) * 1000 ** 2;
  if (mem.endsWith("G"))  return parseInt(mem, 10) * 1000 ** 3;
  return parseInt(mem, 10);
}

function pct(used: number, capacity: number): number {
  if (!capacity) return 0;
  return Math.round((used / capacity) * 100);
}

// ─── Service ────────────────────────────────────────────────────────────────

class KubernetesService {
  private kc!: k8s.KubeConfig;
  private appsV1!: k8s.AppsV1Api;
  private coreV1!: k8s.CoreV1Api;
  private customObjects!: k8s.CustomObjectsApi;
  private available = false;

  constructor() {
    try {
      const kc = new k8s.KubeConfig();
      kc.loadFromDefault();

      // Rewrite absolute host paths → container mount paths for Docker.
      const rewrite = (p?: string) =>
        p ? p.replace(/^.*\.minikube/, "/root/.minikube") : p;
      const cluster = kc.getCurrentCluster() as any;
      const user    = kc.getCurrentUser()    as any;
      if (cluster?.caFile)  cluster.caFile  = rewrite(cluster.caFile);
      if (user?.certFile)   user.certFile   = rewrite(user.certFile);
      if (user?.keyFile)    user.keyFile    = rewrite(user.keyFile);

      // Inside Docker, 127.0.0.1 is the container loopback, not the host.
      // Replace with host.docker.internal so the container can reach minikube.
      if (cluster?.server) {
        cluster.server        = cluster.server.replace("127.0.0.1", "host.docker.internal");
        cluster.skipTLSVerify = true;
      }

      this.kc            = kc;
      this.appsV1        = kc.makeApiClient(k8s.AppsV1Api);
      this.coreV1        = kc.makeApiClient(k8s.CoreV1Api);
      this.customObjects = kc.makeApiClient(k8s.CustomObjectsApi);
      this.available     = true;
    } catch {
      console.warn("[k8s] No kubeconfig found — Kubernetes operations disabled");
    }
  }

  private ensureAvailable() {
    if (!this.available) throw new Error("Kubernetes cluster not configured");
  }

  // ── Deployments ───────────────────────────────────────────────────────────

  async createDeployment({ name, image, port, replicas = 1, namespace = "default" }: DeployParams) {
    this.ensureAvailable();
    const labels = { app: name, "managed-by": "clouddeploy" };

    await this.appsV1.createNamespacedDeployment({
      namespace,
      body: {
        metadata: { name, namespace, labels },
        spec: {
          replicas,
          selector: { matchLabels: { app: name } },
          template: {
            metadata: { labels: { app: name, "managed-by": "clouddeploy" } },
            spec: { containers: [{ name, image, ports: [{ containerPort: port }] }] },
          },
        },
      },
    });

    await this.coreV1.createNamespacedService({
      namespace,
      body: {
        metadata: { name, namespace, labels },
        spec: {
          selector: { app: name },
          ports: [{ port, targetPort: port as any, protocol: "TCP" }],
          type: "ClusterIP",
        },
      },
    });
  }

  async deleteDeployment(name: string, namespace = "default") {
    this.ensureAvailable();
    await Promise.allSettled([
      this.appsV1.deleteNamespacedDeployment({ name, namespace }),
      this.coreV1.deleteNamespacedService({ name, namespace }),
    ]);
  }

  async getDeploymentStatus(name: string, namespace = "default"): Promise<K8sStatus> {
    if (!this.available) return "stopped";
    try {
      const dep     = await this.appsV1.readNamespacedDeployment({ name, namespace });
      const desired = dep.spec?.replicas ?? 1;
      const ready   = dep.status?.readyReplicas ?? 0;
      const unavail = dep.status?.unavailableReplicas ?? 0;
      if (ready >= desired) return "running";
      if (unavail > 0)      return "failed";
      return "pending";
    } catch {
      return "stopped";
    }
  }

  // ── Nodes ─────────────────────────────────────────────────────────────────

  async listNodes(): Promise<NodeInfo[]> {
    this.ensureAvailable();
    const nodeList = await this.coreV1.listNode({});
    const metrics  = await this.getNodeMetrics();

    return nodeList.items.map((node): NodeInfo => {
      const name  = node.metadata?.name ?? "unknown";
      const labels = node.metadata?.labels ?? {};

      const isReady = node.status?.conditions
        ?.find((c) => c.type === "Ready")?.status === "True";

      const isControlPlane =
        "node-role.kubernetes.io/control-plane" in labels ||
        "node-role.kubernetes.io/master" in labels;

      const cpuCap  = parseCpu(node.status?.allocatable?.cpu ?? "0");
      const memCap  = parseMemory(node.status?.allocatable?.memory ?? "0");

      const usage      = metrics?.get(name) ?? null;
      const cpuUsed    = usage?.cpu    ?? null;
      const memoryUsed = usage?.memory ?? null;

      return {
        name,
        status:          isReady ? "ready" : "not-ready",
        role:            isControlPlane ? "control-plane" : "worker",
        cpuCapacity:     cpuCap,
        memoryCapacity:  memCap,
        cpuUsed,
        memoryUsed,
        cpuPercent:      cpuUsed    != null ? pct(cpuUsed,    cpuCap)  : null,
        memoryPercent:   memoryUsed != null ? pct(memoryUsed, memCap)  : null,
      };
    });
  }

  // Fetches node CPU/memory usage from metrics-server.
  // Returns null if metrics-server isn't installed (graceful fallback).
  private async getNodeMetrics(): Promise<Map<string, { cpu: number; memory: number }> | null> {
    try {
      const res = await this.customObjects.listClusterCustomObject({
        group:   "metrics.k8s.io",
        version: "v1beta1",
        plural:  "nodes",
      }) as any;

      const map = new Map<string, { cpu: number; memory: number }>();
      for (const item of res.items ?? []) {
        map.set(item.metadata.name, {
          cpu:    parseCpu(item.usage?.cpu ?? "0"),
          memory: parseMemory(item.usage?.memory ?? "0"),
        });
      }
      return map;
    } catch {
      return null; // metrics-server not available
    }
  }

  // ── Pods ──────────────────────────────────────────────────────────────────

  async listPods(namespace = "default"): Promise<PodInfo[]> {
    if (!this.available) return [];
    try {
      const podList = await this.coreV1.listNamespacedPod({
        namespace,
        labelSelector: "managed-by=clouddeploy",
      });

      return podList.items.map((pod): PodInfo => {
        const containerStatuses = pod.status?.containerStatuses ?? [];
        return {
          name:           pod.metadata?.name ?? "",
          namespace:      pod.metadata?.namespace ?? namespace,
          deploymentName: pod.metadata?.labels?.app ?? "",
          phase:          pod.status?.phase ?? "Unknown",
          ready:          containerStatuses.filter((c) => c.ready).length,
          total:          containerStatuses.length,
          restarts:       containerStatuses.reduce((n, c) => n + (c.restartCount ?? 0), 0),
          age:            pod.metadata?.creationTimestamp?.toISOString() ?? new Date().toISOString(),
        };
      });
    } catch {
      return [];
    }
  }

  // ── Events ────────────────────────────────────────────────────────────────

  async listEvents(namespace = "default"): Promise<EventInfo[]> {
    if (!this.available) return [];
    try {
      const eventList = await this.coreV1.listNamespacedEvent({
        namespace,
        fieldSelector: "type=Warning",
      });

      return eventList.items
        .filter((e) => e.lastTimestamp || e.eventTime)
        .sort((a, b) => {
          const ta = new Date(a.lastTimestamp ?? a.eventTime ?? 0).getTime();
          const tb = new Date(b.lastTimestamp ?? b.eventTime ?? 0).getTime();
          return tb - ta;
        })
        .slice(0, 10)
        .map((e): EventInfo => ({
          reason:         e.reason ?? "Unknown",
          message:        e.message ?? "",
          type:           (e.type ?? "Normal") as "Warning" | "Normal",
          involvedObject: `${e.involvedObject?.kind ?? ""}/${e.involvedObject?.name ?? ""}`,
          count:          e.count ?? 1,
          lastTimestamp:  (e.lastTimestamp ?? e.eventTime ?? new Date()).toISOString(),
          namespace:      e.metadata?.namespace ?? namespace,
        }));
    } catch {
      return [];
    }
  }

  // ── Log streaming ─────────────────────────────────────────────────────────

  async streamPodLogs(
    namespace: string,
    pod: string,
    container = "",
    tailLines = 200,
  ): Promise<{ stream: PassThrough; abort: () => void }> {
    this.ensureAvailable();
    const passThrough = new PassThrough();
    const logClient   = new k8s.Log(this.kc);

    const controller = await logClient.log(namespace, pod, container, passThrough, {
      follow:     true,
      tailLines,
      timestamps: true,
      pretty:     false,
    });

    return {
      stream: passThrough,
      abort:  () => { controller.abort(); passThrough.destroy(); },
    };
  }

  // ── All pods (across namespaces) ──────────────────────────────────────────

  async listAllPods(): Promise<PodInfo[]> {
    if (!this.available) return [];
    try {
      const podList = await this.coreV1.listPodForAllNamespaces({
        labelSelector: "managed-by=clouddeploy",
      });
      return podList.items.map((pod): PodInfo => {
        const containerStatuses = pod.status?.containerStatuses ?? [];
        return {
          name:           pod.metadata?.name ?? "",
          namespace:      pod.metadata?.namespace ?? "default",
          deploymentName: pod.metadata?.labels?.app ?? "",
          phase:          pod.status?.phase ?? "Unknown",
          ready:          containerStatuses.filter((c) => c.ready).length,
          total:          containerStatuses.length,
          restarts:       containerStatuses.reduce((n, c) => n + (c.restartCount ?? 0), 0),
          age:            pod.metadata?.creationTimestamp?.toISOString() ?? new Date().toISOString(),
        };
      });
    } catch {
      return [];
    }
  }

  // ── Cluster summary ───────────────────────────────────────────────────────

  async getClusterSummary(): Promise<ClusterSummary> {
    if (!this.available) {
      return {
        nodes: [], pods: [], events: [],
        totalNodes: 0, readyNodes: 0,
        totalPods: 0, runningPods: 0,
        available: false,
      };
    }

    const [nodes, pods, events] = await Promise.all([
      this.listNodes(),
      this.listPods("default"),
      this.listEvents("default"),
    ]);

    return {
      nodes,
      pods,
      events,
      totalNodes:  nodes.length,
      readyNodes:  nodes.filter((n) => n.status === "ready").length,
      totalPods:   pods.length,
      runningPods: pods.filter((p) => p.phase === "Running").length,
      available:   true,
    };
  }
}

export const k8sService = new KubernetesService();
