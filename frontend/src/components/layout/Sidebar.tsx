"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { UserButton, useUser } from "@clerk/nextjs";
import { LayoutDashboard, Rocket, Server, ScrollText, Settings, Activity } from "lucide-react";
import { cn } from "@/lib/utils";

const navItems = [
  { label: "Dashboard",   href: "/dashboard",             icon: LayoutDashboard },
  { label: "Deployments", href: "/dashboard/deployments", icon: Rocket },
  { label: "Clusters",    href: "/dashboard/clusters",    icon: Server },
  { label: "Monitoring",  href: "/dashboard/monitoring",  icon: Activity },
  { label: "Logs",        href: "/dashboard/logs",        icon: ScrollText },
  { label: "Settings",    href: "/dashboard/settings",    icon: Settings },
];

export function Sidebar() {
  const pathname = usePathname();
  const { user } = useUser();

  return (
    <aside className="flex h-screen w-[232px] shrink-0 flex-col border-r border-white/[0.06] bg-[#080808]">
      {/* Wordmark */}
      <div className="flex h-[60px] items-center border-b border-white/[0.06] px-6">
        <span className="font-sans text-[15px] font-semibold tracking-tight text-foreground">
          Cloud<span className="text-white/35">Deploy</span>
        </span>
      </div>

      {/* Nav */}
      <nav className="flex-1 overflow-y-auto px-3 py-5">
        <p className="mb-2 px-3 font-sans text-[10px] font-semibold uppercase tracking-[0.14em] text-white/20">
          Platform
        </p>
        <div className="space-y-0.5">
          {navItems.map(({ label, href, icon: Icon }) => {
            const isActive =
              href === "/dashboard"
                ? pathname === "/dashboard"
                : pathname === href || pathname.startsWith(href + "/");
            return (
              <Link
                key={href}
                href={href}
                className={cn(
                  "flex items-center gap-3 rounded-md px-3 py-2.5 font-sans text-[13px] font-medium transition-all duration-150",
                  isActive
                    ? "bg-white/[0.07] text-foreground"
                    : "text-white/40 hover:bg-white/[0.04] hover:text-white/75"
                )}
              >
                <Icon
                  className={cn("h-4 w-4 shrink-0", isActive ? "text-foreground" : "text-white/30")}
                  strokeWidth={1.5}
                />
                {label}
              </Link>
            );
          })}
        </div>
      </nav>

      {/* System status */}
      <div className="border-t border-white/[0.06] px-5 py-3">
        <div className="flex items-center justify-between">
          <span className="font-sans text-[10px] font-semibold uppercase tracking-[0.12em] text-white/22">
            System
          </span>
          <span className="flex items-center gap-1.5 font-mono text-[11px] text-[#30d158]">
            <span className="status-dot-running" />
            Nominal
          </span>
        </div>
      </div>

      {/* User */}
      <div className="border-t border-white/[0.06] px-4 py-4">
        <div className="flex items-center gap-3">
          <UserButton
            appearance={{ elements: { avatarBox: "h-7 w-7" } }}
          />
          <div className="min-w-0">
            <p className="truncate font-sans text-[13px] font-medium text-foreground">
              {user?.firstName ?? user?.primaryEmailAddress?.emailAddress?.split("@")[0] ?? "—"}
            </p>
            <p className="font-mono text-[10px] text-white/28">Free tier</p>
          </div>
        </div>
      </div>
    </aside>
  );
}
