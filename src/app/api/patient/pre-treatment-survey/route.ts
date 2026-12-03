import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requirePatient, patientError, PatientAccessError } from "@/lib/patient-access";
import { lockPatient } from "@/lib/patientCode";
import { validateKss, SurveyValidationError } from "@/lib/survey-validation";
import { readJsonLimited } from "@/lib/request-body";
export async function POST(req: NextRequest) {
  try {
    const { session } = await requirePatient(req);
    const kssScore = validateKss(await readJsonLimited(req, 1024));
    await prisma.$transaction(async (tx) => {
      await lockPatient(tx, session.patientRecordId);
      const assignment = await tx.codeAssignment.findFirst({ where: { id: session.codeAssignmentId, patientId: session.patientRecordId }, include: { consents: true, preTreatmentSurvey: true } });
      if (!assignment || assignment.status !== "ACTIVE" || assignment.sessionCompletedAt) throw new PatientAccessError(401);
      if (assignment.preTreatmentSurvey) {
        if (assignment.preTreatmentSurvey.kssScore !== kssScore) throw new PatientAccessError(409, "This survey was already submitted. Please continue to the instructions.");
        return;
      }
      if (assignment.stimulationStartedAt) throw new PatientAccessError(409, "The before-treatment survey must be completed before stimulation.");
      if (!assignment.consents.some((c) => c.kind === "STUDY" && c.choice) || !assignment.consents.some((c) => c.kind === "VIDEO")) throw new PatientAccessError(409, "Complete consent first.");
      await tx.preTreatmentSurvey.create({ data: { patientId: session.patientRecordId, codeAssignmentId: assignment.id, kssScore } });
      // KSS is recorded only. It must never create an alert or trigger a message.
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof SurveyValidationError) return NextResponse.json({ error: error.message }, { status: 400 });
    return patientError(error);
  }
}
