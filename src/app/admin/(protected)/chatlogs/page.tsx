"use client";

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

function formatDateTime(value: string) {
  return value.replace("T", " ").slice(0, 16);
}

export default function AdminChatLogsPage() {
  const [patients, setPatients] = useState<PatientOption[]>([]);
  const [logs, setLogs] = useState<ChatLogRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [patientFilter, setPatientFilter] = useState("");
  const [q, setQ] = useState("");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");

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
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (patientFilter) params.set("patientId", patientFilter);
      if (q) params.set("q", q);
      if (start) params.set("start", start);
      if (end) params.set("end", end);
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
      const day = log.createdAt.slice(0, 10);
      if (!groups[day]) groups[day] = [];
      groups[day].push(log);
    });
    return groups;
  }, [logs]);

  const exportCsv = () => {
    if (!logs.length) return;
    const header = "createdAt,patient,role,page,content,model,latencyMs,retrieved\n";
    const rows = logs
      .map((l) =>
        [
          l.createdAt,
          formatName(l.patient ?? null).replace(/,/g, ";"),
          l.role,
          (l.page || "").replace(/,/g, ";"),
          `"${l.content.replace(/"/g, '""')}"`,
          l.modelName ?? "",
          l.responseLatencyMs ?? "",
          (l.retrievedChunks ?? [])
            .map((c) => `${c.title ?? ""}#${c.chunkIndex ?? ""}@${c.score?.toFixed?.(2) ?? ""}`)
            .join("|"),
        ].join(",")
      )
      .join("\n");
    const blob = new Blob([header + rows], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "chatlogs.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportTxt = () => {
    if (!logs.length) return;
    const text = logs
      .map((l) => `[${formatDateTime(l.createdAt)}] ${formatName(l.patient ?? null)} (${l.role}) ${l.page ?? ""}\n${l.content}`)
      .join("\n\n");
    const blob = new Blob([text], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "chatlogs.txt";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="admin-panel">
      <div className="breadcrumb">
        <a href="/admin">← Back to Admin Home</a>
      </div>
      <h1 className="page-title">Chat Logs</h1>
      <p className="page-subtitle">Filter by patient, date, or keyword. Export visible logs as CSV or TXT.</p>

      <div className="admin-filter-grid">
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
        <label className="form-label">
          Start date
          <input type="date" className="form-input" value={start} onChange={(e) => setStart(e.target.value)} />
        </label>
        <label className="form-label">
          End date
          <input type="date" className="form-input" value={end} onChange={(e) => setEnd(e.target.value)} />
        </label>
        <label className="form-label">
          Keyword
          <input className="form-input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search text" />
        </label>
        <div className="button-row" style={{ alignSelf: "end" }}>
          <button className="btn btn-primary" onClick={fetchLogs} disabled={loading}>
            {loading ? "Loading..." : "Apply filters"}
          </button>
          <button className="btn btn-outline" onClick={exportCsv} disabled={!logs.length}>
            Export CSV
          </button>
          <button className="btn btn-outline" onClick={exportTxt} disabled={!logs.length}>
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
                <td>{formatDateTime(log.createdAt)}</td>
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
            <h4>{day}</h4>
            {rows.map((r) => (
              <div key={r.id} className="session-log">
                <span className="session-log-meta">
                  {formatDateTime(r.createdAt)} · {formatName(r.patient ?? null)} · {r.role}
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
