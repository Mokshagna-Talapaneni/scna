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
  const body = (await req.json().catch(() => ({}))) as LoginBody;
  const patientInput = body.patientId?.trim();
  const pin = body.pin ?? "";
  const dobInput = parseDateOnly(body.dob);

  if (!patientInput || !dobInput || !pin) {
    return NextResponse.json(
      { error: "Patient ID, date of birth, and 4-digit PIN are required." },
      { status: 400 }
    );
  }

  if (!process.env.AUTH_SECRET) {
    return NextResponse.json(
      { error: "Server is missing AUTH_SECRET. Please set it and redeploy." },
      { status: 500 }
    );
  }

  let patient = await prisma.patient.findUnique({
    where: { patientId: patientInput },
  });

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
        return NextResponse.json(
          { error: "Multiple patients match that name. Please use your ID." },
          { status: 409 }
        );
      }
    }
  }

  if (!patient || patient.status === PatientStatus.INACTIVE) {
    return NextResponse.json(
      { error: "Invalid credentials." },
      { status: 401 }
    );
  }

  const dobMatches = datesEqualByDay(patient.dob, dobInput);
  if (!dobMatches) {
    return NextResponse.json({ error: "Invalid credentials." }, { status: 401 });
  }

  const pinOk = await bcrypt.compare(pin, patient.pinHash);
  if (!pinOk) {
    return NextResponse.json({ error: "Invalid credentials." }, { status: 401 });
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

  if (assignment) {
    await prisma.patientActivity.create({
      data: {
        patientId: patient.id,
        type: ActivityType.CODE_ASSIGNED,
        note: `Assigned code ${assignment.code.code} for today`,
      },
    });
  }

  const res = NextResponse.json({
    patientId: patient.patientId,
    name: [patient.firstName, patient.lastName].filter(Boolean).join(" ") || null,
    todaysCode: assignment?.code.code ?? null,
    assignedFor: assignment?.assignedFor?.toISOString() ?? null,
    status: assignment ? "assigned" : "no_code_available",
  });

  setPatientSessionCookie(res, {
    patientRecordId: patient.id,
    patientId: patient.patientId,
    iat: Date.now(),
  });

  return res;
}
