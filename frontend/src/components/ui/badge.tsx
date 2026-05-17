import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium transition-colors",
  {
    variants: {
      variant: {
        default: "bg-primary/10 text-primary border border-primary/20",
        running:
          "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20",
        pending: "bg-amber-500/10 text-amber-400 border border-amber-500/20",
        stopped: "bg-zinc-500/10 text-zinc-400 border border-zinc-500/20",
        failed: "bg-red-500/10 text-red-400 border border-red-500/20",
        deleting: "bg-orange-500/10 text-orange-400 border border-orange-500/20",
      },
    },
    defaultVariants: { variant: "default" },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <span className={cn(badgeVariants({ variant }), className)} {...props} />
  );
}

export { Badge, badgeVariants };
