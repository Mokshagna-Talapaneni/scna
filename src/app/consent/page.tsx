"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useRequirePatientSession } from "@/hooks/useRequirePatientSession";

import { CONSENT_TEXT } from "@/lib/consent";

export default function ConsentPage() {
  const router = useRouter();
  const [accepted, setAccepted] = useState(false);
  useRequirePatientSession();

  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const handleContinue = async () => {
setSaving(true); setError(null);
    try {
      const response = await fetch("/api/patient/consent", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind: "STUDY", choice: accepted }) });
      if (!response.ok) throw new Error((await response.json()).error || "Unable to save consent.");
      router.replace("/video-recording-start");
    } catch (error) { setError((error as Error).message); }
    finally { setSaving(false); }
  };

  return (
    <div>
      <h1 className="page-title">Consent</h1>
      <p className="page-subtitle">
        Please scroll through and read the information below, then check the box
        to agree.
      </p>

      <div className="scroll-box" tabIndex={0} aria-label="Consent information">
        {CONSENT_TEXT.split("\n").map((line, idx) =>
          line.trim() ? (
            <p key={idx} style={{ marginBottom: "0.5rem", fontSize: "1.05rem" }}>
              {line}
            </p>
          ) : (
            <div key={idx} style={{ height: "0.5rem" }} />
          )
        )}
      </div>

      <div style={{ marginBottom: "1rem" }}>
        <label style={{ display: "flex", gap: "0.5rem", alignItems: "center" }}>
          <input
            type="checkbox"
            checked={accepted}
            onChange={(e) => setAccepted(e.target.checked)}
          />
          <span>I have read and understand the information above.</span>
        </label>
      </div>

      {error && <p role="alert">{error}</p>}
      <div className="button-row">
        <button
          className="btn btn-primary"
          disabled={!accepted || saving}
          onClick={handleContinue}
        >
          I Agree and Continue
        </button>
      </div>
    </div>
  );
}
