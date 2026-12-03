import type { validatePostSurvey } from "./survey-validation";
export const DEFAULT_ALERT_SETTINGS = { threshold: 7, recipients: ["clee33@arizona.edu", "mokshatalapaneni@arizona.edu"] };
export type AlertPayload = {
  threshold: number; recipients: string[]; timezone: string; patientIdentifier: string;
  items: { item: string; score: number }[];
};
export function alertCandidates(answers: ReturnType<typeof validatePostSurvey>, threshold: number) {
  // Deliberate whitelist: pain and KSS are never alert inputs. Optional free text is never emailed.
  const values = [
    ["Itching", answers.itchingScore], ["Headache", answers.headacheScore], ["Fatigue", answers.fatigueScore],
    ["Dizziness", answers.dizzinessScore], ["Burning sensation", answers.burningScore],
    ["Other effect 1", answers.otherEffect1Label ? answers.otherEffect1Score : null],
    ["Other effect 2", answers.otherEffect2Label ? answers.otherEffect2Score : null],
    ["Other effect 3", answers.otherEffect3Label ? answers.otherEffect3Score : null],
  ] as const;
  return values.filter((entry): entry is readonly [typeof entry[0], number] => typeof entry[1] === "number" && entry[1] >= threshold)
    .map(([item, score]) => ({ item, score }));
}
export function validateAlertSettings(value: unknown) {
  const input = value as { threshold?: unknown; recipients?: unknown } | null;
  if (!input || typeof input.threshold !== "number" || !Number.isInteger(input.threshold) || input.threshold < 1 || input.threshold > 10 ||
      !Array.isArray(input.recipients) || input.recipients.length < 1 || input.recipients.length > 10 ||
      input.recipients.some((email) => typeof email !== "string" || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) throw new Error("Use a whole-number threshold from 1 to 10 and 1–10 valid recipient emails.");
  return { threshold: input.threshold, recipients: [...new Set((input.recipients as string[]).map((email) => email.trim().toLowerCase()))] };
}
export function alertEmailText(alert: { patientIdentifier: string; item: string; score: number; occurredAt: Date; timezone: string }) {
  return `Patient ID: ${alert.patientIdentifier}\nItem: ${alert.item}\nScore: ${alert.score}\nTime: ${new Intl.DateTimeFormat("en-US", { timeZone: alert.timezone, dateStyle: "medium", timeStyle: "long" }).format(alert.occurredAt)}`;
}
