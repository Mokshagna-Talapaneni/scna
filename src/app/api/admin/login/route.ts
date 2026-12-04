import { readJsonLimited } from "@/lib/request-body";
import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/db";
import { setAdminSessionCookie } from "@/lib/auth";
import { requireRole } from "@/lib/admin-access";
import { sessionTimes } from "@/lib/session";
import { adminLoginAttempt, loginFailure } from "@/lib/login-security";

// Public credential exchange is the only admin endpoint without a session gate.
// Initial accounts are provisioned explicitly; login never creates an account.
export async function POST(req: NextRequest) {
  try {
    await prisma.loginAttempt.deleteMany({ where: { createdAt: { lt: new Date(Date.now() - 24 * 60 * 60 * 1000) } } });
    const body = await readJsonLimited(req, 4096) as { email?: unknown; password?: unknown } | null;
    const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body?.password === "string" ? body.password : "";
    const result = await adminLoginAttempt(req, email.slice(0, 254), async (tx) => {
      if (!email || email.length > 254 || !password || password.length > 72 || !process.env.AUTH_SECRET) return null;
      const admin = await tx.adminUser.findUnique({ where: { email } });
      const valid = await bcrypt.compare(password, admin?.passwordHash ?? "$2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy");
      return admin && valid ? admin : null;
    });
    const admin = result.patient;
    if (!admin) return loginFailure();
    const session = await requireRole(undefined, {
      adminRecordId: admin.id, email: admin.email, role: admin.role, ...sessionTimes(),
    });
    const res = NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
    setAdminSessionCookie(res, session);
    return res;
  } catch { return loginFailure(); }
}
