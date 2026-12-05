import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { withAdmin } from "@/lib/admin-access";
import { validPlannedDate } from "@/lib/adherence";
import { readJsonLimited } from "@/lib/request-body";
async function update(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = await readJsonLimited(req, 1024) as { date?: unknown };
  if (!body || !validPlannedDate(body.date)) return NextResponse.json({ error: "Select a valid planned date." }, { status: 400 });
  if (!await prisma.patient.findUnique({ where: { id }, select: { id: true } })) return NextResponse.json({ error: "Patient not found." }, { status: 404 });
  const plannedFor = new Date(`${body.date}T00:00:00Z`);
  if (req.method === "POST") await prisma.plannedSession.upsert({ where: { patientId_plannedFor: { patientId: id, plannedFor } }, create: { patientId: id, plannedFor }, update: {} });
  else await prisma.plannedSession.deleteMany({ where: { patientId: id, plannedFor } });
  return NextResponse.json({ ok: true });
}
export const POST = withAdmin(["ADMIN"], "PLAN_SESSION", update);
export const DELETE = withAdmin(["ADMIN"], "REMOVE_PLANNED_SESSION", update);
