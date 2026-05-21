"use client";

import { Cpu, HardDrive, Wifi, CheckCircle2, AlertCircle, RefreshCw, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ClusterData } from "@/hooks/useCluster";

interface Props {
  data: ClusterData | null;
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
}

function UsageBar({ value }: { value: number | null }) {
  if (value === null) {
    return (
      <div className="flex items-center gap-3">
        <div className="h-1 flex-1 rounded-full bg-white/[0.06]" />
        <span className="w-8 text-right font-mono text-[11px] text-white/25">N/A</span>
      </div>
    );
  }
  const color =
    value >= 90 ? "bg-[#ff453a]" :
    value >= 70 ? "bg-[#ff9f0a]" :
                  "bg-[#30d158]";
  return (
    <div className="flex items-center gap-3">
      <div className="h-1 flex-1 rounded-full bg-white/[0.06]">
        <div
          className={cn("h-full rounded-full transition-all duration-700", color)}
          style={{ width: `${Math.min(value, 100)}%` }}
        />
      </div>
      <span className="w-8 text-right font-mono text-[11px] tabular-nums text-white/35">{value}%</span>
    </div>
  );
}

function avgPercent(vals: (number | null)[]): number | null {
  const valid = vals.filter((v): v is number => v !== null);
  if (!valid.length) return null;
  return Math.round(valid.reduce((a, b) => a + b, 0) / valid.length);
}

export function ClusterHealth({ data, loading, error, onRefresh }: Props) {
  const allReady = data ? data.readyNodes === data.totalNodes && data.totalNodes > 0 : false;
  const clusterAvailable = data?.available ?? false;

  const avgCpu = data ? avgPercent(data.nodes.map((n) => n.cpuPercent)) : null;
  const avgMem = data ? avgPercent(data.nodes.map((n) => n.memoryPercent)) : null;

  return (
    <div className="border border-white/[0.06] bg-[#0d0d0d] shadow-card">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-white/[0.06] px-6 py-4">
        <h2 className="font-sans text-[13px] font-semibold text-foreground">Cluster Health</h2>
        <div className="flex items-center gap-3">
          {loading && <Loader2 className="h-3.5 w-3.5 animate-spin text-white/25" strokeWidth={1.5} />}
          <button
            onClick={onRefresh}
            className="text-white/30 transition-colors duration-150 hover:text-white/60"
          >
            <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.5} />
          </button>
          {!loading && data && (
            <div className="flex items-center gap-1.5">
              {allReady
                ? <CheckCircle2 className="h-4 w-4 text-[#30d158]" strokeWidth={1.5} />
                : <AlertCircle  className="h-4 w-4 text-[#ff453a]" strokeWidth={1.5} />}
              <span className={cn("font-mono text-[12px] font-medium", allReady ? "text-[#30d158]" : "text-[#ff453a]")}>
                {!clusterAvailable ? "Offline" : allReady ? "Healthy" : "Degraded"}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Error */}
      {error && (
        <div className="border-b border-white/[0.06] px-6 py-3">
          <p className="font-sans text-[12px] text-[#ff453a]">{error}</p>
        </div>
      )}

      {/* Summary metrics */}
      <div className="grid grid-cols-3 divide-x divide-white/[0.04] border-b border-white/[0.06]">
        {[
          { icon: Cpu,       label: "CPU",     value: avgCpu    != null ? `${avgCpu}%`   : "—" },
          { icon: HardDrive, label: "Memory",  value: avgMem    != null ? `${avgMem}%`   : "—" },
          { icon: Wifi,      label: "Nodes",   value: data      ? `${data.readyNodes}/${data.totalNodes}` : "—" },
        ].map(({ icon: Icon, label, value }) => (
          <div key={label} className="flex flex-col items-center gap-2 py-5">
            <Icon className="h-4 w-4 text-white/22" strokeWidth={1.5} />
            <span className="font-mono text-[22px] font-light leading-none text-foreground">{value}</span>
            <span className="font-sans text-[10px] font-semibold uppercase tracking-[0.12em] text-white/28">{label}</span>
          </div>
        ))}
      </div>

      {/* Nodes */}
      <div>
        <div className="border-b border-white/[0.04] px-6 py-3">
          <span className="font-sans text-[10px] font-semibold uppercase tracking-[0.12em] text-white/24">Nodes</span>
        </div>

        {loading && !data ? (
          <div className="flex items-center justify-center py-10">
            <Loader2 className="h-5 w-5 animate-spin text-white/20" />
          </div>
        ) : !clusterAvailable ? (
          <div className="px-6 py-6 text-center">
            <p className="font-sans text-[12px] text-white/25">Cluster not reachable</p>
          </div>
        ) : (
          <div className="divide-y divide-white/[0.04]">
            {data?.nodes.map((node) => (
              <div key={node.name} className="px-6 py-4">
                <div className="mb-3 flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <span className={node.status === "ready" ? "status-dot-running" : "status-dot-failed"} />
                    <span className="font-mono text-[13px] text-foreground">{node.name}</span>
                  </div>
                  <span className="font-mono text-[11px] text-white/30">{node.role}</span>
                </div>
                <div className="space-y-2.5">
                  <div className="flex items-center gap-3">
                    <span className="w-10 font-sans text-[10px] font-semibold uppercase tracking-[0.08em] text-white/28">CPU</span>
                    <UsageBar value={node.cpuPercent} />
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="w-10 font-sans text-[10px] font-semibold uppercase tracking-[0.08em] text-white/28">Mem</span>
                    <UsageBar value={node.memoryPercent} />
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
