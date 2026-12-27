"use client";

import { useEffect, useRef, useState } from "react";
import { Play, Square, Eraser, ArrowDownToLine } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { LogLine, LogStreamStatus } from "@/hooks/useLogStream";

const levelColor: Record<LogLine["level"], string> = {
  error: "text-red-400",
  warn: "text-amber-300",
  debug: "text-muted-foreground",
  plain: "text-foreground/90",
};

const statusLabel: Record<LogStreamStatus, { text: string; dot: string }> = {
  idle: { text: "Pick a pod", dot: "bg-muted-foreground" },
  connecting: { text: "Connecting…", dot: "bg-amber-400 animate-pulse" },
  streaming: { text: "Live", dot: "bg-emerald-400 animate-pulse" },
  ended: { text: "Stopped", dot: "bg-muted-foreground" },
  error: { text: "Error", dot: "bg-red-400" },
};

interface Props {
  lines: LogLine[];
  status: LogStreamStatus;
  error: string | null;
  canStart: boolean;
  onStart: () => void;
  onStop: () => void;
  onClear: () => void;
}

export function LogViewer({ lines, status, error, canStart, onStart, onStop, onClear }: Props) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [follow, setFollow] = useState(true);
  const [filter, setFilter] = useState("");
  const live = status === "streaming" || status === "connecting";
  const shown = filter ? lines.filter((l) => l.text.toLowerCase().includes(filter.toLowerCase())) : lines;

  useEffect(() => {
    if (follow && boxRef.current) boxRef.current.scrollTop = boxRef.current.scrollHeight;
  }, [shown, follow]);

  const s = statusLabel[status];

  return (
    <div className="flex h-full min-h-0 flex-col rounded-lg border border-border bg-card">
      <div className="flex flex-wrap items-center gap-2 border-b border-border px-4 py-2.5">
        <span className="flex items-center gap-1.5 text-xs text-muted-foreground" aria-live="polite">
          <span className={cn("h-1.5 w-1.5 rounded-full", s.dot)} />
          {s.text}
        </span>
        <span className="font-mono text-[11px] text-muted-foreground">{lines.length} lines</span>
        <input
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          placeholder="Filter…"
          aria-label="Filter log lines"
          className="ml-auto h-7 w-44 rounded-md border border-border bg-background px-2 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"
        />
        {live ? (
          <Button variant="ghost" size="sm" className="h-7 gap-1.5 text-xs" onClick={onStop}>
            <Square className="h-3 w-3" /> Stop
          </Button>
        ) : (
          <Button variant="ghost" size="sm" className="h-7 gap-1.5 text-xs" onClick={onStart} disabled={!canStart}>
            <Play className="h-3 w-3" /> Resume
          </Button>
        )}
        <Button
          variant="ghost"
          size="sm"
          className={cn("h-7 gap-1.5 text-xs", follow && "text-primary")}
          aria-pressed={follow}
          onClick={() => setFollow((f) => !f)}
        >
          <ArrowDownToLine className="h-3 w-3" /> Follow
        </Button>
        <Button variant="ghost" size="sm" className="h-7 gap-1.5 text-xs" onClick={onClear}>
          <Eraser className="h-3 w-3" /> Clear
        </Button>
      </div>

      {error && (
        <p role="alert" className="border-b border-red-500/30 bg-red-500/10 px-4 py-2 text-xs text-red-300">
          {error}
        </p>
      )}

      <div
        ref={boxRef}
        role="log"
        aria-label="Pod logs"
        onScroll={(e) => {
          const el = e.currentTarget;
          setFollow(el.scrollHeight - el.scrollTop - el.clientHeight < 24);
        }}
        className="min-h-0 flex-1 overflow-y-auto bg-background/60 px-4 py-3 font-mono text-[12px] leading-5"
      >
        {shown.length === 0 ? (
          <p className="text-muted-foreground">{canStart ? (live ? "Waiting for output…" : "No log lines.") : "Select a deployment and pod to stream its logs."}</p>
        ) : (
          shown.map((l) => (
            <div key={l.id} className="flex gap-3 whitespace-pre-wrap break-all">
              {l.timestamp && (
                <span className="shrink-0 select-none text-muted-foreground/70">{new Date(l.timestamp).toLocaleTimeString()}</span>
              )}
              <span className={levelColor[l.level]}>{l.text}</span>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
