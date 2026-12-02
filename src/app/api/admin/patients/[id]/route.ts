import { withAdmin } from "@/lib/admin-access";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getAdminSessionFromCookies, getAdminSessionFromRequestHeaders } from "@/lib/auth";
import { parseDate, requireString } from "@/lib/validation";
import { PatientStatus } from "@prisma/client";

async function ensureAdmin(req: NextRequest) {
  const session = getAdminSessionFromCookies(req.cookies) || getAdminSessionFromRequestHeaders(req.headers);
  if (!session) throw new Error("unauthorized");
}

async function handlePATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    await ensureAdmin(req);
    const { id: patientId } = await params;
    const body = await req.json().catch(() => ({}));
    const data: Record<string, string | Date | PatientStatus> = {};

    if (body.firstName !== undefined) data.firstName = requireString(body.firstName, "First name");
    if (body.lastName !== undefined) data.lastName = requireString(body.lastName, "Last name");
    if (body.dob !== undefined) data.dob = parseDate(requireString(body.dob, "Date of birth"), "Date of birth");
    if (body.status !== undefined) {
      if (!Object.values(PatientStatus).includes(body.status)) {
        throw new Error("Invalid status");
      }
      data.status = body.status;
    }

    const updated = await prisma.patient.update({
      where: { id: patientId },
      data,
      select: {
        id: true,
        patientId: true,
        firstName: true,
        lastName: true,
        dob: true,
        status: true,
        updatedAt: true,
      },
    });

    return NextResponse.json({ patient: updated });
  } catch (err) {
    const msg = (err as Error).message;
    if (msg === "unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (msg?.includes("required") || msg?.includes("invalid")) {
      return NextResponse.json({ error: msg }, { status: 400 });
    }
    if (msg === "Invalid status") {
      return NextResponse.json({ error: msg }, { status: 400 });
    }
    if (msg?.includes("Record to update not found")) {
      return NextResponse.json({ error: "Patient not found." }, { status: 404 });
    }
    console.error("PATCH /api/admin/patients/[id] error", err);
    return NextResponse.json({ error: "Unable to update patient." }, { status: 500 });
  }
}

export const PATCH = withAdmin(["ADMIN"], "EDIT", handlePATCH);
