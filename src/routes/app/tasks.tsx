import { useState, type FormEvent } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { CheckCircle2, Circle, FolderPlus, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";

export const Route = createFileRoute("/app/tasks")({
  head: () => ({
    meta: [
      { title: "Tasks & Planner — ASCEND" },
      { name: "description", content: "Manage tasks, time-blocks, categories, and planning templates." },
      { property: "og:title", content: "Tasks & Planner — ASCEND" },
      { property: "og:description", content: "Manage tasks, time-blocks, categories, and planning templates." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: TasksPage,
});

function TasksPage() {
  const { user, entitlement } = useAuth();
  const queryClient = useQueryClient();
  const todayStr = format(new Date(), "yyyy-MM-dd");

  const [title, setTitle] = useState("");
  const [dueDate, setDueDate] = useState(todayStr);
  const [startTime, setStartTime] = useState("");
  const [endTime, setEndTime] = useState("");
  const [priority, setPriority] = useState<"low" | "medium" | "high">("medium");
  const [recurrence, setRecurrence] = useState<"none" | "daily" | "weekly" | "monthly">("none");
  const [categoryId, setCategoryId] = useState<string>("none");
  const [newCategory, setNewCategory] = useState("");
  const [filter, setFilter] = useState<"all" | "todo" | "completed">("all");

  const { data } = useQuery({
    queryKey: ["tasks-page", user?.id],
    enabled: Boolean(user?.id),
    queryFn: async () => {
      const uid = user!.id;
      const [tasksRes, catsRes] = await Promise.all([
        supabase.from("tasks").select("*").eq("user_id", uid).order("due_date", { ascending: true }),
        supabase.from("task_categories").select("*").eq("user_id", uid).order("name"),
      ]);
      return { tasks: tasksRes.data ?? [], categories: catsRes.data ?? [] };
    },
  });

  const tasks = (data?.tasks ?? []).filter((t) => (filter === "all" ? true : t.status === filter));
  const categories = data?.categories ?? [];
  const catMap = new Map(categories.map((c) => [c.id, c.name]));

  const addTask = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || !title.trim()) return;
    const { error } = await supabase.from("tasks").insert({
      user_id: user.id,
      title: title.trim(),
      due_date: dueDate || null,
      scheduled_start: startTime || null,
      scheduled_end: endTime || null,
      priority,
      recurrence: entitlement.isPro ? recurrence : "none",
      category_id: categoryId === "none" ? null : categoryId,
    });
    if (error) toast.error(error.message);
    else {
      setTitle("");
      setStartTime("");
      setEndTime("");
      toast.success("Task scheduled");
      await queryClient.invalidateQueries({ queryKey: ["tasks-page", user.id] });
    }
  };

  const addCategory = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || !newCategory.trim()) return;
    if (!entitlement.isPro && categories.length >= 3) {
      toast.error("Free plan supports up to 3 categories. Upgrade to Pro for unlimited categories.");
      return;
    }
    const { error } = await supabase.from("task_categories").insert({
      user_id: user.id,
      name: newCategory.trim(),
    });
    if (error) toast.error(error.message);
    else {
      setNewCategory("");
      toast.success("Category created");
      await queryClient.invalidateQueries({ queryKey: ["tasks-page", user.id] });
    }
  };

  const toggleTask = async (id: string, status: string, taskTitle: string) => {
    if (!user) return;
    const next = status === "completed" ? "todo" : "completed";
    await supabase
      .from("tasks")
      .update({
        status: next,
        completed_at: next === "completed" ? new Date().toISOString() : null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", id);
    if (next === "completed") {
      await supabase.from("xp_transactions").insert({
        user_id: user.id,
        amount: 10,
        source_type: "task",
        source_id: id,
        description: `Completed task: ${taskTitle}`,
      });
    }
    await queryClient.invalidateQueries({ queryKey: ["tasks-page", user.id] });
    await queryClient.invalidateQueries({ queryKey: ["xp-total", user.id] });
  };

  const deleteTask = async (id: string) => {
    if (!user) return;
    await supabase.from("tasks").delete().eq("id", id);
    await queryClient.invalidateQueries({ queryKey: ["tasks-page", user.id] });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold">Tasks & Daily Planner</h1>
          <p className="text-sm text-muted-foreground">
            Schedule tasks with time blocks, priorities, and custom categories.
          </p>
        </div>
        <div className="flex gap-1.5">
          {(["all", "todo", "completed"] as const).map((f) => (
            <Button key={f} size="sm" variant={filter === f ? "default" : "outline"} onClick={() => setFilter(f)}>
              {f === "all" ? "All" : f === "todo" ? "Open" : "Done"}
            </Button>
          ))}
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">New Task / Time Block</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={addTask} className="grid gap-3 sm:grid-cols-12">
            <div className="space-y-1 sm:col-span-4">
              <Label htmlFor="task-title">Task</Label>
              <Input id="task-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Prepare weekly review" required />
            </div>
            <div className="space-y-1 sm:col-span-2">
              <Label htmlFor="task-due">Due date</Label>
              <Input id="task-due" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
            </div>
            <div className="space-y-1 sm:col-span-2">
              <Label htmlFor="task-start">Start</Label>
              <Input id="task-start" type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} />
            </div>
            <div className="space-y-1 sm:col-span-2">
              <Label htmlFor="task-end">End</Label>
              <Input id="task-end" type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} />
            </div>
            <div className="space-y-1 sm:col-span-2">
              <Label>Priority</Label>
              <Select value={priority} onValueChange={(v) => setPriority(v as "low" | "medium" | "high")}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="low">Low</SelectItem>
                  <SelectItem value="medium">Medium</SelectItem>
                  <SelectItem value="high">High</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1 sm:col-span-4">
              <Label>Category</Label>
              <Select value={categoryId} onValueChange={setCategoryId}>
                <SelectTrigger><SelectValue placeholder="No category" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">No category</SelectItem>
                  {categories.map((c) => (
                    <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1 sm:col-span-4">
              <Label>Recurrence {!entitlement.isPro && "(Pro)"}</Label>
              <Select
                value={recurrence}
                onValueChange={(v) => setRecurrence(v as "none" | "daily" | "weekly" | "monthly")}
                disabled={!entitlement.isPro}
              >
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">One-time</SelectItem>
                  <SelectItem value="daily">Daily</SelectItem>
                  <SelectItem value="weekly">Weekly</SelectItem>
                  <SelectItem value="monthly">Monthly</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-end sm:col-span-4">
              <Button type="submit" className="w-full">
                <Plus className="mr-1.5 h-4 w-4" /> Add Task
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-2.5 lg:col-span-2">
          {tasks.length === 0 ? (
            <Card>
              <CardContent className="py-10 text-center text-sm text-muted-foreground">
                No tasks match this filter.
              </CardContent>
            </Card>
          ) : (
            tasks.map((t) => {
              const done = t.status === "completed";
              return (
                <Card key={t.id}>
                  <CardContent className="flex items-center justify-between gap-3 py-3.5">
                    <div className="flex items-center gap-3">
                      <button type="button" onClick={() => toggleTask(t.id, t.status, t.title)} aria-label={`Toggle ${t.title}`}>
                        {done ? (
                          <CheckCircle2 className="h-5 w-5 text-success" />
                        ) : (
                          <Circle className="h-5 w-5 text-muted-foreground" />
                        )}
                      </button>
                      <div>
                        <p className={`text-sm font-medium ${done ? "line-through text-muted-foreground" : ""}`}>
                          {t.title}
                        </p>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                          {t.due_date && <span className="font-tabular">{t.due_date}</span>}
                          {t.scheduled_start && (
                            <span className="font-tabular">
                              {t.scheduled_start}{t.scheduled_end ? `–${t.scheduled_end}` : ""}
                            </span>
                          )}
                          {t.category_id && catMap.has(t.category_id) && (
                            <Badge variant="secondary" className="text-[10px]">{catMap.get(t.category_id)}</Badge>
                          )}
                          <Badge variant={t.priority === "high" ? "destructive" : "outline"} className="text-[10px]">
                            {t.priority}
                          </Badge>
                        </div>
                      </div>
                    </div>
                    <Button variant="ghost" size="icon" onClick={() => deleteTask(t.id)} aria-label={`Delete ${t.title}`}>
                      <Trash2 className="h-4 w-4 text-muted-foreground" />
                    </Button>
                  </CardContent>
                </Card>
              );
            })
          )}
        </div>

        <Card className="h-fit">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <FolderPlus className="h-4 w-4 text-primary" /> Categories
            </CardTitle>
            <CardDescription>
              {entitlement.isPro ? "Unlimited categories" : `${categories.length} / 3 on Free`}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <form onSubmit={addCategory} className="flex gap-2">
              <Input value={newCategory} onChange={(e) => setNewCategory(e.target.value)} placeholder="Deep Work" required />
              <Button type="submit" size="sm">Add</Button>
            </form>
            <div className="flex flex-wrap gap-1.5">
              {categories.map((c) => (
                <Badge key={c.id} variant="secondary">{c.name}</Badge>
              ))}
            </div>
            {!entitlement.isPro && (
              <Link to="/pricing" className="block pt-1 text-xs text-primary hover:underline">
                Unlock unlimited categories & recurring schedules →
              </Link>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}