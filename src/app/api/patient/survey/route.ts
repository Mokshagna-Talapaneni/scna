import { NextRequest, NextResponse } from "next/server";
import { getPatientSessionFromCookies } from "@/lib/auth";
import { completeTodayCodeForPatient } from "@/lib/patientCode";
import { prisma } from "@/lib/db";
import { ActivityType } from "@prisma/client";

type SurveyBody = {
  painScore?: number | string;
  itchingScore?: number | string;
  headacheScore?: number | string;
  fatigueScore?: number | string;
  dizzinessScore?: number | string;
  otherEffect1Label?: string;
  otherEffect1Score?: number | string;
  otherEffect2Label?: string;
  otherEffect2Score?: number | string;
  otherEffect3Label?: string;
  otherEffect3Score?: number | string;
};

function parseIntInRange(value: number | string | undefined, min: number, max: number) {
  const parsed = typeof value === "number" ? value : Number.parseInt(String(value ?? ""), 10);
  if (!Number.isFinite(parsed) || Number.isNaN(parsed)) return null;
  if (parsed < min || parsed > max) return null;
  return parsed;
}

function parseOptionalScore(value: number | string | undefined, min: number, max: number) {
  if (value === undefined || value === null || value === "") return null;
  return parseIntInRange(value, min, max);
}

export async function POST(req: NextRequest) {
  const session = getPatientSessionFromCookies(req.cookies);
  if (!session) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

  const patient = await prisma.patient.findUnique({ where: { id: session.patientRecordId } });
  if (!patient) return NextResponse.json({ error: "Patient not found" }, { status: 401 });

  const body = (await req.json().catch(() => ({}))) as SurveyBody;
  const painScore = parseIntInRange(body.painScore, 0, 100);
  const itchingScore = parseIntInRange(body.itchingScore, 0, 10);
  const headacheScore = parseIntInRange(body.headacheScore, 0, 10);
  const fatigueScore = parseIntInRange(body.fatigueScore, 0, 10);
  const dizzinessScore = parseIntInRange(body.dizzinessScore, 0, 10);

  if (
    painScore === null ||
    itchingScore === null ||
    headacheScore === null ||
    fatigueScore === null ||
    dizzinessScore === null
  ) {
    return NextResponse.json({ error: "Invalid survey response values." }, { status: 400 });
  }

  const otherEffect1Label = body.otherEffect1Label?.trim() || null;
  const otherEffect2Label = body.otherEffect2Label?.trim() || null;
  const otherEffect3Label = body.otherEffect3Label?.trim() || null;
  const otherEffect1Score = parseOptionalScore(body.otherEffect1Score, 0, 10);
  const otherEffect2Score = parseOptionalScore(body.otherEffect2Score, 0, 10);
  const otherEffect3Score = parseOptionalScore(body.otherEffect3Score, 0, 10);

  if (
    (body.otherEffect1Score !== undefined && otherEffect1Score === null) ||
    (body.otherEffect2Score !== undefined && otherEffect2Score === null) ||
    (body.otherEffect3Score !== undefined && otherEffect3Score === null)
  ) {
    return NextResponse.json({ error: "Invalid side effect severity value." }, { status: 400 });
  }

  const assignment = await completeTodayCodeForPatient(patient.id);

  if (assignment?.id) {
    const existing = await prisma.surveyResponse.findFirst({
      where: { codeAssignmentId: assignment.id },
      select: { id: true },
    });
    if (existing) {
      return NextResponse.json({ error: "Survey already submitted for this session." }, { status: 409 });
    }
  }

  await prisma.surveyResponse.create({
    data: {
      patientId: patient.id,
      codeAssignmentId: assignment?.id ?? null,
      painScore,
      itchingScore,
      headacheScore,
      fatigueScore,
      dizzinessScore,
      otherEffect1Label,
      otherEffect1Score,
      otherEffect2Label,
      otherEffect2Score,
      otherEffect3Label,
      otherEffect3Score,
    },
  });

  await prisma.patientActivity.create({
    data: {
      patientId: patient.id,
      type: ActivityType.SESSION_COMPLETE,
      note: "Submitted survey (session complete)",
    },
  });

  return NextResponse.json({ ok: true });
}
