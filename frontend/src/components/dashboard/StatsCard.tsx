import { LucideIcon, TrendingUp, TrendingDown, Minus } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

interface StatsCardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  icon: LucideIcon;
  trend?: { value: number; label: string };
  accentColor?: "blue" | "green" | "amber" | "red" | "purple";
}

const colorMap = {
  blue: {
    bg: "bg-blue-500/10",
    ring: "ring-blue-500/20",
    icon: "text-blue-400",
    badge: "text-blue-400",
  },
  green: {
    bg: "bg-emerald-500/10",
    ring: "ring-emerald-500/20",
    icon: "text-emerald-400",
    badge: "text-emerald-400",
  },
  amber: {
    bg: "bg-amber-500/10",
    ring: "ring-amber-500/20",
    icon: "text-amber-400",
    badge: "text-amber-400",
  },
  red: {
    bg: "bg-red-500/10",
    ring: "ring-red-500/20",
    icon: "text-red-400",
    badge: "text-red-400",
  },
  purple: {
    bg: "bg-purple-500/10",
    ring: "ring-purple-500/20",
    icon: "text-purple-400",
    badge: "text-purple-400",
  },
};

export function StatsCard({
  title,
  value,
  subtitle,
  icon: Icon,
  trend,
  accentColor = "blue",
}: StatsCardProps) {
  const colors = colorMap[accentColor];

  const TrendIcon =
    !trend ? null : trend.value > 0
      ? TrendingUp
      : trend.value < 0
        ? TrendingDown
        : Minus;

  return (
    <Card className="animate-fade-in transition-all duration-200 hover:border-border/80 hover:shadow-md">
      <CardContent className="p-5">
        <div className="flex items-start justify-between">
          <div className="space-y-3">
            <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              {title}
            </p>
            <p className="text-3xl font-bold tracking-tight text-foreground">
              {value}
            </p>
            {(subtitle || trend) && (
              <div className="flex items-center gap-1.5">
                {trend && TrendIcon && (
                  <span
                    className={cn(
                      "flex items-center gap-0.5 text-xs font-medium",
                      trend.value > 0
                        ? "text-emerald-400"
                        : trend.value < 0
                          ? "text-red-400"
                          : "text-muted-foreground"
                    )}
                  >
                    <TrendIcon className="h-3 w-3" />
                    {Math.abs(trend.value)}%
                  </span>
                )}
                {subtitle && (
                  <span className="text-xs text-muted-foreground">
                    {trend ? trend.label : subtitle}
                  </span>
                )}
              </div>
            )}
          </div>

          <div
            className={cn(
              "flex h-10 w-10 items-center justify-center rounded-lg ring-1",
              colors.bg,
              colors.ring
            )}
          >
            <Icon className={cn("h-5 w-5", colors.icon)} />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
