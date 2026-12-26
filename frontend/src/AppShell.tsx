import { NavLink, Outlet } from "react-router-dom";
import { UserButton } from "@clerk/react";
import { Activity, Radio, Siren, UserCog, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { apiGet } from "@/lib/api";
import type { Me } from "@/lib/types";
import { useMe } from "@/lib/useMe";
import { cn } from "@/lib/utils";

const NAV = [
  { to: "/", label: "Dashboard", icon: Activity, testid: "nav-dashboard-link", end: true },
  { to: "/patients", label: "Patients", icon: Users, testid: "nav-patients-link", end: false },
  { to: "/alerts", label: "Alerts", icon: Siren, testid: "nav-alerts-link", end: false },
  { to: "/devices", label: "Devices", icon: Radio, testid: "nav-devices-link", end: false },
  { to: "/admin", label: "Admin", icon: UserCog, testid: "nav-admin-link", end: false, adminOnly: true },
];

export default function AppShell() {
  const { data: me } = useMe();

  return (
    <div className="min-h-svh bg-[#F8FAFC] text-slate-900">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white" data-testid="app-header">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-sky-600 text-white">
              <Activity className="h-5 w-5" aria-hidden />
            </span>
            <div className="leading-tight">
              <p className="font-heading text-base font-bold tracking-tight">SmartSense</p>
              <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                Connected Clinical Monitoring
              </p>
            </div>
          </div>

          <nav className="flex items-center gap-1" aria-label="Primary">
            {NAV.filter((n) => !("adminOnly" in n) || me?.role === "admin").map((n) => (
              <NavLink
                key={n.to}
                to={n.to}
                end={n.end}
                data-testid={n.testid}
                className={({ isActive }) =>
                  cn(
                    "flex items-center gap-1.5 rounded-md px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-sky-600",
                    isActive
                      ? "bg-sky-50 text-sky-700"
                      : "text-slate-600 hover:bg-slate-100 hover:text-slate-900",
                  )
                }
              >
                <n.icon className="h-4 w-4" aria-hidden />
                <span className="hidden sm:inline">{n.label}</span>
              </NavLink>
            ))}
          </nav>

          <div className="flex items-center gap-3">
            {me && (
              <div className="hidden items-center gap-2 md:flex">
                <Badge variant="outline" className="border-slate-200 bg-slate-50 capitalize text-slate-600" data-testid="header-role-badge">
                  {me.role}
                </Badge>
                <span className="text-sm font-medium text-slate-700" data-testid="header-user-name">
                  {me.name ?? me.email}
                </span>
              </div>
            )}
            <UserButton afterSignOutUrl="/" />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 p-4 sm:p-6 lg:p-8">
        <Outlet />
      </main>
    </div>
  );
}
