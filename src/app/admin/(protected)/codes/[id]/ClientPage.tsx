"use client";

import { PatientAccountControls } from "@/components/PatientAccountControls";
import { EditPatient } from "@/components/EditPatient";
import { formatStudyTime, formatCalendarDate } from "@/lib/study-time";
import { useAdminSession } from "@/components/AdminSessionContext";
import { downloadAdminExport } from "@/lib/admin-export";
import { useEffect, useMemo, useState } from "react";
import { CodeStatus, PatientStatus } from "@prisma/client";
import { useParams } from "next/navigation";
import Link from "next/link";

type PatientInfo = {
  id: string;
  patientId: string;
  firstName: string | null;
  lastName: string | null;
  dob: string | null;
  status: PatientStatus;
};

type CodeRow = {
  id: string;
  code: string;
  label: string | null;
  status: CodeStatus;
  sequenceOrder: number | null;
  createdAt: string;
  updatedAt: string;
};

const STATUS_LABELS: Record<CodeStatus, string> = {
  [CodeStatus.AVAILABLE]: "Available",
  [CodeStatus.ASSIGNED]: "Assigned/Today",
  [CodeStatus.USED]: "Used",
  [CodeStatus.INACTIVE]: "Invalidated",
};

const STATUS_COLORS: Record<CodeStatus, string> = {
  [CodeStatus.AVAILABLE]: "#16a34a",
  [CodeStatus.ASSIGNED]: "#1d4ed8",
  [CodeStatus.USED]: "#6b7280",
  [CodeStatus.INACTIVE]: "#b91c1c",
};

const STATUS_FILTERS: Array<CodeStatus | "ALL"> = ["ALL", CodeStatus.AVAILABLE, CodeStatus.ASSIGNED, CodeStatus.USED, CodeStatus.INACTIVE];

const StatusChip = ({ status }: { status: CodeStatus }) => (
  <span
    className="status-chip"
    style={{ backgroundColor: `${STATUS_COLORS[status]}15`, color: STATUS_COLORS[status], borderColor: STATUS_COLORS[status] }}
  >
    {STATUS_LABELS[status]}
  </span>
);

const Toast = ({ type, message }: { type: "success" | "error"; message: string }) => (
  <div className={`toast ${type === "error" ? "toast-error" : "toast-success"}`}>{message}</div>
);

