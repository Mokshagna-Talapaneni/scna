import { prisma } from "./db";
export function formatPatientId(value: number) {
  if (!Number.isSafeInteger(value) || value < 1) throw new Error("Invalid patient counter");
  return `SL${String(value).padStart(2, "0")}`;
}
export function normalizePatientId(value: string) { return value.trim().toUpperCase(); }
export async function createPatientWithId(data: { firstName: string; lastName: string; dob: Date; pinHash: string }) {
  return prisma.$transaction(async (tx) => {
    // Migration creates the durable row. Never recreate/reset it during account creation.
    const counter = await tx.idCounter.update({ where: { name: "patient" }, data: { value: { increment: 1 } } });
    return tx.patient.create({ data: { ...data, patientId: formatPatientId(counter.value), status: "ACTIVE" },
      select: { id: true, patientId: true, firstName: true, lastName: true, dob: true, status: true, createdAt: true } });
  });
}
