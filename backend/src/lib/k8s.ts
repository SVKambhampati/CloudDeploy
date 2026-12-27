import * as k8s from "@kubernetes/client-node";
import { Writable } from "stream";

// Talks to whatever cluster the current kubeconfig points at (minikube locally, in-cluster in prod).
const kc = new k8s.KubeConfig();
kc.loadFromDefault();
if (process.env.K8S_IN_DOCKER) {
  // Backend runs in docker compose with the host's ~/.kube and ~/.minikube mounted: the host's 127.0.0.1 and
  // absolute cert paths mean nothing in here. shortcut: skips TLS verify (cert has no host.docker.internal SAN); local dev only.
  const fix = (p?: string) => p?.replace(/^.*\/\.minikube/, "/root/.minikube");
  kc.loadFromOptions({
    clusters: kc.clusters.map((c) => ({
      ...c,
      server: c.server.replace(/127\.0\.0\.1|localhost/, "host.docker.internal"),
      caFile: undefined,
      caData: undefined,
      skipTLSVerify: true,
    })),
    users: kc.users.map((u) => ({ ...u, certFile: fix(u.certFile), keyFile: fix(u.keyFile) })),
    contexts: kc.contexts,
    currentContext: kc.currentContext,
  });
}
export const core = kc.makeApiClient(k8s.CoreV1Api);
export const apps = kc.makeApiClient(k8s.AppsV1Api);
const objects = k8s.KubernetesObjectApi.makeApiClient(kc);

export interface AppSpec {
  name: string; // DNS-1123 label, used for Deployment + Service
  namespace: string;
  image: string;
  port: number;
  replicas: number;
}

export interface RolloutResult {
  status: "succeeded" | "rolled_back" | "failed";
  durationMs: number; // time until the requested image was fully available, or until failure was detected
  reason?: string;
  rollbackMs?: number; // time to restore the previous image after detection
}

// Pod states that will never become ready on their own — fail fast instead of waiting out the 600s progress deadline.
const FATAL_REASONS = new Set([
  "ErrImagePull",
  "ImagePullBackOff",
  "InvalidImageName",
  "CrashLoopBackOff",
  "CreateContainerConfigError",
  "CreateContainerError",
  "RunContainerError",
]);

export const NAME_RE = /^[a-z0-9]([-a-z0-9]{0,40}[a-z0-9])?$/;

/**
 * hardened=true (what CloudDeploy ships): readiness probe, surge-only rolling update, preStop drain.
 * hardened=false is a plain Deployment, kept only so the benchmark can measure the difference.
 */
export function manifests(spec: AppSpec, hardened = true): k8s.KubernetesObject[] {
  const labels = { app: spec.name, "app.kubernetes.io/managed-by": "clouddeploy" };
  const container: k8s.V1Container = {
    name: "app",
    image: spec.image,
    ports: [{ containerPort: spec.port }],
  };
  if (hardened) {
    container.readinessProbe = {
      tcpSocket: { port: spec.port },
      periodSeconds: 1,
      failureThreshold: 2,
    };
    // Keep serving while kube-proxy/endpoints drop the pod, so in-flight and racing requests don't hit a dead socket.
    container.lifecycle = { preStop: { sleep: { seconds: 5 } } };
  }
  const deployment: k8s.V1Deployment = {
    apiVersion: "apps/v1",
    kind: "Deployment",
    metadata: { name: spec.name, namespace: spec.namespace, labels },
    spec: {
      replicas: spec.replicas,
      selector: { matchLabels: { app: spec.name } },
      strategy: hardened
        ? { type: "RollingUpdate", rollingUpdate: { maxUnavailable: 0, maxSurge: 1 } }
        : undefined,
      template: {
        metadata: { labels },
        spec: { containers: [container], terminationGracePeriodSeconds: hardened ? 15 : undefined },
      },
    },
  };
  const service: k8s.V1Service = {
    apiVersion: "v1",
    kind: "Service",
    metadata: { name: spec.name, namespace: spec.namespace, labels },
    spec: { selector: { app: spec.name }, ports: [{ port: 80, targetPort: spec.port }] },
  };
  return [deployment, service];
}

