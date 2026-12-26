import { Cpu, HardDrive, Boxes, CheckCircle2, AlertCircle } from "lucide-react";
import type { Cluster } from "@/lib/api";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

function UsageBar({ value, warn = 70, crit = 90 }: { value: number | null; warn?: number; crit?: number }) {
  if (value == null) return <span className="text-[10px] text-muted-foreground">no metrics-server</span>;
  const color =
    value >= crit
      ? "bg-red-500"
      : value >= warn
        ? "bg-amber-500"
        : "bg-emerald-500";

  return (
    <div className="flex items-center gap-2">
      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
        <div
          className={cn("h-full rounded-full transition-all", color)}
          style={{ width: `${value}%` }}
        />
      </div>
      <span className="w-8 text-right font-mono text-[11px] text-muted-foreground">
        {value}%
      </span>
    </div>
  );
}

export function ClusterHealth({ cluster }: { cluster: Cluster | null }) {
  if (!cluster) {
    return (
      <Card>
        <CardHeader className="pb-4"><CardTitle className="text-sm font-semibold">Cluster Health</CardTitle></CardHeader>
        <CardContent><p className="text-sm text-muted-foreground">Cluster unreachable from the API server.</p></CardContent>
      </Card>
    );
  }
  const nodes = cluster.nodes;
  const allReady = nodes.every((n) => n.ready);
  const avg = (k: "cpuPct" | "memPct") => {
    const v = nodes.map((n) => n[k]).filter((x): x is number => x != null);
    return v.length ? `${Math.round(v.reduce((a, b) => a + b, 0) / v.length)}%` : "—";
  };

  return (
    <Card>
      <CardHeader className="pb-4">
        <div className="flex items-center justify-between">
          <CardTitle className="text-sm font-semibold">Cluster Health</CardTitle>
          <div className="flex items-center gap-1.5">
            {allReady ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
            ) : (
              <AlertCircle className="h-4 w-4 text-red-400" />
            )}
            <span
              className={cn(
                "text-xs font-medium",
                allReady ? "text-emerald-400" : "text-red-400"
              )}
            >
              {allReady ? "Healthy" : "Degraded"}
            </span>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {/* Summary metrics */}
        <div className="grid grid-cols-3 gap-3">
          {[
            { icon: Cpu, label: "CPU", value: avg("cpuPct"), color: "text-blue-400" },
            { icon: HardDrive, label: "Memory", value: avg("memPct"), color: "text-purple-400" },
            { icon: Boxes, label: `Pods (${cluster.pods.namespaces} ns)`, value: `${cluster.pods.running}/${cluster.pods.total}`, color: "text-emerald-400" },
          ].map(({ icon: Icon, label, value, color }) => (
            <div
              key={label}
              className="rounded-lg border border-border bg-muted/30 p-3 text-center"
            >
              <Icon className={cn("mx-auto mb-1 h-4 w-4", color)} />
              <p className="font-mono text-sm font-semibold text-foreground">
                {value}
              </p>
              <p className="text-[10px] text-muted-foreground">{label}</p>
            </div>
          ))}
        </div>

        {/* Node list */}
        <div className="space-y-2">
          <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
            Nodes
          </p>
          {nodes.map((node) => (
            <div key={node.name} className="rounded-lg border border-border p-3">
              <div className="mb-2.5 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div
                    className={cn(
                      "h-1.5 w-1.5 rounded-full",
                      node.ready ? "bg-emerald-500" : "bg-red-500"
                    )}
                  />
                  <span className="font-mono text-xs font-medium text-foreground">
                    {node.name}
                  </span>
                </div>
                <span className="rounded-full bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
                  {node.roles.join(", ") || "worker"}
                </span>
              </div>
              <div className="space-y-1.5">
                <div className="flex items-center gap-2">
                  <span className="w-12 text-[10px] text-muted-foreground">CPU</span>
                  <UsageBar value={node.cpuPct} />
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-12 text-[10px] text-muted-foreground">Mem</span>
                  <UsageBar value={node.memPct} />
                </div>
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
