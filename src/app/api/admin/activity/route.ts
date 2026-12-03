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
    const start = searchParams.get("start");
    const end = searchParams.get("end");
    const limit = Math.min(parseInt(searchParams.get("limit") || "200", 10), 500);

    const where: { patientId?: string; assignedFor?: { gte?: Date; lte?: Date } } = {};
    if (patientId) where.patientId = patientId;
    if (start || end) {
      where.assignedFor = {};
      if (start) where.assignedFor.gte = new Date(start);
      if (end) where.assignedFor.lte = new Date(end);
    }

    const assignments = await prisma.codeAssignment.findMany({
      where,
      orderBy: { assignedFor: "desc" },
      take: limit,
      include: {
        preTreatmentSurvey: { select: { kssScore: true } },
        patient: { select: { id: true, patientId: true, firstName: true, lastName: true } },
        code: { select: { code: true } },
        _count: { select: { recordings: true, chatLogs: true, surveyResponses: true } },
        recordings: {
          orderBy: { createdAt: "desc" },
          take: 1,
          select: { id: true, status: true },
        },
        chatLogs: {
          select: { role: true },
        },
        surveyResponses: {
          orderBy: { createdAt: "desc" },
          take: 1,
          select: {
            painScore: true,
            itchingScore: true,
            headacheScore: true,
            fatigueScore: true,
            dizzinessScore: true,
            burningScore: true,
            otherEffect1Label: true,
            otherEffect1Score: true,
            otherEffect2Label: true,
            otherEffect2Score: true,
            otherEffect3Label: true,
            otherEffect3Score: true,
          },
        },
      },
    });

    const sessions = assignments.map((assignment) => {
      const userCount = assignment.chatLogs.filter((log) => log.role === "user").length;
      const assistantCount = assignment.chatLogs.filter((log) => log.role === "assistant").length;
      return ({
      id: assignment.id,
      assignedFor: assignment.assignedFor,
      kssScore: assignment.preTreatmentSurvey?.kssScore ?? null,
      assignedAt: assignment.assignedAt,
      sessionStartedAt: assignment.sessionStartedAt,
      stimulationStartedAt: assignment.stimulationStartedAt,
      sessionCompletedAt: assignment.sessionCompletedAt,
      status: assignment.status,
      code: assignment.code.code,
      patient: assignment.patient,
      recordings: {
        count: assignment._count.recordings,
        latestId: assignment.recordings[0]?.id ?? null,
        latestStatus: assignment.recordings[0]?.status ?? null,
      },
      chat: {
        count: assignment._count.chatLogs,
        userCount,
        assistantCount,
      },
      survey: assignment.surveyResponses[0] ?? null,
    })});

    return NextResponse.json({ sessions });
  } catch (err) {
    const msg = (err as Error).message;
    if (msg === "unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    console.error("GET /api/admin/activity error", err);
    return NextResponse.json({ error: "Unable to fetch activity." }, { status: 500 });
  }
}

export const GET = withAdmin(ALL_ADMIN_ROLES, "VIEW", handleGET);
