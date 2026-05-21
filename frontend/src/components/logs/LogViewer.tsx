"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import {
  Play, Square, Trash2, ArrowDownToLine, WrapText, Hash,
  AlertCircle, Loader2, Terminal,
} from "lucide-react";
import { type LogLine, type LogStreamStatus } from "@/hooks/useLogStream";

// ── Color maps ───────────────────────────────────────────────────────────────

const LEVEL_TEXT: Record<LogLine["level"], string> = {
  error: "text-[#ff453a]",
  warn:  "text-[#ff9f0a]",
  info:  "text-white/80",
  debug: "text-white/35",
  plain: "text-white/65",
};

const LEVEL_LABEL: Record<LogLine["level"], string | null> = {
  error: "text-[#ff453a]/70",
  warn:  "text-[#ff9f0a]/70",
  info:  null,
  debug: null,
  plain: null,
};

function formatTimestamp(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toISOString().replace("T", " ").replace("Z", "").slice(0, 23);
  } catch {
    return iso;
  }
}

// ── Status badge ─────────────────────────────────────────────────────────────

function StatusBadge({ status }: { status: LogStreamStatus }) {
  if (status === "idle")       return null;
  if (status === "connecting") return (
    <span className="flex items-center gap-1 text-[10px] font-mono text-[#ff9f0a]">
      <Loader2 className="w-2.5 h-2.5 animate-spin" /> CONNECTING
    </span>
  );
  if (status === "streaming")  return (
    <span className="flex items-center gap-1 text-[10px] font-mono text-[#30d158]">
      <span className="w-1.5 h-1.5 rounded-full bg-[#30d158] animate-pulse" /> LIVE
    </span>
  );
  if (status === "ended")      return (
    <span className="text-[10px] font-mono text-white/30">ENDED</span>
  );
  if (status === "error")      return (
    <span className="text-[10px] font-mono text-[#ff453a]">ERROR</span>
  );
  return null;
}

// ── Props ─────────────────────────────────────────────────────────────────────

interface LogViewerProps {
  lines: LogLine[];
  status: LogStreamStatus;
  error: string | null;
  podName: string | null;
  namespace: string | null;
  onStart: () => void;
  onStop: () => void;
  onClear: () => void;
}

// ── Component ─────────────────────────────────────────────────────────────────

