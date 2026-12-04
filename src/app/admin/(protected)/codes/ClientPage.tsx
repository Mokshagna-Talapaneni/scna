"use client";

import { DateOfBirthSelect } from "@/components/DateOfBirthSelect";
import { BulkCodeEntry } from "@/components/BulkCodeEntry";
import { CopyPatientId } from "@/components/PatientAccountControls";
import { useAdminSession } from "@/components/AdminSessionContext";
import { formatStudyTime } from "@/lib/study-time";
import { type FormEvent, useEffect, useMemo, useState } from "react";
import { ActivityType, PatientStatus } from "@prisma/client";

type PatientSummary = {
  id: string;
  patientId: string;
  name: string;
  firstName?: string | null;
  lastName?: string | null;
  dob?: string | null;
  status: PatientStatus;
  counts: {
    available: number;
    assigned: number;
    used: number;
    inactive: number;
    total: number;
  };
};

type CreateForm = {
  firstName: string;
  lastName: string;
  dob: string;
  pin: string;
};

const Toast = ({ type, message }: { type: "success" | "error"; message: string }) => (
  <div className={`toast ${type === "error" ? "toast-error" : "toast-success"}`}>{message}</div>
);

export default function PatientsPage() {
  const { timezone } = useAdminSession();
  const [patients, setPatients] = useState<PatientSummary[]>([]);
  const [loadingPatients, setLoadingPatients] = useState(false);
  const [patientsError, setPatientsError] = useState<string | null>(null);
  const [patientSearch, setPatientSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [activityFilter, setActivityFilter] = useState<Record<ActivityType, boolean>>({
    [ActivityType.SESSION_COMPLETE]: true,
    [ActivityType.CODE_ASSIGNED]: false,
    [ActivityType.LOGIN]: false,
    [ActivityType.RECORDING_FAILED]: true,
    [ActivityType.CONSENT_GIVEN]: true,
    [ActivityType.ALERT_SENT]: true,
  });
  const [activities, setActivities] = useState<
    { id: string; type: ActivityType; createdAt: string; note: string | null }[]
  >([]);
  const [activitiesError, setActivitiesError] = useState<string | null>(null);
  const [activitiesLoading, setActivitiesLoading] = useState(false);

  const [createdRecordId, setCreatedRecordId] = useState<string | null>(null);
  const [createdId, setCreatedId] = useState<string | null>(null);
  const [createForm, setCreateForm] = useState<CreateForm>({
    firstName: "",
    lastName: "",
    dob: "",
    pin: "",
  });
  const [createLoading, setCreateLoading] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: "success" | "error"; message: string } | null>(null);

  useEffect(() => {
    const load = async () => {
      setLoadingPatients(true);
      setPatientsError(null);
      try {
        const res = await fetch("/api/admin/codes");
        const json = await res.json();
        if (!res.ok) throw new Error(json?.error || "Failed to load patients");
        setPatients(json.patients || []);
        if (json.patients && json.patients.length) {
          setSelectedId(json.patients[0].id);
        }
      } catch (err) {
        setPatientsError((err as Error).message);
      } finally {
        setLoadingPatients(false);
      }
    };
    load();
  }, []);

  useEffect(() => {
    const loadActivities = async () => {
      if (!selectedId) {
        setActivities([]);
        return;
      }
      setActivitiesLoading(true);
      setActivitiesError(null);
      try {
        const res = await fetch(`/api/admin/patients/${selectedId}/activities`);
        const json = await res.json();
        if (!res.ok) throw new Error(json?.error || "Failed to load activities");
        setActivities(
          (json.activities || []).map((a: { id: string; type: string; createdAt: string; note?: string | null }) => ({
            id: a.id,
            type: a.type as ActivityType,
            createdAt: a.createdAt,
            note: a.note ?? null,
          }))
        );
      } catch (err) {
        setActivitiesError((err as Error).message);
      } finally {
        setActivitiesLoading(false);
      }
    };
    loadActivities();
  }, [selectedId]);

  const filteredPatients = useMemo(() => {
    const q = patientSearch.trim().toLowerCase();
    if (!q) return patients;
    return patients.filter((p) => {
      const name = p.name?.toLowerCase() ?? "";
      return p.patientId.toLowerCase().includes(q) || name.includes(q);
    });
  }, [patients, patientSearch]);

  const filteredActivities = useMemo(() => {
    return activities.filter((a) => activityFilter[a.type]);
  }, [activities, activityFilter]);

  const createPatient = async (e: FormEvent) => {
    e.preventDefault();
    setCreateError(null);
    setCreateLoading(true);
    try {
      const res = await fetch("/api/admin/patients", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(createForm),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || "Unable to create patient.");
      const newPatient: PatientSummary = {
        id: json.patient.id,
        patientId: json.patient.patientId,
        name: [json.patient.firstName, json.patient.lastName].filter(Boolean).join(" "),
        firstName: json.patient.firstName,
        lastName: json.patient.lastName,
        dob: json.patient.dob,
        status: json.patient.status,
        counts: { available: 0, assigned: 0, used: 0, inactive: 0, total: 0 },
      };
      setPatients((prev) => [newPatient, ...prev]);
      setCreateForm({ firstName: "", lastName: "", dob: "", pin: "" });
      setCreatedRecordId(json.patient.id);
      setCreatedId(json.patient.patientId);
      setToast({ type: "success", message: `Patient created: ${json.patient.patientId}` });
    } catch (err) {
      setCreateError((err as Error).message);
    } finally {
      setCreateLoading(false);
    }
  };

  return (
    <div className="admin-page-container">
      {createdId && <p role="status">Patient created: <CopyPatientId patientId={createdId} /></p>}
      {createdRecordId && <BulkCodeEntry key={createdRecordId} id={createdRecordId} onAdded={() => { void fetch("/api/admin/codes").then((r) => r.json()).then((data) => { if (data.patients) setPatients(data.patients); }); }} />}
      {toast && <Toast type={toast.type} message={toast.message} />}
      <div className="admin-panel">
        <h1 className="page-title">Patient Management</h1>
        <p className="page-subtitle">Create patients and jump to per-patient code management.</p>

        <h2 className="section-title">Create Patient</h2>
        <form className="stacked-form" onSubmit={createPatient} autoComplete="off">
          <div className="form-grid-2">
            <DateOfBirthSelect value={createForm.dob} onChange={(dob) => setCreateForm((form) => ({ ...form, dob }))} />
          </div>
          <div className="form-grid-3">
            <label className="form-label">
              First name
              <input
                className="form-input"
                value={createForm.firstName}
                autoComplete="off"
                onChange={(e) => setCreateForm((f) => ({ ...f, firstName: e.target.value }))}
                required
              />
            </label>
            <label className="form-label">
              Last name
              <input
                className="form-input"
                value={createForm.lastName}
                autoComplete="off"
                onChange={(e) => setCreateForm((f) => ({ ...f, lastName: e.target.value }))}
                required
              />
            </label>
            <label className="form-label">
              4-digit PIN
              <input
                className="form-input"
                type="password"
                inputMode="numeric"
                pattern="[0-9]{4}"
                maxLength={4}
                autoComplete="new-password"
                value={createForm.pin}
                onChange={(e) => setCreateForm((f) => ({ ...f, pin: e.target.value }))}
                required
              />
            </label>
          </div>
          {createError && <p className="form-error">{createError}</p>}
          <div className="button-row">
            <button type="submit" className="btn btn-primary" disabled={createLoading}>
              {createLoading ? "Creating..." : "Create patient"}
            </button>
          </div>
        </form>

        <h2 className="section-title">Patients</h2>
        <div className="stacked-form">
          <input
            className="form-input"
            placeholder="Search by patient ID or name"
            value={patientSearch}
            onChange={(e) => setPatientSearch(e.target.value)}
          />
        </div>
        {loadingPatients && <p>Loading patients...</p>}
        {patientsError && <p className="form-error">{patientsError}</p>}
        <div className="table-wrapper">
          <table className="simple-table">
            <thead>
              <tr>
                <th>Patient ID</th>
                <th>Name</th>
                <th>Status</th>
                <th>Available / Total</th>
                <th>Usage</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {filteredPatients.map((p) => (
                <tr key={p.id} onClick={() => setSelectedId(p.id)} className={selectedId === p.id ? "row-selected" : ""}>
                  <td>{p.patientId}{p.status === "ACTIVE" && p.counts.available === 0 && <span className="chip chip-warning">⚠ No available codes</span>}</td>
                  <td>{p.name || "—"}</td>
                  <td>
                    <span className={`status-pill ${p.status === PatientStatus.ACTIVE ? "status-active" : "status-inactive"}`}>
                      {p.status}
                    </span>
                  </td>
                  <td>
                    {p.counts.available} / {p.counts.total}
                  </td>
                  <td>
                    <div className="mini-progress">
                      <div
                        className="mini-progress-bar"
                        style={{ width: p.counts.total ? `${Math.min((p.counts.used / p.counts.total) * 100, 100)}%` : "0%" }}
                      />
                    </div>
                  </td>
                    <td className="table-actions" onClick={(e) => e.stopPropagation()}>
                      <a className="pill-button pill-button-secondary" href={`/admin/users/${p.id}`}>History</a>
                      <a className="pill-button pill-button-secondary" href={`/admin/codes/${p.id}`}>
                        Manage codes
                      </a>
                    </td>
                  </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="admin-panel">
        <div className="panel-header-row">
          <h2 className="section-title">Patient activity</h2>
          <div className="pill-group">
            {Object.values(ActivityType).map((type) => (
              <label key={type} className="pill-button pill-button-secondary" style={{ cursor: "pointer" }}>
                <input
                  type="checkbox"
                  checked={activityFilter[type]}
                  onChange={(e) => setActivityFilter((prev) => ({ ...prev, [type]: e.target.checked }))}
                  style={{ marginRight: 6 }}
                />
                {type}
              </label>
            ))}
          </div>
        </div>

        {activitiesLoading && <p>Loading...</p>}
        {activitiesError && <p className="form-error">{activitiesError}</p>}
        {!selectedId && <p className="page-subtitle">Select a patient to view activity.</p>}
        {selectedId && (
          <div className="table-wrapper">
            <table className="simple-table zebra">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Type</th>
                  <th>Detail</th>
                </tr>
              </thead>
              <tbody>
                {filteredActivities.map((a) => (
                  <tr key={a.id}>
                    <td>{formatStudyTime(a.createdAt, timezone)}</td>
                    <td>{a.type}</td>
                    <td>{a.note || "—"}</td>
                  </tr>
                ))}
                {filteredActivities.length === 0 && (
                  <tr>
                    <td colSpan={3}>No activity for selected filters.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
