import { NextRequest, NextResponse } from "next/server";
import { withAdmin, ALL_ADMIN_ROLES } from "@/lib/admin-access";
import { prisma } from "@/lib/db";
async function handlePATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = await req.json().catch(() => null);
  if (!body || !["ACTIVE", "INACTIVE"].includes(body.status) || Object.keys(body).some((key) => key !== "status")) {
    return NextResponse.json({ error: "Provide ACTIVE or INACTIVE status only." }, { status: 400 });
  }
  const patient = await prisma.patient.findUnique({ where: { id }, select: { id: true } });
  if (!patient) return NextResponse.json({ error: "Patient not found." }, { status: 404 });
  const updated = await prisma.patient.update({ where: { id }, data: { status: body.status }, select: { id: true, patientId: true, status: true } });
  return NextResponse.json({ patient: updated });
}
export const PATCH = withAdmin(ALL_ADMIN_ROLES, "CHANGE_PATIENT_STATUS", handlePATCH);
