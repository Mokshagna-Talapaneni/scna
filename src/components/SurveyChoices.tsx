"use client";
export function SurveyChoices({ name, label, value, onChange, options, stacked = false, required = false }: {
  name: string; label: string; value?: string; onChange: (value: string) => void;
  options: { value: number; label: string }[]; stacked?: boolean; required?: boolean;
}) {
  const unanswered = required && value === undefined;
  return <fieldset className={`survey-field ${unanswered ? "survey-unanswered" : ""}`} aria-describedby={unanswered ? `${name}-hint` : undefined}>
    <legend>{label}</legend>
    <div className={stacked ? "survey-radio-stack" : "survey-score-row"}>
      {options.map((option) => <label className="survey-radio-card" key={option.value}>
        <input type="radio" name={name} value={option.value} checked={value === String(option.value)} required={required} onChange={() => onChange(String(option.value))} />
        <span>{option.label}</span>
      </label>)}
    </div>
    {unanswered && <p id={`${name}-hint`} className="survey-hint">Required — choose one answer.</p>}
  </fieldset>;
}
