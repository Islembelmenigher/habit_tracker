import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import {
  Award,
  CheckCircle2,
  CheckSquare,
  Circle,
  Flame,
  Gauge,
  Info,
  Plus,
  Target,
  Clock,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { StreakSpotlightCard } from "@/components/StreakSpotlightCard";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { calculateProductivityScore, calculateStreaks } from "@/lib/scoring";

export const Route = createFileRoute("/app/")({
  head: () => ({
    meta: [
      { title: "Today — ASCEND" },
      { name: "description", content: "Daily planner, habits, tasks, routines, and productivity score." },
      { property: "og:title", content: "Today — ASCEND" },
      { property: "og:description", content: "Daily planner, habits, tasks, routines, and productivity score." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: TodayPage,
});

function TodayPage() {
  const { user, displayName, preferences } = useAuth();
  const queryClient = useQueryClient();
  const [scorePeriod, setScorePeriod] = useState<"1" | "7" | "30">("7");
  const todayStr = format(new Date(), "yyyy-MM-dd");

  const { data } = useQuery({
    queryKey: ["workspace-summary", user?.id],
    enabled: Boolean(user?.id),
    queryFn: async () => {
      const uid = user!.id;
      const [habitsRes, logsRes, tasksRes, goalsRes, routinesRes, itemsRes, achRes, userAchRes] =
        await Promise.all([
          supabase.from("habits").select("*").eq("user_id", uid).eq("is_active", true).order("created_at"),
          supabase.from("habit_logs").select("*").eq("user_id", uid).order("log_date", { ascending: false }).limit(500),
          supabase.from("tasks").select("*").eq("user_id", uid).order("due_date", { ascending: true }),
          supabase.from("goals").select("*").eq("user_id", uid).eq("status", "active").order("created_at"),
          supabase.from("routines").select("*").eq("user_id", uid).eq("is_active", true).order("scheduled_time"),
          supabase.from("routine_items").select("*").eq("user_id", uid).order("sort_order"),
          supabase.from("achievements").select("*"),
          supabase.from("user_achievements").select("*").eq("user_id", uid),
        ]);
      return {
        habits: habitsRes.data ?? [],
        habitLogs: logsRes.data ?? [],
        tasks: tasksRes.data ?? [],
        goals: goalsRes.data ?? [],
        routines: routinesRes.data ?? [],
        routineItems: itemsRes.data ?? [],
        achievements: achRes.data ?? [],
        userAchievements: userAchRes.data ?? [],
      };
    },
  });

  const habits = data?.habits ?? [];
  const habitLogs = data?.habitLogs ?? [];
  const tasks = data?.tasks ?? [];
  const goals = data?.goals ?? [];
  const routines = data?.routines ?? [];
  const routineItems = data?.routineItems ?? [];

  const todayCompletedHabits = useMemo(
    () => new Set(habitLogs.filter((l) => l.log_date === todayStr).map((l) => l.habit_id)),
    [habitLogs, todayStr],
  );

  const score = useMemo(
    () =>
      calculateProductivityScore({
        habits,
        habitLogs,
        tasks,
        goals,
        periodDays: Number(scorePeriod),
      }),
    [habits, habitLogs, tasks, goals, scorePeriod],
  );

  const streaks = useMemo(() => calculateStreaks(habitLogs), [habitLogs]);

  const todayTasks = useMemo(
    () => tasks.filter((t) => !t.due_date || t.due_date <= todayStr).slice(0, 8),
    [tasks, todayStr],
  );

  const toggleHabitToday = async (habitId: string, title: string) => {
    if (!user) return;
    const existing = habitLogs.find((l) => l.habit_id === habitId && l.log_date === todayStr);
    if (existing) {
      const { error } = await supabase.from("habit_logs").delete().eq("id", existing.id);
      if (error) {
        toast.error(error.message);
        return;
      }
    } else {
      const { error } = await supabase.from("habit_logs").insert({
        habit_id: habitId,
        user_id: user.id,
        log_date: todayStr,
        completed_hour: new Date().getHours(),
      });
      if (error) {
        toast.error(error.message);
        return;
      }
      await supabase.from("xp_transactions").insert({
        user_id: user.id,
        amount: 15,
        source_type: "habit_log",
        source_id: habitId,
        description: `Completed habit: ${title}`,
      });
      toast.success(`+15 XP — ${title}`);
    }
    await queryClient.invalidateQueries({ queryKey: ["workspace-summary", user.id] });
    await queryClient.invalidateQueries({ queryKey: ["xp-total", user.id] });
  };

  const toggleTask = async (taskId: string, currentStatus: string, title: string) => {
    if (!user) return;
    const nextStatus = currentStatus === "completed" ? "todo" : "completed";
    const { error } = await supabase
      .from("tasks")
      .update({
        status: nextStatus,
        completed_at: nextStatus === "completed" ? new Date().toISOString() : null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", taskId);
    if (error) {
      toast.error(error.message);
      return;
    }
    if (nextStatus === "completed") {
      await supabase.from("xp_transactions").insert({
        user_id: user.id,
        amount: 10,
        source_type: "task",
        source_id: taskId,
        description: `Finished task: ${title}`,
      });
    }
    await queryClient.invalidateQueries({ queryKey: ["workspace-summary", user.id] });
    await queryClient.invalidateQueries({ queryKey: ["xp-total", user.id] });
  };

  const widgets = new Set(preferences.visible_widgets);
  const isCompact = preferences.dashboard_layout === "compact";
  const todayCompletedTasks = todayTasks.filter((t) => t.status === "completed").length;

  return (
    <div className={isCompact ? "space-y-4" : "space-y-6"}>
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
            {format(new Date(), "EEEE, MMMM d")}
          </p>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Hello, {displayName}</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/app/habits">
            <Button size="sm" variant="outline" className="rounded-xl bg-card">
              <Plus className="mr-1.5 h-4 w-4" /> New Habit
            </Button>
          </Link>
          <Link to="/app/tasks">
            <Button size="sm" className="bg-violet-gradient rounded-xl border-0 text-primary-foreground hover:opacity-95">
              <Plus className="mr-1.5 h-4 w-4" /> New Task
            </Button>
          </Link>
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
            <div className="mt-3 flex items-baseline justify-between">
              <span className="font-tabular text-3xl font-bold">{score.overall}</span>
              <span className="rounded-full bg-accent px-2 py-0.5 text-[11px] font-semibold text-primary">
                /100 pts
              </span>
            </div>
          </CardContent>
        </Card>

        <Card className="surface-card rounded-2xl">
          <CardContent className="p-5">
            <div className="flex items-center gap-2.5 text-sm font-medium text-muted-foreground">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-accent text-primary">
                <Flame className="h-4 w-4" />
              </span>
              Habits Today
            </div>
            <div className="mt-3 flex items-baseline justify-between">
              <span className="font-tabular text-3xl font-bold">
                {todayCompletedHabits.size}/{habits.length}
              </span>
              <span className="rounded-full bg-success/15 px-2 py-0.5 text-[11px] font-semibold text-success">
                {habits.length > 0 ? Math.round((todayCompletedHabits.size / habits.length) * 100) : 0}%
              </span>
            </div>
          </CardContent>
        </Card>

        <Card className="surface-card rounded-2xl">
          <CardContent className="p-5">
            <div className="flex items-center gap-2.5 text-sm font-medium text-muted-foreground">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-accent text-primary">
                <CheckSquare className="h-4 w-4" />
              </span>
              Today&apos;s Tasks
            </div>
            <div className="mt-3 flex items-baseline justify-between">
              <span className="font-tabular text-3xl font-bold">
                {todayCompletedTasks}/{todayTasks.length}
              </span>
              <span className="rounded-full bg-warning/25 px-2 py-0.5 text-[11px] font-semibold text-warning-foreground">
                {score.taskRate}% rate
              </span>
            </div>
          </CardContent>
        </Card>

        <Card className="surface-card rounded-2xl">
          <CardContent className="p-5">
            <div className="flex items-center gap-2.5 text-sm font-medium text-muted-foreground">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-accent text-primary">
                <Target className="h-4 w-4" />
              </span>
              Active Goals
            </div>
            <div className="mt-3 flex items-baseline justify-between">
              <span className="font-tabular text-3xl font-bold">{goals.length}</span>
              <span className="rounded-full bg-accent px-2 py-0.5 text-[11px] font-semibold text-primary">
                {score.goalRate}% avg
              </span>
            </div>
          </CardContent>
        </Card>
      </div>

      {widgets.has("score") && (
        <div className="grid gap-6 lg:grid-cols-12">
          <Card className="surface-card rounded-2xl lg:col-span-8">
            <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <CardTitle>Productivity Score</CardTitle>
                  <Popover>
                    <PopoverTrigger asChild>
                      <button type="button" className="text-muted-foreground hover:text-foreground" aria-label="How productivity score is calculated">
                        <Info className="h-4 w-4" />
                      </button>
                    </PopoverTrigger>
                    <PopoverContent className="w-80 text-xs leading-relaxed">
                      <p className="font-semibold">Transparent Scoring Formula (0–100)</p>
                      <p className="mt-1 text-muted-foreground">
                        Calculated purely from completion ratios—never raw item counts, so adding extra
                        tasks never inflates your score:
                      </p>
                      <ul className="mt-2 space-y-1 text-muted-foreground">
                        <li>• Completed scheduled habits: 40%</li>
                        <li>• Completed tasks in period: 30%</li>
                        <li>• Time-blocked activities completed: 15%</li>
                        <li>• Active goal progress average: 15%</li>
                      </ul>
                    </PopoverContent>
                  </Popover>
                </div>
                <CardDescription>Computed strictly from your real database records</CardDescription>
              </div>
              <Tabs value={scorePeriod} onValueChange={(v) => setScorePeriod(v as "1" | "7" | "30")}>
                <TabsList className="rounded-xl">
                  <TabsTrigger value="1">Daily</TabsTrigger>
                  <TabsTrigger value="7">Weekly</TabsTrigger>
                  <TabsTrigger value="30">Monthly</TabsTrigger>
                </TabsList>
              </Tabs>
            </CardHeader>
            <CardContent className="grid grid-cols-2 gap-4">
              <div className="space-y-2 rounded-xl border border-border/80 bg-surface-subtle/60 p-4">
                <span className="text-xs text-muted-foreground">Habits (40%)</span>
                <div className="font-tabular text-2xl font-bold">{score.habitRate}%</div>
                <Progress value={score.habitRate} className="h-2" />
                <span className="text-[11px] text-muted-foreground">
                  {score.completedHabits}/{score.expectedHabits} logged
                </span>
              </div>
              <div className="space-y-2 rounded-xl border border-border/80 bg-surface-subtle/60 p-4">
                <span className="text-xs text-muted-foreground">Tasks (30%)</span>
                <div className="font-tabular text-2xl font-bold">{score.taskRate}%</div>
                <Progress value={score.taskRate} className="h-2" />
                <span className="text-[11px] text-muted-foreground">
                  {score.completedTasks}/{score.totalTasksInPeriod} done
                </span>
              </div>
              <div className="space-y-2 rounded-xl border border-border/80 bg-surface-subtle/60 p-4">
                <span className="text-xs text-muted-foreground">Time Blocks (15%)</span>
                <div className="font-tabular text-2xl font-bold">{score.scheduledRate}%</div>
                <Progress value={score.scheduledRate} className="h-2" />
                <span className="text-[11px] text-muted-foreground">
                  {score.completedScheduled}/{score.totalScheduled} blocks
                </span>
              </div>
              <div className="space-y-2 rounded-xl border border-border/80 bg-surface-subtle/60 p-4">
                <span className="text-xs text-muted-foreground">Goals (15%)</span>
                <div className="font-tabular text-2xl font-bold">{score.goalRate}%</div>
                <Progress value={score.goalRate} className="h-2" />
                <span className="text-[11px] text-muted-foreground">{goals.length} active</span>
              </div>
            </CardContent>
          </Card>

          <div className="lg:col-span-4">
            <StreakSpotlightCard
              currentStreak={streaks.currentStreak}
              longestStreak={streaks.longestStreak}
              habitLogs={habitLogs}
            />
          </div>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        {widgets.has("habits") && (
          <Card className="surface-card rounded-2xl">
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-base">Today&apos;s Habits</CardTitle>
                <CardDescription>
                  {todayCompletedHabits.size} of {habits.length} completed today
                </CardDescription>
              </div>
              <Link to="/app/habits" className="text-xs font-medium text-primary hover:underline">
                Manage
              </Link>
            </CardHeader>
            <CardContent className="space-y-2">
              {habits.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">
                  No active habits yet. Create your first habit to start building streaks.
                </p>
              ) : (
                habits.map((h) => {
                  const done = todayCompletedHabits.has(h.id);
                  return (
                    <button
                      key={h.id}
                      type="button"
                      onClick={() => toggleHabitToday(h.id, h.title)}
                      className={`flex w-full items-center justify-between rounded-lg border px-3.5 py-2.5 text-left text-sm transition-colors ${
                        done ? "border-success/40 bg-success/10" : "border-border hover:bg-surface-subtle"
                      }`}
                    >
                      <span className="flex items-center gap-2.5 font-medium">
                        {done ? (
                          <CheckCircle2 className="h-4 w-4 text-success" />
                        ) : (
                          <Circle className="h-4 w-4 text-muted-foreground" />
                        )}
                        <span className={done ? "line-through opacity-75" : ""}>{h.title}</span>
                      </span>
                      {h.reminder_time && (
                        <span className="font-tabular text-xs text-muted-foreground">{h.reminder_time}</span>
                      )}
                    </button>
                  );
                })
              )}
            </CardContent>
          </Card>
        )}

        {widgets.has("tasks") && (
          <Card className="surface-card rounded-2xl">
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-base">Daily Planner & Tasks</CardTitle>
                <CardDescription>Due today or unscheduled focus items</CardDescription>
              </div>
              <Link to="/app/tasks" className="text-xs font-medium text-primary hover:underline">
                Open Planner
              </Link>
            </CardHeader>
            <CardContent className="space-y-2">
              {todayTasks.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">
                  All caught up! Add tasks or time blocks in the planner.
                </p>
              ) : (
                todayTasks.map((t) => {
                  const done = t.status === "completed";
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => toggleTask(t.id, t.status, t.title)}
                      className="flex w-full items-center justify-between rounded-lg border border-border px-3.5 py-2.5 text-left text-sm hover:bg-surface-subtle"
                    >
                      <span className="flex items-center gap-2.5">
                        {done ? (
                          <CheckCircle2 className="h-4 w-4 text-success" />
                        ) : (
                          <Circle className="h-4 w-4 text-muted-foreground" />
                        )}
                        <span className={done ? "line-through text-muted-foreground" : "font-medium"}>
                          {t.title}
                        </span>
                      </span>
                      {t.scheduled_start && (
                        <span className="font-tabular text-xs text-muted-foreground">
                          {t.scheduled_start}
                          {t.scheduled_end ? `–${t.scheduled_end}` : ""}
                        </span>
                      )}
                    </button>
                  );
                })
              )}
            </CardContent>
          </Card>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {widgets.has("goals") && (
          <Card className="surface-card rounded-2xl">
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="flex items-center gap-2 text-base">
                <Target className="h-4 w-4 text-primary" /> Active Goals
              </CardTitle>
              <Link to="/app/goals" className="text-xs font-medium text-primary hover:underline">
                View all
              </Link>
            </CardHeader>
            <CardContent className="space-y-3">
              {goals.length === 0 ? (
                <p className="py-4 text-sm text-muted-foreground">No active goals yet.</p>
              ) : (
                goals.slice(0, 4).map((g) => (
                  <div key={g.id} className="space-y-1.5">
                    <div className="flex justify-between text-sm">
                      <span className="font-medium">{g.title}</span>
                      <span className="font-tabular text-muted-foreground">{g.progress}%</span>
                    </div>
                    <Progress value={g.progress} className="h-2" />
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        )}

        {widgets.has("routines") && (
          <Card className="surface-card rounded-2xl">
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="flex items-center gap-2 text-base">
                <Clock className="h-4 w-4 text-primary" /> Routines & Achievements
              </CardTitle>
              <Link to="/app/routines" className="text-xs font-medium text-primary hover:underline">
                Manage
              </Link>
            </CardHeader>
            <CardContent className="space-y-4">
              {routines.length === 0 ? (
                <p className="text-sm text-muted-foreground">No routines configured yet.</p>
              ) : (
                <div className="space-y-2">
                  {routines.slice(0, 3).map((r) => {
                    const items = routineItems.filter((i) => i.routine_id === r.id);
                    const doneCount = items.filter((i) => i.completed_today_date === todayStr).length;
                    return (
                      <div key={r.id} className="flex items-center justify-between rounded-lg bg-surface-subtle px-3 py-2 text-sm">
                        <span className="font-medium">{r.title}</span>
                        <span className="font-tabular text-xs text-muted-foreground">
                          {doneCount}/{items.length} steps · {r.scheduled_time}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
              <div className="border-t border-border pt-3">
                <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  <Award className="h-3.5 w-3.5 text-primary" /> Achievements ({data?.userAchievements.length ?? 0}/{data?.achievements.length ?? 0})
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {(data?.achievements ?? []).map((a) => {
                    const unlocked = (data?.userAchievements ?? []).some((ua) => ua.achievement_id === a.id);
                    return (
                      <span
                        key={a.id}
                        className={`rounded-md border px-2 py-1 text-xs ${
                          unlocked
                            ? "border-primary/40 bg-accent font-medium text-accent-foreground"
                            : "border-border text-muted-foreground opacity-60"
                        }`}
                      >
                        {a.title}
                      </span>
                    );
                  })}
                </div>
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}