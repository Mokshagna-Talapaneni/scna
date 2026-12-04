"use client";
import { useEffect, useState } from "react";
export default function AlertSettingsPage() {
  const [threshold, setThreshold] = useState("");
  const [recipients, setRecipients] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(true);
  useEffect(() => {
    fetch("/api/admin/alert-settings").then(async (response) => {
      const result = await response.json(); if (!response.ok) throw new Error(result.error);
      setThreshold(String(result.settings.threshold)); setRecipients(result.settings.recipients.join("\n"));
    }).catch(() => setMessage("⚠ Unable to load settings. Refresh to try again.")).finally(() => setBusy(false));
  }, []);
  return <div className="admin-panel"><h1>Adverse-effect alert settings</h1>
    <p>These settings apply to new after-treatment surveys. KSS never generates alerts. Existing queued alerts retain their original settings.</p>
    <form className="stacked-form" onSubmit={async (event) => {
      event.preventDefault(); setBusy(true); setMessage("");
      try {
        const response = await fetch("/api/admin/alert-settings", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ threshold: Number(threshold), recipients: recipients.split(/[,\n]/).map((email) => email.trim()).filter(Boolean) }) });
        if (!response.ok) throw new Error((await response.json()).error || "Unable to save.");
        setMessage("✓ Settings saved.");
      } catch (error) { setMessage(`⚠ ${(error as Error).message}`); }
      finally { setBusy(false); }
    }}>
      <label>Threshold (inclusive)<input className="form-input" type="number" min={1} max={10} step={1} required value={threshold} onChange={(e) => setThreshold(e.target.value)} /></label>
      <label>Email recipients (one per line)<textarea className="form-input" rows={5} required value={recipients} onChange={(e) => setRecipients(e.target.value)} /></label>
      <button disabled={busy} className="btn btn-primary">Save settings</button><p role="status">{message}</p>
    </form>
  </div>;
}
