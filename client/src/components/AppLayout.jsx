import { useState } from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import {
  CalendarClock,
  CalendarDays,
  CalendarRange,
  ClipboardList,
  Gauge,
  LogOut,
  Menu,
  ScrollText,
  Search,
  Settings,
  X,
} from "lucide-react";
import { useAuth } from "@/auth/useAuth";
import { useToast } from "@/components/useToast";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "cn";

const NAV_BY_ROLE = {
  admin: [
    { to: "/admin/dashboard", label: "Dashboard", icon: Gauge },
    { to: "/admin/kpasses", label: "KPasses", icon: ClipboardList },
    { to: "/admin/schedules", label: "Schedules", icon: CalendarClock },
    { to: "/admin/availability", label: "Availability", icon: CalendarRange },
    { to: "/admin/diagnostics", label: "Diagnostics", icon: Search },
    { to: "/admin/audit", label: "Audit Log", icon: ScrollText },
    { to: "/admin/settings", label: "Settings", icon: Settings },
  ],
  doctor: [
    { to: "/doctor/dashboard", label: "Dashboard", icon: Gauge },
    { to: "/doctor/availability", label: "My Availability", icon: CalendarRange },
    { to: "/doctor/schedules", label: "My Schedules", icon: CalendarDays },
  ],
  nmt: [
    { to: "/nmt/dashboard", label: "Dashboard", icon: Gauge },
    { to: "/nmt/availability", label: "My Availability", icon: CalendarRange },
    { to: "/nmt/schedules", label: "My Schedules", icon: CalendarDays },
  ],
  scan: [
    { to: "/scan/dashboard", label: "Dashboard", icon: Gauge },
    { to: "/scan/availability", label: "My Availability", icon: CalendarRange },
    { to: "/scan/schedules", label: "My Schedules", icon: CalendarDays },
  ],
  patient: [
    { to: "/patient/dashboard", label: "Dashboard", icon: Gauge },
    { to: "/patient/find-schedule", label: "Find a Schedule", icon: Search },
    { to: "/patient/schedules", label: "My Schedules", icon: CalendarDays },
    { to: "/patient/availability", label: "My Availability", icon: CalendarRange },
  ],
};

const ROLE_LABELS = {
  admin: "Admin",
  doctor: "Doctor",
  nmt: "NMT",
  scan: "Scan",
  patient: "Patient",
};

function NavList({ links, onNavigate }) {
  return (
    <nav className="flex flex-col gap-1">
      {links.map((link) => (
        <NavLink
          key={link.to}
          to={link.to}
          onClick={onNavigate}
          className={({ isActive }) =>
            cn(
              "flex h-9 items-center gap-2 rounded-lg px-3 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground",
              isActive && "bg-muted font-medium text-foreground"
            )
          }
        >
          <link.icon className="size-4 shrink-0" />
          <span>{link.label}</span>
        </NavLink>
      ))}
    </nav>
  );
}

export function AppLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { success } = useToast();
  const [open, setOpen] = useState(false);

  const links = NAV_BY_ROLE[user?.role] ?? [];

  async function handleLogout() {
    await logout();
    navigate("/login", { replace: true });
    success("Signed out.");
  }

  return (
    <div className="min-h-dvh bg-background">
      <header className="sticky top-0 z-40 flex h-14 items-center gap-3 border-b bg-card px-4 md:hidden">
        <Button
          variant="ghost"
          size="icon"
          aria-label="Open navigation"
          onClick={() => setOpen(true)}
        >
          <Menu />
        </Button>
        <span className="font-heading text-sm font-semibold">
          United Theranostics
        </span>
        <Button
          variant="ghost"
          size="icon"
          className="ml-auto"
          aria-label="Sign out"
          onClick={handleLogout}
        >
          <LogOut />
        </Button>
      </header>

      {open ? (
        <button
          type="button"
          aria-label="Close navigation"
          className="fixed inset-0 z-40 bg-black/40 md:hidden"
          onClick={() => setOpen(false)}
        />
      ) : null}

      <div className="md:flex">
        <aside
          className={cn(
            "fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r bg-card p-4 transition-transform md:sticky md:top-0 md:h-dvh md:translate-x-0",
            open ? "translate-x-0" : "-translate-x-full"
          )}
        >
          <div className="mb-6 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate font-heading text-sm font-semibold">
                United Theranostics
              </p>
              <p className="text-xs text-muted-foreground">Scheduling</p>
            </div>
            <Button
              variant="ghost"
              size="icon"
              className="md:hidden"
              aria-label="Close navigation"
              onClick={() => setOpen(false)}
            >
              <X />
            </Button>
          </div>

          <div className="flex-1 overflow-y-auto">
            <NavList links={links} onNavigate={() => setOpen(false)} />
          </div>

          <div className="mt-6 border-t pt-4">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">
                  {user?.name ?? ""}
                </p>
                <Badge variant="outline" className="mt-1">
                  {ROLE_LABELS[user?.role] ?? user?.role ?? ""}
                </Badge>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={handleLogout}
                aria-label="Sign out"
              >
                <LogOut /> Sign out
              </Button>
            </div>
          </div>
        </aside>

        <main className="min-w-0 flex-1">
          <div className="mx-auto max-w-6xl px-4 py-6 md:px-6 md:py-8">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
