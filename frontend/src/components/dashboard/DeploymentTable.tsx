"use client";

import { MoreHorizontal, ExternalLink, Trash2, RefreshCw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export type DeploymentStatus = "running" | "pending" | "stopped" | "failed";

export interface MockDeployment {
  id: string;
  name: string;
  image: string;
  port: number;
  status: DeploymentStatus;
  replicas: number;
  createdAt: string;
  namespace: string;
}

// Mock data for Stage 1 — replaced with real API data in Stage 3
const MOCK_DEPLOYMENTS: MockDeployment[] = [
  {
    id: "dep-001",
    name: "api-gateway",
    image: "nginx:1.25-alpine",
    port: 80,
    status: "running",
    replicas: 3,
    namespace: "production",
    createdAt: "2025-03-10T08:00:00Z",
  },
  {
    id: "dep-002",
    name: "auth-service",
    image: "node:20-alpine",
    port: 3000,
    status: "running",
    replicas: 2,
    namespace: "production",
    createdAt: "2025-03-09T14:22:00Z",
  },
  {
    id: "dep-003",
    name: "user-db-migration",
    image: "postgres:16",
    port: 5432,
    status: "stopped",
    replicas: 1,
    namespace: "default",
    createdAt: "2025-03-08T10:11:00Z",
  },
  {
    id: "dep-004",
    name: "frontend-app",
    image: "my-app:latest",
    port: 3000,
    status: "pending",
    replicas: 1,
    namespace: "staging",
    createdAt: "2025-03-10T11:45:00Z",
  },
  {
    id: "dep-005",
    name: "payment-worker",
    image: "payment-svc:2.1",
    port: 8080,
    status: "failed",
    replicas: 0,
    namespace: "production",
    createdAt: "2025-03-07T16:30:00Z",
  },
];

function StatusBadge({ status }: { status: DeploymentStatus }) {
  const dotClass = {
    running: "status-dot-running",
    pending: "status-dot-pending",
    stopped: "status-dot-stopped",
    failed: "status-dot-failed",
  }[status];

  const label = status.charAt(0).toUpperCase() + status.slice(1);

  return (
    <Badge variant={status} className="gap-1.5">
      <span className={dotClass} />
      {label}
    </Badge>
  );
}

function timeAgo(dateString: string) {
  const diff = Date.now() - new Date(dateString).getTime();
  const days = Math.floor(diff / 86400000);
  const hours = Math.floor((diff % 86400000) / 3600000);
  if (days > 0) return `${days}d ago`;
  if (hours > 0) return `${hours}h ago`;
  return "just now";
}

export function DeploymentTable() {
  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between pb-4">
        <CardTitle className="text-sm font-semibold">
          Recent Deployments
        </CardTitle>
        <Button variant="ghost" size="sm" className="h-7 gap-1.5 text-xs">
          <RefreshCw className="h-3 w-3" />
          Refresh
        </Button>
      </CardHeader>

      <CardContent className="p-0">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border">
                <th className="px-6 pb-3 text-left text-xs font-medium uppercase tracking-wider text-muted-foreground">
                  Name
                </th>
                <th className="px-6 pb-3 text-left text-xs font-medium uppercase tracking-wider text-muted-foreground">
                  Image
                </th>
                <th className="px-6 pb-3 text-left text-xs font-medium uppercase tracking-wider text-muted-foreground">
                  Status
                </th>
                <th className="px-6 pb-3 text-left text-xs font-medium uppercase tracking-wider text-muted-foreground">
                  Namespace
                </th>
                <th className="px-6 pb-3 text-left text-xs font-medium uppercase tracking-wider text-muted-foreground">
                  Replicas
                </th>
                <th className="px-6 pb-3 text-left text-xs font-medium uppercase tracking-wider text-muted-foreground">
                  Deployed
                </th>
                <th className="px-6 pb-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {MOCK_DEPLOYMENTS.map((dep) => (
                <tr
                  key={dep.id}
                  className="group transition-colors hover:bg-accent/30"
                >
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-2">
                      <div
                        className={cn(
                          "h-1.5 w-1.5 rounded-full",
                          dep.status === "running"
                            ? "bg-emerald-500"
                            : dep.status === "pending"
                              ? "bg-amber-500"
                              : dep.status === "failed"
                                ? "bg-red-500"
                                : "bg-zinc-500"
                        )}
                      />
                      <span className="font-medium text-foreground">
                        {dep.name}
                      </span>
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <code className="rounded-md bg-muted px-1.5 py-0.5 text-xs font-mono text-muted-foreground">
                      {dep.image}
                    </code>
                  </td>
                  <td className="px-6 py-4">
                    <StatusBadge status={dep.status} />
                  </td>
                  <td className="px-6 py-4">
                    <span className="text-xs text-muted-foreground">
                      {dep.namespace}
                    </span>
                  </td>
                  <td className="px-6 py-4">
                    <span className="font-mono text-xs text-foreground">
                      {dep.replicas}
                    </span>
                  </td>
                  <td className="px-6 py-4">
                    <span className="text-xs text-muted-foreground">
                      {timeAgo(dep.createdAt)}
                    </span>
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex items-center justify-end gap-1 opacity-0 transition-opacity group-hover:opacity-100">
                      <Button variant="ghost" size="icon" className="h-7 w-7">
                        <ExternalLink className="h-3.5 w-3.5" />
                      </Button>
                      <Button variant="ghost" size="icon" className="h-7 w-7">
                        <Trash2 className="h-3.5 w-3.5 text-muted-foreground hover:text-destructive" />
                      </Button>
                      <Button variant="ghost" size="icon" className="h-7 w-7">
                        <MoreHorizontal className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}
