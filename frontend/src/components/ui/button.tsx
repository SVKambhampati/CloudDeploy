import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap font-sans text-[13px] font-medium transition-all duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-30 rounded-md",
  {
    variants: {
      variant: {
        default:
          "bg-white text-[#080808] hover:bg-white/90 shadow-sm",
        destructive:
          "bg-transparent text-[#ff453a] border border-[#ff453a]/30 hover:bg-[#ff453a]/10",
        outline:
          "border border-white/[0.1] bg-transparent text-foreground hover:bg-white/[0.04] hover:border-white/[0.18]",
        secondary:
          "bg-white/[0.06] text-foreground border border-white/[0.08] hover:bg-white/[0.1]",
        ghost:
          "bg-transparent text-white/50 hover:bg-white/[0.05] hover:text-foreground",
        link:
          "text-foreground underline-offset-4 hover:underline",
      },
      size: {
        default: "h-9 px-4 py-2",
        sm:      "h-8 px-3 py-1.5 text-[12px]",
        lg:      "h-10 px-6 text-[14px]",
        icon:    "h-8 w-8",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp className={cn(buttonVariants({ variant, size, className }))} ref={ref} {...props} />
    );
  }
);
Button.displayName = "Button";

export { Button, buttonVariants };
