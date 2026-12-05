import { consentNotConfigured, CONSENT_CONFIGURATION_ERROR } from "@/lib/consent";
import { NextRequest, NextResponse } from "next/server";
import { requirePatient, patientError, PatientAccessError } from "@/lib/patient-access";
import { prisma } from "@/lib/db";
import { lockPatient } from "@/lib/patientCode";
import { readJsonLimited } from "@/lib/request-body";
import { patientResumePath, validInstructionTransition } from "@/lib/patient-progress";
export async function GET(req: NextRequest) {
  try {
    const { assignment } = await requirePatient(req);
    return NextResponse.json({ assignmentId: assignment.id, resumePath: patientResumePath(assignment), instructionStep: assignment.instructionStep,
      videoConsent: assignment.consents.find((c) => c.kind === "VIDEO")?.choice ?? null,
      sessionStartedAt: assignment.sessionStartedAt, stimulationStartedAt: assignment.stimulationStartedAt }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return patientError(error); }
}
export async function POST(req: NextRequest) {
  try {
    const { session } = await requirePatient(req);
    if (consentNotConfigured()) throw new PatientAccessError(503, CONSENT_CONFIGURATION_ERROR);
    const body = await readJsonLimited(req, 1024) as { event?: string; step?: number };
    if (!["INSTRUCTIONS", "STIMULATION", "STEP", "FINISH"].includes(body?.event ?? "")) throw new PatientAccessError(400, "Invalid session event.");
    await prisma.$transaction(async (tx) => {
      await lockPatient(tx, session.patientRecordId);
      const assignment = await tx.codeAssignment.findUnique({ where: { id: session.codeAssignmentId }, include: { consents: true, preTreatmentSurvey: true } });
      if (!assignment || assignment.patientId !== session.patientRecordId || assignment.status !== "ACTIVE" || assignment.sessionCompletedAt) throw new PatientAccessError(401);
      if (!assignment.consents.some((c) => c.kind === "STUDY" && c.choice) || !assignment.consents.some((c) => c.kind === "VIDEO")) throw new PatientAccessError(409, "Complete consent first.");
      if (!assignment.preTreatmentSurvey) throw new PatientAccessError(409, "Complete the Before-Treatment Survey first.");
      const now = new Date();
      if (body.event === "FINISH") {
        if (assignment.instructionStep !== 10 || !assignment.stimulationStartedAt) throw new PatientAccessError(409, "Complete the instructions first.");
        await tx.codeAssignment.update({ where: { id: assignment.id }, data: { instructionsCompletedAt: assignment.instructionsCompletedAt ?? now } });
        return;
      }
      const nextStep = body.event === "STIMULATION" ? 9 : body.event === "STEP" ? body.step : assignment.instructionStep;
      if (assignment.instructionsCompletedAt || !validInstructionTransition(assignment.instructionStep, nextStep)) throw new PatientAccessError(409, "Session progress changed. Reload to continue.");
      await tx.codeAssignment.update({ where: { id: assignment.id }, data: {
        instructionStep: nextStep, sessionStartedAt: assignment.sessionStartedAt ?? now,
        ...((nextStep ?? 0) >= 9 ? { stimulationStartedAt: assignment.stimulationStartedAt ?? now } : {}),
      } });
    });
    return NextResponse.json({ ok: true });
  } catch (error) { return patientError(error); }
}
