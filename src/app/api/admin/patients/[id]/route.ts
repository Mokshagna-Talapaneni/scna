import { validDob } from "@/lib/dob";
import { getStudyTimezone } from "@/lib/patientCode";
import { withAdmin, ALL_ADMIN_ROLES } from "@/lib/admin-access";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireString } from "@/lib/validation";
import { PatientStatus } from "@prisma/client";


async function handlePATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id: patientId } = await params;
    const body = await req.json().catch(() => ({}));
    if (!body || Object.keys(body).some((key) => !["firstName", "lastName", "dob"].includes(key))) return NextResponse.json({ error: "Only name and date of birth can be edited here." }, { status: 400 });
    const data: Record<string, string | Date | PatientStatus> = {};

    if (body.firstName !== undefined) data.firstName = requireString(body.firstName, "First name");
    if (body.lastName !== undefined) data.lastName = requireString(body.lastName, "Last name");
    if (body.dob !== undefined) { if (!validDob(body.dob, await getStudyTimezone())) return NextResponse.json({ error: "Invalid date of birth." }, { status: 400 }); data.dob = new Date(body.dob); }
    if (body.status !== undefined) return NextResponse.json({ error: "Use the patient status action." }, { status: 400 });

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

export const PATCH = withAdmin(ALL_ADMIN_ROLES, "EDIT", handlePATCH);
