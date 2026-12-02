import { withAdmin, ALL_ADMIN_ROLES } from "@/lib/admin-access";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getAdminSessionFromCookies, getAdminSessionFromRequestHeaders } from "@/lib/auth";

async function ensureAdmin(req: NextRequest) {
  const session = getAdminSessionFromCookies(req.cookies) || getAdminSessionFromRequestHeaders(req.headers);
  if (!session) throw new Error("unauthorized");
}

async function handleGET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    await ensureAdmin(req);
    const { id } = await params;
    const activities = await prisma.patientActivity.findMany({
      where: { patientId: id },
      orderBy: { createdAt: "desc" },
      select: { id: true, type: true, createdAt: true, note: true },
      take: 200,
    });
    return NextResponse.json({ activities });
  } catch (err) {
    const msg = (err as Error).message;
    if (msg === "unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    console.error("GET /api/admin/patients/[id]/activities error", err);
    return NextResponse.json({ error: "Unable to fetch activities." }, { status: 500 });
  }
}

export const GET = withAdmin(ALL_ADMIN_ROLES, "VIEW", handleGET);
