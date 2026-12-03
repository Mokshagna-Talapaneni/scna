import { createHmac } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "./db";
export const LOGIN_ERROR = "Invalid credentials";
export function loginFailure() {
  return NextResponse.json({ error: LOGIN_ERROR }, { status: 401, headers: { "Cache-Control": "no-store" } });
}
export function throttleKey(scope: string, identifier: string) {
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error("Authentication unavailable");
  return createHmac("sha256", secret).update(`${scope}:${identifier.trim().toUpperCase()}`).digest("hex");
}
// Counts every request, successful or not. A fixed window expires automatically;
// rejected requests never extend it and there is no account lock state.
async function reserve(key: string) {
  const rows = await prisma.$queryRaw<{ requests: number }[]>`
    INSERT INTO "LoginRateLimit" ("key", "requests", "windowStart") VALUES (${key}, 1, CURRENT_TIMESTAMP)
    ON CONFLICT ("key") DO UPDATE SET
      "requests" = CASE WHEN "LoginRateLimit"."windowStart" <= CURRENT_TIMESTAMP - INTERVAL '15 minutes'
        THEN 1 ELSE LEAST("LoginRateLimit"."requests" + 1, 11) END,
      "windowStart" = CASE WHEN "LoginRateLimit"."windowStart" <= CURRENT_TIMESTAMP - INTERVAL '15 minutes'
        THEN CURRENT_TIMESTAMP ELSE "LoginRateLimit"."windowStart" END
    RETURNING "requests"`;
  return rows[0].requests <= 10;
}
export async function allowLoginIp(req: NextRequest, kind: "admin" | "patient") {
  const ip = process.env.VERCEL === "1" ? req.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim() : "local";
  return reserve(throttleKey(`${kind}:ip`, ip || "unknown"));
}
export async function allowLoginAccount(kind: "admin" | "patient", identifier: string) {
  return reserve(throttleKey(`${kind}:identity`, identifier));
}
