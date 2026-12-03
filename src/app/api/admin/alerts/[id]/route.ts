import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { withAdmin, ALL_ADMIN_ROLES, requireRole } from "@/lib/admin-access";
import { readJsonLimited } from "@/lib/request-body";
async function handlePATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const actor = await requireRole();
  const { id } = await params;
  const body = await readJsonLimited(req, 8192) as { status?: string; notes?: string };
  if (!body || !["ACKNOWLEDGED", "RESOLVED"].includes(body.status ?? "") || typeof body.notes !== "string" || body.notes.length > 2000) return NextResponse.json({ error: "Provide a valid transition and notes of at most 2000 characters." }, { status: 400 });
  const acknowledging = body.status === "ACKNOWLEDGED";
  const changed = await prisma.adverseEventAlert.updateMany({ where: { id, status: acknowledging ? "NEW" : "ACKNOWLEDGED" }, data: acknowledging
    ? { status: "ACKNOWLEDGED", acknowledgedBy: actor.adminRecordId, acknowledgedAt: new Date(), acknowledgementNotes: body.notes.trim() }
    : { status: "RESOLVED", resolvedBy: actor.adminRecordId, resolvedAt: new Date(), resolutionNotes: body.notes.trim() } });
  return changed.count === 1 ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "The alert has changed. Reload before continuing." }, { status: 409 });
}
export const PATCH = withAdmin(ALL_ADMIN_ROLES, "UPDATE_ALERT_WORKFLOW", handlePATCH);
