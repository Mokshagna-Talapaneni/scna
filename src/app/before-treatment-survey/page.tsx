"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useRequirePatientSession } from "@/hooks/useRequirePatientSession";
import { SurveyChoices } from "@/components/SurveyChoices";
const KSS_OPTIONS = [
  "Extremely alert", "Very alert", "Alert", "Rather alert", "Neither alert nor sleepy", "Some signs of sleepiness",
  "Sleepy, but no effort to keep awake", "Sleepy, some effort to keep awake", "Very sleepy, great effort to keep awake, fighting sleep",
].map((label, index) => ({ value: index + 1, label: `${index + 1} = ${label}` }));
export default function BeforeTreatmentSurvey() {
  const router = useRouter();
  const checking = useRequirePatientSession();
  const [score, setScore] = useState<string>();
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  return <div className="study-survey"><h1 className="page-title">Before-Treatment Survey</h1>
    <p>Please select the number that best describes your level of sleepiness right now (during the past 5–10 minutes).</p>
    {checking && <p role="status">Checking your session. If you are offline, reconnect or refresh to try again.</p>}
    <form onSubmit={async (event) => {
      event.preventDefault(); setSaving(true); setError(null);
      try {
        const response = await fetch("/api/patient/pre-treatment-survey", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kssScore: score }) });
        if (!response.ok) throw new Error((await response.json()).error || "Unable to save your answer.");
        router.replace("/instructions");
      } catch (error) { setError((error as Error).message); }
      finally { setSaving(false); }
    }}>
      <SurveyChoices name="kssScore" label="Karolinska Sleepiness Scale" value={score} onChange={setScore} options={KSS_OPTIONS} stacked required />
      {score === undefined && <p>Select one option to enable Continue.</p>}
      {error && <p role="alert" className="form-error">⚠ {error}</p>}
      <button type="submit" className="btn btn-primary" disabled={score === undefined || checking || saving}>{saving ? "Saving…" : error ? "Retry" : "Continue"}</button>
    </form>
  </div>;
}
