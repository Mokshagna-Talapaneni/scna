import { NextRequest, NextResponse } from "next/server";
import { requirePatient, patientError, PatientAccessError } from "@/lib/patient-access";
import { prisma } from "@/lib/db";
import { lockPatient } from "@/lib/patientCode";
import { CONSENT_VERSION, VIDEO_CONSENT_VERSION, consentNotConfigured, CONSENT_CONFIGURATION_ERROR } from "@/lib/consent";
import { readJsonLimited } from "@/lib/request-body";
export async function POST(req: NextRequest) {
  try {
    const { session } = await requirePatient(req);
    if (consentNotConfigured()) throw new PatientAccessError(503, CONSENT_CONFIGURATION_ERROR);
    const body = await readJsonLimited(req, 1024) as { kind?: string; choice?: boolean };
    if (!body || !["STUDY", "VIDEO"].includes(body.kind ?? "") || typeof body.choice !== "boolean") throw new PatientAccessError(400, "Select a consent choice.");
    const kind = body.kind as "STUDY" | "VIDEO";
    const choice = body.choice;
    await prisma.$transaction(async (tx) => {
      await lockPatient(tx, session.patientRecordId);
      const assignment = await tx.codeAssignment.findUnique({ where: { id: session.codeAssignmentId }, include: { consents: true } });
      if (!assignment || assignment.patientId !== session.patientRecordId || assignment.status !== "ACTIVE" || assignment.sessionCompletedAt) throw new PatientAccessError(401);
      if (kind === "VIDEO" && !assignment.consents.some((c) => c.kind === "STUDY" && c.choice)) throw new PatientAccessError(409, "Complete consent first.");
      const existing = assignment.consents.find((c) => c.kind === kind);
      if (existing) { if (existing.choice !== choice) throw new PatientAccessError(409, "Consent has already been recorded. Contact the study team to change it."); return; }
      await tx.consentRecord.create({ data: { patientId: session.patientRecordId, codeAssignmentId: assignment.id, kind, choice,
        version: kind === "STUDY" ? CONSENT_VERSION : VIDEO_CONSENT_VERSION } });
      await tx.patientActivity.create({ data: { patientId: session.patientRecordId, type: "CONSENT_GIVEN", note: `${kind}: ${choice ? "yes" : "no"}; session ${assignment.id}` } });
    });
    return NextResponse.json({ ok: true });
  } catch (error) { return patientError(error); }
}
