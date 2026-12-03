"use client";
import { useRef, useState } from "react";
export function CopyPatientId({ patientId }: { patientId: string }) {
  const [message, setMessage] = useState("");
  return <span><strong style={{ fontSize: "1.4rem" }}>{patientId}</strong>{" "}
    <button type="button" className="btn btn-outline" onClick={async () => {
      try { await navigator.clipboard.writeText(patientId); setMessage("✓ Copied"); }
      catch { setMessage("Copy unavailable. Select the Patient ID above to copy it."); }
    }}>Copy Patient ID</button> <span role="status">{message}</span></span>;
}
export function PatientAccountControls({ patient, onStatus }: {
  patient: { id: string; patientId: string; status: "ACTIVE" | "INACTIVE" }; onStatus: (status: "ACTIVE" | "INACTIVE") => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [action, setAction] = useState<"pin" | "status">("pin");
  const [pin, setPin] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const nextStatus = patient.status === "ACTIVE" ? "INACTIVE" : "ACTIVE";
  const open = (value: "pin" | "status") => { setAction(value); setPin(""); setError(""); setConfirming(value === "status"); dialog.current?.showModal(); };
  const close = () => { dialog.current?.close(); setPin(""); };
  return <section aria-label="Patient account">
    <p>Patient ID: <CopyPatientId patientId={patient.patientId} /></p>
    <p>Status: {patient.status}</p>
    <div className="button-row"><button className="btn btn-primary" onClick={() => open("pin")}>Reset PIN</button>
      <button className="btn btn-outline" onClick={() => open("status")}>{patient.status === "ACTIVE" ? "Deactivate" : "Reactivate"}</button></div>
    <p role="status">{message}</p>
    <dialog ref={dialog} aria-labelledby="account-dialog-title" onCancel={(e) => { if (busy) e.preventDefault(); else setPin(""); }}>
      <h2 id="account-dialog-title">{action === "pin" ? "Reset PIN" : patient.status === "ACTIVE" ? "Deactivate patient" : "Reactivate patient"}</h2>
      <p>Patient ID: <strong>{patient.patientId}</strong></p>
      <form onSubmit={async (event) => {
        event.preventDefault();
        if (action === "pin" && !confirming) { if (/^\d{4}$/.test(pin)) setConfirming(true); return; }
        setBusy(true); setError("");
        try {
          const response = await fetch(`/api/admin/patients/${patient.id}/${action === "pin" ? "reset-pin" : "status"}`, {
            method: action === "pin" ? "POST" : "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(action === "pin" ? { pin } : { status: nextStatus }),
          });
          const result = await response.json(); if (!response.ok) throw new Error(result.error || "Unable to update account.");
          if (action === "status") onStatus(result.patient.status);
          setMessage(action === "pin" ? `✓ PIN reset for Patient ID ${result.patientId}.` : `✓ Patient ID ${result.patient.patientId} is now ${result.patient.status}.`);
          close();
        } catch (error) { setError((error as Error).message); }
        finally { setBusy(false); }
      }}>
        {action === "pin" && !confirming ? <label>New 4-digit PIN<input type="password" inputMode="numeric" pattern="[0-9]{4}" minLength={4} maxLength={4} autoComplete="new-password" value={pin} onChange={(e) => setPin(e.target.value)} required /></label>
          : <p>{action === "pin" ? "Confirm replacing this patient's PIN?" : `Confirm changing this patient to ${nextStatus}?`}</p>}
        {error && <p role="alert">⚠ {error}</p>}
        <div className="button-row"><button type="button" disabled={busy} onClick={close}>Cancel</button>
          <button type="submit" disabled={busy || (action === "pin" && !/^\d{4}$/.test(pin))}>{busy ? "Saving…" : confirming ? "Confirm" : "Continue"}</button></div>
      </form>
    </dialog>
  </section>;
}
