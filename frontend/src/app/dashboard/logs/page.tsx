"use client";

import { useCallback, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { usePods } from "@/hooks/usePods";
import { useLogStream } from "@/hooks/useLogStream";
import PodSelector from "@/components/logs/PodSelector";
import LogViewer from "@/components/logs/LogViewer";

export default function LogsPage() {
  const router       = useRouter();
  const searchParams = useSearchParams();

  const namespace = searchParams.get("namespace") ?? null;
  const pod       = searchParams.get("pod")       ?? null;

  const { pods, loading, error, refresh } = usePods(30_000);

  // Auto-select first matching pod when arriving via ?deployment=name
  const deploymentFilter = searchParams.get("deployment");
  useEffect(() => {
    if (deploymentFilter && !pod && !namespace && pods.length > 0) {
      const match = pods.find((p) => p.deploymentName === deploymentFilter);
      if (match) {
        router.replace(
          `/dashboard/logs?namespace=${encodeURIComponent(match.namespace)}&pod=${encodeURIComponent(match.name)}`,
        );
      }
    }
  }, [deploymentFilter, pod, namespace, pods, router]);

  const handleSelect = useCallback(
    (ns: string, podName: string) => {
      router.push(
        `/dashboard/logs?namespace=${encodeURIComponent(ns)}&pod=${encodeURIComponent(podName)}`,
      );
    },
    [router],
  );

  // Log stream — recreated when pod/namespace changes
  const logStream = useLogStream({
    namespace: namespace ?? "",
    pod:       pod       ?? "",
    tailLines: 200,
  });

  // Auto-start stream when a pod is selected
  useEffect(() => {
    if (namespace && pod) {
      logStream.start();
    }
    // We only want to fire when the selected pod/namespace changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [namespace, pod]);

  return (
    <div className="flex h-full" style={{ height: "calc(100vh - 57px)" }}>
      {/* Left: Pod selector */}
      <div className="w-60 shrink-0 flex flex-col h-full">
        <PodSelector
          pods={pods}
          loading={loading}
          error={error}
          selectedPod={pod}
          selectedNamespace={namespace}
          onSelect={handleSelect}
          onRefresh={refresh}
        />
      </div>

      {/* Right: Log viewer */}
      <div className="flex-1 flex flex-col min-w-0 h-full">
        <LogViewer
          lines={logStream.lines}
          status={logStream.status}
          error={logStream.error}
          podName={pod}
          namespace={namespace}
          onStart={logStream.start}
          onStop={logStream.stop}
          onClear={logStream.clear}
        />
      </div>
    </div>
  );
}
