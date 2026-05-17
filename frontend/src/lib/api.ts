const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001";

export type DeploymentStatus =
  | "pending"
  | "running"
  | "stopped"
  | "failed"
  | "deleting";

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

async function request<T>(
  path: string,
  options?: RequestInit
): Promise<{ success: boolean; data: T }> {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: "Request failed" }));
    throw new Error(err.error || "Request failed");
  }

  return res.json();
}

export const api = {
  health: () => request<{ status: string; services: Record<string, string> }>("/api/health"),
  deployments: {
    list: () => request<Deployment[]>("/api/deployments"),
    get: (id: string) => request<Deployment>(`/api/deployments/${id}`),
    create: (body: { name: string; image: string; port: number }) =>
      request<Deployment>("/api/deployments", {
        method: "POST",
        body: JSON.stringify(body),
      }),
    delete: (id: string) =>
      request<void>(`/api/deployments/${id}`, { method: "DELETE" }),
  },
};
