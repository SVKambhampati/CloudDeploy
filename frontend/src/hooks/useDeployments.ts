"use client";

import { useState, useEffect, useCallback } from "react";
import { useApi, type Deployment, type CreateDeploymentInput } from "@/lib/api";

export type { Deployment, CreateDeploymentInput };

export function useDeployments() {
  const api = useApi();
  const [deployments, setDeployments] = useState<Deployment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      setError(null);
      const { data } = await api.deployments.list();
      setDeployments(data);
    } catch (e: any) {
      setError(e.message ?? "Failed to load deployments");
    } finally {
      setLoading(false);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  const create = async (input: CreateDeploymentInput) => {
    await api.deployments.create(input);
    await refresh();
  };

  const remove = async (id: string) => {
    // Optimistic update
    setDeployments((prev) =>
      prev.map((d) => (d.id === id ? { ...d, status: "deleting" as const } : d))
    );
    try {
      await api.deployments.delete(id);
    } finally {
      await refresh();
    }
  };

  return { deployments, loading, error, refresh, create, remove };
}
