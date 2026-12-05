import { patientResumePath } from "./patient-progress";
import { consentNotConfigured, CONSENT_CONFIGURATION_ERROR } from "./consent";
import { NextRequest, NextResponse } from "next/server";
import { getPatientSession, getPatientSessionFromCookies, clearPatientSession } from "./auth";
import { prisma } from "./db";
import { redirect } from "next/navigation";
import type { PatientSessionPayload } from "./session";
export class PatientAccessError extends Error {
  constructor(public status: number, message = "Please sign in again.") { super(message); }
}
export async function patientContext(session: PatientSessionPayload | null, allowCompleted = false) {
  if (!session) throw new PatientAccessError(401);
  const assignment = await prisma.codeAssignment.findFirst({
    where: { id: session.codeAssignmentId, patientId: session.patientRecordId, patient: { status: "ACTIVE" } },
    include: { code: true, consents: true, preTreatmentSurvey: true },
  });
  if (!assignment || (!allowCompleted && (assignment.status !== "ACTIVE" || assignment.sessionCompletedAt)) ||
      (allowCompleted && !["ACTIVE", "REDEEMED"].includes(assignment.status))) throw new PatientAccessError(401);
  return { session, assignment };
}
export async function requirePatient(req: NextRequest, allowCompleted = false) {
  const context = await patientContext(getPatientSessionFromCookies(req.cookies), allowCompleted);
  if (consentNotConfigured() && !["/api/patient/consent", "/api/patient/contact", "/api/patient/session"].includes(req.nextUrl.pathname)) throw new PatientAccessError(503, CONSENT_CONFIGURATION_ERROR);
  return context;
}
export function patientError(error: unknown) {
  const response = NextResponse.json({ error: error instanceof PatientAccessError ? error.message : "Unable to save. Please try again." },
    { status: error instanceof PatientAccessError ? error.status : 500, headers: { "Cache-Control": "private, no-store" } });
  if (error instanceof PatientAccessError && error.status === 401) clearPatientSession(response);
  return response;
}
export async function requirePatientPage(stage: "consent" | "camera" | "before" | "instructions" | "survey" | "resources") {
  let context;
  try { context = await patientContext(await getPatientSession()); }
  catch (error) { if (error instanceof PatientAccessError) redirect("/login"); throw error; }
  const { assignment } = context;
  if (consentNotConfigured() && !["consent", "camera", "resources"].includes(stage)) redirect("/consent");
  if (stage !== "consent" && stage !== "resources" && !assignment.consents.some((c) => c.kind === "STUDY" && c.choice)) redirect("/consent");
  if (["before", "instructions", "survey"].includes(stage) && !assignment.consents.some((c) => c.kind === "VIDEO")) redirect("/video-recording-start");
  if (["instructions", "survey"].includes(stage) && !assignment.preTreatmentSurvey) redirect("/before-treatment-survey");
  if ((stage === "consent" && assignment.consents.some((c) => c.kind === "STUDY" && c.choice)) || (stage === "camera" && assignment.consents.some((c) => c.kind === "VIDEO")) || (stage === "before" && assignment.preTreatmentSurvey) || (stage === "instructions" && assignment.instructionsCompletedAt)) redirect(patientResumePath(assignment));
  if (stage === "survey" && (!assignment.stimulationStartedAt || !assignment.instructionsCompletedAt)) redirect("/instructions");
  if (stage === "instructions") await prisma.codeAssignment.updateMany({ where: { id: assignment.id, status: "ACTIVE", sessionStartedAt: null }, data: { sessionStartedAt: new Date() } });
  return context;

}
