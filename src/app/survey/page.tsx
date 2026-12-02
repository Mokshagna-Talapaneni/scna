"use client";

import { useState } from "react";
import { useForm, Controller } from "react-hook-form";
import { useRequirePatientSession } from "@/hooks/useRequirePatientSession";
import { useRouter } from "next/navigation";

type SurveyFormValues = {
  painScore: string;
  itchingScore: string;
  headacheScore: string;
  fatigueScore: string;
  dizzinessScore: string;
  otherEffect1Label: string;
  otherEffect1Score: string;
  otherEffect2Label: string;
  otherEffect2Score: string;
  otherEffect3Label: string;
  otherEffect3Score: string;
};

const SIDE_EFFECTS: { name: keyof SurveyFormValues; label: string }[] = [
  { name: "itchingScore", label: "Itching" },
  { name: "headacheScore", label: "Headache" },
  { name: "fatigueScore", label: "Fatigue" },
  { name: "dizzinessScore", label: "Dizziness" },
];

export default function SurveyPage() {
  const router = useRouter();
  const { handleSubmit, control, register } = useForm<SurveyFormValues>();
  useRequirePatientSession();
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const onSubmit = async (data: SurveyFormValues) => {
    setSaving(true); setError(null);
    try {
      const response = await fetch("/api/patient/survey", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Unable to submit. Please try again.");
      router.replace("/exit");
    } catch (error) { setError((error as Error).message); }
    finally { setSaving(false); }

  };

  return (
    <div>
      <h1 className="page-title">After-Treatment Survey</h1>
      <p className="page-subtitle">
        Please answer the questions below to help us document your session.
      </p>

      <form onSubmit={handleSubmit(onSubmit)}>
        <div className="form-field">
          <label className="form-label">
            Part 1: Numeric Rating Scale
          </label>
          <p className="page-subtitle">
            What is your average knee pain over the past 24 hours (0-100; 0 = no pain, 100 = worst pain imaginable)?
          </p>
          <input
            type="number"
            className="form-input"
            min={0}
            max={100}
            step={1}
            {...register("painScore", { required: true })}
          />
        </div>

        <div className="form-field">
          <label className="form-label">Part 2: Side effect assessment</label>
          <p className="page-subtitle">
            For each item, select the severity you experienced from 0 (not at all) to 10 (highest degree). If you did not
            experience a specific side effect, select 0.
          </p>
        </div>

        {SIDE_EFFECTS.map((effect) => (
          <div key={effect.name} className="form-field">
            <label className="form-label">{effect.label}</label>
            <Controller
              name={effect.name}
              control={control}
              rules={{ required: true }}
              render={({ field }) => (
                <div className="radio-row">
                  {Array.from({ length: 11 }, (_, index) => index).map((val) => (
                    <label key={val}>
                      <input
                        type="radio"
                        value={String(val)}
                        checked={field.value === String(val)}
                        onChange={() => field.onChange(String(val))}
                      />
                      <span>{val}</span>
                    </label>
                  ))}
                </div>
              )}
            />
          </div>
        ))}

        <div className="form-field">
          <label className="form-label">Other possible side effect (optional)</label>
          <input
            className="form-input"
            placeholder="Describe the side effect"
            {...register("otherEffect1Label")}
          />
          <Controller
            name="otherEffect1Score"
            control={control}
            render={({ field }) => (
              <div className="radio-row">
                {Array.from({ length: 11 }, (_, index) => index).map((val) => (
                  <label key={val}>
                    <input
                      type="radio"
                      value={String(val)}
                      checked={field.value === String(val)}
                      onChange={() => field.onChange(String(val))}
                    />
                    <span>{val}</span>
                  </label>
                ))}
              </div>
            )}
          />
        </div>

        <div className="form-field">
          <label className="form-label">Other possible side effect (optional)</label>
          <input
            className="form-input"
            placeholder="Describe the side effect"
            {...register("otherEffect2Label")}
          />
          <Controller
            name="otherEffect2Score"
            control={control}
            render={({ field }) => (
              <div className="radio-row">
                {Array.from({ length: 11 }, (_, index) => index).map((val) => (
                  <label key={val}>
                    <input
                      type="radio"
                      value={String(val)}
                      checked={field.value === String(val)}
                      onChange={() => field.onChange(String(val))}
                    />
                    <span>{val}</span>
                  </label>
                ))}
              </div>
            )}
          />
        </div>

        <div className="form-field">
          <label className="form-label">Other possible side effect (optional)</label>
          <input
            className="form-input"
            placeholder="Describe the side effect"
            {...register("otherEffect3Label")}
          />
          <Controller
            name="otherEffect3Score"
            control={control}
            render={({ field }) => (
              <div className="radio-row">
                {Array.from({ length: 11 }, (_, index) => index).map((val) => (
                  <label key={val}>
                    <input
                      type="radio"
                      value={String(val)}
                      checked={field.value === String(val)}
                      onChange={() => field.onChange(String(val))}
                    />
                    <span>{val}</span>
                  </label>
                ))}
              </div>
            )}
          />
        </div>

        {error && <p role="alert" className="form-error">{error}</p>}
        <div className="button-row">
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? "Saving…" : error ? "Retry submission" : "Submit Survey"}
          </button>
        </div>
      </form>
    </div>
  );
}
