import { calendarDate, studyDateKey } from "./study-time";
export function adherenceSummary(sessions: { assignedFor: Date; status: string; sessionStartedAt: Date | null; sessionCompletedAt: Date | null }[], planned: { plannedFor: Date }[], timezone: string, now = new Date()) {
  const today = studyDateKey(now, timezone);
  const completed = sessions.filter((session) => session.status === "REDEEMED");
  const completedDates = new Set(completed.map((session) => calendarDate(session.assignedFor)));
  const due = planned.filter((plan) => calendarDate(plan.plannedFor) <= today);
  const missed = due.filter((plan) => calendarDate(plan.plannedFor) < today && !completedDates.has(calendarDate(plan.plannedFor)));
  const durations = completed.flatMap((session) => {
    if (!session.sessionStartedAt || !session.sessionCompletedAt) return [];
    const milliseconds = session.sessionCompletedAt.getTime() - session.sessionStartedAt.getTime();
    return milliseconds >= 0 ? [milliseconds / 60000] : [];
  });
  return { completed: completed.length, expected: planned.length ? due.length : null, completedExpected: due.filter((plan) => completedDates.has(calendarDate(plan.plannedFor))).length,
    missedDates: missed.map((plan) => calendarDate(plan.plannedFor)), upcoming: planned.length - due.length,
    averageMinutes: durations.length ? Math.round(durations.reduce((a, b) => a + b, 0) / durations.length) : null };
}
export function validPlannedDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.getUTCFullYear() >= 1900 && calendarDate(date) === value;
}
