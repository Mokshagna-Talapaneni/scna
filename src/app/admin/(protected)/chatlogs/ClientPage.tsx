"use client";

import { DateRangeFilter } from "@/components/DateRangeFilter";
import { filterDateError } from "@/lib/date-range";
import { useAdminSession } from "@/components/AdminSessionContext";
import { formatStudyTime, studyDateKey, formatCalendarDate } from "@/lib/study-time";
import { downloadAdminExport } from "@/lib/admin-export";
import { useEffect, useMemo, useState } from "react";
import { ChatRole } from "@prisma/client";

type PatientOption = { id: string; label: string };

type ChatLogRow = {
  id: string;
  patientId: string | null;
  role: ChatRole;
  content: string;
  page: string | null;
  createdAt: string;
  modelName?: string | null;
  responseLatencyMs?: number | null;
  retrievedChunks?: { title?: string; chunkIndex?: number; score?: number }[];
  patient?: { patientId: string; firstName: string | null; lastName: string | null };
};

function formatName(p?: { patientId: string; firstName: string | null; lastName: string | null } | null) {
  if (!p) return "Unknown";
  const name = [p.firstName, p.lastName].filter(Boolean).join(" ");
  return name ? `${name} (${p.patientId})` : p.patientId;
}


export default function AdminChatLogsPage() {
  const { timezone } = useAdminSession();
  const [patients, setPatients] = useState<PatientOption[]>([]);
  const [logs, setLogs] = useState<ChatLogRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [patientFilter, setPatientFilter] = useState("");
  const [q, setQ] = useState("");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const rangeError = filterDateError(start, end);

  useEffect(() => {
    const loadPatients = async () => {
      try {
        const res = await fetch("/api/admin/patients");
        const json = await res.json();
        if (res.ok) {
          const opts = (json.patients || []).map((p: { id: string; patientId: string; firstName?: string; lastName?: string }) => ({
            id: p.id,
            label: [p.patientId, p.firstName, p.lastName].filter(Boolean).join(" "),
          }));
          setPatients(opts);
        }
      } catch {
        // ignore
      }
    };
    loadPatients();
  }, []);

  const fetchLogs = async () => {
    if (rangeError) { setError(rangeError); return; }
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (patientFilter) params.set("patientId", patientFilter);
      if (q) params.set("q", q);
      if (/^\d{4}-\d{2}-\d{2}$/.test(start)) params.set("start", start);
      if (/^\d{4}-\d{2}-\d{2}$/.test(end)) params.set("end", end);
      const res = await fetch(`/api/admin/chatlogs?${params.toString()}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || "Unable to load chat logs.");
      setLogs(json.logs || []);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLogs();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const groupedBySession = useMemo(() => {
    // simple session grouping by calendar date
    const groups: Record<string, ChatLogRow[]> = {};
    logs.forEach((log) => {
      const day = studyDateKey(log.createdAt, timezone);
      if (!groups[day]) groups[day] = [];
      groups[day].push(log);
    });
    return groups;
  }, [logs, timezone]);

  const exportCsv = async () => {
    try { await downloadAdminExport("/api/admin/chatlogs", { patientId: patientFilter, start, end, q }, "csv"); }
    catch (error) { setError((error as Error).message); }
  };


  const exportTxt = async () => {
    try { await downloadAdminExport("/api/admin/chatlogs", { patientId: patientFilter, start, end, q }, "txt"); }
    catch (error) { setError((error as Error).message); }
  };


  return (
    <div className="admin-panel">
      <div className="breadcrumb">
        <a href="/admin">← Back to Admin Home</a>
      </div>
      <h1 className="page-title">Chat Logs</h1>
      <p className="page-subtitle">Filter by patient, date, or keyword. Export visible logs as CSV or TXT.</p>

      <div className="admin-filter-grid compact-filter-bar">
        <label className="form-label">
          Patient
          <select className="form-input" value={patientFilter} onChange={(e) => setPatientFilter(e.target.value)}>
            <option value="">All</option>
            {patients.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
        </label>
        <DateRangeFilter start={start} end={end} onStartChange={setStart} onEndChange={setEnd} />
        <label className="form-label">
          Keyword
          <input className="form-input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search text" />
        </label>
        <div className="button-row" style={{ alignSelf: "end" }}>
          <button className="btn btn-primary" onClick={fetchLogs} disabled={loading || !!rangeError}>
            {loading ? "Loading..." : "Apply filters"}
          </button>
          <button className="btn btn-outline" onClick={exportCsv} disabled={!logs.length || !!rangeError}>
            Export CSV
          </button>
          <button className="btn btn-outline" onClick={exportTxt} disabled={!logs.length || !!rangeError}>
            Export TXT
          </button>
        </div>
      </div>

      {error && <p className="form-error">{error}</p>}

      <div className="table-wrapper">
        <table className="simple-table">
          <thead>
            <tr>
              <th>Time</th>
              <th>Patient</th>
              <th>Role</th>
              <th>Page</th>
              <th>Content</th>
              <th>Metadata</th>
            </tr>
          </thead>
          <tbody>
            {logs.map((log) => (
              <tr key={log.id}>
                <td>{formatStudyTime(log.createdAt, timezone)}</td>
                <td>{formatName(log.patient ?? null)}</td>
                <td>{log.role}</td>
                <td>{log.page || "—"}</td>
                <td style={{ maxWidth: "420px", whiteSpace: "pre-wrap" }}>{log.content}</td>
                <td>
                  {log.modelName && <div>Model: {log.modelName}</div>}
                  {typeof log.responseLatencyMs === "number" && (
                    <div>Latency: {log.responseLatencyMs} ms</div>
                  )}
                  {log.retrievedChunks?.length ? (
                    <div>
                      Sources:{" "}
                      {log.retrievedChunks
                        ?.map((c) => `${c.title ?? "Untitled"} #${c.chunkIndex ?? 0}`)
                        .join(", ")}
                    </div>
                  ) : (
                    <div>Sources: none</div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2 className="section-title">Session grouping (by day)</h2>
      <div className="stacked-form">
        {Object.entries(groupedBySession).map(([day, rows]) => (
          <div key={day} className="session-card">
            <h4>{formatCalendarDate(day)}</h4>
            {rows.map((r) => (
              <div key={r.id} className="session-log">
                <span className="session-log-meta">
                  {formatStudyTime(r.createdAt, timezone)} · {formatName(r.patient ?? null)} · {r.role}
                </span>
                <div className="session-log-content">{r.content}</div>
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
