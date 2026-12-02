import { getStudyTimezone } from "./patientCode";

export function csvCell(value: unknown): string {
  let text = value === null || value === undefined ? "" : String(value);
  // Also cover leading whitespace/control characters before spreadsheet formulas.
  if (/^[\s\u0000-\u001f]*[=+\-@]/.test(text) || /^[\t\r\n]/.test(text)) text = "'" + text;
  return `"${text.replace(/"/g, '""')}"`;
}
export function toCsv(rows: Record<string, unknown>[]) {
  const columns = [...new Set(rows.flatMap((row) => Object.keys(row)))];
  return [columns.map(csvCell).join(","), ...rows.map((row) =>
    columns.map((key) => csvCell(row[key])).join(","))].join("\r\n");
}
function flatten(value: Record<string, unknown>, timezone: string, prefix = ""): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (item && typeof item === "object" && !Array.isArray(item)) Object.assign(result, flatten(item as Record<string, unknown>, timezone, path));
    else if (typeof item === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(item) && key !== "dob" && key !== "assignedFor") {
      result[path] = new Intl.DateTimeFormat("en-US", { timeZone: timezone,
        dateStyle: "short", timeStyle: "long" }).format(new Date(item));
    } else if (typeof item === "string" && (key === "dob" || key === "assignedFor")) result[path] = item.slice(0, 10);
    else result[path] = Array.isArray(item) ? JSON.stringify(item) : item;
  }
  return result;
}
export async function exportResponse(response: Response, format: string) {
  const data = await response.json() as Record<string, unknown>;
  const records = Object.values(data).find(Array.isArray) as Record<string, unknown>[] | undefined;
  if (!records) return Response.json({ error: "Export is unavailable for this resource." }, { status: 400 });
  const timezone = await getStudyTimezone();
  const rows = records.map((record) => flatten(record, timezone));
  const text = format === "txt" ? rows.map((row) => Object.entries(row).map(([k, v]) => `${k}: ${v ?? ""}`).join("\n")).join("\n\n") : toCsv(rows);
  return new Response(text, { headers: {
    "Content-Type": format === "txt" ? "text/plain; charset=utf-8" : "text/csv; charset=utf-8",
    "Content-Disposition": `attachment; filename="study-export.${format}"`,
  } });
}
