"use client";

import { DateRangeFilter } from "@/components/DateRangeFilter";
import { filterDateError } from "@/lib/date-range";
import { useAdminSession } from "@/components/AdminSessionContext";
import { formatStudyTime } from "@/lib/study-time";
import { downloadAdminExport } from "@/lib/admin-export";
import { useEffect, useMemo, useState } from "react";

type PatientOption = { id: string; label: string };

type SurveySummary = {
  painScore: number;
  itchingScore: number;
  headacheScore: number;
  fatigueScore: number;
  dizzinessScore: number;
  burningScore: number | null;
  otherEffect1Label: string | null;
  otherEffect1Score: number | null;
  otherEffect2Label: string | null;
  otherEffect2Score: number | null;
  otherEffect3Label: string | null;
  otherEffect3Score: number | null;
} | null;

type SessionRow = {
  id: string;
  assignedFor: string;
  kssScore: number | null;
  assignedAt: string;
  sessionStartedAt: string | null;
  stimulationStartedAt: string | null;
  sessionCompletedAt: string | null;
  status: string;
  code: string;
  patient: { id: string; patientId: string; firstName: string | null; lastName: string | null };
  recordings: { count: number; latestId: string | null; latestStatus: string | null };
  chat: { count: number; userCount: number; assistantCount: number };
  survey: SurveySummary;
};

type ViewMode = "overview" | "survey" | "recordings" | "chat";

function formatName(p?: SessionRow["patient"] | null) {
  if (!p) return "Unknown";
  const name = [p.firstName, p.lastName].filter(Boolean).join(" ");
  return name ? `${name} (${p.patientId})` : p.patientId;
}


function summarizeSurvey(survey: SurveySummary) {
  if (!survey) return "—";
  const base = `Pain ${survey.painScore}; Itching ${survey.itchingScore}; Headache ${survey.headacheScore}; Fatigue ${survey.fatigueScore}; Dizziness ${survey.dizzinessScore}; Burning sensation ${survey.burningScore ?? "—"}`;
  const extras = (
    [
      [survey.otherEffect1Label, survey.otherEffect1Score],
      [survey.otherEffect2Label, survey.otherEffect2Score],
      [survey.otherEffect3Label, survey.otherEffect3Score],
    ] as const
  )
    .map(([label, score]) => {
      if (!label && (score === null || score === undefined)) return null;
      return `${label || "Other"}${typeof score === "number" ? ` ${score}` : ""}`;
    })
    .filter(Boolean)
    .join("; ");
  return extras ? `${base}; ${extras}` : base;
}

function formatOtherEffects(survey: SurveySummary) {
  if (!survey) return "—";
  const lines = (
    [
      [survey.otherEffect1Label, survey.otherEffect1Score],
      [survey.otherEffect2Label, survey.otherEffect2Score],
      [survey.otherEffect3Label, survey.otherEffect3Score],
    ] as const
  )
    .map(([label, score]) => {
      if (!label && (score === null || score === undefined || score === 0)) return null;
      return `${label || "Other"}${typeof score === "number" ? `: ${score}` : ""}`;
    })
    .filter(Boolean);
  return lines.length ? lines.join("\n") : "—";
}

function summarizeChat(chat: SessionRow["chat"]) {
  if (!chat.count) return "0";
  return `User ${chat.userCount} · Assistant ${chat.assistantCount}`;
}


