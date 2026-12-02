"use client";
import { useState } from "react";
export default function SecurityPage() {
  const [kind, setKind] = useState("patient");
  const [identifier, setIdentifier] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  return <div className="admin-panel"><h1 className="page-title">Unlock account</h1>
    <p>Account locks expire after 15 minutes. Unlocking does not bypass the network rate limit.</p>
    <form className="stacked-form" onSubmit={async (event) => {
      event.preventDefault(); setBusy(true); setMessage("");
      try {
        const response = await fetch("/api/admin/unlock", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind, identifier }) });
        const result = await response.json();
        setMessage(response.ok ? "✓ Account unlocked." : `⚠ ${result.error}`);
      } catch { setMessage("⚠ Unable to unlock account. Try again."); }
      finally { setBusy(false); }
    }}>
      <label className="form-label">Account type<select className="form-input" value={kind} onChange={(e) => setKind(e.target.value)}>
        <option value="patient">Patient</option><option value="admin">Admin</option>
      </select></label>
      <label className="form-label">{kind === "patient" ? "Patient ID" : "Admin email"}
        <input className="form-input" value={identifier} onChange={(e) => setIdentifier(e.target.value)} required maxLength={254} />
      </label>
      <button className="btn btn-primary" disabled={busy}>{busy ? "Unlocking…" : "Unlock"}</button>
      <p role="status">{message}</p>
    </form>
  </div>;
}
