import { useState, type FormEvent } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Circle, Crown, Plus, Target, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";

export const Route = createFileRoute("/app/goals")({
  head: () => ({
    meta: [
      { title: "Goals & Milestones — ASCEND" },
      { name: "description", content: "Track long-term goals and break them into actionable milestones." },
      { property: "og:title", content: "Goals & Milestones — ASCEND" },
      { property: "og:description", content: "Track long-term goals and break them into actionable milestones." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: GoalsPage,
});

function GoalsPage() {
  const { user, entitlement } = useAuth();
  const queryClient = useQueryClient();
  const [title, setTitle] = useState("");
  const [targetDate, setTargetDate] = useState("");
  const [milestoneInputs, setMilestoneInputs] = useState<Record<string, string>>({});

  const { data } = useQuery({
    queryKey: ["goals-page", user?.id],
    enabled: Boolean(user?.id),
    queryFn: async () => {
      const uid = user!.id;
      const [goalsRes, msRes] = await Promise.all([
        supabase.from("goals").select("*").eq("user_id", uid).order("created_at", { ascending: false }),
        supabase.from("goal_milestones").select("*").eq("user_id", uid).order("sort_order"),
      ]);
      return { goals: goalsRes.data ?? [], milestones: msRes.data ?? [] };
    },
  });

  const goals = data?.goals ?? [];
  const milestones = data?.milestones ?? [];
  const activeCount = goals.filter((g) => g.status === "active").length;
  const maxAllowed = entitlement.limits.maxActiveGoals;
  const atLimit = maxAllowed !== null && activeCount >= maxAllowed;

  const createGoal = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || !title.trim()) return;
    const { error } = await supabase.from("goals").insert({
      user_id: user.id,
      title: title.trim(),
      target_date: targetDate || null,
    });
    if (error) {
      if (error.message.includes("FREE_GOAL_LIMIT")) {
        toast.error("Free plan allows up to 3 active goals. Upgrade to ASCEND Pro for unlimited goals.");
      } else {
        toast.error(error.message);
      }
      return;
    }
    setTitle("");
    setTargetDate("");
    toast.success("Goal created");
    await queryClient.invalidateQueries({ queryKey: ["goals-page", user.id] });
  };

  const syncGoalProgress = async (goalId: string) => {
    const { data: items } = await supabase.from("goal_milestones").select("is_completed").eq("goal_id", goalId);
    const list = items ?? [];
    if (list.length === 0) return;
    const done = list.filter((i) => i.is_completed).length;
    const pct = Math.round((done / list.length) * 100);
    await supabase
      .from("goals")
      .update({ progress: pct, status: pct === 100 ? "completed" : "active", updated_at: new Date().toISOString() })
      .eq("id", goalId);
  };

  const addMilestone = async (goalId: string) => {
    if (!user) return;
    const text = (milestoneInputs[goalId] ?? "").trim();
    if (!text) return;
    const { error } = await supabase.from("goal_milestones").insert({
      goal_id: goalId,
      user_id: user.id,
      title: text,
    });
    if (error) {
      toast.error(error.message);
      return;
    }
    setMilestoneInputs((prev) => ({ ...prev, [goalId]: "" }));
    await syncGoalProgress(goalId);
    await queryClient.invalidateQueries({ queryKey: ["goals-page", user.id] });
  };

  const toggleMilestone = async (id: string, goalId: string, done: boolean) => {
    if (!user) return;
    await supabase
      .from("goal_milestones")
      .update({ is_completed: !done, completed_at: !done ? new Date().toISOString() : null })
      .eq("id", id);
    await syncGoalProgress(goalId);
    await queryClient.invalidateQueries({ queryKey: ["goals-page", user.id] });
  };

  const deleteGoal = async (id: string) => {
    if (!user) return;
    await supabase.from("goals").delete().eq("id", id);
    await queryClient.invalidateQueries({ queryKey: ["goals-page", user.id] });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold">Goals & Milestones</h1>
          <p className="text-sm text-muted-foreground">
            Break ambitious outcomes into measurable milestones.
          </p>
        </div>
        <Badge variant={atLimit ? "destructive" : "secondary"} className="font-tabular">
          {maxAllowed !== null ? `${activeCount} / ${maxAllowed} Active Goals (Free)` : `${activeCount} Active Goals (Unlimited Pro)`}
        </Badge>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Create Goal</CardTitle>
          {atLimit && (
            <CardDescription className="flex items-center justify-between gap-2 text-destructive">
              <span>You reached the Free limit of 3 active goals.</span>
              <Link to="/pricing">
                <Button size="sm">
                  <Crown className="mr-1.5 h-3.5 w-3.5" /> Upgrade to Pro
                </Button>
              </Link>
            </CardDescription>
          )}
        </CardHeader>
        <CardContent>
          <form onSubmit={createGoal} className="grid gap-3 sm:grid-cols-12">
            <div className="space-y-1 sm:col-span-7">
              <Label htmlFor="goal-title">Goal title</Label>
              <Input
                id="goal-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Run a half-marathon under 1h 45m"
                required
                disabled={atLimit}
              />
            </div>
            <div className="space-y-1 sm:col-span-3">
              <Label htmlFor="goal-date">Target date</Label>
              <Input id="goal-date" type="date" value={targetDate} onChange={(e) => setTargetDate(e.target.value)} disabled={atLimit} />
            </div>
            <div className="flex items-end sm:col-span-2">
              <Button type="submit" className="w-full" disabled={atLimit}>
                <Plus className="mr-1 h-4 w-4" /> Add
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        {goals.length === 0 ? (
          <Card className="md:col-span-2">
            <CardContent className="py-10 text-center text-sm text-muted-foreground">
              No goals yet. Add your first goal above.
            </CardContent>
          </Card>
        ) : (
          goals.map((g) => {
            const gMilestones = milestones.filter((m) => m.goal_id === g.id);
            return (
              <Card key={g.id}>
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <CardTitle className="flex items-center gap-2 text-base">
                        <Target className="h-4 w-4 text-primary" />
                        {g.title}
                      </CardTitle>
                      <CardDescription>
                        {g.target_date ? `Target: ${g.target_date}` : "No target date"} · {g.status}
                      </CardDescription>
                    </div>
                    <Button variant="ghost" size="icon" onClick={() => deleteGoal(g.id)} aria-label={`Delete ${g.title}`}>
                      <Trash2 className="h-4 w-4 text-muted-foreground" />
                    </Button>
                  </div>
                  <div className="space-y-1 pt-2">
                    <div className="flex justify-between text-xs">
                      <span className="text-muted-foreground">Progress</span>
                      <span className="font-tabular font-semibold">{g.progress}%</span>
                    </div>
                    <Progress value={g.progress} className="h-2" />
                  </div>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="space-y-1.5">
                    {gMilestones.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => toggleMilestone(m.id, g.id, m.is_completed)}
                        className="flex w-full items-center gap-2 rounded-md px-2 py-1 text-left text-sm hover:bg-surface-subtle"
                      >
                        {m.is_completed ? (
                          <CheckCircle2 className="h-4 w-4 text-success" />
                        ) : (
                          <Circle className="h-4 w-4 text-muted-foreground" />
                        )}
                        <span className={m.is_completed ? "line-through text-muted-foreground" : ""}>{m.title}</span>
                      </button>
                    ))}
                  </div>
                  <div className="flex gap-2">
                    <Input
                      placeholder="Add milestone..."
                      value={milestoneInputs[g.id] ?? ""}
                      onChange={(e) => setMilestoneInputs((p) => ({ ...p, [g.id]: e.target.value }))}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          void addMilestone(g.id);
                        }
                      }}
                    />
                    <Button type="button" size="sm" variant="outline" onClick={() => addMilestone(g.id)}>
                      Add
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })
        )}
      </div>
    </div>
  );
}