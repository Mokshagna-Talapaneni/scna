import { NextRequest, NextResponse } from "next/server";
import { patientLoginAttempt } from "./patient-login-attempts";
import type { Prisma } from "@prisma/client";
export const LOGIN_ERROR = "Invalid credentials";
export function loginFailure() { return NextResponse.json({ error: LOGIN_ERROR }, { status: 401, headers: { "Cache-Control": "no-store" } }); }
export function adminLoginAttempt<T>(req: NextRequest, email: string, verify: (tx: Prisma.TransactionClient) => Promise<T | null>) {
  const ip = process.env.VERCEL === "1" ? req.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim() : "local";
  return patientLoginAttempt([`admin:email:${email.trim().toLowerCase()}`, `admin:ip:${ip || "unknown"}`], verify, [10, 10]);
}