export default function AdminActivityPage() {
  const { timezone } = useAdminSession();
  const [patients, setPatients] = useState<PatientOption[]>([]);
  const [sessions, setSessions] = useState<SessionRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<ViewMode>("overview");

  const [patientFilter, setPatientFilter] = useState("");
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

  const fetchSessions = async () => {
    if (rangeError) { setError(rangeError); return; }
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (patientFilter) params.set("patientId", patientFilter);
      if (/^\d{4}-\d{2}-\d{2}$/.test(start)) params.set("start", start);
      if (/^\d{4}-\d{2}-\d{2}$/.test(end)) params.set("end", end);
      const res = await fetch(`/api/admin/activity?${params.toString()}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || "Unable to load sessions.");
      setSessions(json.sessions || []);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSessions();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const exportCsv = async () => {
    try { await downloadAdminExport("/api/admin/activity", { patientId: patientFilter, start, end }, "csv"); }
    catch (error) { setError((error as Error).message); }
  };


const exportSurvey = async (session: SessionRow) => {
    try { await downloadAdminExport("/api/admin/surveys", { sessionId: session.id }); }
    catch (error) { setError((error as Error).message); }
  };

  const rows = useMemo(() => {
    return sessions.map((session) => ({
      id: session.id,
      time: formatStudyTime(session.sessionStartedAt, timezone),
      patient: formatName(session.patient),
      code: session.code,
      survey: summarizeSurvey(session.survey),
      recordings: session.recordings.count,
      recordingsLink: session.recordings.count
        ? `/admin/activity/recordings/${session.id}`
        : null,
      chat: summarizeChat(session.chat),
      chatLink: session.chat.count ? `/admin/activity/chatlogs/${session.id}` : null,
      surveyAvailable: Boolean(session.survey),
      surveyData: session.survey,
      session,
    }));
  }, [sessions, timezone]);

  return (
    <div className="admin-panel">
      <div className="breadcrumb">
        <a href="/admin">← Back to Admin Home</a>
      </div>
      <h1 className="page-title">Sessions</h1>
      <p className="page-subtitle">One row per patient session (grouped by code).</p>

      <div className="button-row">
        <button
          className={`btn ${mode === "overview" ? "btn-primary" : "btn-outline"}`}
          onClick={() => setMode("overview")}
        >
          Overview
        </button>
        <button
          className={`btn ${mode === "survey" ? "btn-primary" : "btn-outline"}`}
          onClick={() => setMode("survey")}
        >
          Survey
        </button>
        <button
          className={`btn ${mode === "recordings" ? "btn-primary" : "btn-outline"}`}
          onClick={() => setMode("recordings")}
        >
          Recordings
        </button>
        <button
          className={`btn ${mode === "chat" ? "btn-primary" : "btn-outline"}`}
          onClick={() => setMode("chat")}
        >
          Chat logs
        </button>
      </div>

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
        <div className="button-row" style={{ alignSelf: "end" }}>
          <button className="btn btn-primary" onClick={fetchSessions} disabled={loading || !!rangeError}>
            {loading ? "Loading..." : "Apply filters"}
          </button>
          {mode === "survey" && (
            <button className="btn btn-outline" onClick={exportCsv} disabled={!sessions.length || !!rangeError}>
              Export CSV
            </button>
          )}
        </div>
      </div>

      {error && <p className="form-error">{error}</p>}

      <div className="table-wrapper">
        <table className="simple-table">
          <thead>
            <tr>
              <th>Session started</th><th>Stimulation started</th><th>Completed</th><th>KSS</th>
              <th>Patient</th>
              <th>Code</th>
              {mode === "overview" && (
                <>
                  <th>Survey</th>
                  <th>Recordings</th>
                  <th>Chat logs</th>
                </>
              )}
              {mode === "survey" && (
                <>
                  <th>Pain</th>
                  <th>Itching</th>
                  <th>Headache</th>
                  <th>Fatigue</th>
                  <th>Dizziness</th><th>Burning sensation</th>
                  <th>Other effects</th>
                  <th></th>
                </>
              )}
              {mode === "recordings" && (
                <>
                  <th>Recordings</th>
                  <th></th>
                </>
              )}
              {mode === "chat" && (
                <>
                  <th>Chat logs</th>
                  <th></th>
                </>
              )}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id}>
                <td>{row.time}</td><td>{formatStudyTime(row.session.stimulationStartedAt, timezone)}</td><td>{formatStudyTime(row.session.sessionCompletedAt, timezone)}</td><td>{row.session.kssScore ?? "—"}</td>
                <td>{row.patient}</td>
                <td>{row.code}</td>
                {mode === "overview" && (
                  <>
                    <td>
                      {row.surveyAvailable ? (
                        <button className="pill-button pill-button-secondary" onClick={() => exportSurvey(row.session)}>
                          Export
                        </button>
                      ) : (
                        <span className="recording-subtext">Missing</span>
                      )}
                    </td>
                    <td>{row.recordings}</td>
                    <td>{row.chat}</td>
                  </>
                )}
                {mode === "survey" && (
                  <>
                    <td>{row.surveyData?.painScore ?? "—"}</td>
                    <td>{row.surveyData?.itchingScore ?? "—"}</td>
                    <td>{row.surveyData?.headacheScore ?? "—"}</td>
                    <td>{row.surveyData?.fatigueScore ?? "—"}</td>
                    <td>{row.surveyData?.dizzinessScore ?? "—"}</td><td>{row.surveyData?.burningScore ?? "—"}</td>
                    <td style={{ whiteSpace: "pre-wrap" }}>{formatOtherEffects(row.surveyData)}</td>
                    <td>
                      {row.surveyAvailable ? (
                        <button className="pill-button pill-button-secondary" onClick={() => exportSurvey(row.session)}>
                          Export
                        </button>
                      ) : (
                        <span className="recording-subtext">Missing</span>
                      )}
                    </td>
                  </>
                )}
                {mode === "recordings" && (
                  <>
                    <td>{row.recordings}</td>
                    <td>
                      {row.recordingsLink ? (
                        <a className="pill-button pill-button-secondary" href={row.recordingsLink}>
                          See recordings
                        </a>
                      ) : (
                        <span className="recording-subtext">No recordings</span>
                      )}
                    </td>
                  </>
                )}
                {mode === "chat" && (
                  <>
                    <td>{row.chat}</td>
                    <td>
                      {row.chatLink ? (
                        <a className="pill-button pill-button-secondary" href={row.chatLink}>
                          See chat logs
                        </a>
                      ) : (
                        <span className="recording-subtext">No chat logs</span>
                      )}
                    </td>
                  </>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