export default function LogViewer({
  lines,
  status,
  error,
  podName,
  namespace,
  onStart,
  onStop,
  onClear,
}: LogViewerProps) {
  const bottomRef      = useRef<HTMLDivElement>(null);
  const containerRef   = useRef<HTMLDivElement>(null);
  const [autoScroll, setAutoScroll]   = useState(true);
  const [showLineNums, setShowLineNums] = useState(true);
  const [wrap, setWrap]               = useState(false);
  const [filter, setFilter]           = useState("");

  // Auto-scroll logic
  useEffect(() => {
    if (autoScroll && bottomRef.current) {
      bottomRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [lines, autoScroll]);

  const handleScroll = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
    setAutoScroll(atBottom);
  }, []);

  const scrollToBottom = useCallback(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
    setAutoScroll(true);
  }, []);

  const isStreaming = status === "streaming" || status === "connecting";

  // Filter lines
  const visibleLines = filter
    ? lines.filter((l) => l.text.toLowerCase().includes(filter.toLowerCase()))
    : lines;

  // ── Empty / no-pod state ────────────────────────────────────────────────────

  if (!podName) {
    return (
      <div className="flex flex-col items-center justify-center h-full gap-3 text-white/20">
        <Terminal className="w-8 h-8" />
        <span className="text-[13px]">Select a pod to view logs</span>
      </div>
    );
  }

  // ── Main viewer ─────────────────────────────────────────────────────────────

  return (
    <div className="flex flex-col h-full bg-[#080808]">
      {/* Toolbar */}
      <div className="flex items-center gap-2 px-4 py-2.5 border-b border-white/[0.06] bg-[#0a0a0a] shrink-0">
        {/* Pod label */}
        <div className="flex items-center gap-1.5 mr-2">
          <Terminal className="w-3.5 h-3.5 text-white/30" />
          <span className="text-[12px] font-mono text-white/50">
            {namespace}/{podName}
          </span>
        </div>

        <StatusBadge status={status} />

        <div className="flex-1" />

        {/* Filter */}
        <input
          type="text"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          placeholder="Filter logs…"
          className="h-6 px-2.5 bg-white/[0.04] border border-white/[0.08] rounded text-[11px] font-mono text-white/70 placeholder-white/20 focus:outline-none focus:border-white/20 w-40"
        />

        {/* Toggle buttons */}
        <ToolbarButton
          active={showLineNums}
          onClick={() => setShowLineNums((v) => !v)}
          title="Line numbers"
        >
          <Hash className="w-3 h-3" />
        </ToolbarButton>

        <ToolbarButton
          active={wrap}
          onClick={() => setWrap((v) => !v)}
          title="Wrap lines"
        >
          <WrapText className="w-3 h-3" />
        </ToolbarButton>

        <ToolbarButton
          active={autoScroll}
          onClick={scrollToBottom}
          title="Scroll to bottom"
        >
          <ArrowDownToLine className="w-3 h-3" />
        </ToolbarButton>

        <div className="w-px h-4 bg-white/[0.08] mx-0.5" />

        {/* Clear */}
        <ToolbarButton onClick={onClear} title="Clear">
          <Trash2 className="w-3 h-3" />
        </ToolbarButton>

        {/* Start / Stop */}
        {isStreaming ? (
          <button
            onClick={onStop}
            title="Stop"
            className="flex items-center gap-1.5 h-6 px-2.5 bg-[#ff453a]/10 hover:bg-[#ff453a]/20 border border-[#ff453a]/20 text-[#ff453a] rounded text-[11px] font-medium transition-colors"
          >
            <Square className="w-2.5 h-2.5 fill-current" />
            Stop
          </button>
        ) : (
          <button
            onClick={onStart}
            title="Stream logs"
            className="flex items-center gap-1.5 h-6 px-2.5 bg-[#30d158]/10 hover:bg-[#30d158]/20 border border-[#30d158]/20 text-[#30d158] rounded text-[11px] font-medium transition-colors"
          >
            <Play className="w-2.5 h-2.5 fill-current" />
            Stream
          </button>
        )}
      </div>

      {/* Error bar */}
      {error && status === "error" && (
        <div className="flex items-center gap-2 px-4 py-2 bg-[#ff453a]/[0.06] border-b border-[#ff453a]/20 shrink-0">
          <AlertCircle className="w-3.5 h-3.5 text-[#ff453a] shrink-0" />
          <span className="text-[12px] font-mono text-[#ff453a]/80">{error}</span>
        </div>
      )}

      {/* Log lines */}
      <div
        ref={containerRef}
        onScroll={handleScroll}
        className="flex-1 overflow-y-auto overflow-x-auto py-2"
      >
        {lines.length === 0 && status === "idle" && (
          <div className="flex flex-col items-center justify-center h-full gap-2 text-white/20 py-16">
            <span className="text-[12px] font-mono">Press Stream to start tailing logs</span>
          </div>
        )}

        {lines.length === 0 && isStreaming && (
          <div className="flex items-center gap-2 px-4 py-4 text-white/30">
            <Loader2 className="w-3 h-3 animate-spin" />
            <span className="text-[12px] font-mono">Waiting for log output…</span>
          </div>
        )}

        {visibleLines.length === 0 && lines.length > 0 && filter && (
          <div className="px-4 py-4 text-[12px] font-mono text-white/25">
            No lines match "{filter}"
          </div>
        )}

        <table className="w-full border-collapse">
          <tbody>
            {visibleLines.map((line) => (
              <tr
                key={line.id}
                className={`group hover:bg-white/[0.025] ${
                  line.level === "error" ? "bg-[#ff453a]/[0.03]" :
                  line.level === "warn"  ? "bg-[#ff9f0a]/[0.02]" : ""
                }`}
              >
                {/* Line number */}
                {showLineNums && (
                  <td className="pl-4 pr-3 py-[1px] text-[11px] font-mono text-white/15 select-none text-right align-top w-10 shrink-0">
                    {line.id}
                  </td>
                )}

                {/* Timestamp */}
                {line.timestamp && (
                  <td className="pr-3 py-[1px] text-[11px] font-mono text-white/25 whitespace-nowrap align-top shrink-0">
                    {formatTimestamp(line.timestamp)}
                  </td>
                )}

                {/* Level badge */}
                {(line.level === "error" || line.level === "warn") && (
                  <td className="pr-2 py-[1px] align-top shrink-0">
                    <span className={`text-[10px] font-mono uppercase ${LEVEL_LABEL[line.level] ?? ""}`}>
                      {line.level}
                    </span>
                  </td>
                )}

                {/* Message */}
                <td
                  className={`
                    pr-4 py-[1px] text-[12px] font-mono leading-[1.6] align-top
                    ${LEVEL_TEXT[line.level]}
                    ${wrap ? "whitespace-pre-wrap break-all" : "whitespace-pre"}
                    ${!showLineNums ? "pl-4" : ""}
                  `}
                  colSpan={
                    (line.level !== "error" && line.level !== "warn" ? 1 : 0) +
                    (!line.timestamp ? 1 : 0)
                  }
                >
                  {line.text}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <div ref={bottomRef} />
      </div>

      {/* Footer */}
      <div className="flex items-center justify-between px-4 py-1.5 border-t border-white/[0.04] shrink-0">
        <span className="text-[10px] font-mono text-white/20">
          {filter ? `${visibleLines.length} / ${lines.length}` : lines.length} lines
        </span>
        {!autoScroll && lines.length > 0 && (
          <button
            onClick={scrollToBottom}
            className="text-[10px] font-mono text-[#30d158]/60 hover:text-[#30d158] transition-colors"
          >
            ↓ scroll to bottom
          </button>
        )}
      </div>
    </div>
  );
}

// ── Small reusable toolbar button ─────────────────────────────────────────────

function ToolbarButton({
  children,
  active,
  onClick,
  title,
}: {
  children: React.ReactNode;
  active?: boolean;
  onClick: () => void;
  title?: string;
}) {
  return (
    <button
      onClick={onClick}
      title={title}
      className={`
        flex items-center justify-center w-6 h-6 rounded transition-colors
        ${active
          ? "bg-white/[0.08] text-white/70"
          : "text-white/30 hover:bg-white/[0.05] hover:text-white/50"
        }
      `}
    >
      {children}
    </button>
  );
}