export default function PatientCodesPage() {
  const { role, timezone } = useAdminSession();
  const params = useParams<{ id: string }>();
  const patientId = params?.id;

  const [patient, setPatient] = useState<PatientInfo | null>(null);
  const [counts, setCounts] = useState<{ available: number; assigned: number; used: number; inactive: number; total: number } | null>(null);
  const [codes, setCodes] = useState<CodeRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [bulkText, setBulkText] = useState("");
  const [bulkLoading, setBulkLoading] = useState(false);
  const [bulkMessage, setBulkMessage] = useState<string | null>(null);
  const [bulkSummary, setBulkSummary] = useState<{ valid: number; duplicate: number } | null>(null);
  const [statusFilter, setStatusFilter] = useState<CodeStatus | "ALL">("ALL");
  const [toast, setToast] = useState<{ type: "success" | "error"; message: string } | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);

  useEffect(() => {
    const load = async () => {
      if (!patientId) return;
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(`/api/admin/codes?patientId=${patientId}`);
        const json = await res.json();
        if (!res.ok) throw new Error(json?.error || "Failed to load codes");
        setCodes(json.codes || []);
        setPatient(json.patient || null);
        setCounts(json.counts || null);
      } catch (e) {
        setError((e as Error).message);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [patientId]);

  const filteredCodes = useMemo(() => {
    if (statusFilter === "ALL") return codes;
    return codes.filter((c) => c.status === statusFilter);
  }, [codes, statusFilter]);

  const addCodes = async () => {
    if (!patientId || !bulkText.trim()) return;
    const lines = bulkText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const unique = Array.from(new Set(lines));
    const existing = new Set(codes.map((c) => c.code));
    const filtered = unique.filter((c) => !existing.has(c));
    setBulkSummary({ valid: filtered.length, duplicate: lines.length - filtered.length });
    if (filtered.length === 0) {
      setToast({ type: "error", message: "No new codes to add (all duplicates)." });
      return;
    }
    setBulkLoading(true);
    setBulkMessage(null);
    try {
      const res = await fetch("/api/admin/codes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ patientId, codesText: filtered.join("\n") }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || "Unable to add codes.");
      setBulkMessage(`Added ${json.createdCount} codes. ${json.failedCount} duplicates/skipped.`);
      setBulkText("");
      setBulkSummary(null);
      setToast({ type: "success", message: "Codes added." });
      const reload = await fetch(`/api/admin/codes?patientId=${patientId}`);
      const reloadJson = await reload.json();
      if (reload.ok) {
        setCodes(reloadJson.codes || []);
        setCounts(reloadJson.counts || null);
      }
    } catch (err) {
      setBulkMessage((err as Error).message);
      setToast({ type: "error", message: (err as Error).message });
    } finally {
      setBulkLoading(false);
    }
  };

  const invalidateCode = async (id: string) => {
    const previous = codes;
    setCodes((prev) => prev.map((c) => (c.id === id ? { ...c, status: CodeStatus.INACTIVE } : c)));
    try {
      const res = await fetch(`/api/admin/codes/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: CodeStatus.INACTIVE }),
      });
      if (!res.ok) {
        throw new Error("Failed to update code");
      }
      setToast({ type: "success", message: "Code invalidated." });
    } catch {
      setCodes(previous);
      setToast({ type: "error", message: "Unable to invalidate code." });
    }
  };

  const exportCsv = async () => {
    try { await downloadAdminExport("/api/admin/codes", { patientId: patientId || "" }, "csv"); }
    catch (error) { setError((error as Error).message); }
  };


  const confirmCode = useMemo(() => {
    if (!confirmId) return null;
    return codes.find((c) => c.id === confirmId)?.code ?? null;
  }, [confirmId, codes]);

  return (
    <div className="admin-page-container">
      {toast && <Toast type={toast.type} message={toast.message} />}
      {confirmCode && (
        <div className="modal-backdrop">
          <div className="modal">
            <h3 className="section-title">Invalidate code {confirmCode}?</h3>
            <p className="page-subtitle">This will prevent the code from being used. This action cannot be undone.</p>
            <div className="button-row">
              <button className="btn btn-outline" onClick={() => setConfirmId(null)}>
                Cancel
              </button>
              <button
                className="btn btn-danger"
                onClick={() => {
                  if (confirmId) invalidateCode(confirmId);
                  setConfirmId(null);
                }}
              >
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="admin-panel">
        <div className="panel-header-row">
          <div>
            <h1 className="page-title">Code Management</h1>
            <p className="page-subtitle">Codes for {patient?.patientId || "…"}</p>
          </div>
          <Link className="pill-button pill-button-secondary" href="/admin/codes">
            ← Back to patients
          </Link>
        </div>

        {error && <p className="form-error">{error}</p>}
        {loading && <p>Loading...</p>}
        {patient && <><Link href={`/admin/users/${patient.id}`}>History</Link><EditPatient key={patient.id} patient={patient} onSaved={() => { void fetch(`/api/admin/codes?patientId=${patient.id}`).then((r) => r.json()).then((data) => { if (data.patient) setPatient(data.patient); }); }} /></>}
        {patient && <PatientAccountControls key={patient.id} patient={patient} onStatus={(status) => setPatient((current) => current ? { ...current, status } : current)} />}
        {patient && (
          <div className="info-grid">
            <div className="info-card">
              <div className="info-label">Patient</div>
              <div className="info-value">
                {[patient.firstName, patient.lastName].filter(Boolean).join(" ") || patient.patientId}
              </div>
            </div>
            <div className="info-card">
              <div className="info-label">DOB</div>
              <div className="info-value">{formatCalendarDate(patient.dob)}</div>
            </div>
            <div className="info-card">
              <div className="info-label">Status</div>
              <div className="info-value">
                <span className={`status-pill ${patient.status === PatientStatus.ACTIVE ? "status-active" : "status-inactive"}`}>
                  {patient.status}
                </span>
              </div>
            </div>
            {counts && (
              <div className="info-card">
                <div className="info-label">Available / Total</div>
                <div className="info-value">
                  {counts.available} / {counts.total}
                </div>
              </div>
            )}
          </div>
        )}

        <div className="chip-row">
          <span className="chip chip-available">Available: {counts?.available ?? 0}</span>
          <span className="chip chip-assigned">Assigned: {counts?.assigned ?? 0}</span>
          <span className="chip chip-used">Used: {counts?.used ?? 0}</span>
          <span className="chip chip-inactive">Invalidated: {counts?.inactive ?? 0}</span>
        </div>

        <div className="stacked-form">
          <label className="form-label">
            Bulk add codes (one per line)
            <textarea
              className="form-input"
              rows={4}
              value={bulkText}
              onChange={(e) => setBulkText(e.target.value)}
              placeholder="Enter codes, one per line"
            />
          </label>
          {bulkSummary && (
            <p className="page-subtitle">
              {bulkSummary.valid} valid codes will be added; {bulkSummary.duplicate} duplicates ignored
            </p>
          )}
          {bulkMessage && <p className="page-subtitle">{bulkMessage}</p>}
          <div className="button-row">
            <button className="btn btn-primary" onClick={addCodes} disabled={bulkLoading}>
              {bulkLoading ? "Adding..." : "Add codes"}
            </button>
            <button className="btn btn-outline" onClick={exportCsv} disabled={!codes.length}>
              Export CSV
            </button>
          </div>
        </div>

        <h3 className="section-title">Code list</h3>
        <div className="filter-row">
          {STATUS_FILTERS.map((status) => (
            <button
              key={status}
              className={`pill-button ${statusFilter === status ? "pill-button-primary" : "pill-button-secondary"}`}
              onClick={() => setStatusFilter(status)}
            >
              {status === "ALL" ? "All" : STATUS_LABELS[status]}
            </button>
          ))}
        </div>
        <div className="table-wrapper sticky-header">
          <table className="simple-table zebra">
            <thead>
              <tr>
                <th>Code</th>
                <th>Status</th>
                <th>Seq</th>
                <th>Added</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {filteredCodes.map((c) => (
                <tr key={c.id}>
                  <td>{c.code}</td>
                  <td>
                    <StatusChip status={c.status} />
                  </td>
                  <td>{c.sequenceOrder ?? "—"}</td>
                  <td>{formatStudyTime(c.createdAt, timezone)}</td>
                  <td>
                    {role === "ADMIN" && c.status !== CodeStatus.INACTIVE && (
                      <button className="pill-button pill-button-danger" onClick={() => setConfirmId(c.id)}>
                        Invalidate
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
