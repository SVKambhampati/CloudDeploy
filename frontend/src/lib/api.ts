"use client";

import { useAuth } from "@clerk/nextjs";
import { useMemo } from "react";

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001";

export type DeploymentStatus = "pending" | "running" | "stopped" | "failed" | "deleting";
export type ReleaseStatus = "in_progress" | "succeeded" | "rolled_back" | "failed";

export interface Release {
  id: string;
  image: string;
  status: ReleaseStatus;
  reason: string | null;
  durationMs: number | null;
  rollbackMs: number | null;
  createdAt: string;
  finishedAt: string | null;
}

export interface Deployment {
  id: string;
  name: string;
  image: string;
  port: number;
  status: DeploymentStatus;
  namespace: string;
  replicas: number;
  createdAt: string;
  releases: Release[]; // latest first
}

export interface Stats {
  deployments: Partial<Record<DeploymentStatus, number>>;
  releases: number;
  successRate: number | null;
  medianDeployMs: number | null;
  autoRollbacks: number;
  medianRecoveryMs: number | null;
}

export interface ClusterEvent {
  reason: string;
  message: string;
  object: string;
  count: number;
  lastSeen: string;
}

export interface Cluster {
  nodes: { name: string; ready: boolean; roles: string[]; version?: string; cpuPct: number | null; memPct: number | null }[];
  pods: { total: number; running: number; namespaces: number };
  events: ClusterEvent[]; // recent Warning events for your deployments
}

export interface Pod {
  name: string;
  phase: string;
  ready: boolean;
  restarts: number;
  image?: string;
  createdAt?: string;
}

/** API client that attaches the signed-in user's Clerk session token. */
export function useApi() {
  const { getToken } = useAuth();
  return useMemo(() => {
    async function request<T>(path: string, options?: RequestInit): Promise<T> {
      const token = await getToken();
      const res = await fetch(`${API_BASE}${path}`, {
        ...options,
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      });
      const body = await res.json().catch(() => ({ error: `Request failed (${res.status})` }));
      if (!res.ok) throw new Error(body.error || "Request failed");
      return body.data as T;
    }
    return {
      stats: () => request<Stats>("/api/stats"),
      cluster: () => request<Cluster>("/api/cluster"),
      deployments: {
        list: () => request<Deployment[]>("/api/deployments"),
        create: (body: { name: string; image: string; port: number; replicas: number }) =>
          request<Deployment>("/api/deployments", { method: "POST", body: JSON.stringify(body) }),
        release: (id: string, image: string) =>
          request<Release>(`/api/deployments/${id}/releases`, { method: "POST", body: JSON.stringify({ image }) }),
        delete: (id: string) => request<void>(`/api/deployments/${id}`, { method: "DELETE" }),
        pods: (id: string) => request<Pod[]>(`/api/deployments/${id}/pods`),
      },
    };
  }, [getToken]);
}

export { API_BASE };

export const seconds = (ms: number | null | undefined) => (ms == null ? "—" : `${(ms / 1000).toFixed(1)}s`);
