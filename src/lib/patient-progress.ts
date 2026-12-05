export const PATIENT_STEPS = [
  { path: "/consent", label: "Consent" }, { path: "/video-recording-start", label: "Camera" },
  { path: "/before-treatment-survey", label: "Before-Treatment Survey" }, { path: "/instructions", label: "Instructions" },
  { path: "/survey", label: "After-Treatment Survey" }, { path: "/exit", label: "Done" },
];
type Progress = { status: string; sessionCompletedAt?: Date | null; instructionsCompletedAt?: Date | null;
  consents: { kind: string; choice: boolean }[]; preTreatmentSurvey?: unknown };
export function patientResumePath(assignment: Progress) {
  if (assignment.status === "REDEEMED" || assignment.sessionCompletedAt) return "/exit";
  if (!assignment.consents.some((c) => c.kind === "STUDY" && c.choice)) return "/consent";
  if (!assignment.consents.some((c) => c.kind === "VIDEO")) return "/video-recording-start";
  if (!assignment.preTreatmentSurvey) return "/before-treatment-survey";
  return assignment.instructionsCompletedAt ? "/survey" : "/instructions";
}
export function validInstructionTransition(current: number, next: unknown) {
  return typeof next === "number" && Number.isInteger(next) && next >= 0 && next <= 10 && (next <= current + 1 || next === 9);
}
