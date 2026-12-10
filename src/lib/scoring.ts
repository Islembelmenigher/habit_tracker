import { format, subDays, parseISO, getDay, differenceInCalendarDays } from "date-fns";

export interface HabitRecord {
  id: string;
  title: string;
  is_active: boolean;
  target_days: number[];
  created_at: string;
}

export interface HabitLogRecord {
  id: string;
  habit_id: string;
  log_date: string;
  completed_hour: number;
}

export interface TaskRecord {
  id: string;
  title: string;
  due_date: string | null;
  status: string;
  completed_at: string | null;
  scheduled_start: string | null;
}

export interface GoalRecord {
  id: string;
  title: string;
  progress: number;
  status: string;
}

export interface RoutineItemRecord {
  id: string;
  completed_today_date: string | null;
}

export interface ScoreBreakdown {
  overall: number;
  habitRate: number;
  taskRate: number;
  goalRate: number;
  scheduledRate: number;
  weights: { habits: number; tasks: number; goals: number; scheduled: number };
  completedHabits: number;
  expectedHabits: number;
  completedTasks: number;
  totalTasksInPeriod: number;
  completedScheduled: number;
  totalScheduled: number;
}

/**
 * Transparent, fair productivity scoring algorithm (0–100).
 * Uses completion ratios rather than raw item counts so creating excessive
 * tasks or habits never inflates the score. Only active categories contribute
 * weight; empty categories re-normalize transparently.
 */
export function calculateProductivityScore(params: {
  habits: HabitRecord[];
  habitLogs: HabitLogRecord[];
  tasks: TaskRecord[];
  goals: GoalRecord[];
  periodDays: number;
  referenceDate?: Date;
}): ScoreBreakdown {
  const ref = params.referenceDate ?? new Date();
  const startStr = format(subDays(ref, params.periodDays - 1), "yyyy-MM-dd");
  const endStr = format(ref, "yyyy-MM-dd");

  const activeHabits = params.habits.filter((h) => h.is_active);
  let expectedHabits = 0;
  for (let i = 0; i < params.periodDays; i++) {
    const d = subDays(ref, i);
    const isoDay = getDay(d) === 0 ? 7 : getDay(d); // 1=Mon..7=Sun
    for (const h of activeHabits) {
      const days = h.target_days.length > 0 ? h.target_days : [1, 2, 3, 4, 5, 6, 7];
      if (days.includes(isoDay)) expectedHabits += 1;
    }
  }

  const activeHabitIds = new Set(activeHabits.map((h) => h.id));
  const completedHabits = params.habitLogs.filter(
    (l) => activeHabitIds.has(l.habit_id) && l.log_date >= startStr && l.log_date <= endStr,
  ).length;

  const habitRate =
    expectedHabits > 0 ? Math.min(100, Math.round((completedHabits / expectedHabits) * 100)) : 0;

  const periodTasks = params.tasks.filter((t) => {
    if (t.due_date) return t.due_date >= startStr && t.due_date <= endStr;
    if (t.completed_at) {
      const cDate = t.completed_at.slice(0, 10);
      return cDate >= startStr && cDate <= endStr;
    }
    return false;
  });
  const completedTasks = periodTasks.filter((t) => t.status === "completed").length;
  const taskRate =
    periodTasks.length > 0 ? Math.round((completedTasks / periodTasks.length) * 100) : 0;

  const scheduledTasks = periodTasks.filter((t) => Boolean(t.scheduled_start));
  const completedScheduled = scheduledTasks.filter((t) => t.status === "completed").length;
  const scheduledRate =
    scheduledTasks.length > 0
      ? Math.round((completedScheduled / scheduledTasks.length) * 100)
      : taskRate;

  const trackedGoals = params.goals.filter((g) => g.status !== "archived");
  const goalRate =
    trackedGoals.length > 0
      ? Math.round(trackedGoals.reduce((acc, g) => acc + Math.max(0, Math.min(100, g.progress)), 0) / trackedGoals.length)
      : 0;

  // Base weights: Habits 40%, Tasks 30%, Scheduled execution 15%, Goals 15%
  const parts: Array<{ value: number; weight: number; active: boolean }> = [
    { value: habitRate, weight: 40, active: expectedHabits > 0 },
    { value: taskRate, weight: 30, active: periodTasks.length > 0 },
    { value: scheduledRate, weight: 15, active: scheduledTasks.length > 0 },
    { value: goalRate, weight: 15, active: trackedGoals.length > 0 },
  ];

  const activeWeightSum = parts.filter((p) => p.active).reduce((s, p) => s + p.weight, 0);
  const overall =
    activeWeightSum > 0
      ? Math.round(
          parts
            .filter((p) => p.active)
            .reduce((s, p) => s + p.value * (p.weight / activeWeightSum), 0),
        )
      : 0;

  return {
    overall,
    habitRate,
    taskRate,
    goalRate,
    scheduledRate,
    weights: { habits: 40, tasks: 30, scheduled: 15, goals: 15 },
    completedHabits,
    expectedHabits,
    completedTasks,
    totalTasksInPeriod: periodTasks.length,
    completedScheduled,
    totalScheduled: scheduledTasks.length,
  };
}

