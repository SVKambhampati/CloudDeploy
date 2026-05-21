"use client";

import { Bell, Search, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";

interface HeaderProps {
  title: string;
  description?: string;
  onNewDeployment?: () => void;
}

export function Header({ title, description, onNewDeployment }: HeaderProps) {
  return (
    <header className="flex h-[60px] shrink-0 items-center justify-between border-b border-white/[0.06] bg-[#080808]/90 px-8 backdrop-blur-sm">
      {/* Left */}
      <div className="flex items-center gap-3">
        <h1 className="font-sans text-[15px] font-semibold tracking-tight text-foreground">{title}</h1>
        {description && (
          <span className="hidden font-sans text-[13px] text-white/28 sm:block">{description}</span>
        )}
      </div>

      {/* Right */}
      <div className="flex items-center gap-2">
        <button className="flex h-8 items-center gap-2 rounded-md border border-white/[0.08] bg-white/[0.02] px-3 font-sans text-[12px] text-white/38 transition-all duration-150 hover:border-white/[0.14] hover:bg-white/[0.04] hover:text-white/65">
          <Search className="h-3.5 w-3.5" strokeWidth={1.5} />
          <span className="hidden sm:inline">Search</span>
          <kbd className="hidden rounded border border-white/[0.08] bg-white/[0.04] px-1.5 py-0.5 font-mono text-[10px] text-white/28 sm:inline">
            ⌘K
          </kbd>
        </button>

        <button className="relative flex h-8 w-8 items-center justify-center rounded-md border border-transparent text-white/38 transition-all duration-150 hover:border-white/[0.08] hover:bg-white/[0.04] hover:text-white/65">
          <Bell className="h-4 w-4" strokeWidth={1.5} />
          <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-[#30d158]" />
        </button>

        <Button size="sm" onClick={onNewDeployment}>
          <Plus className="h-3.5 w-3.5" />
          New Deployment
        </Button>
      </div>
    </header>
  );
}
