import { AlertTriangle } from "lucide-react";
import type { ClusterEvent } from "@/lib/api";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

function ago(iso: string) {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

/** Recent Kubernetes Warning events for your deployments; hidden when there are none. */
export function EventsFeed({ events }: { events: ClusterEvent[] }) {
  if (!events.length) return null;
  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 text-amber-400" />
          <CardTitle className="text-sm font-semibold">Warning events</CardTitle>
          <span className="ml-auto text-[11px] text-muted-foreground">{events.length} recent</span>
        </div>
      </CardHeader>
      <CardContent className="space-y-2">
        {events.map((e, i) => (
          <div key={`${e.object}-${e.reason}-${i}`} className="rounded-lg border border-border p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-xs font-medium text-amber-300">
                {e.reason}
                {e.count > 1 && <span className="ml-1.5 text-muted-foreground">×{e.count}</span>}
              </span>
              <span className="shrink-0 text-[10px] text-muted-foreground">{ago(e.lastSeen)}</span>
            </div>
            <p className="mt-1 truncate font-mono text-[10px] text-muted-foreground">{e.object}</p>
            <p className="mt-1 line-clamp-2 text-xs text-foreground/80" title={e.message}>{e.message}</p>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
