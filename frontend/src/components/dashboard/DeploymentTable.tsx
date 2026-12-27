"use client";

import { useState } from "react";
import Link from "next/link";
import { Trash2, RefreshCw, ArrowUpCircle, ScrollText } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { seconds, type Deployment, type Release } from "@/lib/api";

type Row = Deployment["status"];

function StatusBadge({ status }: { status: Row }) {
  const dotClass: Record<Row, string> = {
    running: "status-dot-running",
    pending: "status-dot-pending",
    stopped: "status-dot-stopped",
    failed: "status-dot-failed",
    deleting: "status-dot-stopped",
  };

  const label = status.charAt(0).toUpperCase() + status.slice(1);

  return (
    <Badge variant={status} className="gap-1.5">
      <span className={dotClass[status]} />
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

function ReleaseNote({ r }: { r?: Release }) {
  if (!r) return null;
  if (r.status === "in_progress") return <span className="text-amber-400">rolling out {r.image}…</span>;
  if (r.status === "succeeded") return <span className="text-muted-foreground">ready in {seconds(r.durationMs)}</span>;
  if (r.status === "rolled_back")
    return (
      <span className="text-amber-400" title={r.reason ?? ""}>
        {r.image} rejected after {seconds(r.durationMs)} · rolled back in {seconds(r.rollbackMs)}
      </span>
    );
  return <span className="text-red-400" title={r.reason ?? ""}>failed: {r.reason}</span>;
}

const th = "px-6 pb-3 text-left text-xs font-medium uppercase tracking-wider text-muted-foreground";

export function DeploymentTable({
  deployments,
  onRefresh,
  onRelease,
  onDelete,
}: {
  deployments: Deployment[] | null;
  onRefresh: () => void;
  onRelease: (id: string, image: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}) {
  const [error, setError] = useState<string | null>(null);

  async function act(fn: () => Promise<void>) {
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between pb-4">
        <CardTitle className="text-sm font-semibold">Deployments</CardTitle>
        <Button variant="ghost" size="sm" className="h-7 gap-1.5 text-xs" onClick={onRefresh}>
          <RefreshCw className="h-3 w-3" />
          Refresh
        </Button>
      </CardHeader>

      <CardContent className="p-0">
        {error && <p role="alert" className="px-6 pb-3 text-xs text-red-400">{error}</p>}
        {deployments?.length === 0 && (
          <p className="px-6 pb-6 text-sm text-muted-foreground">Nothing deployed yet. Deploy an image above.</p>
        )}
        {!!deployments?.length && (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border">
                  <th className={th}>Name</th>
                  <th className={th}>Image</th>
                  <th className={th}>Status</th>
                  <th className={th}>Last release</th>
                  <th className={th}>Replicas</th>
                  <th className={th}>Created</th>
                  <th className="px-6 pb-3"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {deployments.map((dep) => (
                  <tr key={dep.id} className="group transition-colors hover:bg-accent/30">
                    <td className="px-6 py-4">
                      <span className="font-medium text-foreground">{dep.name}</span>
                      <p className="font-mono text-[10px] text-muted-foreground">{dep.namespace}</p>
                    </td>
                    <td className="px-6 py-4">
                      <code className="rounded-md bg-muted px-1.5 py-0.5 font-mono text-xs text-muted-foreground">{dep.image}</code>
                    </td>
                    <td className="px-6 py-4">
                      <StatusBadge status={dep.status} />
                    </td>
                    <td className="max-w-[16rem] truncate px-6 py-4 text-xs">
                      <ReleaseNote r={dep.releases[0]} />
                    </td>
                    <td className="px-6 py-4 font-mono text-xs text-foreground">{dep.replicas}</td>
                    <td className="px-6 py-4 text-xs text-muted-foreground">{timeAgo(dep.createdAt)}</td>
                    <td className="px-6 py-4">
                      <div className="flex items-center justify-end gap-1">
                        <Button asChild variant="ghost" size="icon" className="h-7 w-7">
                          <Link href={`/dashboard/logs?deployment=${dep.id}`} aria-label={`View logs for ${dep.name}`}>
                            <ScrollText className="h-3.5 w-3.5" />
                          </Link>
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7"
                          aria-label={`Release a new image to ${dep.name}`}
                          disabled={dep.releases[0]?.status === "in_progress"}
                          onClick={() => {
                            const image = window.prompt(`New image for ${dep.name}`, dep.image);
                            if (image && image !== dep.image) act(() => onRelease(dep.id, image));
                          }}
                        >
                          <ArrowUpCircle className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7"
                          aria-label={`Delete ${dep.name}`}
                          onClick={() => {
                            if (window.confirm(`Delete ${dep.name} and its pods?`)) act(() => onDelete(dep.id));
                          }}
                        >
                          <Trash2 className="h-3.5 w-3.5 text-muted-foreground hover:text-destructive" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
