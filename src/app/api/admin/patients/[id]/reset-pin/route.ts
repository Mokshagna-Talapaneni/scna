import { withAdmin, ALL_ADMIN_ROLES } from "@/lib/admin-access";
import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/db";
import { getAdminSessionFromCookies, getAdminSessionFromRequestHeaders } from "@/lib/auth";

async function ensureAdmin(req: NextRequest) {
  const session = getAdminSessionFromCookies(req.cookies) || getAdminSessionFromRequestHeaders(req.headers);
  if (!session) throw new Error("unauthorized");
}

async function handlePOST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    await ensureAdmin(req);
    const { id } = await params;
    const body = await req.json().catch(() => ({}));
    if (typeof body?.pin !== "string" || !/^[0-9]{4}$/.test(body.pin)) return NextResponse.json({ error: "PIN must be 4 digits" }, { status: 400 });
    const pin = body.pin;
    const pinHash = await bcrypt.hash(pin, 10);

    const updated = await prisma.patient.update({
      where: { id },
      data: { pinHash },
      select: { id: true, patientId: true },
    });

    return NextResponse.json({ ok: true, patientId: updated.patientId });
  } catch (err) {
    const msg = (err as Error).message;
    if (msg === "unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (msg?.includes("required") || msg?.includes("digits")) {
      return NextResponse.json({ error: msg }, { status: 400 });
    }
    if (msg?.includes("Record to update not found")) {
      return NextResponse.json({ error: "Patient not found." }, { status: 404 });
    }
    console.error("POST /api/admin/patients/[id]/reset-pin error", err);
    return NextResponse.json({ error: "Unable to reset PIN." }, { status: 500 });
  }
}

export const POST = withAdmin(ALL_ADMIN_ROLES, "RESET_PIN", handlePOST);
