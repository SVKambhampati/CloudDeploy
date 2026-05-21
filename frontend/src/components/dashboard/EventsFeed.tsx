"use client";

import { AlertTriangle, Clock } from "lucide-react";
import type { EventInfo } from "@/lib/api";

interface Props {
  events: EventInfo[];
}

function timeAgo(iso: string) {
  const diff  = Date.now() - new Date(iso).getTime();
  const mins  = Math.floor(diff / 60000);
  const hours = Math.floor(diff / 3600000);
  const days  = Math.floor(diff / 86400000);
  if (days > 0)  return `${days}d ago`;
  if (hours > 0) return `${hours}h ago`;
  if (mins > 0)  return `${mins}m ago`;
  return "just now";
}

export function EventsFeed({ events }: Props) {
  if (!events.length) return null;

  return (
    <div className="border border-white/[0.06] bg-[#0d0d0d] shadow-card">
      <div className="flex items-center gap-2 border-b border-white/[0.06] px-6 py-4">
        <AlertTriangle className="h-4 w-4 text-[#ff9f0a]" strokeWidth={1.5} />
        <h2 className="font-sans text-[13px] font-semibold text-foreground">Warning Events</h2>
        <span className="ml-auto font-mono text-[11px] text-white/28">{events.length} recent</span>
      </div>

      <div className="divide-y divide-white/[0.04]">
        {events.map((e, i) => (
          <div key={i} className="group px-6 py-3.5 transition-colors duration-100 hover:bg-white/[0.02]">
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0 space-y-1">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[12px] font-medium text-[#ff9f0a]">{e.reason}</span>
                  <span className="font-mono text-[11px] text-white/28">{e.involvedObject}</span>
                  {e.count > 1 && (
                    <span className="rounded-sm border border-white/[0.06] bg-white/[0.03] px-1.5 font-mono text-[10px] text-white/30">
                      ×{e.count}
                    </span>
                  )}
                </div>
                <p className="truncate font-sans text-[12px] text-white/40">{e.message}</p>
              </div>
              <div className="flex shrink-0 items-center gap-1 text-white/25">
                <Clock className="h-3 w-3" strokeWidth={1.5} />
                <span className="font-mono text-[11px]">{timeAgo(e.lastTimestamp)}</span>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
