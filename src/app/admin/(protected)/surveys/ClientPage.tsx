"use client";

import { DateRangeFilter } from "@/components/DateRangeFilter";
import { filterDateError } from "@/lib/date-range";
import { useAdminSession } from "@/components/AdminSessionContext";
import { formatStudyTime } from "@/lib/study-time";
import { downloadAdminExport } from "@/lib/admin-export";
import { useEffect, useState } from "react";

type PatientOption = { id: string; label: string };

type SurveyRow = {
  id: string;
  createdAt: string;
  painScore: number;
  itchingScore: number;
  headacheScore: number;
  fatigueScore: number;
  dizzinessScore: number;
  burningScore: number | null;
  codeAssignment?: { preTreatmentSurvey: { kssScore: number } | null } | null;
  otherEffect1Label?: string | null;
  otherEffect1Score?: number | null;
  otherEffect2Label?: string | null;
  otherEffect2Score?: number | null;
  otherEffect3Label?: string | null;
  otherEffect3Score?: number | null;
  patient?: { id: string; patientId: string; firstName: string | null; lastName: string | null };
};

function formatName(p?: SurveyRow["patient"] | null) {
  if (!p) return "Unknown";
  const name = [p.firstName, p.lastName].filter(Boolean).join(" ");
  return name ? `${name} (${p.patientId})` : p.patientId;
}


export default function AdminSurveysPage() {
  const { timezone } = useAdminSession();
  const [patients, setPatients] = useState<PatientOption[]>([]);
  const [surveys, setSurveys] = useState<SurveyRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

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

  const fetchSurveys = async () => {
    if (rangeError) { setError(rangeError); return; }
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (patientFilter) params.set("patientId", patientFilter);
      if (/^\d{4}-\d{2}-\d{2}$/.test(start)) params.set("start", start);
      if (/^\d{4}-\d{2}-\d{2}$/.test(end)) params.set("end", end);
      const res = await fetch(`/api/admin/surveys?${params.toString()}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || "Unable to load surveys.");
      setSurveys(json.surveys || []);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSurveys();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const exportCsv = async () => {
    try { await downloadAdminExport("/api/admin/surveys", { patientId: patientFilter, start, end }, "csv"); }
    catch (error) { setError((error as Error).message); }
  };


  return (
    <div className="admin-panel">
      <div className="breadcrumb">
        <a href="/admin">← Back to Admin Home</a>
      </div>
      <h1 className="page-title">Patient Surveys</h1>
      <p className="page-subtitle">Review and export survey submissions.</p>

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
          <button className="btn btn-primary" onClick={fetchSurveys} disabled={loading || !!rangeError}>
            {loading ? "Loading..." : "Apply filters"}
          </button>
          <button className="btn btn-outline" onClick={exportCsv} disabled={!surveys.length || !!rangeError}>
            Export CSV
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
              <th>Pain</th>
              <th>Itching</th>
              <th>Headache</th>
              <th>Fatigue</th>
              <th>Dizziness</th><th>Burning sensation</th><th>KSS</th>
              <th>Other effects</th>
            </tr>
          </thead>
          <tbody>
            {surveys.map((survey) => (
              <tr key={survey.id}>
                <td>{formatStudyTime(survey.createdAt, timezone)}</td>
                <td>{formatName(survey.patient ?? null)}</td>
                <td>{survey.painScore}</td>
                <td>{survey.itchingScore}</td>
                <td>{survey.headacheScore}</td>
                <td>{survey.fatigueScore}</td>
                <td>{survey.dizzinessScore}</td><td>{survey.burningScore ?? "—"}</td><td>{survey.codeAssignment?.preTreatmentSurvey?.kssScore ?? "—"}</td>
                <td>
                  {[1, 2, 3].map((idx) => {
                    const label = survey[`otherEffect${idx}Label` as keyof SurveyRow] as string | null | undefined;
                    const score = survey[`otherEffect${idx}Score` as keyof SurveyRow] as number | null | undefined;
                    if (!label && typeof score !== "number") return null;
                    return (
                      <div key={idx}>
                        {(label || "Other") + (typeof score === "number" ? `: ${score}` : "")}
                      </div>
                    );
                  })}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
