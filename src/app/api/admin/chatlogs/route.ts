import { withAdmin, ALL_ADMIN_ROLES } from "@/lib/admin-access";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getAdminSessionFromCookies, getAdminSessionFromRequestHeaders } from "@/lib/auth";

async function ensureAdmin(req: NextRequest) {
  const session = getAdminSessionFromCookies(req.cookies) || getAdminSessionFromRequestHeaders(req.headers);
  if (!session) throw new Error("unauthorized");
}

async function handleGET(req: NextRequest) {
  try {
    await ensureAdmin(req);
    const { searchParams } = new URL(req.url);
    const patientId = searchParams.get("patientId");
    const q = searchParams.get("q") || "";
    const start = searchParams.get("start");
    const end = searchParams.get("end");
    const limit = Math.min(parseInt(searchParams.get("limit") || "300", 10), 1000);

    const where: { patientId?: string; content?: { contains: string; mode: "insensitive" }; createdAt?: { gte?: Date; lte?: Date } } = {};
    if (patientId) where.patientId = patientId;
    if (q) where.content = { contains: q, mode: "insensitive" };
    if (start || end) {
      where.createdAt = {};
      if (start) where.createdAt.gte = new Date(start);
      if (end) where.createdAt.lte = new Date(end);
    }

    const logs = await prisma.chatLog.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: limit,
      select: {
        id: true,
        patientId: true,
        role: true,
        content: true,
        page: true,
        modelName: true,
        responseLatencyMs: true,
        retrievedChunks: true,
        createdAt: true,
        patient: { select: { patientId: true, firstName: true, lastName: true } },
      },
    });

    return NextResponse.json({ logs });
  } catch (err) {
    const msg = (err as Error).message;
    if (msg === "unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    console.error("GET /api/admin/chatlogs error", err);
    return NextResponse.json({ error: "Unable to fetch chat logs." }, { status: 500 });
  }
}

export const GET = withAdmin(ALL_ADMIN_ROLES, "VIEW", handleGET);
