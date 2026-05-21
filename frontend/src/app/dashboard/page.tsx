"use client";

import { useState } from "react";
import { Rocket, CheckCircle2, XCircle, PauseCircle } from "lucide-react";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { StatsCard } from "@/components/dashboard/StatsCard";
import { DeploymentTable } from "@/components/dashboard/DeploymentTable";
import { ClusterHealth } from "@/components/dashboard/ClusterHealth";
import { EventsFeed } from "@/components/dashboard/EventsFeed";
import { NewDeploymentModal } from "@/components/dashboard/NewDeploymentModal";
import { useDeployments } from "@/hooks/useDeployments";
import { useCluster } from "@/hooks/useCluster";

export default function DashboardPage() {
  const { deployments, loading: depLoading, error: depError, refresh: refreshDeps, create, remove } = useDeployments();
  const { data: cluster, loading: clusterLoading, error: clusterError, refresh: refreshCluster } = useCluster(30_000);
  const [modalOpen, setModalOpen] = useState(false);

  const running = deployments.filter((d) => d.status === "running").length;
  const stopped = deployments.filter((d) => d.status === "stopped").length;
  const failed  = deployments.filter((d) => d.status === "failed").length;

  const warningEvents = cluster?.events.filter((e) => e.type === "Warning") ?? [];

  return (
    <>
      <DashboardLayout title="Dashboard" description="Infrastructure overview" onNewDeployment={() => setModalOpen(true)}>
        <div className="space-y-6 animate-fade-in-up">
          {/* Stats */}
          <div className="grid grid-cols-2 gap-px bg-white/[0.04] lg:grid-cols-4">
            <StatsCard title="Total Deployments" value={deployments.length} icon={Rocket}       accentColor="white" />
            <StatsCard title="Running"            value={running}           icon={CheckCircle2} accentColor="green" />
            <StatsCard title="Stopped"            value={stopped}           icon={PauseCircle}  accentColor="amber" />
            <StatsCard title="Failed"             value={failed}            icon={XCircle}      accentColor="red"   />
          </div>

          {/* Main content */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <div className="lg:col-span-2">
              <DeploymentTable
                deployments={deployments}
                loading={depLoading}
                error={depError}
                onRefresh={refreshDeps}
                onDelete={remove}
              />
            </div>
            <div className="lg:col-span-1">
              <ClusterHealth
                data={cluster}
                loading={clusterLoading}
                error={clusterError}
                onRefresh={refreshCluster}
              />
            </div>
          </div>

          {/* Warning events — only rendered when there are warnings */}
          {warningEvents.length > 0 && <EventsFeed events={warningEvents} />}

          {/* System metrics strip */}
          <div className="grid grid-cols-2 gap-px bg-white/[0.04] lg:grid-cols-4">
            {[
              {
                label:  "Cluster Nodes",
                value:  cluster ? `${cluster.readyNodes} / ${cluster.totalNodes}` : "— / —",
                status: cluster?.readyNodes === cluster?.totalNodes ? "Ready" : "Degraded",
              },
              {
                label:  "Namespaces",
                value:  "4",
                status: "Active",
              },
              {
                label:  "Total Pods",
                value:  cluster ? String(cluster.totalPods) : "—",
                status: cluster ? `${cluster.runningPods} running` : "—",
              },
              {
                label:  "Deployments",
                value:  String(deployments.length),
                status: failed > 0 ? `${failed} failed` : "Nominal",
              },
            ].map(({ label, value, status }) => (
              <div
                key={label}
                className="flex items-center justify-between bg-[#0d0d0d] px-6 py-5 transition-colors duration-150 hover:bg-[#101010]"
              >
                <div>
                  <p className="font-sans text-[10px] font-semibold uppercase tracking-[0.12em] text-white/28">
                    {label}
                  </p>
                  <p className="mt-1.5 font-mono text-[20px] font-light text-foreground">{value}</p>
                </div>
                <span className={`font-mono text-[11px] ${failed > 0 && label === "Deployments" ? "text-[#ff453a]" : "text-[#30d158]"}`}>
                  {status}
                </span>
              </div>
            ))}
          </div>
        </div>
      </DashboardLayout>

      <NewDeploymentModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        onCreate={create}
      />
    </>
  );
}
