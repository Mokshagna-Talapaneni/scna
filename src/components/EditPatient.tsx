"use client";
import { useState } from "react";
import { DateOfBirthSelect } from "./DateOfBirthSelect";
export function EditPatient({ patient, onSaved }: { patient: { id: string; firstName: string | null; lastName: string | null; dob: string | null }; onSaved: () => void }) {
  const [open, setOpen] = useState(false); const [firstName, setFirstName] = useState(patient.firstName ?? "");
  const [lastName, setLastName] = useState(patient.lastName ?? ""); const [dob, setDob] = useState(patient.dob?.slice(0, 10) ?? "");
  const [busy, setBusy] = useState(false); const [message, setMessage] = useState("");
  return <section><button className="btn btn-outline" onClick={() => setOpen(!open)}>Edit patient</button>{open && <form onSubmit={async (event) => {
    event.preventDefault(); setBusy(true); setMessage("");
    try {
      const response = await fetch(`/api/admin/patients/${patient.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ firstName, lastName, dob }) });
      if (!response.ok) throw new Error((await response.json()).error || "Unable to save patient.");
      setMessage("✓ Patient updated."); onSaved();
    } catch (error) { setMessage(`⚠ ${(error as Error).message}`); } finally { setBusy(false); }
  }}>
    <label>First name<input className="form-input" value={firstName} onChange={(e) => setFirstName(e.target.value)} required /></label>
    <label>Last name<input className="form-input" value={lastName} onChange={(e) => setLastName(e.target.value)} required /></label>
    <DateOfBirthSelect value={dob} onChange={setDob} /><button disabled={busy}>Save patient</button>
  </form>}<p role="status">{message}</p></section>;
}
