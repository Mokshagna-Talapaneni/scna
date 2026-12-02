"use client";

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

function formatDateTime(value: string) {
  return value.replace("T", " ").slice(0, 16);
}

export default function AdminSurveysPage() {
  const [patients, setPatients] = useState<PatientOption[]>([]);
  const [surveys, setSurveys] = useState<SurveyRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [patientFilter, setPatientFilter] = useState("");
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

  const fetchSurveys = async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (patientFilter) params.set("patientId", patientFilter);
      if (start) params.set("start", start);
      if (end) params.set("end", end);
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

  const exportCsv = () => {
    if (!surveys.length) return;
    const header = [
      "createdAt",
      "patient",
      "painScore",
      "itchingScore",
      "headacheScore",
      "fatigueScore",
      "dizzinessScore",
      "otherEffect1Label",
      "otherEffect1Score",
      "otherEffect2Label",
      "otherEffect2Score",
      "otherEffect3Label",
      "otherEffect3Score",
    ].join(",") + "\n";

    const rows = surveys
      .map((s) =>
        [
          s.createdAt,
          formatName(s.patient ?? null).replace(/,/g, ";"),
          s.painScore,
          s.itchingScore,
          s.headacheScore,
          s.fatigueScore,
          s.dizzinessScore,
          (s.otherEffect1Label || "").replace(/,/g, ";"),
          s.otherEffect1Score ?? "",
          (s.otherEffect2Label || "").replace(/,/g, ";"),
          s.otherEffect2Score ?? "",
          (s.otherEffect3Label || "").replace(/,/g, ";"),
          s.otherEffect3Score ?? "",
        ].join(",")
      )
      .join("\n");
    const blob = new Blob([header + rows], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "surveys.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="admin-panel">
      <div className="breadcrumb">
        <a href="/admin">← Back to Admin Home</a>
      </div>
      <h1 className="page-title">Patient Surveys</h1>
      <p className="page-subtitle">Review and export survey submissions.</p>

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
        <div className="button-row" style={{ alignSelf: "end" }}>
          <button className="btn btn-primary" onClick={fetchSurveys} disabled={loading}>
            {loading ? "Loading..." : "Apply filters"}
          </button>
          <button className="btn btn-outline" onClick={exportCsv} disabled={!surveys.length}>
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
              <th>Dizziness</th>
              <th>Other effects</th>
            </tr>
          </thead>
          <tbody>
            {surveys.map((survey) => (
              <tr key={survey.id}>
                <td>{formatDateTime(survey.createdAt)}</td>
                <td>{formatName(survey.patient ?? null)}</td>
                <td>{survey.painScore}</td>
                <td>{survey.itchingScore}</td>
                <td>{survey.headacheScore}</td>
                <td>{survey.fatigueScore}</td>
                <td>{survey.dizzinessScore}</td>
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
