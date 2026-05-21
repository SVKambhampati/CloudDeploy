"use client";

import { useState, useCallback, useEffect } from "react";
import { useApi, type PodInfo } from "@/lib/api";

export function usePods(refreshInterval = 0) {
  const api = useApi();
  const [pods, setPods]       = useState<PodInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError]     = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      setError(null);
      const { data } = await api.pods.list();
      setPods(data);
    } catch (err: any) {
      setError(err.message ?? "Failed to load pods");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
    if (!refreshInterval) return;
    const id = setInterval(refresh, refreshInterval);
    return () => clearInterval(id);
  }, [refresh, refreshInterval]);

  return { pods, loading, error, refresh };
}
