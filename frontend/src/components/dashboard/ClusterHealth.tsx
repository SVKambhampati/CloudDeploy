import { Cpu, HardDrive, Wifi, CheckCircle2, AlertCircle } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

interface HealthMetric {
  label: string;
  value: number; // percentage 0-100
  unit?: string;
}

interface ClusterNode {
  name: string;
  status: "ready" | "notReady";
  role: "control-plane" | "worker";
  cpu: number;
  memory: number;
}

const MOCK_NODES: ClusterNode[] = [
  {
    name: "minikube",
    status: "ready",
    role: "control-plane",
    cpu: 42,
    memory: 67,
  },
  { name: "node-worker-01", status: "ready", role: "worker", cpu: 28, memory: 54 },
  { name: "node-worker-02", status: "ready", role: "worker", cpu: 71, memory: 81 },
];

function UsageBar({ value, warn = 70, crit = 90 }: { value: number; warn?: number; crit?: number }) {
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

export function ClusterHealth() {
  const allReady = MOCK_NODES.every((n) => n.status === "ready");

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
            { icon: Cpu, label: "CPU", value: "47%", color: "text-blue-400" },
            { icon: HardDrive, label: "Memory", value: "67%", color: "text-purple-400" },
            { icon: Wifi, label: "Network", value: "12ms", color: "text-emerald-400" },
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
          {MOCK_NODES.map((node) => (
            <div key={node.name} className="rounded-lg border border-border p-3">
              <div className="mb-2.5 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div
                    className={cn(
                      "h-1.5 w-1.5 rounded-full",
                      node.status === "ready" ? "bg-emerald-500" : "bg-red-500"
                    )}
                  />
                  <span className="font-mono text-xs font-medium text-foreground">
                    {node.name}
                  </span>
                </div>
                <span className="rounded-full bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
                  {node.role}
                </span>
              </div>
              <div className="space-y-1.5">
                <div className="flex items-center gap-2">
                  <span className="w-12 text-[10px] text-muted-foreground">CPU</span>
                  <UsageBar value={node.cpu} />
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-12 text-[10px] text-muted-foreground">Mem</span>
                  <UsageBar value={node.memory} />
                </div>
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
