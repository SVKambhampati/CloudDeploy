"use client";

import { MoreHorizontal, ExternalLink, Trash2, RefreshCw, Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import type { Deployment } from "@/lib/api";

interface Props {
  deployments: Deployment[];
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
  onDelete: (id: string) => void;
}

function timeAgo(d: string) {
  const diff = Date.now() - new Date(d).getTime();
  const days  = Math.floor(diff / 86400000);
  const hours = Math.floor((diff % 86400000) / 3600000);
  if (days > 0)  return `${days}d ago`;
  if (hours > 0) return `${hours}h ago`;
  return "just now";
}

export function DeploymentTable({ deployments, loading, error, onRefresh, onDelete }: Props) {
  const router = useRouter();
  return (
    <div className="border border-white/[0.06] bg-[#0d0d0d] shadow-card">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-white/[0.06] px-6 py-4">
        <h2 className="font-sans text-[13px] font-semibold text-foreground">Recent Deployments</h2>
        <button
          onClick={onRefresh}
          disabled={loading}
          className="flex items-center gap-1.5 font-sans text-[12px] text-white/35 transition-colors duration-150 hover:text-white/65 disabled:opacity-40"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} strokeWidth={1.5} />
          Refresh
        </button>
      </div>

      {/* Error state */}
      {error && (
        <div className="border-b border-white/[0.06] px-6 py-4">
          <p className="font-sans text-[12px] text-[#ff453a]">{error}</p>
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="w-full">
          <thead>
            <tr className="border-b border-white/[0.04] bg-black/20">
              {["Name", "Image", "Status", "Namespace", "Pods", "Age", ""].map((h) => (
                <th
                  key={h}
                  className="px-6 py-3 text-left font-sans text-[10px] font-semibold uppercase tracking-[0.12em] text-white/28"
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.04]">
            {loading && deployments.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-6 py-10 text-center">
                  <Loader2 className="mx-auto h-5 w-5 animate-spin text-white/20" />
                </td>
              </tr>
            ) : deployments.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-6 py-10 text-center font-sans text-[13px] text-white/25">
                  No deployments yet
                </td>
              </tr>
            ) : (
              deployments.map((dep) => (
                <tr key={dep.id} className="group transition-colors duration-100 hover:bg-white/[0.02]">
                  <td className="px-6 py-4">
                    <span className="font-sans text-[13px] font-medium text-foreground">{dep.name}</span>
                  </td>
                  <td className="px-6 py-4">
                    <code className="font-mono text-[12px] text-white/38">{dep.image}</code>
                  </td>
                  <td className="px-6 py-4">
                    <Badge variant={dep.status}>
                      <span className={`status-dot-${dep.status}`} />
                      {dep.status.charAt(0).toUpperCase() + dep.status.slice(1)}
                    </Badge>
                  </td>
                  <td className="px-6 py-4">
                    <span className="font-mono text-[12px] text-white/38">{dep.namespace}</span>
                  </td>
                  <td className="px-6 py-4">
                    <span className="font-mono text-[13px] tabular-nums text-foreground">{dep.replicas}</span>
                  </td>
                  <td className="px-6 py-4">
                    <span className="font-mono text-[12px] text-white/38">{timeAgo(dep.createdAt)}</span>
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex items-center justify-end gap-0.5 opacity-0 transition-opacity duration-150 group-hover:opacity-100">
                      <button
                        onClick={() => router.push(`/dashboard/logs?deployment=${encodeURIComponent(dep.name)}`)}
                        title="View logs"
                        className="flex h-7 w-7 items-center justify-center rounded-md text-white/35 transition-all duration-100 hover:bg-white/[0.06] hover:text-white/70"
                      >
                        <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.5} />
                      </button>
                      <button
                        onClick={() => onDelete(dep.id)}
                        disabled={dep.status === "deleting"}
                        className="flex h-7 w-7 items-center justify-center rounded-md text-white/35 transition-all duration-100 hover:bg-[#ff453a]/[0.1] hover:text-[#ff453a] disabled:opacity-30"
                      >
                        {dep.status === "deleting"
                          ? <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.5} />
                          : <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                        }
                      </button>
                      <button className="flex h-7 w-7 items-center justify-center rounded-md text-white/35 transition-all duration-100 hover:bg-white/[0.06] hover:text-white/70">
                        <MoreHorizontal className="h-3.5 w-3.5" strokeWidth={1.5} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="border-t border-white/[0.04] px-6 py-3">
        <span className="font-mono text-[11px] text-white/28">{deployments.length} deployments</span>
      </div>
    </div>
  );
}
