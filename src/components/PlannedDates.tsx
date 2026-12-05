"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { DateOfBirthSelect } from "./DateOfBirthSelect";
import { formatCalendarDate } from "@/lib/study-time";
export function PlannedDates({ patientId, dates }: { patientId: string; dates: string[] }) {
  const router = useRouter(); const [date, setDate] = useState(""); const [busy, setBusy] = useState(false); const [message, setMessage] = useState("");
  const save = async (method: "POST" | "DELETE", selected: string) => {
    setBusy(true); setMessage("");
    try { const response = await fetch(`/api/admin/patients/${patientId}/schedule`, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ date: selected }) });
      if (!response.ok) throw new Error((await response.json()).error || "Unable to save date."); setMessage("✓ Planned dates updated."); setDate(""); router.refresh();
    } catch (error) { setMessage(`⚠ ${(error as Error).message}`); } finally { setBusy(false); }
  };
  return <details><summary>Manage expected dates</summary><p>Enter dates from the study-team plan. Unplanned days are not counted as missed sessions.</p>
    <form onSubmit={(e) => { e.preventDefault(); void save("POST", date); }}><DateOfBirthSelect label="Planned session date" futureYears={2} value={date} onChange={setDate} /><button disabled={busy || !/^\d{4}-\d{2}-\d{2}$/.test(date)}>Add planned date</button></form>
    <div className="schedule-dates">{dates.map((day) => <span className="chip" key={day}>{formatCalendarDate(day)} <button className="icon-button" aria-label={`Remove planned date ${formatCalendarDate(day)}`} disabled={busy} onClick={() => { if (window.confirm(`Remove ${formatCalendarDate(day)} from expected dates?`)) void save("DELETE", day); }}>×</button></span>)}</div><p role="status">{message}</p>
  </details>;
}
