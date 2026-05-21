"use client";

import { useAuth } from "@clerk/nextjs";

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001";

export type DeploymentStatus = "pending" | "running" | "stopped" | "failed" | "deleting";

export interface Deployment {
  id: string;
  name: string;
  image: string;
  port: number;
  status: DeploymentStatus;
  namespace: string;
  replicas: number;
  userId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface NodeInfo {
  name: string;
  status: "ready" | "not-ready";
  role: "control-plane" | "worker";
  cpuCapacity: number;
  memoryCapacity: number;
  cpuUsed: number | null;
  memoryUsed: number | null;
  cpuPercent: number | null;
  memoryPercent: number | null;
}

export interface PodInfo {
  name: string;
  namespace: string;
  deploymentName: string;
  phase: string;
  ready: number;
  total: number;
  restarts: number;
  age: string;
}

export interface EventInfo {
  reason: string;
  message: string;
  type: "Warning" | "Normal";
  involvedObject: string;
  count: number;
  lastTimestamp: string;
  namespace: string;
}

export interface ClusterData {
  nodes: NodeInfo[];
  pods: PodInfo[];
  events: EventInfo[];
  totalNodes: number;
  readyNodes: number;
  totalPods: number;
  runningPods: number;
  available: boolean;
}

export interface CreateDeploymentInput {
  name: string;
  image: string;
  port: number;
  replicas: number;
  namespace: string;
}

export function useApi() {
  const { getToken } = useAuth();

  async function request<T>(path: string, options: RequestInit = {}): Promise<{ success: boolean; data: T }> {
    const token = await getToken();
    const res = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...options.headers,
      },
    });
    const json = await res.json().catch(() => ({ success: false, error: "Invalid response" }));
    if (!res.ok) throw new Error(json.error ?? `Request failed: ${res.status}`);
    return json;
  }

  return {
    deployments: {
      list:   ()                            => request<Deployment[]>("/api/deployments"),
      get:    (id: string)                  => request<Deployment>(`/api/deployments/${id}`),
      create: (body: CreateDeploymentInput) => request<Deployment>("/api/deployments", { method: "POST", body: JSON.stringify(body) }),
      delete: (id: string)                  => request<void>(`/api/deployments/${id}`, { method: "DELETE" }),
    },
    cluster: {
      get: () => request<ClusterData>("/api/cluster"),
    },
    pods: {
      list: () => request<PodInfo[]>("/api/pods"),
    },
  };
}
