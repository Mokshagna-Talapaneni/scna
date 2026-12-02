"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useRequirePatientSession } from "@/hooks/useRequirePatientSession";

const CONSENT_TEXT = `
Please read the following information carefully.

This website will guide you through a neuromodulation treatment. The instructions
are designed to help you follow your clinician's recommendations safely.

This site does not provide medical diagnosis or replace your healthcare provider.
If you feel unwell, unsafe, or unsure at any point, stop the treatment and contact
your clinician or emergency services immediately.

By checking the box below, you confirm that:
- You understand that this is an instructional tool only.
- You will follow any safety guidance given by your clinician.
- You will stop and seek help if you feel unwell or unsure.
`;

export default function ConsentPage() {
  const router = useRouter();
  const [accepted, setAccepted] = useState(false);
  useRequirePatientSession();

  const handleContinue = () => {
    // TODO: save consent to backend if needed
    router.push("/video-recording-start");
  };

  return (
    <div>
      <h1 className="page-title">Consent</h1>
      <p className="page-subtitle">
        Please scroll through and read the information below, then check the box
        to agree.
      </p>

      <div className="scroll-box">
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

      <div className="button-row">
        <button
          className="btn btn-primary"
          disabled={!accepted}
          onClick={handleContinue}
        >
          I Agree and Continue
        </button>
      </div>
    </div>
  );
}
