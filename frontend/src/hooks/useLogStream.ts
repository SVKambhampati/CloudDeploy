"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "@clerk/nextjs";
import { API_BASE } from "@/lib/api";

const MAX_LINES = 5_000; // keeps the DOM bounded on chatty pods

export type LogStreamStatus = "idle" | "connecting" | "streaming" | "ended" | "error";

export interface LogLine {
  id: number;
  timestamp: string | null;
  text: string;
  level: "error" | "warn" | "debug" | "plain";
}

// With timestamps=true each line starts with an RFC3339 timestamp.
const TS_RE = /^(\d{4}-\d{2}-\d{2}T[\d:.]+Z)\s([\s\S]*)$/;

function parseLine(raw: string, id: number): LogLine {
  const m = TS_RE.exec(raw);
  const text = m ? m[2] : raw;
  const t = text.toLowerCase();
  const level = /\b(error|fatal|exception|panic)\b/.test(t) ? "error" : /\bwarn(ing)?\b/.test(t) ? "warn" : /\b(debug|trace)\b/.test(t) ? "debug" : "plain";
  return { id, timestamp: m ? m[1] : null, text, level };
}

/** Streams one pod's logs over SSE. fetch (not EventSource) so the Clerk token can go in a header. */
export function useLogStream(deploymentId: string | null, pod: string | null) {
  const { getToken } = useAuth();
  const [lines, setLines] = useState<LogLine[]>([]);
  const [status, setStatus] = useState<LogStreamStatus>("idle");
  const [error, setError] = useState<string | null>(null);
  const ctrlRef = useRef<AbortController | null>(null);
  const idRef = useRef(0);

  const stop = useCallback(() => {
    ctrlRef.current?.abort();
    ctrlRef.current = null;
    setStatus((s) => (s === "streaming" || s === "connecting" ? "ended" : s));
  }, []);

  const start = useCallback(async () => {
    if (!deploymentId || !pod) return;
    ctrlRef.current?.abort();
    const ctrl = new AbortController();
    ctrlRef.current = ctrl;
    setLines([]);
    setError(null);
    setStatus("connecting");
    idRef.current = 0;

    try {
      const token = await getToken();
      const res = await fetch(`${API_BASE}/api/deployments/${deploymentId}/logs?pod=${encodeURIComponent(pod)}&lines=200`, {
        signal: ctrl.signal,
        headers: { Accept: "text/event-stream", Authorization: `Bearer ${token}` },
      });
      if (!res.ok || !res.body) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? `Request failed (${res.status})`);
      }
      setStatus("streaming");

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split("\n\n");
        buffer = events.pop() ?? "";
        const fresh: LogLine[] = [];
        for (const ev of events) {
          const type = /^event: (.+)$/m.exec(ev)?.[1];
          const data = /^data: (.*)$/m.exec(ev)?.[1];
          if (!type || data == null) continue; // heartbeat
          if (type === "line") fresh.push(parseLine(JSON.parse(data), ++idRef.current));
          else if (type === "end") setStatus("ended");
          else if (type === "error") {
            setError(JSON.parse(data).message ?? "Stream failed");
            setStatus("error");
          }
        }
        if (fresh.length) setLines((prev) => [...prev, ...fresh].slice(-MAX_LINES));
      }
      setStatus((s) => (s === "streaming" ? "ended" : s));
    } catch (e) {
      if ((e as Error).name === "AbortError") return;
      setError((e as Error).message);
      setStatus("error");
    }
  }, [deploymentId, pod, getToken]);

  const clear = useCallback(() => setLines([]), []);

  // Restart whenever the selected pod changes; abort on unmount.
  useEffect(() => {
    start();
    return () => ctrlRef.current?.abort();
  }, [start]);

  return { lines, status, error, start, stop, clear };
}
