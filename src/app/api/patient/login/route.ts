import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/db";
import { readJsonLimited } from "@/lib/request-body";
import { sessionTimes } from "@/lib/session";
import { setPatientSessionCookie } from "@/lib/auth";
import { ensureTodayCodeForPatient } from "@/lib/patientCode";
import { patientLoginAttempt, patientLoginKeys, PATIENT_LOGIN_LIMIT_MESSAGE } from "@/lib/patient-login-attempts";
const invalid = () => NextResponse.json({ error: "Invalid Patient ID or PIN." }, { status: 401, headers: { "Cache-Control": "no-store" } });
export async function POST(req: NextRequest) {
  try {
    await prisma.loginAttempt.deleteMany({ where: { createdAt: { lt: new Date(Date.now() - 24 * 60 * 60 * 1000) } } });
    const body = await readJsonLimited(req, 4096).catch(() => null) as { patientId?: unknown; pin?: unknown } | null;
    const patientId = typeof body?.patientId === "string" ? body.patientId.trim() : "";
    const pin = typeof body?.pin === "string" ? body.pin : "";
    const validInput = !!patientId && patientId.length <= 254 && /^\d{4}$/.test(pin);
    const result = await patientLoginAttempt(patientLoginKeys(req, patientId.slice(0, 254)), async (tx) => {
      if (!validInput || !process.env.AUTH_SECRET) return null;
      // DOB no longer used for login; removal pending study decision.
      const matches = await tx.patient.findMany({ where: { patientId: { equals: patientId, mode: "insensitive" } }, take: 2,
        select: { id: true, patientId: true, firstName: true, lastName: true, pinHash: true, status: true } });
      const patient = matches.length === 1 ? matches[0] : null;
      const pinOk = await bcrypt.compare(pin, patient?.pinHash ?? "$2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy");
      return patient && patient.status === "ACTIVE" && pinOk ? patient : null;
    });
    if (!validInput) return NextResponse.json({ error: "Enter your Patient ID and 4-digit PIN." }, { status: 400, headers: { "Cache-Control": "no-store" } });
    if (result.limited) return NextResponse.json({ error: PATIENT_LOGIN_LIMIT_MESSAGE }, { status: 429, headers: { "Cache-Control": "no-store" } });
    const patient = result.patient;
    if (!patient) return invalid();
    // Assignment helper owns CODE_ASSIGNED logging; do not duplicate it here.
    const assignment = await ensureTodayCodeForPatient(patient.id);
    if (!assignment || assignment.status !== "ACTIVE" || assignment.sessionCompletedAt) return invalid();
    await prisma.patient.update({ where: { id: patient.id }, data: { lastLoginAt: new Date() } });
    await prisma.patientActivity.create({ data: { patientId: patient.id, type: "LOGIN", note: "Patient logged in" } });
    const response = NextResponse.json({ patientId: patient.patientId, name: [patient.firstName, patient.lastName].filter(Boolean).join(" ") || null,
      todaysCode: assignment.code.code, assignedFor: assignment.assignedFor.toISOString(), status: "assigned" }, { headers: { "Cache-Control": "no-store" } });
    setPatientSessionCookie(response, { patientRecordId: patient.id, patientId: patient.patientId, codeAssignmentId: assignment.id, ...sessionTimes() });
    return response;
  } catch { return invalid(); }
}
