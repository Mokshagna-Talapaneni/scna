export class SurveyValidationError extends Error {}
export function integerAnswer(value: unknown, min: number, max: number): number | null {
  if (typeof value !== "number" && (typeof value !== "string" || !/^\d+$/.test(value))) return null;
  const number = Number(value);
  return Number.isInteger(number) && number >= min && number <= max ? number : null;
}
export function validatePostSurvey(input: unknown) {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new SurveyValidationError("Complete all required answers.");
  const body = input as Record<string, unknown>;
  const required = (name: string, max = 10) => {
    const value = integerAnswer(body[name], 0, max);
    if (value === null) throw new SurveyValidationError(`Answer ${name.replace("Score", "")} using a whole number from 0 to ${max}.`);
    return value;
  };
  const optional = (index: number) => {
    const label = body[`otherEffect${index}Label`];
    const score = body[`otherEffect${index}Score`];
    if (label !== undefined && typeof label !== "string") throw new SurveyValidationError("Invalid other effect description.");
    const text = typeof label === "string" ? label.trim() : "";
    if (!text && (score === undefined || score === null || score === "")) return { label: null, score: null };
    const number = integerAnswer(score, 0, 10);
    if (!text || text.length > 200 || number === null) throw new SurveyValidationError("Complete both the description and score for each other effect, or clear both.");
    return { label: text, score: number };
  };
  const a = optional(1), b = optional(2), c = optional(3);
  return { painScore: required("painScore", 100), itchingScore: required("itchingScore"), headacheScore: required("headacheScore"),
    fatigueScore: required("fatigueScore"), dizzinessScore: required("dizzinessScore"), burningScore: required("burningScore"),
    otherEffect1Label: a.label, otherEffect1Score: a.score, otherEffect2Label: b.label, otherEffect2Score: b.score,
    otherEffect3Label: c.label, otherEffect3Score: c.score };
}

export function validateKss(input: unknown) {
  if (!input || typeof input !== "object") throw new SurveyValidationError("Select one sleepiness option.");
  const score = integerAnswer((input as { kssScore?: unknown }).kssScore, 1, 9);
  if (score === null) throw new SurveyValidationError("Select one sleepiness option from 1 to 9.");
  return score;
}
