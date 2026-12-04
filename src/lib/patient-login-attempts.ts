import type { NextRequest } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "./db";
export const PATIENT_LOGIN_LIMIT_MESSAGE = "Too many attempts. Please wait 15 minutes or contact the study team.";
export function patientLoginKeys(req: NextRequest, patientId: string) {
  const ip = req.headers.get(process.env.VERCEL === "1" ? "x-vercel-forwarded-for" : "x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  return [`id:${patientId.trim().toUpperCase()}`, `ip:${ip}`];
}
export async function patientLoginAttempt<T>(keys: string[], verify: (tx: Prisma.TransactionClient) => Promise<T | null>, limits = [10, 30]) {
  return prisma.$transaction(async (tx) => {
    // Stable ordering prevents deadlocks when requests share either identity or IP.
    for (const key of [...keys].sort()) await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${key}, 0))`;
    const since = new Date(Date.now() - 15 * 60 * 1000);
    const counts = await Promise.all(keys.map((key) => tx.loginAttempt.count({ where: { key, success: false, createdAt: { gt: since } } })));
    const limited = counts[0] >= limits[0] || counts[1] >= limits[1];
    const patient = limited ? null : await verify(tx);
    await tx.loginAttempt.createMany({ data: keys.map((key) => ({ key, success: patient !== null })) });
    return { limited, patient };
  }, { maxWait: 15_000, timeout: 15_000 });
}
