import { NextRequest, NextResponse } from "next/server";
import { redirect } from "next/navigation";
import { getAdminSession, getAdminSessionFromCookies } from "./auth";
import { isAdminSession, type AdminRole, type AdminSessionPayload } from "./session";
import { prisma } from "./db";
import { exportResponse } from "./csv";

export const ALL_ADMIN_ROLES: AdminRole[] = ["ADMIN", "SUB_ADMIN"];
export class AccessError extends Error {
  constructor(public status: 401 | 403) { super(status === 401 ? "Unauthorized" : "Forbidden"); }
}

export async function requireRole(
  roles: readonly AdminRole[] = ALL_ADMIN_ROLES,
  suppliedSession?: AdminSessionPayload | null,
) {
  const session = suppliedSession === undefined ? await getAdminSession() : suppliedSession;
  if (!isAdminSession(session)) throw new AccessError(401);
  // Never authorize solely from a signed cookie: deletion and role changes apply immediately.
  const admin = await prisma.adminUser.findUnique({
    where: { id: session.adminRecordId }, select: { id: true, email: true, role: true },
  });
  if (!admin) throw new AccessError(401);
  if (admin.role !== session.role) throw new AccessError(401);
  if (admin.role !== "ADMIN" && !roles.includes(admin.role)) throw new AccessError(403);
  return { ...session, email: admin.email, role: admin.role };
}

export async function audit(actor: AdminSessionPayload, action: string, target: string) {
  await prisma.auditLog.create({ data: {
    actor: actor.adminRecordId, role: actor.role, action, target: target.slice(0, 1000),
  } });
}

export async function requireAdminPage(target: string, roles: readonly AdminRole[] = ALL_ADMIN_ROLES) {
  let actor: AdminSessionPayload;
  try { actor = await requireRole(roles); }
  catch (error) {
    if (error instanceof AccessError) redirect(error.status === 401 ? "/admin/login" : "/admin");
    throw error;
  }
  await audit(actor, "VIEW", target);
  return actor;
}

// All exported protected route handlers use this boundary. Authorization and audit
// happen outside legacy handlers' catch blocks, so 403s cannot become 500s.
export function withAdmin<C>(
  roles: readonly AdminRole[], action: string,
  handler: (request: NextRequest, context: C) => Promise<Response>,
) {
  return async (request: NextRequest, context: C): Promise<Response> => {
    try {
      const actor = await requireRole(roles, getAdminSessionFromCookies(request.cookies));
      const url = new URL(request.url);
      const exporting = url.searchParams.get("export");
      if (exporting && (action !== "VIEW" || !["csv", "txt"].includes(exporting))) {
        return NextResponse.json({ error: "Invalid export" }, { status: 400 });
      }
      const shouldAudit = request.method !== "GET" || !!exporting || ["STREAM", "DOWNLOAD"].includes(action);
      const operation = exporting ? "EXPORT" : action;
      // IDs are useful audit targets; never store free-text searches or request bodies.
      const ids = ["patientId", "sessionId"].map((key) => url.searchParams.get(key)).filter(Boolean);
      let target = url.pathname + (ids.length ? `:${ids.join(":")}` : "");
      if (request.method === "POST" && url.pathname === "/api/admin/codes") {
        const body = await request.clone().json().catch(() => null);
        if (typeof body?.patientId === "string") target += `:${body.patientId.slice(0, 100)}`;
      }
      if (shouldAudit) await audit(actor, `${operation}_REQUESTED`, target);

      let response = await handler(request, context);
      if (response.ok && request.method !== "GET" && response.headers.get("content-type")?.includes("application/json")) {
        const result = await response.clone().json().catch(() => null);
        const id = result?.patient?.id ?? result?.admin?.id ?? result?.document?.id ?? result?.code?.id;
        if (typeof id === "string") target += `:${id.slice(0, 100)}`;
      }
      if (response.ok && exporting) response = await exportResponse(response, exporting);
      if (shouldAudit) await audit(actor, response.ok ? operation : `${operation}_FAILED`, target);
      response.headers.set("Cache-Control", "private, no-store");
      response.headers.set("X-Content-Type-Options", "nosniff");
      return response;
    } catch (error) {
      if (error instanceof AccessError) {
        return NextResponse.json({ error: error.message }, { status: error.status });
      }
      // Fail closed if authorization or audit persistence is unavailable.
      console.error("Admin operation failed", error instanceof Error ? error.name : "Error");
      return NextResponse.json({ error: "Unable to complete request." }, { status: 500 });
    }
  };
}

export async function requireAdminLayout(roles: readonly AdminRole[] = ALL_ADMIN_ROLES) {
  try { return await requireRole(roles); }
  catch (error) { if (error instanceof AccessError) redirect(error.status === 401 ? "/admin/login" : "/admin"); throw error; }
}
