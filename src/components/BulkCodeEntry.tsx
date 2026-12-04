"use client";
import { useState } from "react";
export function BulkCodeEntry({ id, onAdded }: { id: string; onAdded: () => void }) {
  const [codes, setCodes] = useState(""); const [busy, setBusy] = useState(false); const [message, setMessage] = useState("");
  return <section className="admin-panel"><h2>Add stimulation codes now</h2>
    <label>Stimulation codes (one per line)<textarea rows={5} value={codes} onChange={(e) => setCodes(e.target.value)} /></label>
    <button disabled={busy || !codes.trim()} onClick={async () => {
      setBusy(true); setMessage("");
      try {
        const response = await fetch("/api/admin/codes", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ patientId: id, codesText: codes }) });
        const result = await response.json(); if (!response.ok) throw new Error(result.error || "Unable to add codes.");
        setMessage(`✓ Added ${result.createdCount} codes; ${result.failedCount} skipped.`); setCodes(""); onAdded();
      } catch (error) { setMessage(`⚠ ${(error as Error).message}`); } finally { setBusy(false); }
    }}>Add codes</button><p role="status">{message}</p>
  </section>;
}
