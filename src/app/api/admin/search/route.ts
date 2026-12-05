import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { withAdmin, ALL_ADMIN_ROLES } from "@/lib/admin-access";
async function handleGET(req: NextRequest) {
  const q = (req.nextUrl.searchParams.get("q") || "").trim();
  if (!q || q.length > 100) return NextResponse.json({ patients: [] });
  const patients = await prisma.patient.findMany({ where: { patientId: { contains: q, mode: "insensitive" } }, orderBy: { patientId: "asc" }, take: 8,
    select: { id: true, patientId: true, status: true } });
  return NextResponse.json({ patients });
}
export const GET = withAdmin(ALL_ADMIN_ROLES, "VIEW", handleGET);
