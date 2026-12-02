import { randomInt } from "crypto";
import { AssignmentMode, CodeAssignment, StimulationCode, type Prisma } from "@prisma/client";
import { prisma } from "./db";
import { studyDateKey } from "./study-time";
export type TodayAssignment = CodeAssignment & { code: StimulationCode };
export async function getStudyTimezone() {
  const settings = await prisma.studySettings.findFirst({ orderBy: { createdAt: "desc" }, select: { timezone: true } });
  return settings?.timezone || "America/Phoenix";
}
export function studyDay(timezone: string, now = new Date()) {
  return new Date(`${studyDateKey(now, timezone)}T00:00:00Z`);
}
export async function lockPatient(tx: Prisma.TransactionClient, patientId: string) {
  // Every assignment, consent, step and completion mutation takes this transaction lock.
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${patientId}, 0))`;
}
export async function getTodayAssignmentForPatient(patientId: string) {
  return prisma.codeAssignment.findFirst({ where: { patientId, assignedFor: studyDay(await getStudyTimezone()) }, include: { code: true } });
}
async function pickCode(tx: Prisma.TransactionClient, patientId: string, mode: AssignmentMode) {
  const codes = await tx.stimulationCode.findMany({ where: { patientId, status: "AVAILABLE" }, orderBy: [{ sequenceOrder: "asc" }, { createdAt: "asc" }, { id: "asc" }] });
  return codes.length ? codes[mode === "RANDOM" ? randomInt(codes.length) : 0] : null;
}
export async function ensureTodayCodeForPatient(patientId: string): Promise<TodayAssignment | null> {
  const day = studyDay(await getStudyTimezone());
  return prisma.$transaction(async (tx) => {
    await lockPatient(tx, patientId);
    const existing = await tx.codeAssignment.findFirst({ where: { patientId, assignedFor: day }, include: { code: true } });
    if (existing) return existing;
    const mode = (await tx.studySettings.findFirst({ orderBy: { createdAt: "desc" } }))?.assignmentMode ?? "SEQUENTIAL";
    const code = await pickCode(tx, patientId, mode);
    if (!code) return null;
    const claimed = await tx.stimulationCode.updateMany({ where: { id: code.id, status: "AVAILABLE" }, data: { status: "ASSIGNED" } });
    if (claimed.count !== 1) throw new Error("Code changed. Please retry.");
    const assignment = await tx.codeAssignment.create({ data: { patientId, codeId: code.id, assignedFor: day, modeUsed: mode }, include: { code: true } });
    await tx.patientActivity.create({ data: { patientId, type: "CODE_ASSIGNED", note: `Assigned code ${code.code}` } });
    return assignment;
  });
}
export async function refreshTodayCodeForPatient(patientId: string, expectedAssignmentId: string, expectedCodeId: string): Promise<TodayAssignment | null> {
  return prisma.$transaction(async (tx) => {
    await lockPatient(tx, patientId);
    const existing = await tx.codeAssignment.findFirst({ where: { id: expectedAssignmentId, patientId }, include: { code: true } });
    if (!existing || existing.status !== "ACTIVE" || existing.sessionCompletedAt || existing.stimulationStartedAt) return null;
    // Simultaneous refreshes with the same old code return the already-refreshed assignment.
    if (existing.codeId !== expectedCodeId) return existing;
    const mode = (await tx.studySettings.findFirst({ orderBy: { createdAt: "desc" } }))?.assignmentMode ?? "SEQUENTIAL";
    const code = await pickCode(tx, patientId, mode);
    if (!code) return null;
    const claimed = await tx.stimulationCode.updateMany({ where: { id: code.id, status: "AVAILABLE" }, data: { status: "ASSIGNED" } });
    if (claimed.count !== 1) throw new Error("Code changed. Please retry.");
    await tx.stimulationCode.update({ where: { id: existing.codeId }, data: { status: "USED" } });
    const updated = await tx.codeAssignment.update({ where: { id: existing.id }, data: { codeId: code.id, modeUsed: mode }, include: { code: true } });
    await tx.patientActivity.create({ data: { patientId, type: "CODE_ASSIGNED", note: `Refreshed code to ${code.code}` } });
    return updated;
  });
}
