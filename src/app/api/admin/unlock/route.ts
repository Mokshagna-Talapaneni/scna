import { NextRequest, NextResponse } from "next/server";
import { withAdmin, audit, requireRole } from "@/lib/admin-access";
import { clearLoginLock } from "@/lib/login-security";
import { prisma } from "@/lib/db";
async function handlePOST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  if (typeof body?.identifier !== "string" || body.identifier.length > 254 || !["admin", "patient"].includes(body?.kind)) {
    return NextResponse.json({ error: "Choose an account type and enter its ID or email." }, { status: 400 });
  }
  const identifier = body.identifier.trim();
  const account = body.kind === "admin"
    ? await prisma.adminUser.findUnique({ where: { email: identifier.toLowerCase() }, select: { id: true } })
    : await prisma.patient.findUnique({ where: { patientId: identifier }, select: { id: true, firstName: true, lastName: true } });
  if (!account) return NextResponse.json({ error: "Account not found." }, { status: 404 });
  const actor = await requireRole(["ADMIN"]);
  await audit(actor, "UNLOCK_REQUESTED", `${body.kind}:${account.id}`);
  await clearLoginLock(body.kind, identifier);
  if ("firstName" in account && "lastName" in account && account.firstName && account.lastName) {
    await clearLoginLock("patient", `${account.firstName} ${account.lastName}`);
  }
  await audit(actor, "UNLOCK", `${body.kind}:${account.id}`);
  return NextResponse.json({ ok: true });
}
export const POST = withAdmin(["ADMIN"], "UNLOCK", handlePOST);
