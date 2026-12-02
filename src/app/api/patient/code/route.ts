import { NextRequest, NextResponse } from "next/server";
import { refreshTodayCodeForPatient } from "@/lib/patientCode";
import { requirePatient, patientError, PatientAccessError } from "@/lib/patient-access";
import { readJsonLimited } from "@/lib/request-body";
export async function GET(req: NextRequest) {
  try {
    const { assignment } = await requirePatient(req);
    return NextResponse.json({ code: assignment.code.code, codeId: assignment.codeId, status: "assigned", assignmentId: assignment.id }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return patientError(error); }
}
// Login assigns a code atomically. This endpoint cannot create a second session.
export const POST = GET;
export async function PATCH(req: NextRequest) {
  try {
    const { session } = await requirePatient(req);
    const body = await readJsonLimited(req, 1024) as { codeId?: string };
    if (typeof body?.codeId !== "string") throw new PatientAccessError(400, "Reload your code before requesting another.");
    const assignment = await refreshTodayCodeForPatient(session.patientRecordId, session.codeAssignmentId, body.codeId);
    if (!assignment) throw new PatientAccessError(409, "A replacement code is unavailable or stimulation has already started.");
    return NextResponse.json({ code: assignment.code.code, codeId: assignment.codeId, assignmentId: assignment.id, status: "assigned" });
  } catch (error) { return patientError(error); }
}
