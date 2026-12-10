import { format, subDays } from "date-fns";
import { Check, Flame } from "lucide-react";
import { Link } from "@tanstack/react-router";
import type { HabitLogRecord } from "@/lib/scoring";

interface StreakSpotlightCardProps {
  currentStreak: number;
  longestStreak: number;
  habitLogs: HabitLogRecord[];
  showAction?: boolean;
}

export function StreakSpotlightCard({
  currentStreak,
  longestStreak,
  habitLogs,
  showAction = true,
}: StreakSpotlightCardProps) {
  const loggedDates = new Set(habitLogs.map((l) => l.log_date));
  const today = new Date();
  const last7Days = Array.from({ length: 7 }, (_, idx) => {
    const date = subDays(today, 6 - idx);
    const key = format(date, "yyyy-MM-dd");
    return {
      key,
      label: format(date, "EEE"),
      completed: loggedDates.has(key),
      isToday: idx === 6,
    };
  });

  return (
    <div className="obsidian-spotlight relative flex flex-col items-center justify-between overflow-hidden rounded-2xl p-6 text-center">
      <div className="flex flex-col items-center">
        <div className="bg-violet-gradient relative flex h-16 w-16 items-center justify-center rounded-full">
          <Flame className="h-8 w-8 text-primary-foreground" />
        </div>

        <div className="mt-4 flex items-center gap-3">
          <span className="h-px w-8 bg-obsidian-border" />
          <span className="font-tabular text-4xl font-bold tracking-tight text-primary-glow">
            {currentStreak}
          </span>
          <span className="h-px w-8 bg-obsidian-border" />
        </div>

        <p className="mt-1 text-base font-semibold text-primary-glow">
          {currentStreak === 1 ? "Day Streak" : "Days Streak"}
        </p>
        <p className="mt-1 max-w-[230px] text-xs leading-relaxed text-obsidian-muted">
          Best record: <span className="font-tabular text-obsidian-foreground">{longestStreak}d</span>.
          Log at least one habit daily to keep your momentum alive.
        </p>
      </div>

      <div className="mt-5 w-full rounded-xl border border-obsidian-border bg-obsidian-card/80 px-3 py-3">
        <div className="grid grid-cols-7 gap-1.5">
          {last7Days.map((day) => (
            <div key={day.key} className="flex flex-col items-center gap-1.5">
              <span
                className={`flex h-7 w-7 items-center justify-center rounded-full border text-xs transition-colors ${
                  day.completed
                    ? "border-transparent bg-obsidian-foreground text-obsidian"
                    : day.isToday
                      ? "border-primary-glow/70 bg-transparent text-obsidian-muted"
                      : "border-obsidian-border bg-transparent text-obsidian-muted"
                }`}
              >
                {day.completed && <Check className="h-3.5 w-3.5 stroke-[2.5]" />}
              </span>
              <span
                className={`text-[10px] ${
                  day.completed || day.isToday ? "font-medium text-obsidian-foreground" : "text-obsidian-muted"
                }`}
              >
                {day.label}
              </span>
            </div>
          ))}
        </div>
      </div>

      {showAction && (
        <Link
          to="/app/habits"
          className="btn-luminous mt-4 inline-flex h-9 w-full items-center justify-center rounded-full px-4 text-xs font-semibold transition-all"
        >
          Log Today&apos;s Habits
        </Link>
      )}
    </div>
  );
}