import { createPatientWithId } from "@/lib/patient-id";
import { withAdmin, ALL_ADMIN_ROLES } from "@/lib/admin-access";
import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/db";
import { getAdminSessionFromCookies, getAdminSessionFromRequestHeaders } from "@/lib/auth";
import { parseDate, requirePin, requireString } from "@/lib/validation";

async function ensureAdmin(req: NextRequest) {
  const session =
    getAdminSessionFromCookies(req.cookies) ||
    getAdminSessionFromRequestHeaders(req.headers);
  if (!session) {
    throw new Error("unauthorized");
  }
}


async function handleGET(req: NextRequest) {
  try {
    await ensureAdmin(req);
    const patients = await prisma.patient.findMany({
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        patientId: true,
        firstName: true,
        lastName: true,
        dob: true,
        status: true,
        lastLoginAt: true,
        createdAt: true,
        updatedAt: true,
      },
    });
    return NextResponse.json({ patients });
  } catch (err) {
    if ((err as Error).message === "unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    console.error("GET /api/admin/patients error", err);
    return NextResponse.json({ error: "Unable to fetch patients." }, { status: 500 });
  }
}

async function handlePOST(req: NextRequest) {
  try {
    await ensureAdmin(req);
    const body = await req.json().catch(() => ({}));
    const firstName = requireString(body.firstName, "First name");
    const lastName = requireString(body.lastName, "Last name");
    const dob = parseDate(requireString(body.dob, "Date of birth"), "Date of birth");
    const pin = requirePin(requireString(body.pin, "PIN"));

    const pinHash = await bcrypt.hash(pin, 10);

    const created = await createPatientWithId({ firstName, lastName, dob, pinHash });

    return NextResponse.json({ patient: created });
  } catch (err) {
    const msg = (err as Error).message;
    if (msg === "unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (msg?.includes("required") || msg?.includes("invalid") || msg?.includes("digits")) {
      return NextResponse.json({ error: msg }, { status: 400 });
    }
    if (msg?.includes("Unique constraint") || msg?.includes("unique")) {
      return NextResponse.json({ error: "Unable to allocate a Patient ID. Please contact an administrator." }, { status: 409 });
    }
    console.error("POST /api/admin/patients error", err);
    return NextResponse.json({ error: "Unable to create patient." }, { status: 500 });
  }
}

export const GET = withAdmin(ALL_ADMIN_ROLES, "VIEW", handleGET);

export const POST = withAdmin(ALL_ADMIN_ROLES, "EDIT", handlePOST);
