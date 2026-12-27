"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { RefreshCw } from "lucide-react";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { LogViewer } from "@/components/logs/LogViewer";
import { Button } from "@/components/ui/button";
import { useLogStream } from "@/hooks/useLogStream";
import { useApi, type Deployment, type Pod } from "@/lib/api";
import { cn } from "@/lib/utils";

const select =
  "h-8 rounded-md border border-border bg-background px-2 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-primary";

function Logs() {
  const api = useApi();
  const router = useRouter();
  const params = useSearchParams();
  const deploymentId = params.get("deployment");
  const pod = params.get("pod");

  const [deployments, setDeployments] = useState<Deployment[]>([]);
  const [pods, setPods] = useState<Pod[]>([]);
  const [error, setError] = useState<string | null>(null);

  const go = useCallback(
    (dep: string | null, p: string | null) => {
      const q = new URLSearchParams();
      if (dep) q.set("deployment", dep);
      if (p) q.set("pod", p);
      router.replace(`/dashboard/logs${q.size ? `?${q}` : ""}`);
    },
    [router]
  );

  useEffect(() => {
    api.deployments.list().then(setDeployments, (e: Error) => setError(e.message));
  }, [api]);

  const loadPods = useCallback(async () => {
    if (!deploymentId) return setPods([]);
    try {
      const list = await api.deployments.pods(deploymentId);
      setPods(list);
      setError(null);
      // Default to the first pod so arriving from the table streams immediately.
      if (!pod && list[0]) go(deploymentId, list[0].name);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [api, deploymentId, pod, go]);

  useEffect(() => {
    loadPods();
  }, [loadPods]);

  const stream = useLogStream(deploymentId, pod);

  return (
    <div className="flex h-full min-h-0 flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-xs text-muted-foreground">
          Deployment
          <select className={select} value={deploymentId ?? ""} onChange={(e) => go(e.target.value || null, null)}>
            <option value="">Select…</option>
            {deployments.map((d) => (
              <option key={d.id} value={d.id}>{d.name}</option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-2 text-xs text-muted-foreground">
          Pod
          <select className={select} value={pod ?? ""} disabled={!pods.length} onChange={(e) => go(deploymentId, e.target.value || null)}>
            {!pods.length && <option value="">No pods</option>}
            {pods.map((p) => (
              <option key={p.name} value={p.name}>
                {p.name} · {p.phase}{p.restarts ? ` · ${p.restarts} restarts` : ""}
              </option>
            ))}
          </select>
        </label>
        <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="Refresh pods" onClick={loadPods} disabled={!deploymentId}>
          <RefreshCw className="h-3.5 w-3.5" />
        </Button>
        {pods.find((p) => p.name === pod) && (
          <span className={cn("text-xs", pods.find((p) => p.name === pod)!.ready ? "text-emerald-400" : "text-amber-300")}>
            {pods.find((p) => p.name === pod)!.ready ? "Ready" : "Not ready"}
          </span>
        )}
      </div>

      {error && (
        <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
          {error}
        </p>
      )}

      <div className="min-h-0 flex-1">
        <LogViewer
          lines={stream.lines}
          status={stream.status}
          error={stream.error}
          canStart={!!(deploymentId && pod)}
          onStart={stream.start}
          onStop={stream.stop}
          onClear={stream.clear}
        />
      </div>
    </div>
  );
}

export default function LogsPage() {
  return (
    <DashboardLayout title="Logs" description="Live output from your deployments' pods">
      {/* useSearchParams needs a Suspense boundary in the App Router */}
      <Suspense fallback={null}>
        <Logs />
      </Suspense>
    </DashboardLayout>
  );
}
