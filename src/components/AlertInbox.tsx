"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useAdminSession } from "./AdminSessionContext";
import { formatStudyTime } from "@/lib/study-time";
type AlertRow = {
  id: string; patientIdentifier: string; item: string; score: number; occurredAt: string; status: "NEW" | "ACKNOWLEDGED" | "RESOLVED";
  deliveryStatus: string; deliveryError: string | null; acknowledgedBy: string | null; acknowledgedAt: string | null;
  acknowledgementNotes: string | null; resolvedBy: string | null; resolvedAt: string | null; resolutionNotes: string | null;
};
export function AlertInbox({ initialAlerts = [], initialPending = 0 }: { initialAlerts?: AlertRow[]; initialPending?: number }) {
  const { role, timezone } = useAdminSession();
  const [alerts, setAlerts] = useState<AlertRow[]>(initialAlerts);
  const [pending, setPending] = useState(initialPending);
  const [filter, setFilter] = useState("OPEN");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [cursor, setCursor] = useState<string | null>(null);
  const load = useCallback(async (next?: string) => {
    setBusy(true); setError(null);
    try {
      const params = new URLSearchParams({ status: filter, ...(next ? { cursor: next } : {}) });
      const response = await fetch(`/api/admin/alerts?${params}`, { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Unable to load alerts.");
      setAlerts((current) => next ? [...current, ...result.alerts] : result.alerts);
      setPending(result.pending); setCursor(result.nextCursor);
    } catch (error) { setError((error as Error).message); }
    finally { setBusy(false); }
  }, [filter]);
  useEffect(() => { void load(); }, [load]);
  const transition = async (alert: AlertRow) => {
    setBusy(true); setError(null);
    try {
      const response = await fetch(`/api/admin/alerts/${alert.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status: alert.status === "NEW" ? "ACKNOWLEDGED" : "RESOLVED", notes: notes[alert.id] ?? "" }) });
      if (!response.ok) throw new Error((await response.json()).error || "Unable to update alert.");
      await load();
    } catch (error) { setError((error as Error).message); }
    finally { setBusy(false); }
  };
  return <section className="admin-panel"><h2 className="section-title">Adverse-effect alert inbox</h2>
    <div className="button-row">
      <label>Status <select value={filter} onChange={(e) => setFilter(e.target.value)}><option value="OPEN">Open</option><option value="NEW">New</option><option value="ACKNOWLEDGED">Acknowledged</option><option value="RESOLVED">Resolved</option></select></label>
      <button className="btn btn-outline" disabled={busy} onClick={() => load()}>Refresh</button>
      {role === "ADMIN" && <><Link href="/admin/alert-settings">Alert settings</Link>
        <button className="btn btn-outline" disabled={busy} onClick={async () => {
          setBusy(true); setError(null);
          try {
            const response = await fetch("/api/admin/alerts/process", { method: "POST" });
            const result = await response.json();
            if (!response.ok) throw new Error(result.error || "Unable to queue delivery.");
            setNotice(`${result.queued} pending or failed tasks queued. Refresh to check delivery status.`);
          } catch (error) { setError((error as Error).message); }
          finally { setBusy(false); }
        }}>Retry pending/failed delivery</button></>}
    </div>
    {pending > 0 && <p role="status">⚠ {pending} submitted surveys still have alerts waiting to be created.</p>}
    {error && <p className="form-error" role="alert">⚠ {error}</p>}
    {notice && <p role="status">{notice}</p>}
    {!busy && !alerts.length && !error && <p>✓ No alerts in this view.</p>}
    <div className="table-wrapper"><table className="simple-table"><thead><tr><th>Time</th><th>Patient ID</th><th>Item</th><th>Score</th><th>Status</th><th>Email</th><th>Workflow</th></tr></thead>
      <tbody>{alerts.map((alert) => <tr key={alert.id}>
        <td>{formatStudyTime(alert.occurredAt, timezone)}</td><td>{alert.patientIdentifier}</td><td>{alert.item}</td><td>{alert.score}</td>
        <td>{alert.status === "RESOLVED" ? "✓" : "⚠"} {alert.status}</td><td>{alert.deliveryStatus === "SENT" ? "✓" : "⚠"} {alert.deliveryStatus}{alert.deliveryError && <p>{alert.deliveryError}</p>}</td>
        <td>
          {alert.acknowledgedAt && <p>Acknowledged by {alert.acknowledgedBy} · {formatStudyTime(alert.acknowledgedAt, timezone)}<br />{alert.acknowledgementNotes}</p>}
          {alert.resolvedAt && <p>Resolved by {alert.resolvedBy} · {formatStudyTime(alert.resolvedAt, timezone)}<br />{alert.resolutionNotes}</p>}
          {alert.status !== "RESOLVED" && <><label>Notes<textarea maxLength={2000} value={notes[alert.id] ?? ""} onChange={(e) => setNotes((current) => ({ ...current, [alert.id]: e.target.value }))} /></label>
            <button className="btn btn-primary" disabled={busy} onClick={() => transition(alert)}>{alert.status === "NEW" ? "Acknowledge" : "Resolve"}</button></>}
        </td>
      </tr>)}</tbody></table></div>
    {cursor && <button disabled={busy} className="btn btn-outline" onClick={() => load(cursor)}>Load more</button>}
  </section>;
}