export function calculateStreaks(
  habitLogs: HabitLogRecord[],
  referenceDate: Date = new Date(),
): { currentStreak: number; longestStreak: number } {
  if (habitLogs.length === 0) return { currentStreak: 0, longestStreak: 0 };

  const uniqueDates = Array.from(new Set(habitLogs.map((l) => l.log_date))).sort();
  let longestStreak = 1;
  let run = 1;

  for (let i = 1; i < uniqueDates.length; i++) {
    const prev = parseISO(uniqueDates[i - 1]!);
    const curr = parseISO(uniqueDates[i]!);
    if (differenceInCalendarDays(curr, prev) === 1) {
      run += 1;
      if (run > longestStreak) longestStreak = run;
    } else {
      run = 1;
    }
  }

  const todayStr = format(referenceDate, "yyyy-MM-dd");
  const yesterdayStr = format(subDays(referenceDate, 1), "yyyy-MM-dd");
  const dateSet = new Set(uniqueDates);

  let currentStreak = 0;
  let cursor = dateSet.has(todayStr)
    ? referenceDate
    : dateSet.has(yesterdayStr)
      ? subDays(referenceDate, 1)
      : null;

  while (cursor && dateSet.has(format(cursor, "yyyy-MM-dd"))) {
    currentStreak += 1;
    cursor = subDays(cursor, 1);
  }

  return { currentStreak, longestStreak };
}

export function buildAnalyticsSeries(params: {
  habits: HabitRecord[];
  habitLogs: HabitLogRecord[];
  tasks: TaskRecord[];
  periodDays: number;
  referenceDate?: Date;
}) {
  const ref = params.referenceDate ?? new Date();
  const startStr = format(subDays(ref, params.periodDays - 1), "yyyy-MM-dd");
  const endStr = format(ref, "yyyy-MM-dd");

  const logsByDate = new Map<string, number>();
  for (const log of params.habitLogs) {
    if (log.log_date >= startStr && log.log_date <= endStr) {
      logsByDate.set(log.log_date, (logsByDate.get(log.log_date) ?? 0) + 1);
    }
  }

  const tasksByDate = new Map<string, number>();
  for (const task of params.tasks) {
    if (task.status === "completed" && task.completed_at) {
      const d = task.completed_at.slice(0, 10);
      if (d >= startStr && d <= endStr) {
        tasksByDate.set(d, (tasksByDate.get(d) ?? 0) + 1);
      }
    }
  }

  const dailyTrend: Array<{ date: string; label: string; habits: number; tasks: number; total: number }> = [];
  for (let i = params.periodDays - 1; i >= 0; i--) {
    const d = subDays(ref, i);
    const key = format(d, "yyyy-MM-dd");
    const hCount = logsByDate.get(key) ?? 0;
    const tCount = tasksByDate.get(key) ?? 0;
    dailyTrend.push({
      date: key,
      label: format(d, params.periodDays <= 14 ? "EEE d" : "MMM d"),
      habits: hCount,
      tasks: tCount,
      total: hCount + tCount,
    });
  }

  const weekdayNames = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const weekdayTotals = [0, 0, 0, 0, 0, 0, 0];
  for (const log of params.habitLogs) {
    if (log.log_date >= startStr && log.log_date <= endStr) {
      const idx = (getDay(parseISO(log.log_date)) + 6) % 7;
      weekdayTotals[idx] = (weekdayTotals[idx] ?? 0) + 1;
    }
  }
  const weekdays = weekdayNames.map((name, i) => ({ name, completions: weekdayTotals[i] ?? 0 }));

  const hourBuckets = new Array<number>(24).fill(0);
  for (const log of params.habitLogs) {
    if (log.log_date >= startStr && log.log_date <= endStr) {
      const h = Math.max(0, Math.min(23, log.completed_hour));
      hourBuckets[h] = (hourBuckets[h] ?? 0) + 1;
    }
  }
  const hourly = hourBuckets.map((count, hour) => ({
    hour: `${String(hour).padStart(2, "0")}:00`,
    completions: count,
  }));

  const habitRanking = params.habits
    .map((h) => {
      const completions = params.habitLogs.filter(
        (l) => l.habit_id === h.id && l.log_date >= startStr && l.log_date <= endStr,
      ).length;
      const rate = Math.min(100, Math.round((completions / Math.max(1, params.periodDays)) * 100));
      return { id: h.id, title: h.title, completions, rate, is_active: h.is_active };
    })
    .sort((a, b) => b.completions - a.completions);

  return { dailyTrend, weekdays, hourly, habitRanking };
}