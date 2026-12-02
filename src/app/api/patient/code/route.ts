import { NextRequest, NextResponse } from "next/server";
import { getPatientSessionFromCookies } from "@/lib/auth";
import { ensureTodayCodeForPatient, getTodayAssignmentForPatient, refreshTodayCodeForPatient } from "@/lib/patientCode";
import { prisma } from "@/lib/db";

async function requirePatient(req: NextRequest) {
  const session = getPatientSessionFromCookies(req.cookies);
  if (!session) return { response: NextResponse.json({ error: "Not authenticated" }, { status: 401 }) };

  const patient = await prisma.patient.findUnique({
    where: { id: session.patientRecordId },
  });

  if (!patient) {
    return { response: NextResponse.json({ error: "Patient not found" }, { status: 401 }) };
  }

  return { patient };
}

export async function GET(req: NextRequest) {
  const { response, patient } = await requirePatient(req);
  if (response) return response;

  const assignment = await getTodayAssignmentForPatient(patient.id);

  return NextResponse.json({
    code: assignment?.code.code ?? null,
    assignedFor: assignment?.assignedFor?.toISOString() ?? null,
    status: assignment ? "assigned" : "not_assigned",
  });
}

export async function POST(req: NextRequest) {
  const { response, patient } = await requirePatient(req);
  if (response) return response;

  const assignment = await ensureTodayCodeForPatient(patient.id);

  if (!assignment) {
    return NextResponse.json(
      { code: null, assignedFor: null, status: "no_code_available" },
      { status: 409 }
    );
  }

  return NextResponse.json({
    code: assignment.code.code,
    assignedFor: assignment.assignedFor.toISOString(),
    status: "assigned",
  });
}

export async function PATCH(req: NextRequest) {
  const { response, patient } = await requirePatient(req);
  if (response) return response;

  const existing = await getTodayAssignmentForPatient(patient.id);
  const assignment = existing
    ? await refreshTodayCodeForPatient(patient.id)
    : await ensureTodayCodeForPatient(patient.id);

  if (!assignment) {
    return NextResponse.json(
      { code: null, assignedFor: null, status: "no_code_available" },
      { status: 409 }
    );
  }

  return NextResponse.json({
    code: assignment.code.code,
    assignedFor: assignment.assignedFor.toISOString(),
    status: "assigned",
  });
}
