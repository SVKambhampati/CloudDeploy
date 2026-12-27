"use client";

import { useCallback, useEffect, useState } from "react";
import { Rocket, Timer, Undo2, ShieldCheck } from "lucide-react";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { StatsCard } from "@/components/dashboard/StatsCard";
import { DeploymentTable } from "@/components/dashboard/DeploymentTable";
import { ClusterHealth } from "@/components/dashboard/ClusterHealth";
import { EventsFeed } from "@/components/dashboard/EventsFeed";
import { NewDeploymentForm } from "@/components/dashboard/NewDeploymentForm";
import { useApi, seconds, type Cluster, type Deployment, type Stats } from "@/lib/api";

export default function DashboardPage() {
  const api = useApi();
  const [stats, setStats] = useState<Stats | null>(null);
  const [deployments, setDeployments] = useState<Deployment[] | null>(null);
  const [cluster, setCluster] = useState<Cluster | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const [s, d] = await Promise.all([api.stats(), api.deployments.list()]);
      setStats(s);
      setDeployments(d);
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
    api.cluster().then(setCluster, () => setCluster(null));
  }, [api]);

  const rollingOut = deployments?.some((d) => d.releases[0]?.status === "in_progress");

  useEffect(() => {
    refresh();
    const t = setInterval(refresh, rollingOut ? 1500 : 10000);
    return () => clearInterval(t);
  }, [refresh, rollingOut]);

  const running = stats?.deployments.running ?? 0;
  const total = Object.values(stats?.deployments ?? {}).reduce((a, b) => a + (b ?? 0), 0);

  return (
    <DashboardLayout title="Dashboard" description="Every number here comes from your cluster and your release history">
      <div className="space-y-6">
        {error && (
          <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
            {error}
          </p>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatsCard title="Running" value={stats ? `${running} / ${total}` : "—"} icon={Rocket} accentColor="green" subtitle="deployments serving traffic" />
          <StatsCard title="Median deploy" value={seconds(stats?.medianDeployMs)} icon={Timer} accentColor="blue" subtitle="API call → all replicas ready" />
          <StatsCard
            title="Auto-rollbacks"
            value={stats?.autoRollbacks ?? "—"}
            icon={Undo2}
            accentColor="amber"
            subtitle={stats?.medianRecoveryMs != null ? `median recovery ${seconds(stats.medianRecoveryMs)}` : "bad releases caught"}
          />
          <StatsCard
            title="Release success"
            value={stats?.successRate != null ? `${Math.round(stats.successRate * 100)}%` : "—"}
            icon={ShieldCheck}
            accentColor="purple"
            subtitle={`${stats?.releases ?? 0} releases recorded`}
          />
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="space-y-6 lg:col-span-2">
            <NewDeploymentForm onCreate={async (body) => { await api.deployments.create(body); await refresh(); }} />
            <DeploymentTable
              deployments={deployments}
              onRefresh={refresh}
              onRelease={async (id, image) => { await api.deployments.release(id, image); await refresh(); }}
              onDelete={async (id) => { await api.deployments.delete(id); await refresh(); }}
            />
          </div>
          <div className="space-y-6 lg:col-span-1">
            <ClusterHealth cluster={cluster} />
            <EventsFeed events={cluster?.events ?? []} />
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