async function apply(objs: k8s.KubernetesObject[]) {
  for (const o of objs) {
    await objects.patch(o, undefined, undefined, "clouddeploy", true, k8s.PatchStrategy.ServerSideApply);
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Polls until the Deployment fully runs `image`, a pod hits a fatal state, or the timeout passes. */
async function waitForRollout(spec: AppSpec, timeoutMs: number): Promise<{ ok: boolean; reason?: string }> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const d = await apps.readNamespacedDeployment({ name: spec.name, namespace: spec.namespace });
    const s = d.status ?? {};
    const want = d.spec?.replicas ?? 0;
    if (
      (s.observedGeneration ?? 0) >= (d.metadata?.generation ?? 0) &&
      (s.updatedReplicas ?? 0) === want &&
      (s.availableReplicas ?? 0) === want &&
      (s.replicas ?? 0) === want // old ReplicaSet fully drained
    ) {
      return { ok: true };
    }

    const pods = await core.listNamespacedPod({ namespace: spec.namespace, labelSelector: `app=${spec.name}` });
    for (const p of pods.items) {
      if (p.spec?.containers[0]?.image !== spec.image) continue; // only judge the new version's pods
      for (const c of p.status?.containerStatuses ?? []) {
        const waiting = c.state?.waiting?.reason;
        if (waiting && FATAL_REASONS.has(waiting)) return { ok: false, reason: `${waiting}: ${c.state?.waiting?.message ?? ""}`.trim() };
        if (c.restartCount >= 2) return { ok: false, reason: `container restarted ${c.restartCount}x` };
      }
    }
    await sleep(500);
  }
  return { ok: false, reason: `not ready after ${timeoutMs / 1000}s` };
}

/**
 * Applies `spec`, waits for it, and if it fails while a known-good `previousImage` exists,
 * re-applies that image. Old pods keep serving throughout because maxUnavailable=0.
 */
export async function rollout(
  spec: AppSpec,
  opts: { previousImage?: string | null; timeoutMs?: number; hardened?: boolean } = {}
): Promise<RolloutResult> {
  const timeoutMs = opts.timeoutMs ?? 120_000;
  const start = Date.now();
  await apply(manifests(spec, opts.hardened ?? true));
  const res = await waitForRollout(spec, timeoutMs);
  const durationMs = Date.now() - start;
  if (res.ok) return { status: "succeeded", durationMs };

  if (!opts.previousImage || opts.previousImage === spec.image) {
    return { status: "failed", durationMs, reason: res.reason };
  }
  const rbStart = Date.now();
  const prev = { ...spec, image: opts.previousImage };
  await apply(manifests(prev, opts.hardened ?? true));
  const rb = await waitForRollout(prev, timeoutMs);
  return {
    status: rb.ok ? "rolled_back" : "failed",
    durationMs,
    reason: rb.ok ? res.reason : `${res.reason}; rollback also failed: ${rb.reason}`,
    rollbackMs: Date.now() - rbStart,
  };
}

export async function teardown(name: string, namespace: string) {
  const gone = (e: unknown) => (e as { code?: number }).code === 404;
  await apps.deleteNamespacedDeployment({ name, namespace }).catch((e) => { if (!gone(e)) throw e; });
  await core.deleteNamespacedService({ name, namespace }).catch((e) => { if (!gone(e)) throw e; });
}

