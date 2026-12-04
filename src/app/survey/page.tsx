"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useRequirePatientSession } from "@/hooks/useRequirePatientSession";
import { SurveyChoices } from "@/components/SurveyChoices";
import { integerAnswer, validatePostSurvey } from "@/lib/survey-validation";
const SIDE_EFFECTS = [
  { name: "itchingScore", label: "Itching" }, { name: "headacheScore", label: "Headache" },
  { name: "fatigueScore", label: "Fatigue" }, { name: "dizzinessScore", label: "Dizziness" },
  { name: "burningScore", label: "Burning sensation" },
];
const SCORES = Array.from({ length: 11 }, (_, value) => ({ value, label: String(value) }));
export default function SurveyPage() {
  const router = useRouter();
  const checking = useRequirePatientSession();
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (key: string, value: string) => setAnswers((current) => ({ ...current, [key]: value }));
  let valid = false;
  try { validatePostSurvey(answers); valid = true; } catch { /* No missing answer is replaced with zero. */ }
  const painMissing = integerAnswer(answers.painScore, 0, 100) === null;
  return <div className="study-survey"><h1 className="page-title">After-Treatment Survey</h1>
    <p className="page-subtitle">Please answer the questions below to help us document your session.</p>
    {checking && <p role="status">Checking your session. If you are offline, reconnect or refresh to try again.</p>}
    <form onSubmit={async (event) => {
      event.preventDefault(); if (!valid) return;
      setSaving(true); setError(null);
      try {
        const response = await fetch("/api/patient/survey", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(answers) });
        if (!response.ok) throw new Error((await response.json()).error || "Unable to submit. Please try again.");
        router.replace("/exit");
      } catch (error) { setError((error as Error).message); }
      finally { setSaving(false); }
    }}>
      <div className={`survey-field ${painMissing ? "survey-unanswered" : ""}`}>
        <h2 className="form-label">Part 1: Numeric Rating Scale</h2>
        {/* TODO: confirm knee pain wording with PI; preserve validated wording until approved. */}
        <label htmlFor="painScore">What is your average knee pain over the past 24 hours (0-100; 0 = no pain, 100 = worst pain imaginable)?</label>
        <input id="painScore" name="painScore" type="number" min={0} max={100} step={1} required className="form-input" value={answers.painScore ?? ""} onChange={(e) => set("painScore", e.target.value)} aria-describedby={painMissing ? "pain-hint" : undefined} />
        {painMissing && <p id="pain-hint" className="survey-hint">Required — enter a whole number from 0 to 100.</p>}
      </div>
      <h2 className="form-label">Part 2: Side effect assessment</h2>
      <p>For each item, select the severity you experienced from 0 (not at all) to 10 (highest degree). If you did not
            experience a specific side effect, select 0.</p>
      {SIDE_EFFECTS.map((effect) => <SurveyChoices key={effect.name} name={effect.name} label={effect.label} value={answers[effect.name]} onChange={(value) => set(effect.name, value)} options={SCORES} required />)}
      {[1, 2, 3].map((index) => {
        const labelKey = `otherEffect${index}Label`, scoreKey = `otherEffect${index}Score`;
        const hasLabel = Boolean(answers[labelKey]?.trim());
        const hasScore = integerAnswer(answers[scoreKey], 0, 10) !== null;
        return <section key={index} className={`survey-field ${hasLabel !== hasScore ? "survey-unanswered" : ""}`}>
          <label htmlFor={labelKey}>Other possible side effect (optional)</label>
          <input id={labelKey} name={labelKey} className="form-input" maxLength={200} value={answers[labelKey] ?? ""} onChange={(e) => set(labelKey, e.target.value)} />
          <SurveyChoices name={scoreKey} label={`Severity of other effect ${index}`} value={answers[scoreKey]} onChange={(value) => set(scoreKey, value)} options={SCORES} />
          {(hasLabel || hasScore) && <button type="button" className="btn btn-outline" onClick={() => setAnswers((current) => {
            const copy = { ...current }; delete copy[labelKey]; delete copy[scoreKey]; return copy;
          })}>Clear other effect {index}</button>}
          {hasLabel !== hasScore && <p className="survey-hint">Complete both the description and score, or clear this item.</p>}
        </section>;
      })}
      {!valid && <p>Answer all required items and complete or clear each optional item to enable Submit Survey.</p>}
      {error && <p role="alert" className="form-error">⚠ {error}</p>}
      <button type="submit" className="btn btn-primary" disabled={!valid || checking || saving}>{saving ? "Saving…" : error ? "Retry submission" : "Submit Survey"}</button>
    </form>
  </div>;
}
