import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  PolarAngleAxis,
  PolarGrid,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  CheckSquare,
  Crown,
  Download,
  Flame,
  Gauge,
  Lock,
  Printer,
  Target,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { StreakSpotlightCard } from "@/components/StreakSpotlightCard";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { buildAnalyticsSeries, calculateProductivityScore, calculateStreaks } from "@/lib/scoring";
import { downloadCsv } from "@/lib/export";

export const Route = createFileRoute("/app/analytics")({
  head: () => ({
    meta: [
      { title: "Analytics — ASCEND" },
      { name: "description", content: "Real historical performance analytics, heatmaps, streaks, and exports." },
      { property: "og:title", content: "Analytics — ASCEND" },
      { property: "og:description", content: "Real historical performance analytics, heatmaps, streaks, and exports." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AnalyticsPage,
});

const PERIODS = [
  { value: 7, label: "7 Days", proOnly: false },
  { value: 30, label: "30 Days", proOnly: true },
  { value: 90, label: "90 Days", proOnly: true },
  { value: 365, label: "1 Year", proOnly: true },
] as const;

function AnalyticsPage() {
  const { user, entitlement } = useAuth();
  const [periodDays, setPeriodDays] = useState<number>(7);

  const { data } = useQuery({
    queryKey: ["analytics-full", user?.id],
    enabled: Boolean(user?.id),
    queryFn: async () => {
      const uid = user!.id;
      const [hRes, lRes, tRes, gRes] = await Promise.all([
        supabase.from("habits").select("*").eq("user_id", uid),
        supabase.from("habit_logs").select("*").eq("user_id", uid).order("log_date", { ascending: false }).limit(2000),
        supabase.from("tasks").select("*").eq("user_id", uid).limit(2000),
        supabase.from("goals").select("*").eq("user_id", uid),
      ]);
      return {
        habits: hRes.data ?? [],
        habitLogs: lRes.data ?? [],
        tasks: tRes.data ?? [],
        goals: gRes.data ?? [],
      };
    },
  });

  const habits = data?.habits ?? [];
  const habitLogs = data?.habitLogs ?? [];
  const tasks = data?.tasks ?? [];
  const goals = data?.goals ?? [];

  const effectivePeriod = entitlement.isPro ? periodDays : 7;

  const score = useMemo(
    () => calculateProductivityScore({ habits, habitLogs, tasks, goals, periodDays: effectivePeriod }),
    [habits, habitLogs, tasks, goals, effectivePeriod],
  );
  const weeklyScore = useMemo(
    () => calculateProductivityScore({ habits, habitLogs, tasks, goals, periodDays: 7 }),
    [habits, habitLogs, tasks, goals],
  );
  const monthlyScore = useMemo(
    () => calculateProductivityScore({ habits, habitLogs, tasks, goals, periodDays: 30 }),
    [habits, habitLogs, tasks, goals],
  );
  const streaks = useMemo(() => calculateStreaks(habitLogs), [habitLogs]);
  const series = useMemo(
    () => buildAnalyticsSeries({ habits, habitLogs, tasks, periodDays: effectivePeriod }),
    [habits, habitLogs, tasks, effectivePeriod],
  );

  const handlePeriodClick = (days: number, proOnly: boolean) => {
    if (proOnly && !entitlement.isPro) {
      toast.info("Full 30-day, 90-day, and yearly historical analytics are included in ASCEND Pro.");
      return;
    }
    setPeriodDays(days);
  };

  const handleExportCsv = () => {
    if (!entitlement.isPro) {
      toast.info("CSV data export is available on ASCEND Pro.");
      return;
    }
    downloadCsv(
      `ascend-analytics-${effectivePeriod}d.csv`,
      ["Date", "Habits Completed", "Tasks Completed", "Total Actions"],
      series.dailyTrend.map((d) => [d.date, d.habits, d.tasks, d.total]),
    );
    toast.success("CSV report downloaded");
  };

  const handlePrintPdf = () => {
    if (!entitlement.isPro) {
      toast.info("Printable PDF productivity reports are available on ASCEND Pro.");
      return;
    }
    window.print();
  };

  const maxDayActivity = Math.max(1, ...series.dailyTrend.map((d) => d.total));
  const scoreDelta = weeklyScore.overall - monthlyScore.overall;
  const totalHabitsCompletedInPeriod = series.dailyTrend.reduce((sum, d) => sum + d.habits, 0);
  const totalTasksCompletedInPeriod = series.dailyTrend.reduce((sum, d) => sum + d.tasks, 0);
  const activeDaysRate = Math.round(
    (series.dailyTrend.filter((d) => d.total > 0).length / Math.max(1, series.dailyTrend.length)) * 100,
  );
  const radarData = [
    { metric: "Habits", value: score.habitRate },
    { metric: "Tasks", value: score.taskRate },
    { metric: "Time Blocks", value: score.scheduledRate },
    { metric: "Goals", value: score.goalRate },
    { metric: "Consistency", value: activeDaysRate },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Performance Analytics</h1>
          <p className="text-sm text-muted-foreground">
            Calculated strictly from your recorded habits, tasks, and goals.
          </p>
        </div>

        <div className="no-print flex flex-wrap items-center gap-2">
          <div className="flex items-center rounded-xl border border-border bg-card p-1">
            {PERIODS.map((p) => (
              <button
                key={p.value}
                type="button"
                onClick={() => handlePeriodClick(p.value, p.proOnly)}
                className={`inline-flex items-center rounded-lg px-3 py-1.5 text-xs font-medium transition-all ${
                  effectivePeriod === p.value
                    ? "bg-primary text-primary-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {p.label}
                {p.proOnly && !entitlement.isPro && <Lock className="ml-1.5 h-3 w-3 opacity-70" />}
              </button>
            ))}
          </div>
          <Button size="sm" variant="outline" className="rounded-xl bg-card" onClick={handleExportCsv}>
            <Download className="mr-1.5 h-3.5 w-3.5" /> CSV
          </Button>
          <Button size="sm" variant="outline" className="rounded-xl bg-card" onClick={handlePrintPdf}>
            <Printer className="mr-1.5 h-3.5 w-3.5" /> PDF
          </Button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="surface-card rounded-2xl">
          <CardContent className="p-5">
            <div className="flex items-center gap-2.5 text-sm font-medium text-muted-foreground">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-accent text-primary">
                <Gauge className="h-4 w-4" />
              </span>
              Productivity Score
            </div>
            <div className="mt-3 flex items-baseline justify-between gap-2">
              <span className="font-tabular text-3xl font-bold">{score.overall}</span>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                  scoreDelta >= 0 ? "bg-accent text-primary" : "bg-destructive/10 text-destructive"
                }`}
              >
                {scoreDelta >= 0 ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
                {scoreDelta >= 0 ? `+${scoreDelta}` : scoreDelta} vs 30d
              </span>
            </div>
            <p className="mt-1.5 text-xs text-muted-foreground">
              7d: {weeklyScore.overall}/100 · 30d: {monthlyScore.overall}/100
            </p>
          </CardContent>
        </Card>

        <Card className="surface-card rounded-2xl">
          <CardContent className="p-5">
            <div className="flex items-center gap-2.5 text-sm font-medium text-muted-foreground">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-accent text-primary">
                <Flame className="h-4 w-4" />
              </span>
              Habit Completion
            </div>
            <div className="mt-3 flex items-baseline justify-between gap-2">
              <span className="font-tabular text-3xl font-bold">{score.habitRate}%</span>
              <span className="rounded-full bg-accent px-2 py-0.5 text-[11px] font-semibold text-primary">
                {score.completedHabits}/{score.expectedHabits}
              </span>
            </div>
            <p className="mt-1.5 text-xs text-muted-foreground">Scheduled habits logged</p>
          </CardContent>
        </Card>

        <Card className="surface-card rounded-2xl">
          <CardContent className="p-5">
            <div className="flex items-center gap-2.5 text-sm font-medium text-muted-foreground">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-accent text-primary">
                <CheckSquare className="h-4 w-4" />
              </span>
              Task Execution
            </div>
            <div className="mt-3 flex items-baseline justify-between gap-2">
              <span className="font-tabular text-3xl font-bold">{score.taskRate}%</span>
              <span className="rounded-full bg-success/15 px-2 py-0.5 text-[11px] font-semibold text-success">
                {score.completedTasks}/{score.totalTasksInPeriod} done
              </span>
            </div>
            <p className="mt-1.5 text-xs text-muted-foreground">Goals average: {score.goalRate}%</p>
          </CardContent>
        </Card>

        <Card className="surface-card rounded-2xl">
          <CardContent className="p-5">
            <div className="flex items-center gap-2.5 text-sm font-medium text-muted-foreground">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-accent text-primary">
                <Target className="h-4 w-4" />
              </span>
              Active Streak
            </div>
            <div className="mt-3 flex items-baseline justify-between gap-2">
              <span className="font-tabular text-3xl font-bold">{streaks.currentStreak}d</span>
              <span className="rounded-full bg-warning/25 px-2 py-0.5 text-[11px] font-semibold text-warning-foreground">
                Best {streaks.longestStreak}d
              </span>
            </div>
            <p className="mt-1.5 text-xs text-muted-foreground">Active days: {activeDaysRate}% of period</p>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="surface-card rounded-2xl lg:col-span-7">
          <CardHeader className="pb-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle className="text-base">Data Summary ({effectivePeriod} days)</CardTitle>
                <CardDescription>Daily completed habits vs. finished tasks</CardDescription>
              </div>
              <div className="flex items-center gap-5 text-xs">
                <div>
                  <span className="flex items-center gap-1.5 text-muted-foreground">
                    <span className="h-2 w-2 rounded-xs bg-chart-1" /> Habits
                  </span>
                  <span className="font-tabular text-sm font-bold text-foreground">
                    {totalHabitsCompletedInPeriod}
                  </span>
                </div>
                <div>
                  <span className="flex items-center gap-1.5 text-muted-foreground">
                    <span className="h-2 w-2 rounded-xs bg-chart-2" /> Tasks
                  </span>
                  <span className="font-tabular text-sm font-bold text-foreground">
                    {totalTasksCompletedInPeriod}
                  </span>
                </div>
              </div>
            </div>
          </CardHeader>
          <CardContent className="h-72 pt-2">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={series.dailyTrend}>
                <defs>
                  <linearGradient id="habitsViolet" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="var(--color-chart-1)" stopOpacity={0.62} />
                    <stop offset="95%" stopColor="var(--color-chart-1)" stopOpacity={0.05} />
                  </linearGradient>
                  <linearGradient id="tasksGold" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="var(--color-chart-2)" stopOpacity={0.7} />
                    <stop offset="95%" stopColor="var(--color-chart-2)" stopOpacity={0.08} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="4 4" vertical={false} stroke="var(--color-border)" />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    borderRadius: "14px",
                    border: "1px solid var(--color-border)",
                    backgroundColor: "var(--color-card)",
                    boxShadow: "var(--shadow-card)",
                    fontSize: "12px",
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="habits"
                  stroke="var(--color-chart-1)"
                  strokeWidth={2.5}
                  fill="url(#habitsViolet)"
                  name="Habits"
                />
                <Area
                  type="monotone"
                  dataKey="tasks"
                  stroke="var(--color-chart-2)"
                  strokeWidth={2.5}
                  fill="url(#tasksGold)"
                  name="Tasks"
                />
              </AreaChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card className="surface-card rounded-2xl lg:col-span-5">
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Key Dimensions</CardTitle>
            <CardDescription>Real completion balance across all five pillars (%)</CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart data={radarData} outerRadius="72%">
                <PolarGrid stroke="var(--color-border)" />
                <PolarAngleAxis dataKey="metric" tick={{ fontSize: 11, fill: "var(--color-muted-foreground)" }} />
                <Tooltip
                  formatter={(value: number) => [`${value}%`, "Score"]}
                  contentStyle={{
                    borderRadius: "12px",
                    border: "1px solid var(--color-border)",
                    backgroundColor: "var(--color-card)",
                    fontSize: "12px",
                  }}
                />
                <Radar
                  name="Score"
                  dataKey="value"
                  stroke="var(--color-chart-1)"
                  strokeWidth={2}
                  fill="var(--color-chart-1)"
                  fillOpacity={0.22}
                  dot={{ r: 3.5, fill: "var(--color-card)", stroke: "var(--color-chart-1)", strokeWidth: 2 }}
                />
              </RadarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="surface-card rounded-2xl">
          <CardHeader>
            <CardTitle className="text-base">Best-Performing Weekdays</CardTitle>
            <CardDescription>Habit completions grouped by day of week</CardDescription>
          </CardHeader>
          <CardContent className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={series.weekdays}>
                <CartesianGrid strokeDasharray="4 4" vertical={false} stroke="var(--color-border)" />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip />
                <Bar dataKey="completions" fill="var(--color-chart-1)" radius={[8, 8, 0, 0]} name="Completions" />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card className="surface-card rounded-2xl">
          <CardHeader>
            <CardTitle className="text-base">Most Productive Hours</CardTitle>
            <CardDescription>Time of day when habits are logged</CardDescription>
          </CardHeader>
          <CardContent className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={series.hourly}>
                <CartesianGrid strokeDasharray="4 4" vertical={false} stroke="var(--color-border)" />
                <XAxis dataKey="hour" interval={3} tick={{ fontSize: 10 }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip />
                <Bar dataKey="completions" fill="var(--color-chart-2)" radius={[6, 6, 0, 0]} name="Logs" />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="surface-card rounded-2xl lg:col-span-5">
          <CardHeader>
            <CardTitle className="text-base">Habit Performance Ranking</CardTitle>
            <CardDescription>Consistency rate over the selected period</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {series.habitRanking.length === 0 ? (
              <p className="text-sm text-muted-foreground">Create habits and log completions to see rankings.</p>
            ) : (
              series.habitRanking.map((h) => (
                <div key={h.id} className="space-y-1.5 rounded-xl border border-border/70 p-3">
                  <div className="flex items-center justify-between gap-2 text-sm">
                    <span className="truncate font-medium">{h.title}</span>
                    <span
                      className={`font-tabular shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                        h.rate >= 70
                          ? "bg-success/15 text-success"
                          : h.rate >= 40
                            ? "bg-warning/25 text-warning-foreground"
                            : "bg-muted text-muted-foreground"
                      }`}
                    >
                      {h.completions} logs · {h.rate}%
                    </span>
                  </div>
                  <Progress value={h.rate} className="h-1.5" />
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card className="surface-card rounded-2xl lg:col-span-4">
          <CardHeader>
            <CardTitle className="text-base">Daily Activity Heatmap</CardTitle>
            <CardDescription>Intensity reflects logged habits & finished tasks</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap gap-1.5">
              {series.dailyTrend.map((day) => {
                const intensity = day.total / maxDayActivity;
                const bgClass =
                  day.total === 0
                    ? "bg-muted"
                    : intensity > 0.75
                      ? "bg-primary"
                      : intensity > 0.4
                        ? "bg-primary/65"
                        : "bg-primary/30";
                return (
                  <div
                    key={day.date}
                    title={`${day.date}: ${day.habits} habits, ${day.tasks} tasks`}
                    className={`h-6 w-6 rounded-md transition-transform hover:scale-110 ${bgClass}`}
                  />
                );
              })}
            </div>
          </CardContent>
        </Card>

        <div className="lg:col-span-3">
          <StreakSpotlightCard
            currentStreak={streaks.currentStreak}
            longestStreak={streaks.longestStreak}
            habitLogs={habitLogs}
            showAction={false}
          />
        </div>
      </div>

      {!entitlement.isPro && (
        <div className="no-print obsidian-spotlight flex flex-wrap items-center justify-between gap-4 rounded-2xl p-6">
          <div className="space-y-1">
            <div className="flex items-center gap-2 font-semibold text-obsidian-foreground">
              <Crown className="h-4 w-4 text-primary-glow" /> Unlock Full 30d, 90d &amp; Yearly Analytics
            </div>
            <p className="text-sm text-obsidian-muted">
              Upgrade to ASCEND Pro (24.99 PLN/mo or 149.99 PLN/yr) for unlimited history, CSV
              exports, and printable PDF reports.
            </p>
          </div>
          <Link to="/pricing">
            <Button className="btn-luminous rounded-full border-0 px-6 font-semibold">
              Upgrade to Pro
            </Button>
          </Link>
        </div>
      )}
    </div>
  );
}