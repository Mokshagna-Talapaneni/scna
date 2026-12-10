import { apiDateRange, filterDateError } from "@/lib/date-range";
import { getStudyTimezone } from "@/lib/patientCode";
import { withAdmin, ALL_ADMIN_ROLES } from "@/lib/admin-access";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";


async function handleGET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const patientId = searchParams.get("patientId");
    const start = searchParams.get("start");
    const end = searchParams.get("end");
    const limit = Math.min(parseInt(searchParams.get("limit") || "500", 10), 1000);

    const where: { codeAssignmentId?: string; patientId?: string; createdAt?: { gte?: Date; lt?: Date } } = {};
    if (patientId) where.patientId = patientId;
    const sessionId = searchParams.get("sessionId");
    if (sessionId) where.codeAssignmentId = sessionId;
if (start || end) {
      if (filterDateError(start || "", end || "")) return NextResponse.json({ error: "Enter a valid date range with From on or before To." }, { status: 400 });
      where.createdAt = apiDateRange(start, end, await getStudyTimezone(), false);
    }

    const surveys = await prisma.surveyResponse.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: limit,
      select: {
        id: true,
        codeAssignment: { select: { preTreatmentSurvey: { select: { kssScore: true } }, sessionStartedAt: true, stimulationStartedAt: true, sessionCompletedAt: true } },
        createdAt: true,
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
        patient: { select: { id: true, patientId: true, firstName: true, lastName: true } },
      },
    });

    return NextResponse.json({ surveys });
  } catch (err) {
    const msg = (err as Error).message;
    if (msg === "unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    console.error("GET /api/admin/surveys error", err);
    return NextResponse.json({ error: "Unable to fetch surveys." }, { status: 500 });
  }
}

export const GET = withAdmin(ALL_ADMIN_ROLES, "VIEW", handleGET);
