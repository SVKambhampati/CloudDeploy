import {
  Rocket,
  CheckCircle2,
  XCircle,
  PauseCircle,
  Server,
} from "lucide-react";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { StatsCard } from "@/components/dashboard/StatsCard";
import { DeploymentTable } from "@/components/dashboard/DeploymentTable";
import { ClusterHealth } from "@/components/dashboard/ClusterHealth";

export default function DashboardPage() {
  return (
    <DashboardLayout
      title="Dashboard"
      description="Overview of your deployments and cluster health"
    >
      <div className="space-y-6">
        {/* Stats row */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatsCard
            title="Total Deployments"
            value={24}
            icon={Rocket}
            accentColor="blue"
            trend={{ value: 12, label: "vs last month" }}
          />
          <StatsCard
            title="Running"
            value={18}
            icon={CheckCircle2}
            accentColor="green"
            trend={{ value: 5, label: "vs last week" }}
          />
          <StatsCard
            title="Stopped"
            value={4}
            icon={PauseCircle}
            accentColor="amber"
            subtitle="2 scheduled"
          />
          <StatsCard
            title="Failed"
            value={2}
            icon={XCircle}
            accentColor="red"
            trend={{ value: -33, label: "vs last week" }}
          />
        </div>

        {/* Activity + Cluster grid */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          {/* Deployment table spans 2 cols */}
          <div className="lg:col-span-2">
            <DeploymentTable />
          </div>

          {/* Cluster health in the right column */}
          <div className="lg:col-span-1">
            <ClusterHealth />
          </div>
        </div>

        {/* Quick stats footer */}
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {[
            { label: "Cluster Nodes", value: "3 / 3 ready", color: "text-emerald-400" },
            { label: "Namespaces", value: "4 active", color: "text-blue-400" },
            { label: "Total Pods", value: "31 running", color: "text-purple-400" },
            { label: "Avg Uptime", value: "99.7%", color: "text-emerald-400" },
          ].map(({ label, value, color }) => (
            <div
              key={label}
              className="rounded-xl border border-border bg-card p-4 transition-colors hover:border-border/80"
            >
              <p className="text-xs text-muted-foreground">{label}</p>
              <p className={`mt-1 font-mono text-sm font-semibold ${color}`}>
                {value}
              </p>
            </div>
          ))}
        </div>
      </div>
    </DashboardLayout>
  );
}
