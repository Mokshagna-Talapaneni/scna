import { NextRequest, NextResponse } from "next/server";
import { withAdmin } from "@/lib/admin-access";
import { prisma } from "@/lib/db";
async function handleGET(req: NextRequest) {
  const cursor = req.nextUrl.searchParams.get("cursor");
  const logs = await prisma.auditLog.findMany({
    orderBy: [{ timestamp: "desc" }, { id: "desc" }], take: 100,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
  });
  return NextResponse.json({ logs, nextCursor: logs.length === 100 ? logs[99].id : null });
}
export const GET = withAdmin(["ADMIN"], "VIEW_AUDIT", handleGET);