/** Real node + pod state for the dashboard. CPU/memory come from metrics-server when it's installed. */
export async function clusterSnapshot() {
  const [nodes, pods] = await Promise.all([core.listNode(), core.listPodForAllNamespaces()]);
  const usage = new Map<string, { cpu: string; memory: string }>();
  try {
    const m = (await objects.list("metrics.k8s.io/v1beta1", "NodeMetrics")) as unknown as {
      items: { metadata: { name: string }; usage: { cpu: string; memory: string } }[];
    };
    for (const i of m.items) usage.set(i.metadata.name, i.usage);
  } catch {
    // metrics-server not installed — report capacity only
  }
  return {
    nodes: nodes.items.map((n) => {
      const ready = n.status?.conditions?.find((c) => c.type === "Ready")?.status === "True";
      const name = n.metadata!.name!;
      const alloc = n.status?.allocatable ?? {};
      const u = usage.get(name);
      return {
        name,
        ready,
        roles: Object.keys(n.metadata?.labels ?? {})
          .filter((l) => l.startsWith("node-role.kubernetes.io/"))
          .map((l) => l.split("/")[1]),
        version: n.status?.nodeInfo?.kubeletVersion,
        cpuPct: u ? Math.round((cpuMillis(u.cpu) / cpuMillis(alloc.cpu ?? "0")) * 100) : null,
        memPct: u ? Math.round((bytes(u.memory) / bytes(alloc.memory ?? "0")) * 100) : null,
      };
    }),
    pods: {
      total: pods.items.length,
      running: pods.items.filter((p) => p.status?.phase === "Running").length,
      namespaces: new Set(pods.items.map((p) => p.metadata?.namespace)).size,
    },
  };
}

function cpuMillis(q: string) {
  if (q.endsWith("n")) return parseInt(q) / 1e6;
  if (q.endsWith("u")) return parseInt(q) / 1e3;
  if (q.endsWith("m")) return parseInt(q);
  return parseFloat(q) * 1000;
}

function bytes(q: string) {
  const units: Record<string, number> = { Ki: 1024, Mi: 1024 ** 2, Gi: 1024 ** 3, K: 1e3, M: 1e6, G: 1e9 };
  const m = q.match(/^(\d+)([A-Za-z]*)$/);
  return m ? parseInt(m[1]) * (units[m[2]] ?? 1) : 0;
}

export interface PodSummary {
  name: string;
  phase: string;
  ready: boolean;
  restarts: number;
  image?: string;
  createdAt?: string;
}

/** Pods belonging to one CloudDeploy app. */
export async function appPods(name: string, namespace: string): Promise<PodSummary[]> {
  const pods = await core.listNamespacedPod({ namespace, labelSelector: `app=${name}` });
  return pods.items.map((p) => {
    const cs = p.status?.containerStatuses ?? [];
    return {
      name: p.metadata!.name!,
      phase: p.status?.phase ?? "Unknown",
      ready: cs.length > 0 && cs.every((c) => c.ready),
      restarts: cs.reduce((n, c) => n + c.restartCount, 0),
      image: p.spec?.containers[0]?.image,
      createdAt: p.metadata?.creationTimestamp?.toISOString(),
    };
  });
}

/** Most recent Warning events for the given apps (their Deployment, ReplicaSets and pods share the app name as prefix). */
export async function warningEvents(namespace: string, appNames: string[], limit = 10) {
  if (!appNames.length) return [];
  const list = await core.listNamespacedEvent({ namespace, fieldSelector: "type=Warning" });
  const when = (e: k8s.CoreV1Event) => new Date(e.lastTimestamp ?? e.eventTime ?? e.metadata?.creationTimestamp ?? 0);
  return list.items
    .filter((e) => {
      const n = e.involvedObject?.name ?? "";
      return appNames.some((a) => n === a || n.startsWith(`${a}-`));
    })
    .sort((a, b) => when(b).getTime() - when(a).getTime())
    .slice(0, limit)
    .map((e) => ({
      reason: e.reason ?? "Unknown",
      message: e.message ?? "",
      object: `${e.involvedObject?.kind ?? ""}/${e.involvedObject?.name ?? ""}`,
      count: e.count ?? 1,
      lastSeen: when(e).toISOString(),
    }));
}

/** Follows a pod's logs into `out`; abort the returned controller to stop. */
export function followLogs(namespace: string, pod: string, tailLines: number, out: Writable) {
  // The client pipes an internal Readable into `out` and never handles its errors: aborting makes it emit
  // AbortError, which would crash the process. Catch it here — abort ends `out`, anything else fails it.
  out.once("pipe", (src: NodeJS.ReadableStream) =>
    src.on("error", (e: Error) => (e.name === "AbortError" ? out.end() : out.destroy(e)))
  );
  return new k8s.Log(kc).log(namespace, pod, "app", out, { follow: true, tailLines, timestamps: true });
}
