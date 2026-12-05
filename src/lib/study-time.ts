export function formatStudyTime(value: string | Date | null | undefined, timezone: string) {
  if (!value) return "—";
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-US", { timeZone: timezone, month: "2-digit", day: "2-digit", year: "numeric", hour: "numeric", minute: "2-digit", hour12: true }).format(date);
}
export function studyDateKey(value: string | Date, timezone: string) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date(value));
  const part = (type: string) => parts.find((p) => p.type === type)!.value;
  return `${part("year")}-${part("month")}-${part("day")}`;
}
// assignedFor and DOB encode a calendar date in UTC, not an instant in time.
export function calendarDate(value: string | Date) {
  return new Date(value).toISOString().slice(0, 10);
}

export function formatCalendarDate(value: string | Date | null | undefined) {
  if (!value) return "—";
  const key = value instanceof Date ? calendarDate(value) : value.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) return "—";
  const [year, month, day] = key.split("-");
  return `${month}/${day}/${year}`;
}

export function calendarDayInstant(key: string, timezone: string) {
  const target = Date.parse(`${key}T00:00:00Z`);
  if (!Number.isFinite(target)) throw new Error("Invalid study date");
  let guess = target;
  const formatter = new Intl.DateTimeFormat("en-US", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" });
  for (let attempt = 0; attempt < 4; attempt++) {
    const parts = formatter.formatToParts(new Date(guess));
    const n = (type: string) => Number(parts.find((part) => part.type === type)?.value);
    const local = Date.UTC(n("year"), n("month") - 1, n("day"), n("hour"), n("minute"), n("second"));
    const delta = target - local;
    if (!delta) break;
    guess += delta;
  }
  return new Date(guess);
}
export function studyDayRange(now: Date, timezone: string) {
  const key = studyDateKey(now, timezone);
  const next = new Date(Date.parse(`${key}T00:00:00Z`) + 86400000).toISOString().slice(0, 10);
  return { gte: calendarDayInstant(key, timezone), lt: calendarDayInstant(next, timezone) };
}
