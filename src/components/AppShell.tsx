import { useState, type ReactNode } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  LayoutDashboard,
  Flame,
  CheckSquare,
  Target,
  Clock,
  BarChart3,
  Settings,
  Crown,
  ShieldCheck,
  Menu,
  X,
  Bell,
  Award,
  Rocket,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";

const NAV_GROUPS = [
  {
    label: "GENERAL",
    items: [
      { to: "/app", label: "Dashboard", icon: LayoutDashboard, exact: true },
      { to: "/app/analytics", label: "Analytics", icon: BarChart3, exact: false },
    ],
  },
  {
    label: "TRACKING",
    items: [
      { to: "/app/habits", label: "Habits", icon: Flame, exact: false },
      { to: "/app/tasks", label: "Tasks & Planner", icon: CheckSquare, exact: false },
      { to: "/app/goals", label: "Goals", icon: Target, exact: false },
      { to: "/app/routines", label: "Routines", icon: Clock, exact: false },
    ],
  },
  {
    label: "WORKSPACE",
    items: [{ to: "/app/settings", label: "Customization", icon: Settings, exact: false }],
  },
] as const;

export function AppShell({ children }: { children: ReactNode }) {
  const { user, displayName, entitlement } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  const { data: xpTotal = 0 } = useQuery({
    queryKey: ["xp-total", user?.id],
    enabled: Boolean(user?.id),
    queryFn: async () => {
      const { data } = await supabase
        .from("xp_transactions")
        .select("amount")
        .eq("user_id", user!.id);
      return (data ?? []).reduce((sum, r) => sum + r.amount, 0);
    },
  });

  const { data: notifications = [], refetch: refetchNotifs } = useQuery({
    queryKey: ["notifications", user?.id],
    enabled: Boolean(user?.id),
    queryFn: async () => {
      const { data } = await supabase
        .from("notifications")
        .select("*")
        .eq("user_id", user!.id)
        .order("created_at", { ascending: false })
        .limit(8);
      return data ?? [];
    },
  });

  const unreadCount = notifications.filter((n) => !n.is_read).length;
  const level = Math.floor(xpTotal / 250) + 1;
  const levelProgress = Math.round(((xpTotal % 250) / 250) * 100);
  const initials = (displayName || "M")
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const markAllRead = async () => {
    if (!user?.id || unreadCount === 0) return;
    await supabase
      .from("notifications")
      .update({ is_read: true })
      .eq("user_id", user.id)
      .eq("is_read", false);
    await refetchNotifs();
  };

  const navContent = (
    <div className="flex h-full flex-col justify-between p-4">
      <div className="space-y-6">
        <Link to="/app" className="flex items-center gap-2.5 px-2 pt-1" onClick={() => setMobileOpen(false)}>
          <div className="bg-violet-gradient flex h-9 w-9 items-center justify-center rounded-xl text-sm font-bold text-primary-foreground">
            A
          </div>
          <div>
            <div className="text-base font-bold tracking-tight text-sidebar-foreground">ASCEND</div>
            <div className="text-[11px] font-medium text-muted-foreground">
              {entitlement.isPro ? "Pro Workspace" : "Free Plan"}
            </div>
          </div>
        </Link>

        <nav className="space-y-5">
          {NAV_GROUPS.map((group) => (
            <div key={group.label} className="space-y-1">
              <p className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground/80">
                {group.label}
              </p>
              {group.items.map((item) => {
                const active = item.exact
                  ? pathname === item.to || pathname === `${item.to}/`
                  : pathname.startsWith(item.to);
                const Icon = item.icon;
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    onClick={() => setMobileOpen(false)}
                    className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all ${
                      active
                        ? "bg-sidebar-accent text-sidebar-accent-foreground shadow-xs"
                        : "text-muted-foreground hover:bg-sidebar-accent/50 hover:text-foreground"
                    }`}
                  >
                    <Icon className={`h-4 w-4 shrink-0 ${active ? "text-primary" : ""}`} />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </div>
          ))}

          {entitlement.isAdmin && (
            <Link
              to="/app/admin"
              onClick={() => setMobileOpen(false)}
              className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all ${
                pathname.startsWith("/app/admin")
                  ? "bg-sidebar-accent text-sidebar-accent-foreground"
                  : "text-muted-foreground hover:bg-sidebar-accent/50 hover:text-foreground"
              }`}
            >
              <ShieldCheck className="h-4 w-4 shrink-0 text-primary" />
              <span>Admin</span>
            </Link>
          )}
        </nav>
      </div>

      <div className="space-y-3 pt-4">
        <div className="rounded-2xl border border-sidebar-border bg-surface-subtle p-3.5">
          <div className="flex items-center justify-between text-xs">
            <span className="flex items-center gap-1.5 font-semibold text-foreground">
              <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-accent text-primary">
                <Award className="h-3.5 w-3.5" />
              </span>
              Level {level}
            </span>
            <span className="font-tabular text-[11px] text-muted-foreground">{xpTotal} XP</span>
          </div>
          <Progress value={levelProgress} className="mt-2.5 h-1.5" />
          <p className="mt-1.5 text-[11px] text-muted-foreground">
            {250 - (xpTotal % 250)} XP to Level {level + 1}
          </p>

          {!entitlement.isPro && (
            <Link to="/pricing" onClick={() => setMobileOpen(false)} className="mt-3 block">
              <Button
                size="sm"
                className="bg-violet-gradient h-9 w-full justify-center gap-2 rounded-xl border-0 text-primary-foreground hover:opacity-95"
              >
                <Rocket className="h-3.5 w-3.5" />
                Upgrade Plan
              </Button>
            </Link>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-sidebar-border px-1 pt-3">
          <div className="min-w-0">
            <p className="truncate text-sm font-medium">{displayName}</p>
            <p className="truncate text-xs text-muted-foreground">{user?.email ?? "Guest workspace"}</p>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      <aside className="no-print hidden w-64 shrink-0 border-r border-sidebar-border bg-sidebar lg:block">
        <div className="sticky top-0 h-screen">{navContent}</div>
      </aside>

      {mobileOpen && (
        <div className="no-print fixed inset-0 z-50 flex lg:hidden">
          <div className="w-64 border-r border-sidebar-border bg-sidebar shadow-xl">{navContent}</div>
          <button
            type="button"
            aria-label="Close navigation"
            className="flex-1 bg-foreground/25"
            onClick={() => setMobileOpen(false)}
          />
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print sticky top-0 z-30 flex h-16 items-center justify-between border-b border-border bg-card/90 px-4 backdrop-blur lg:px-8">
          <div className="flex items-center gap-3">
            <Button
              variant="ghost"
              size="icon"
              className="lg:hidden"
              onClick={() => setMobileOpen((v) => !v)}
              aria-label="Toggle menu"
            >
              {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </Button>
            <span className="text-sm font-semibold lg:hidden">ASCEND</span>
            <div className="hidden items-center gap-2 text-xs text-muted-foreground lg:flex">
              <span className="font-medium text-foreground">ASCEND Workspace</span>
              <span>/</span>
              <span className="capitalize">
                {pathname === "/app" || pathname === "/app/" ? "Dashboard" : pathname.replace("/app/", "")}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <Link to="/pricing">
              <Badge
                variant={entitlement.isPro ? "default" : "secondary"}
                className="cursor-pointer gap-1 rounded-full px-3 py-1"
              >
                {entitlement.isPro && <Crown className="h-3 w-3" />}
                {entitlement.isPro ? "ASCEND Pro" : "Free Plan"}
              </Badge>
            </Link>

            <Popover>
              <PopoverTrigger asChild>
                <Button variant="outline" size="icon" className="relative h-9 w-9 rounded-xl" aria-label="Notifications">
                  <Bell className="h-4 w-4" />
                  {unreadCount > 0 && (
                    <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-destructive" />
                  )}
                </Button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-80">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-sm font-semibold">Notifications</span>
                  {unreadCount > 0 && (
                    <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={markAllRead}>
                      Mark read
                    </Button>
                  )}
                </div>
                {notifications.length === 0 ? (
                  <p className="py-4 text-center text-xs text-muted-foreground">
                    No notifications yet.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {notifications.map((n) => (
                      <div key={n.id} className="rounded-md bg-surface-subtle p-2.5 text-xs">
                        <p className="font-medium">{n.title}</p>
                        <p className="mt-0.5 text-muted-foreground">{n.body}</p>
                      </div>
                    ))}
                  </div>
                )}
              </PopoverContent>
            </Popover>

            <Link
              to="/app/settings"
              className="hidden items-center gap-2 rounded-full border border-border bg-background py-1 pl-1 pr-3 text-xs font-medium transition-colors hover:bg-surface-subtle sm:flex"
            >
              <span className="bg-violet-gradient flex h-7 w-7 items-center justify-center rounded-full text-[11px] font-bold text-primary-foreground">
                {initials}
              </span>
              <span className="max-w-[120px] truncate">{displayName}</span>
            </Link>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 lg:px-8 lg:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}