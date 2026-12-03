import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { withAdmin, ALL_ADMIN_ROLES } from "@/lib/admin-access";
async function handleGET(req: NextRequest) {
  const status = req.nextUrl.searchParams.get("status");
  if (status && !["OPEN", "NEW", "ACKNOWLEDGED", "RESOLVED"].includes(status)) return NextResponse.json({ error: "Invalid status." }, { status: 400 });
  const alerts = await prisma.adverseEventAlert.findMany({ where: status === "OPEN" ? { status: { in: ["NEW", "ACKNOWLEDGED"] } } : status ? { status: status as "NEW" | "ACKNOWLEDGED" | "RESOLVED" } : {}, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 100, ...(req.nextUrl.searchParams.get("cursor") ? { cursor: { id: req.nextUrl.searchParams.get("cursor")! }, skip: 1 } : {}) });
  const pending = await prisma.surveyResponse.count({ where: { alertDispatchPending: true } });
  return NextResponse.json({ alerts, pending, nextCursor: alerts.length === 100 ? alerts[99].id : null });
}
export const GET = withAdmin(ALL_ADMIN_ROLES, "VIEW", handleGET);
