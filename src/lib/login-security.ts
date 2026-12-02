import { createHmac } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "./db";

export const LOGIN_ERROR = "Unable to sign in. Check your details or try again later.";
export function loginFailure() {
  return NextResponse.json({ error: LOGIN_ERROR }, { status: 401, headers: { "Cache-Control": "no-store" } });
}
export function throttleKey(scope: string, identifier: string) {
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error("Authentication unavailable");
  return createHmac("sha256", secret).update(`${scope}:${identifier.trim().toLowerCase()}`).digest("hex");
}

// A single atomic PostgreSQL UPSERT reserves each attempt, even across instances.
// Five account attempts / 15 minutes; 30 IP attempts / 15 minutes. Lockouts expire.
async function reserve(key: string, limit: number) {
  const rows = await prisma.$queryRaw<{ attempts: number; lockedUntil: Date | null }[]>`
    INSERT INTO "LoginThrottle" ("key", "attempts", "windowStart", "lockedUntil")
    VALUES (${key}, 1, CURRENT_TIMESTAMP, NULL)
    ON CONFLICT ("key") DO UPDATE SET
      "attempts" = CASE
        WHEN "LoginThrottle"."windowStart" <= CURRENT_TIMESTAMP - INTERVAL '15 minutes'
          AND ("LoginThrottle"."lockedUntil" IS NULL OR "LoginThrottle"."lockedUntil" <= CURRENT_TIMESTAMP) THEN 1
        WHEN "LoginThrottle"."lockedUntil" > CURRENT_TIMESTAMP THEN "LoginThrottle"."attempts"
        ELSE "LoginThrottle"."attempts" + 1 END,
      "windowStart" = CASE
        WHEN "LoginThrottle"."windowStart" <= CURRENT_TIMESTAMP - INTERVAL '15 minutes'
          AND ("LoginThrottle"."lockedUntil" IS NULL OR "LoginThrottle"."lockedUntil" <= CURRENT_TIMESTAMP)
          THEN CURRENT_TIMESTAMP ELSE "LoginThrottle"."windowStart" END,
      "lockedUntil" = CASE
        WHEN "LoginThrottle"."lockedUntil" > CURRENT_TIMESTAMP THEN "LoginThrottle"."lockedUntil"
        WHEN "LoginThrottle"."windowStart" <= CURRENT_TIMESTAMP - INTERVAL '15 minutes' THEN NULL
        WHEN "LoginThrottle"."attempts" >= ${limit} THEN CURRENT_TIMESTAMP + INTERVAL '15 minutes'
        ELSE NULL END
    RETURNING "attempts", "lockedUntil"`;
  return rows[0].attempts <= limit && !rows[0].lockedUntil;
}
export async function allowLoginIp(req: NextRequest, kind: "admin" | "patient") {
  // Vercel overwrites this header. Do not trust arbitrary X-Forwarded-For headers.
  const ip = process.env.VERCEL === "1" ? req.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim() : "local";
  return reserve(throttleKey(`${kind}:ip`, ip || "unknown"), 30);
}
export async function allowLoginAccount(kind: "admin" | "patient", identifier: string) {
  return reserve(throttleKey(`${kind}:account`, identifier), 5);
}
export async function clearLoginLock(kind: "admin" | "patient", identifier: string) {
  await prisma.loginThrottle.deleteMany({ where: { key: throttleKey(`${kind}:account`, identifier) } });
}
