import { describe, it, expect } from "vitest";
import { calculateProductivityScore, calculateStreaks, buildAnalyticsSeries } from "@/lib/scoring";

describe("ASCEND transparent productivity scoring", () => {
  const refDate = new Date("2026-12-06T12:00:00Z");

  it("calculates fair completion ratios without rewarding excessive uncompleted tasks", () => {
    const baseHabits = [
      { id: "h1", title: "Read", is_active: true, target_days: [1, 2, 3, 4, 5, 6, 7], created_at: "2026-11-01" },
    ];
    const baseLogs = [
      { id: "l1", habit_id: "h1", log_date: "2026-12-06", completed_hour: 8 },
    ];

    const fewTasks = [
      { id: "t1", title: "Ship feature", due_date: "2026-12-06", status: "completed", completed_at: "2026-12-06T10:00:00Z", scheduled_start: "09:00" },
    ];
    const bloatedTasks = [
      ...fewTasks,
      { id: "t2", title: "Extra 1", due_date: "2026-12-06", status: "todo", completed_at: null, scheduled_start: null },
      { id: "t3", title: "Extra 2", due_date: "2026-12-06", status: "todo", completed_at: null, scheduled_start: null },
      { id: "t4", title: "Extra 3", due_date: "2026-12-06", status: "todo", completed_at: null, scheduled_start: null },
    ];

    const cleanScore = calculateProductivityScore({
      habits: baseHabits,
      habitLogs: baseLogs,
      tasks: fewTasks,
      goals: [],
      periodDays: 1,
      referenceDate: refDate,
    });
    const bloatedScore = calculateProductivityScore({
      habits: baseHabits,
      habitLogs: baseLogs,
      tasks: bloatedTasks,
      goals: [],
      periodDays: 1,
      referenceDate: refDate,
    });

    expect(cleanScore.overall).toBe(100);
    expect(bloatedScore.overall).toBeLessThan(cleanScore.overall);
    expect(bloatedScore.taskRate).toBe(25);
  });

  it("computes current and longest streaks accurately from habit logs", () => {
    const logs = [
      { id: "1", habit_id: "h1", log_date: "2026-11-20", completed_hour: 7 },
      { id: "2", habit_id: "h1", log_date: "2026-11-21", completed_hour: 7 },
      { id: "3", habit_id: "h1", log_date: "2026-11-22", completed_hour: 7 },
      { id: "4", habit_id: "h1", log_date: "2026-11-23", completed_hour: 7 },
      { id: "5", habit_id: "h1", log_date: "2026-12-05", completed_hour: 9 },
      { id: "6", habit_id: "h1", log_date: "2026-12-06", completed_hour: 9 },
    ];

    const { currentStreak, longestStreak } = calculateStreaks(logs, refDate);
    expect(currentStreak).toBe(2);
    expect(longestStreak).toBe(4);
  });

  it("builds weekday and hourly series from actual records only", () => {
    const habits = [
      { id: "h1", title: "Run", is_active: true, target_days: [1, 2, 3, 4, 5, 6, 7], created_at: "2026-12-01" },
    ];
    const logs = [
      { id: "1", habit_id: "h1", log_date: "2026-12-06", completed_hour: 7 },
      { id: "2", habit_id: "h1", log_date: "2026-12-05", completed_hour: 7 },
    ];
    const series = buildAnalyticsSeries({
      habits,
      habitLogs: logs,
      tasks: [],
      periodDays: 7,
      referenceDate: refDate,
    });

    expect(series.dailyTrend).toHaveLength(7);
    expect(series.hourly[7]?.completions).toBe(2);
    expect(series.habitRanking[0]?.completions).toBe(2);
  });
});