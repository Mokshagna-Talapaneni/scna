import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { withAdmin, requireRole } from "@/lib/admin-access";

async function changeAccount(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const actor = await requireRole(["ADMIN"]);
  const { id } = await params;
  if (id === actor.adminRecordId) return NextResponse.json({ error: "You cannot remove or change your own access." }, { status: 400 });
  const deleting = req.method === "DELETE";
  const body = deleting ? null : await req.json().catch(() => null);
  if (!deleting && !["ADMIN", "SUB_ADMIN"].includes(body?.role)) return NextResponse.json({ error: "Invalid role." }, { status: 400 });
  // Serializing account management prevents concurrent deletions/demotions of the last ADMIN.
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(19343121)`;
    const currentActor = await tx.adminUser.findUnique({ where: { id: actor.adminRecordId } });
    if (currentActor?.role !== "ADMIN") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    const target = await tx.adminUser.findUnique({ where: { id } });
    if (!target) return NextResponse.json({ error: "Account not found." }, { status: 404 });
    if (target.role === "ADMIN" && (deleting || body.role === "SUB_ADMIN") &&
        await tx.adminUser.count({ where: { role: "ADMIN" } }) <= 1) {
      return NextResponse.json({ error: "Keep at least one ADMIN account." }, { status: 400 });
    }
    if (deleting) await tx.adminUser.delete({ where: { id } });
    else await tx.adminUser.update({ where: { id }, data: { role: body.role } });
    return NextResponse.json({ ok: true });
  });
}
export const DELETE = withAdmin(["ADMIN"], "DELETE_ADMIN", changeAccount);
export const PATCH = withAdmin(["ADMIN"], "CHANGE_ROLE", changeAccount);
