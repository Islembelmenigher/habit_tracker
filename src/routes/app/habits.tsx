import { useState, type FormEvent } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { CheckCircle2, Circle, Crown, Flame, Plus, Trash2, Trophy } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { calculateStreaks } from "@/lib/scoring";

export const Route = createFileRoute("/app/habits")({
  head: () => ({
    meta: [
      { title: "Habits — ASCEND" },
      { name: "description", content: "Track daily habits, streaks, and custom challenges." },
      { property: "og:title", content: "Habits — ASCEND" },
      { property: "og:description", content: "Track daily habits, streaks, and custom challenges." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: HabitsPage,
});

function HabitsPage() {
  const { user, entitlement } = useAuth();
  const queryClient = useQueryClient();
  const todayStr = format(new Date(), "yyyy-MM-dd");

  const [title, setTitle] = useState("");
  const [frequency, setFrequency] = useState<"daily" | "weekdays" | "weekends">("daily");
  const [reminderTime, setReminderTime] = useState("08:00");
  const [challengeTitle, setChallengeTitle] = useState("");
  const [challengeDays, setChallengeDays] = useState("30");
  const [submitting, setSubmitting] = useState(false);

  const { data } = useQuery({
    queryKey: ["habits-page", user?.id],
    enabled: Boolean(user?.id),
    queryFn: async () => {
      const uid = user!.id;
      const [habitsRes, logsRes, challengesRes] = await Promise.all([
        supabase.from("habits").select("*").eq("user_id", uid).order("created_at", { ascending: false }),
        supabase.from("habit_logs").select("*").eq("user_id", uid).order("log_date", { ascending: false }).limit(1000),
        supabase.from("custom_challenges").select("*").eq("user_id", uid).order("created_at", { ascending: false }),
      ]);
      return {
        habits: habitsRes.data ?? [],
        logs: logsRes.data ?? [],
        challenges: challengesRes.data ?? [],
      };
    },
  });

  const habits = data?.habits ?? [];
  const logs = data?.logs ?? [];
  const challenges = data?.challenges ?? [];
  const activeCount = habits.filter((h) => h.is_active).length;
  const maxAllowed = entitlement.limits.maxActiveHabits;
  const atLimit = maxAllowed !== null && activeCount >= maxAllowed;

  const createHabit = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || !title.trim()) return;
    setSubmitting(true);
    try {
      const targetDays =
        frequency === "weekdays" ? [1, 2, 3, 4, 5] : frequency === "weekends" ? [6, 7] : [1, 2, 3, 4, 5, 6, 7];
      const { error } = await supabase.from("habits").insert({
        user_id: user.id,
        title: title.trim(),
        frequency,
        target_days: targetDays,
        reminder_time: reminderTime || null,
      });
      if (error) {
        if (error.message.includes("FREE_HABIT_LIMIT")) {
          toast.error("Free plan limit reached (5 active habits). Upgrade to ASCEND Pro for unlimited habits.");
        } else {
          toast.error(error.message);
        }
        return;
      }
      setTitle("");
      toast.success("Habit created");
      await queryClient.invalidateQueries({ queryKey: ["habits-page", user.id] });
    } finally {
      setSubmitting(false);
    }
  };

  const toggleToday = async (habitId: string, habitTitle: string) => {
    if (!user) return;
    const existing = logs.find((l) => l.habit_id === habitId && l.log_date === todayStr);
    if (existing) {
      await supabase.from("habit_logs").delete().eq("id", existing.id);
    } else {
      await supabase.from("habit_logs").insert({
        habit_id: habitId,
        user_id: user.id,
        log_date: todayStr,
        completed_hour: new Date().getHours(),
      });
      await supabase.from("xp_transactions").insert({
        user_id: user.id,
        amount: 15,
        source_type: "habit_log",
        source_id: habitId,
        description: `Completed habit: ${habitTitle}`,
      });
      toast.success(`Logged ${habitTitle} (+15 XP)`);
    }
    await queryClient.invalidateQueries({ queryKey: ["habits-page", user.id] });
    await queryClient.invalidateQueries({ queryKey: ["xp-total", user.id] });
  };

  const deleteHabit = async (habitId: string) => {
    if (!user) return;
    const { error } = await supabase.from("habits").delete().eq("id", habitId);
    if (error) toast.error(error.message);
    else {
      toast.success("Habit deleted");
      await queryClient.invalidateQueries({ queryKey: ["habits-page", user.id] });
    }
  };

  const createChallenge = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || !challengeTitle.trim()) return;
    const days = Number(challengeDays);
    if (!Number.isFinite(days) || days < 1 || days > 365) {
      toast.error("Challenge duration must be between 1 and 365 days.");
      return;
    }
    const { error } = await supabase.from("custom_challenges").insert({
      user_id: user.id,
      title: challengeTitle.trim(),
      target_days: days,
    });
    if (error) toast.error(error.message);
    else {
      setChallengeTitle("");
      toast.success("Custom challenge started");
      await queryClient.invalidateQueries({ queryKey: ["habits-page", user.id] });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold">Habits & Streaks</h1>
          <p className="text-sm text-muted-foreground">
            Build daily consistency with transparent streak tracking.
          </p>
        </div>
        <Badge variant={atLimit ? "destructive" : "secondary"} className="font-tabular">
          {maxAllowed !== null ? `${activeCount} / ${maxAllowed} Active Habits (Free)` : `${activeCount} Active Habits (Unlimited Pro)`}
        </Badge>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Add Habit</CardTitle>
          {atLimit && (
            <CardDescription className="flex items-center justify-between gap-2 text-destructive">
              <span>You reached the Free limit of 5 active habits.</span>
              <Link to="/pricing">
                <Button size="sm" variant="default">
                  <Crown className="mr-1.5 h-3.5 w-3.5" /> Upgrade to Pro
                </Button>
              </Link>
            </CardDescription>
          )}
        </CardHeader>
        <CardContent>
          <form onSubmit={createHabit} className="grid gap-3 sm:grid-cols-12">
            <div className="space-y-1 sm:col-span-5">
              <Label htmlFor="habit-title">Habit name</Label>
              <Input
                id="habit-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Morning 30-min deep work"
                required
                disabled={atLimit}
              />
            </div>
            <div className="space-y-1 sm:col-span-3">
              <Label>Schedule</Label>
              <Select value={frequency} onValueChange={(v) => setFrequency(v as "daily" | "weekdays" | "weekends")}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="daily">Every day</SelectItem>
                  <SelectItem value="weekdays">Weekdays</SelectItem>
                  <SelectItem value="weekends">Weekends</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1 sm:col-span-2">
              <Label htmlFor="habit-time">Reminder</Label>
              <Input id="habit-time" type="time" value={reminderTime} onChange={(e) => setReminderTime(e.target.value)} />
            </div>
            <div className="flex items-end sm:col-span-2">
              <Button type="submit" className="w-full" disabled={submitting || atLimit}>
                <Plus className="mr-1 h-4 w-4" /> Add
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <div className="space-y-3">
        {habits.length === 0 ? (
          <Card>
            <CardContent className="py-10 text-center text-sm text-muted-foreground">
              No habits yet. Add your first habit above.
            </CardContent>
          </Card>
        ) : (
          habits.map((h) => {
            const hLogs = logs.filter((l) => l.habit_id === h.id);
            const doneToday = hLogs.some((l) => l.log_date === todayStr);
            const st = calculateStreaks(hLogs);
            return (
              <Card key={h.id}>
                <CardContent className="flex flex-wrap items-center justify-between gap-4 py-4">
                  <div className="flex items-center gap-3">
                    <button type="button" onClick={() => toggleToday(h.id, h.title)} aria-label={`Toggle ${h.title}`}>
                      {doneToday ? (
                        <CheckCircle2 className="h-6 w-6 text-success" />
                      ) : (
                        <Circle className="h-6 w-6 text-muted-foreground hover:text-primary" />
                      )}
                    </button>
                    <div>
                      <p className={`font-medium ${doneToday ? "line-through opacity-75" : ""}`}>{h.title}</p>
                      <p className="text-xs text-muted-foreground">
                        {h.frequency} {h.reminder_time ? `· Reminder ${h.reminder_time}` : ""} · {hLogs.length} total logs
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="flex items-center gap-1 rounded-md bg-surface-subtle px-2.5 py-1 text-xs font-medium">
                      <Flame className="h-3.5 w-3.5 text-warning" />
                      <span className="font-tabular">{st.currentStreak}d</span>
                      <span className="text-muted-foreground">(best {st.longestStreak}d)</span>
                    </div>
                    <Button variant="ghost" size="icon" onClick={() => deleteHabit(h.id)} aria-label={`Delete ${h.title}`}>
                      <Trash2 className="h-4 w-4 text-muted-foreground" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })
        )}
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <Trophy className="h-4 w-4 text-primary" /> Custom Challenges
            </CardTitle>
            <CardDescription>Create 30-day or 90-day personal discipline challenges</CardDescription>
          </div>
          {!entitlement.isPro && <Badge variant="outline">ASCEND Pro</Badge>}
        </CardHeader>
        <CardContent className="space-y-4">
          {entitlement.isPro ? (
            <>
              <form onSubmit={createChallenge} className="flex flex-wrap gap-2">
                <Input
                  className="min-w-[200px] flex-1"
                  placeholder="30 Days Without Missing Reading"
                  value={challengeTitle}
                  onChange={(e) => setChallengeTitle(e.target.value)}
                  required
                />
                <Input
                  className="w-24"
                  type="number"
                  min={1}
                  max={365}
                  value={challengeDays}
                  onChange={(e) => setChallengeDays(e.target.value)}
                />
                <Button type="submit">Start Challenge</Button>
              </form>
              <div className="space-y-2">
                {challenges.map((c) => (
                  <div key={c.id} className="flex items-center justify-between rounded-lg border border-border px-3 py-2 text-sm">
                    <span className="font-medium">{c.title}</span>
                    <span className="font-tabular text-xs text-muted-foreground">
                      {c.target_days} days · started {c.start_date}
                    </span>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-surface-subtle p-4 text-sm">
              <span className="text-muted-foreground">
                Upgrade to ASCEND Pro to launch unlimited custom challenges and milestone sprints.
              </span>
              <Link to="/pricing">
                <Button size="sm">View Pro Plans</Button>
              </Link>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}