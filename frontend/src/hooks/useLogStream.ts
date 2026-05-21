"use client";

import { useState, useRef, useCallback, useEffect } from "react";
import { useAuth } from "@clerk/nextjs";

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001";

/** Maximum log lines kept in state — prevents unbounded DOM growth */
const MAX_LINES = 5_000;

export type LogStreamStatus = "idle" | "connecting" | "streaming" | "ended" | "error";

export interface LogLine {
  id: number;
  raw: string;
  timestamp: string | null;
  text: string;
  level: "error" | "warn" | "info" | "debug" | "plain";
}

function parseLevel(text: string): LogLine["level"] {
  const t = text.toLowerCase();
  if (/\berror\b|\bfatal\b|\bexception\b/.test(t)) return "error";
  if (/\bwarn(ing)?\b/.test(t)) return "warn";
  if (/\bdebug\b|\btrace\b/.test(t)) return "debug";
  if (/\binfo\b/.test(t)) return "info";
  return "plain";
}

// Kubernetes log lines with --timestamps look like:
// 2024-01-15T12:34:56.789012345Z <rest of message>
const K8S_TIMESTAMP_RE = /^(\d{4}-\d{2}-\d{2}T[\d:.]+Z)\s+([\s\S]*)$/;

function parseLine(raw: string, id: number): LogLine {
  const m = K8S_TIMESTAMP_RE.exec(raw);
  if (m) {
    return { id, raw, timestamp: m[1], text: m[2], level: parseLevel(m[2]) };
  }
  return { id, raw, timestamp: null, text: raw, level: parseLevel(raw) };
}

interface UseLogStreamOptions {
  namespace: string;
  pod: string;
  container?: string;
  tailLines?: number;
}

export function useLogStream({ namespace, pod, container = "", tailLines = 200 }: UseLogStreamOptions) {
  const { getToken } = useAuth();
  const [lines, setLines]   = useState<LogLine[]>([]);
  const [status, setStatus] = useState<LogStreamStatus>("idle");
  const [error, setError]   = useState<string | null>(null);
  const abortRef            = useRef<AbortController | null>(null);
  const counterRef          = useRef(0);

  const stop = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setStatus((s) => (s === "streaming" || s === "connecting" ? "ended" : s));
  }, []);

  const start = useCallback(async () => {
    // Cancel any existing stream
    abortRef.current?.abort();

    setLines([]);
    setError(null);
    setStatus("connecting");
    counterRef.current = 0;

    const ctrl = new AbortController();
    abortRef.current = ctrl;

    try {
      const token  = await getToken();
      const params = new URLSearchParams({
        ...(container ? { container } : {}),
        lines: String(tailLines),
      });

      const res = await fetch(
        `${API_BASE}/api/logs/${encodeURIComponent(namespace)}/${encodeURIComponent(pod)}?${params}`,
        {
          signal: ctrl.signal,
          headers: {
            Accept: "text/event-stream",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
        },
      );

      if (!res.ok) {
        const json = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
        throw new Error(json.error ?? `HTTP ${res.status}`);
      }

      setStatus("streaming");

      const reader  = res.body!.getReader();
      const decoder = new TextDecoder();
      let   buffer  = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const parts = buffer.split("\n");
        buffer = parts.pop() ?? "";

        const newLines: LogLine[] = [];

        for (const part of parts) {
          if (part.startsWith("data: ")) {
            try {
              const raw = JSON.parse(part.slice(6)) as string;
              newLines.push(parseLine(raw, ++counterRef.current));
            } catch {
              // malformed line — skip
            }
          } else if (part.startsWith("event: end")) {
            setStatus("ended");
            ctrl.abort();
          } else if (part.startsWith("event: error")) {
            // next line will be data: {...}
          }
        }

        if (newLines.length > 0) {
          setLines((prev) => {
            const combined = [...prev, ...newLines];
            return combined.length > MAX_LINES ? combined.slice(-MAX_LINES) : combined;
          });
        }
      }

      // Stream closed cleanly
      setStatus((s) => (s === "streaming" ? "ended" : s));
    } catch (err: any) {
      if (err.name === "AbortError") return; // intentional cancel
      setError(err.message ?? "Stream failed");
      setStatus("error");
    }
  }, [namespace, pod, container, tailLines, getToken]);

  const clear = useCallback(() => {
    setLines([]);
    counterRef.current = 0;
  }, []);

  // Cleanup on unmount
  useEffect(() => () => { abortRef.current?.abort(); }, []);

  return { lines, status, error, start, stop, clear };
}
