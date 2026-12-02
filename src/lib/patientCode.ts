import {
  ActivityType,
  AssignmentMode,
  CodeAssignment,
  CodeAssignmentStatus,
  CodeStatus,
  StimulationCode,
  type Prisma,
} from "@prisma/client";
import { prisma } from "./db";

const DEFAULT_TZ = "America/Phoenix";

function startOfTodayInTimeZone(timezone: string) {
  const now = new Date();
  const localeDate = new Date(now.toLocaleString("en-US", { timeZone: timezone }));
  localeDate.setHours(0, 0, 0, 0);
  return new Date(Date.UTC(localeDate.getFullYear(), localeDate.getMonth(), localeDate.getDate()));
}

export type TodayAssignment = CodeAssignment & { code: StimulationCode };

export async function getStudyTimezone() {
  const settings = await prisma.studySettings.findFirst({
    orderBy: { createdAt: "desc" },
    select: { timezone: true },
  });
  return settings?.timezone || DEFAULT_TZ;
}

export async function getTodayAssignmentForPatient(patientId: string) {
  const timezone = await getStudyTimezone();
  const today = startOfTodayInTimeZone(timezone);
  return prisma.codeAssignment.findFirst({
    where: { patientId, assignedFor: today },
    include: { code: true },
  });
}

async function pickAvailableCodeForPatient(
  patientId: string,
  mode: AssignmentMode,
  tx: Prisma.TransactionClient | typeof prisma = prisma
) {
  const available = await tx.stimulationCode.findMany({
    where: { status: CodeStatus.AVAILABLE, patientId },
    orderBy:
      mode === AssignmentMode.SEQUENTIAL
        ? [
            { sequenceOrder: "asc" as const },
            { createdAt: "asc" as const },
          ]
        : undefined,
  });

  if (available.length === 0) return null;
  if (mode === AssignmentMode.RANDOM) {
    const idx = Math.floor(Math.random() * available.length);
    return available[idx];
  }
  return available[0];
}

export async function ensureTodayCodeForPatient(patientId: string): Promise<TodayAssignment | null> {
  const timezone = await getStudyTimezone();
  const today = startOfTodayInTimeZone(timezone);

  return prisma.$transaction(async (tx) => {
    const existing = await tx.codeAssignment.findFirst({
      where: { patientId, assignedFor: today },
      include: { code: true },
    });
    if (existing) return existing;

    const settings = await tx.studySettings.findFirst({
      orderBy: { createdAt: "desc" },
    });
    const mode = settings?.assignmentMode ?? AssignmentMode.SEQUENTIAL;

    const chosenCode = await pickAvailableCodeForPatient(patientId, mode, tx);
    if (!chosenCode) {
      return null;
    }

    const assignment = await tx.codeAssignment.create({
      data: {
        patientId,
        codeId: chosenCode.id,
        assignedFor: today,
        status: CodeAssignmentStatus.ACTIVE,
        modeUsed: mode,
      },
      include: { code: true },
    });

    await tx.stimulationCode.update({
      where: { id: chosenCode.id },
      data: { status: CodeStatus.ASSIGNED },
    });

    await tx.patientActivity.create({
      data: {
        patientId,
        type: ActivityType.CODE_ASSIGNED,
        note: `Assigned code ${chosenCode.code}`,
      },
    });

    return assignment;
  });
}

export async function refreshTodayCodeForPatient(patientId: string): Promise<TodayAssignment | null> {
  const timezone = await getStudyTimezone();
  const today = startOfTodayInTimeZone(timezone);

  return prisma.$transaction(async (tx) => {
    const existing = await tx.codeAssignment.findFirst({
      where: { patientId, assignedFor: today },
      include: { code: true },
    });
    if (!existing) return null;

    const settings = await tx.studySettings.findFirst({
      orderBy: { createdAt: "desc" },
    });
    const mode = settings?.assignmentMode ?? AssignmentMode.SEQUENTIAL;

    const newCode = await pickAvailableCodeForPatient(patientId, mode, tx);
    if (!newCode) return null;

    await tx.stimulationCode.update({
      where: { id: existing.codeId },
      data: { status: CodeStatus.USED },
    });

    const updated = await tx.codeAssignment.update({
      where: { id: existing.id },
      data: {
        codeId: newCode.id,
        assignedAt: new Date(),
        status: CodeAssignmentStatus.ACTIVE,
        modeUsed: mode,
      },
      include: { code: true },
    });

    await tx.stimulationCode.update({
      where: { id: newCode.id },
      data: { status: CodeStatus.ASSIGNED },
    });

    await tx.patientActivity.create({
      data: {
        patientId,
        type: ActivityType.CODE_ASSIGNED,
        note: `Refreshed code to ${newCode.code}`,
      },
    });

    return updated;
  });
}

export async function completeTodayCodeForPatient(patientId: string) {
  const timezone = await getStudyTimezone();
  const today = startOfTodayInTimeZone(timezone);

  return prisma.$transaction(async (tx) => {
    const assignment = await tx.codeAssignment.findFirst({
      where: { patientId, assignedFor: today },
      include: { code: true },
    });

    if (!assignment) return null;

    await tx.codeAssignment.update({
      where: { id: assignment.id },
      data: { status: CodeAssignmentStatus.REDEEMED, redeemedAt: new Date() },
    });

    await tx.stimulationCode.update({
      where: { id: assignment.codeId },
      data: { status: CodeStatus.USED },
    });

    await tx.patientActivity.create({
      data: {
        patientId,
        type: ActivityType.SESSION_COMPLETE,
        note: `Completed session with code ${assignment.code.code}`,
      },
    });

    return assignment;
  });
}
