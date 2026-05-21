import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1.5 rounded-sm border font-mono text-[11px] font-medium px-2 py-0.5 transition-colors",
  {
    variants: {
      variant: {
        default:  "bg-white/[0.04] text-foreground border-white/[0.08]",
        running:  "bg-[#30d158]/[0.08] text-[#30d158] border-[#30d158]/20",
        pending:  "bg-[#ff9f0a]/[0.08] text-[#ff9f0a] border-[#ff9f0a]/20",
        stopped:  "bg-transparent text-white/35 border-white/[0.07]",
        failed:   "bg-[#ff453a]/[0.08] text-[#ff453a] border-[#ff453a]/20",
        deleting: "bg-[#ff6961]/[0.08] text-[#ff6961] border-[#ff6961]/20",
      },
    },
    defaultVariants: { variant: "default" },
  }
);

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement>, VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge, badgeVariants };
