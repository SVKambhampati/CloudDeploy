"use client";

import { useMemo } from "react";
import { type PodInfo } from "@/lib/api";
import { Loader2, RefreshCw, Server, Box } from "lucide-react";

interface PodSelectorProps {
  pods: PodInfo[];
  loading: boolean;
  error: string | null;
  selectedPod: string | null;
  selectedNamespace: string | null;
  onSelect: (namespace: string, pod: string) => void;
  onRefresh: () => void;
}

function phaseColor(phase: string) {
  switch (phase.toLowerCase()) {
    case "running":   return "text-[#30d158]";
    case "pending":   return "text-[#ff9f0a]";
    case "failed":    return "text-[#ff453a]";
    case "succeeded": return "text-[#636366]";
    default:          return "text-[#636366]";
  }
}

function phaseDot(phase: string) {
  switch (phase.toLowerCase()) {
    case "running":   return "bg-[#30d158]";
    case "pending":   return "bg-[#ff9f0a]";
    case "failed":    return "bg-[#ff453a]";
    default:          return "bg-[#636366]";
  }
}

export default function PodSelector({
  pods,
  loading,
  error,
  selectedPod,
  selectedNamespace,
  onSelect,
  onRefresh,
}: PodSelectorProps) {
  // Group pods by deploymentName
  const grouped = useMemo((): [string, PodInfo[]][] => {
    const map = new Map<string, PodInfo[]>();
    for (const pod of pods) {
      const key = pod.deploymentName || "ungrouped";
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(pod);
    }
    // Sort each group: running first
    Array.from(map.values()).forEach((list) => {
      list.sort((a: PodInfo, b: PodInfo) => {
        if (a.phase === "Running" && b.phase !== "Running") return -1;
        if (b.phase === "Running" && a.phase !== "Running") return  1;
        return a.name.localeCompare(b.name);
      });
    });
    // Sort groups: those with running pods first
    return Array.from(map.entries()).sort(([, a]: [string, PodInfo[]], [, b]: [string, PodInfo[]]) => {
      const aRunning = a.some((p: PodInfo) => p.phase === "Running") ? 0 : 1;
      const bRunning = b.some((p: PodInfo) => p.phase === "Running") ? 0 : 1;
      return aRunning - bRunning;
    });
  }, [pods]);

  return (
    <div className="flex flex-col h-full bg-[#0a0a0a] border-r border-white/[0.06]">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-white/[0.06]">
        <div className="flex items-center gap-2">
          <Server className="w-3.5 h-3.5 text-white/40" />
          <span className="text-[11px] font-medium text-white/40 uppercase tracking-widest">Pods</span>
        </div>
        <button
          onClick={onRefresh}
          disabled={loading}
          className="p-1 rounded hover:bg-white/[0.05] text-white/30 hover:text-white/60 transition-colors disabled:opacity-50"
        >
          <RefreshCw className={`w-3 h-3 ${loading ? "animate-spin" : ""}`} />
        </button>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto py-2">
        {loading && pods.length === 0 && (
          <div className="flex items-center gap-2 px-4 py-6 text-white/30">
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            <span className="text-[12px]">Loading pods…</span>
          </div>
        )}

        {!loading && error && (
          <div className="px-4 py-4 text-[12px] text-[#ff453a]/70">{error}</div>
        )}

        {!loading && !error && pods.length === 0 && (
          <div className="px-4 py-6 text-[12px] text-white/25 text-center">
            No managed pods found.
          </div>
        )}

        {grouped.map(([deployment, depPods]) => (
          <div key={deployment} className="mb-1">
            {/* Deployment group header */}
            <div className="flex items-center gap-1.5 px-4 py-1.5">
              <Box className="w-3 h-3 text-white/20 shrink-0" />
              <span className="text-[10px] font-medium text-white/30 uppercase tracking-wider truncate">
                {deployment}
              </span>
            </div>

            {/* Pods in group */}
            {depPods.map((pod) => {
              const isSelected = pod.name === selectedPod && pod.namespace === selectedNamespace;
              return (
                <button
                  key={`${pod.namespace}/${pod.name}`}
                  onClick={() => onSelect(pod.namespace, pod.name)}
                  className={`
                    w-full flex items-start gap-2.5 px-4 py-2 text-left transition-colors
                    ${isSelected
                      ? "bg-white/[0.07] text-white"
                      : "text-white/50 hover:bg-white/[0.04] hover:text-white/70"
                    }
                  `}
                >
                  {/* Phase dot */}
                  <span className={`mt-[5px] w-1.5 h-1.5 rounded-full shrink-0 ${phaseDot(pod.phase)}`} />

                  <div className="flex-1 min-w-0">
                    <div className="text-[12px] font-mono truncate leading-tight">
                      {pod.name}
                    </div>
                    <div className="flex items-center gap-2 mt-0.5">
                      <span className={`text-[10px] font-mono ${phaseColor(pod.phase)}`}>
                        {pod.phase}
                      </span>
                      <span className="text-[10px] text-white/25">
                        {pod.ready}/{pod.total}
                      </span>
                      {pod.restarts > 0 && (
                        <span className="text-[10px] text-[#ff9f0a]/70">
                          {pod.restarts}R
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
