import { calendarDayInstant } from "./study-time";
export function isFilterDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value < "1900-01-01" || value > "9998-12-31") return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
export function dateInputValue(value: string) {
  if (!isFilterDate(value)) return value;
  const [year, month, day] = value.split("-"); return `${month}/${day}/${year}`;
}
export function parseDateInput(value: string) {
  const digits = value.replace(/\D/g, "").slice(0, 8);
  const display = digits.length > 4 ? `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}` : digits.length > 2 ? `${digits.slice(0, 2)}/${digits.slice(2)}` : digits;
  if (display.length !== 10) return display;
  const [month, day, year] = display.split("/");
  const iso = `${year}-${month}-${day}`;
  return isFilterDate(iso) ? iso : display;
}
export function filterDateError(start: string, end: string) {
  if ((start && !isFilterDate(start)) || (end && !isFilterDate(end))) return "Enter valid dates as MM/DD/YYYY, or clear the dates.";
  if (start && end && start > end) return "From must be on or before To.";
  return "";
}
export function apiDateRange(start: string | null, end: string | null, timezone: string, calendarOnly = false) {
  const error = filterDateError(start || "", end || "");
  if (error) throw new Error(error);
  const result: { gte?: Date; lt?: Date } = {};
  const boundary = (key: string) => calendarOnly ? new Date(`${key}T00:00:00Z`) : calendarDayInstant(key, timezone);
  if (start) result.gte = boundary(start);
  if (end) {
    const nextDay = new Date(Date.parse(`${end}T00:00:00Z`) + 86400000).toISOString().slice(0, 10);
    result.lt = boundary(nextDay);
  }
  return result;
}
