import { readJsonLimited } from "@/lib/request-body";
import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/db";
import { setAdminSessionCookie } from "@/lib/auth";
import { requireRole } from "@/lib/admin-access";
import { sessionTimes } from "@/lib/session";
import { allowLoginIp, allowLoginAccount, clearLoginLock, loginFailure } from "@/lib/login-security";

// Public credential exchange is the only admin endpoint without a session gate.
// Initial accounts are provisioned explicitly; login never creates an account.
export async function POST(req: NextRequest) {
  try {
    if (!await allowLoginIp(req, "admin")) return loginFailure();
    const body = await readJsonLimited(req, 4096) as { email?: unknown; password?: unknown } | null;
    const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body?.password === "string" ? body.password : "";
    if (!email || email.length > 254 || !password || password.length > 72) return loginFailure();
    if (!await allowLoginAccount("admin", email)) return loginFailure();
    const admin = await prisma.adminUser.findUnique({ where: { email } });
    // A dummy comparison avoids revealing whether the account exists by skipping bcrypt.
    const valid = await bcrypt.compare(password, admin?.passwordHash ?? "$2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy");
    if (!admin || !valid) return loginFailure();
    const session = await requireRole(undefined, {
      adminRecordId: admin.id, email: admin.email, role: admin.role, ...sessionTimes(),
    });
    await clearLoginLock("admin", email);
    const res = NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
    setAdminSessionCookie(res, session);
    return res;
  } catch { return loginFailure(); }
}
