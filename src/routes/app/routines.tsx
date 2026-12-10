import { useState, type FormEvent } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { CheckCircle2, Circle, Clock, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";

export const Route = createFileRoute("/app/routines")({
  head: () => ({
    meta: [
      { title: "Routines — ASCEND" },
      { name: "description", content: "Build structured morning, afternoon, and evening routines." },
      { property: "og:title", content: "Routines — ASCEND" },
      { property: "og:description", content: "Build structured morning, afternoon, and evening routines." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: RoutinesPage,
});

function RoutinesPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const todayStr = format(new Date(), "yyyy-MM-dd");

  const [title, setTitle] = useState("");
  const [timeOfDay, setTimeOfDay] = useState<"morning" | "afternoon" | "evening" | "custom">("morning");
  const [scheduledTime, setScheduledTime] = useState("07:00");
  const [stepInputs, setStepInputs] = useState<Record<string, string>>({});

  const { data } = useQuery({
    queryKey: ["routines-page", user?.id],
    enabled: Boolean(user?.id),
    queryFn: async () => {
      const uid = user!.id;
      const [rRes, iRes] = await Promise.all([
        supabase.from("routines").select("*").eq("user_id", uid).order("scheduled_time"),
        supabase.from("routine_items").select("*").eq("user_id", uid).order("sort_order"),
      ]);
      return { routines: rRes.data ?? [], items: iRes.data ?? [] };
    },
  });

  const routines = data?.routines ?? [];
  const items = data?.items ?? [];

  const createRoutine = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || !title.trim()) return;
    const { error } = await supabase.from("routines").insert({
      user_id: user.id,
      title: title.trim(),
      time_of_day: timeOfDay,
      scheduled_time: scheduledTime,
    });
    if (error) toast.error(error.message);
    else {
      setTitle("");
      toast.success("Routine created");
      await queryClient.invalidateQueries({ queryKey: ["routines-page", user.id] });
    }
  };

  const addStep = async (routineId: string) => {
    if (!user) return;
    const step = (stepInputs[routineId] ?? "").trim();
    if (!step) return;
    await supabase.from("routine_items").insert({
      routine_id: routineId,
      user_id: user.id,
      title: step,
      duration_minutes: 10,
    });
    setStepInputs((p) => ({ ...p, [routineId]: "" }));
    await queryClient.invalidateQueries({ queryKey: ["routines-page", user.id] });
  };

  const toggleStep = async (id: string, doneToday: boolean) => {
    if (!user) return;
    await supabase
      .from("routine_items")
      .update({ completed_today_date: doneToday ? null : todayStr })
      .eq("id", id);
    await queryClient.invalidateQueries({ queryKey: ["routines-page", user.id] });
  };

  const deleteRoutine = async (id: string) => {
    if (!user) return;
    await supabase.from("routines").delete().eq("id", id);
    await queryClient.invalidateQueries({ queryKey: ["routines-page", user.id] });
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Routines</h1>
        <p className="text-sm text-muted-foreground">
          Chain repeatable daily sequences for mornings, workdays, and evening wind-downs.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">New Routine</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={createRoutine} className="grid gap-3 sm:grid-cols-12">
            <div className="space-y-1 sm:col-span-5">
              <Label htmlFor="routine-title">Routine name</Label>
              <Input id="routine-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Morning Launchpad" required />
            </div>
            <div className="space-y-1 sm:col-span-3">
              <Label>Time of day</Label>
              <Select value={timeOfDay} onValueChange={(v) => setTimeOfDay(v as "morning" | "afternoon" | "evening" | "custom")}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="morning">Morning</SelectItem>
                  <SelectItem value="afternoon">Afternoon</SelectItem>
                  <SelectItem value="evening">Evening</SelectItem>
                  <SelectItem value="custom">Custom</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1 sm:col-span-2">
              <Label htmlFor="routine-time">Start time</Label>
              <Input id="routine-time" type="time" value={scheduledTime} onChange={(e) => setScheduledTime(e.target.value)} />
            </div>
            <div className="flex items-end sm:col-span-2">
              <Button type="submit" className="w-full">
                <Plus className="mr-1 h-4 w-4" /> Add
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        {routines.length === 0 ? (
          <Card className="md:col-span-2">
            <CardContent className="py-10 text-center text-sm text-muted-foreground">
              No routines yet. Create one above to structure your day.
            </CardContent>
          </Card>
        ) : (
          routines.map((r) => {
            const rItems = items.filter((i) => i.routine_id === r.id);
            const totalMin = rItems.reduce((s, i) => s + i.duration_minutes, 0);
            return (
              <Card key={r.id}>
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between">
                    <div>
                      <CardTitle className="flex items-center gap-2 text-base">
                        <Clock className="h-4 w-4 text-primary" />
                        {r.title}
                      </CardTitle>
                      <CardDescription>
                        {r.time_of_day} · {r.scheduled_time} · {totalMin} min total
                      </CardDescription>
                    </div>
                    <Button variant="ghost" size="icon" onClick={() => deleteRoutine(r.id)} aria-label={`Delete ${r.title}`}>
                      <Trash2 className="h-4 w-4 text-muted-foreground" />
                    </Button>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="space-y-1.5">
                    {rItems.map((i) => {
                      const doneToday = i.completed_today_date === todayStr;
                      return (
                        <button
                          key={i.id}
                          type="button"
                          onClick={() => toggleStep(i.id, doneToday)}
                          className="flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left text-sm hover:bg-surface-subtle"
                        >
                          <span className="flex items-center gap-2">
                            {doneToday ? (
                              <CheckCircle2 className="h-4 w-4 text-success" />
                            ) : (
                              <Circle className="h-4 w-4 text-muted-foreground" />
                            )}
                            <span className={doneToday ? "line-through text-muted-foreground" : ""}>{i.title}</span>
                          </span>
                          <span className="font-tabular text-xs text-muted-foreground">{i.duration_minutes}m</span>
                        </button>
                      );
                    })}
                  </div>
                  <div className="flex gap-2">
                    <Input
                      placeholder="Add routine step..."
                      value={stepInputs[r.id] ?? ""}
                      onChange={(e) => setStepInputs((p) => ({ ...p, [r.id]: e.target.value }))}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          void addStep(r.id);
                        }
                      }}
                    />
                    <Button type="button" size="sm" variant="outline" onClick={() => addStep(r.id)}>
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