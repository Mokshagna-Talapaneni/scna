import { alertCandidates, DEFAULT_ALERT_SETTINGS } from "./alert-rules";
import { prisma } from "./db";
import { lockPatient } from "./patientCode";
import { PatientAccessError } from "./patient-access";
import { validatePostSurvey } from "./survey-validation";
import type { PatientSessionPayload } from "./session";
export async function completeSession(session: PatientSessionPayload & { codeAssignmentId: string }, answers: ReturnType<typeof validatePostSurvey>) {
  return prisma.$transaction(async (tx) => {
    await lockPatient(tx, session.patientRecordId);
    const assignment = await tx.codeAssignment.findFirst({ where: { id: session.codeAssignmentId, patientId: session.patientRecordId, patient: { status: "ACTIVE" } }, include: { consents: true, preTreatmentSurvey: true } });
    if (!assignment) throw new PatientAccessError(401);
    // Read before changing status. Retries return the original result and never re-log completion.
    const existing = await tx.surveyResponse.findFirst({ where: { codeAssignmentId: assignment.id }, orderBy: { createdAt: "asc" } });
    if (existing) return { survey: existing, created: false };
    if (assignment.status !== "ACTIVE" || assignment.sessionCompletedAt) throw new PatientAccessError(409, "This session is already finished.");
    if (!assignment.instructionsCompletedAt || !assignment.sessionStartedAt || !assignment.stimulationStartedAt || !assignment.consents.some((c) => c.kind === "STUDY" && c.choice)) throw new PatientAccessError(409, "Complete the session instructions first.");
    if (!assignment.preTreatmentSurvey) throw new PatientAccessError(409, "Complete the Before-Treatment Survey first.");
    const settings = await tx.alertSettings.findUnique({ where: { id: "default-alert-settings" } }) ?? DEFAULT_ALERT_SETTINGS;
    const timezone = (await tx.studySettings.findFirst({ orderBy: { createdAt: "desc" }, select: { timezone: true } }))?.timezone ?? "America/Phoenix";
    const items = alertCandidates(answers, settings.threshold);
    const alertPayload = { threshold: settings.threshold, recipients: settings.recipients, timezone, patientIdentifier: session.patientId, items };
    const survey = await tx.surveyResponse.create({ data: { ...answers, alertPayload, alertDispatchPending: items.length > 0, patientId: session.patientRecordId, codeAssignmentId: assignment.id } });
    const completedAt = new Date();
    await tx.codeAssignment.update({ where: { id: assignment.id }, data: { status: "REDEEMED", redeemedAt: completedAt, sessionCompletedAt: completedAt } });
    await tx.stimulationCode.update({ where: { id: assignment.codeId }, data: { status: "USED" } });
    await tx.patientActivity.create({ data: { patientId: session.patientRecordId, type: "SESSION_COMPLETE", note: `Session ${assignment.id} completed` } });
    return { survey, created: true };
  });
}
