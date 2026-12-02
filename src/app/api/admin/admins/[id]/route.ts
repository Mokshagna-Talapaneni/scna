import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getAdminSessionFromCookies, getAdminSessionFromRequestHeaders } from "@/lib/auth";

async function ensureAdmin(req: NextRequest) {
  const session = getAdminSessionFromCookies(req.cookies) || getAdminSessionFromRequestHeaders(req.headers);
  if (!session) throw new Error("unauthorized");
  return session;
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await ensureAdmin(req);
    const { id } = await params;

    const count = await prisma.adminUser.count();
    if (count <= 1) {
      return NextResponse.json({ error: "Cannot delete the last admin." }, { status: 400 });
    }

    if (session.adminRecordId === id) {
      return NextResponse.json({ error: "You cannot delete the account you are currently signed in with." }, { status: 400 });
    }

    await prisma.adminUser.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (err) {
    const msg = (err as Error).message;
    if (msg === "unauthorized") return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (msg?.includes("Record to delete does not exist")) {
      return NextResponse.json({ error: "Admin not found." }, { status: 404 });
    }
    console.error("DELETE /api/admin/admins/[id] error", err);
    return NextResponse.json({ error: "Unable to delete admin." }, { status: 500 });
  }
}
