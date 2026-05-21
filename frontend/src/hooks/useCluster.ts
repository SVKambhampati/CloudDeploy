"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { useApi, type ClusterData } from "@/lib/api";

export type { ClusterData };

export function useCluster(refreshInterval = 30_000) {
  const api = useApi();
  const [data, setData]       = useState<ClusterData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError]     = useState<string | null>(null);
  const intervalRef           = useRef<ReturnType<typeof setInterval>>();

  const refresh = useCallback(async () => {
    try {
      setError(null);
      const { data: cluster } = await api.cluster.get();
      setData(cluster);
    } catch (e: any) {
      setError(e.message ?? "Failed to fetch cluster data");
    } finally {
      setLoading(false);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    refresh();
    intervalRef.current = setInterval(refresh, refreshInterval);
    return () => clearInterval(intervalRef.current);
  }, [refresh, refreshInterval]);

  return { data, loading, error, refresh };
}
