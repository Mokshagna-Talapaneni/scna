import { normalizePatientId } from "@/lib/patient-id";
import { readJsonLimited } from "@/lib/request-body";
import { sessionTimes } from "@/lib/session";
import { allowLoginIp, allowLoginAccount, loginFailure } from "@/lib/login-security";
import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/db";
import { ensureTodayCodeForPatient } from "@/lib/patientCode";
import { setPatientSessionCookie } from "@/lib/auth";
import { ActivityType, PatientStatus } from "@prisma/client";

type LoginBody = {
  patientId?: string;
  dob?: string;
  pin?: string;
};

function parseDateOnly(value?: string) {
  if (!value) return null;
  const date = new Date(value);
  return isNaN(date.getTime()) ? null : date;
}

function datesEqualByDay(a: Date, b: Date) {
  return (
    a.getUTCFullYear() === b.getUTCFullYear() &&
    a.getUTCMonth() === b.getUTCMonth() &&
    a.getUTCDate() === b.getUTCDate()
  );
}

export async function POST(req: NextRequest) {
  try {
  if (!await allowLoginIp(req, "patient")) return loginFailure();
  const body = (await readJsonLimited(req, 4096)) as LoginBody;
  const patientInput = typeof body.patientId === "string" ? normalizePatientId(body.patientId) : "";
  const pin = typeof body.pin === "string" ? body.pin : "";
  const dobInput = parseDateOnly(typeof body.dob === "string" ? body.dob : undefined);

  if (!patientInput || patientInput.length > 254 || !dobInput || !/^\d{4}$/.test(pin)) return loginFailure();
  if (!await allowLoginAccount("patient", patientInput)) return loginFailure();

  let patient = await prisma.patient.findUnique({
    where: { patientId: patientInput },
  });

  // Legacy non-SL IDs remain unchanged in storage; reject ambiguous case matches.
  if (!patient) {
    const matches = await prisma.patient.findMany({ where: { patientId: { equals: patientInput, mode: "insensitive" } }, take: 2 });
    if (matches.length > 1) return loginFailure();
    patient = matches[0] ?? null;
  }
  if (!patient) {
    const nameParts = patientInput.split(/\s+/).filter(Boolean);
    if (nameParts.length >= 2) {
      const [firstName, ...rest] = nameParts;
      const lastName = rest.join(" ");
      const matches = await prisma.patient.findMany({
        where: {
          status: PatientStatus.ACTIVE,
          firstName: { equals: firstName, mode: "insensitive" },
          lastName: { equals: lastName, mode: "insensitive" },
        },
        take: 2,
      });

      if (matches.length === 1) {
        patient = matches[0];
      } else if (matches.length > 1) {
        return loginFailure();
      }
    }
  }

  // Resolve aliases to the canonical ID so name and ID attempts share the same rate budget.
  if (patient && patientInput.toLowerCase() !== patient.patientId.toLowerCase() &&
      !await allowLoginAccount("patient", patient.patientId)) return loginFailure();
  const pinOk = await bcrypt.compare(pin, patient?.pinHash ?? "$2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy");
  if (!patient || patient.status === PatientStatus.INACTIVE) {
    return loginFailure();
  }

  const dobMatches = datesEqualByDay(patient.dob, dobInput);
  if (!dobMatches) {
    return loginFailure();
  }


  if (!pinOk) {
    return loginFailure();
  }

  await prisma.patient.update({
    where: { id: patient.id },
    data: { lastLoginAt: new Date() },
  });

  await prisma.patientActivity.create({
    data: {
      patientId: patient.id,
      type: ActivityType.LOGIN,
      note: "Patient logged in",
    },
  });

  const assignment = await ensureTodayCodeForPatient(patient.id);

  if (!assignment || assignment.status !== "ACTIVE" || assignment.sessionCompletedAt) return loginFailure();

  const res = NextResponse.json({
    patientId: patient.patientId,
    name: [patient.firstName, patient.lastName].filter(Boolean).join(" ") || null,
    todaysCode: assignment?.code.code ?? null,
    assignedFor: assignment?.assignedFor?.toISOString() ?? null,
    status: assignment ? "assigned" : "no_code_available",
  });

  setPatientSessionCookie(res, {
    patientRecordId: patient.id,
    codeAssignmentId: assignment.id,
    patientId: patient.patientId,
    ...sessionTimes(),
  });
  res.headers.set("Cache-Control", "no-store");
  return res;
  } catch { return loginFailure(); }
}
