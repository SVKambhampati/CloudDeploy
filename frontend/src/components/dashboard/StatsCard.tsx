import { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

interface StatsCardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  icon: LucideIcon;
  trend?: { value: number; label: string };
  accentColor?: "white" | "green" | "amber" | "red" | "slate";
}

const accentMap = {
  white: { border: "border-l-white/20",     icon: "text-white/18" },
  green: { border: "border-l-[#30d158]",    icon: "text-[#30d158]/35" },
  amber: { border: "border-l-[#ff9f0a]",    icon: "text-[#ff9f0a]/35" },
  red:   { border: "border-l-[#ff453a]",    icon: "text-[#ff453a]/35" },
  slate: { border: "border-l-white/[0.12]", icon: "text-white/14" },
};

export function StatsCard({ title, value, subtitle, icon: Icon, trend, accentColor = "white" }: StatsCardProps) {
  const accent = accentMap[accentColor];

  return (
    <div className={cn(
      "group relative border-l-2 bg-[#0d0d0d] px-6 py-6 shadow-card transition-all duration-200 hover:bg-[#101010] hover:shadow-card-hover",
      accent.border
    )}>
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0 space-y-2">
          <p className="font-sans text-[11px] font-semibold uppercase tracking-[0.12em] text-white/32">
            {title}
          </p>
          <p className="font-mono text-[44px] font-light leading-none tabular-nums text-foreground">
            {value}
          </p>
          {(trend || subtitle) && (
            <div className="flex items-center gap-1.5 pt-0.5">
              {trend && (
                <span className={cn(
                  "font-mono text-[11px] font-medium",
                  trend.value > 0 ? "text-[#30d158]" : "text-[#ff453a]"
                )}>
                  {trend.value > 0 ? "+" : ""}{trend.value}%
                </span>
              )}
              <span className="font-sans text-[12px] text-white/32">
                {trend ? trend.label : subtitle}
              </span>
            </div>
          )}
        </div>
        <Icon className={cn("mt-1 h-5 w-5 shrink-0 transition-colors duration-150 group-hover:opacity-60", accent.icon)} strokeWidth={1.5} />
      </div>
    </div>
  );
}
