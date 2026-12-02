import { withAdmin } from "@/lib/admin-access";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getAdminSessionFromCookies, getAdminSessionFromRequestHeaders } from "@/lib/auth";
import { CodeStatus } from "@prisma/client";

async function ensureAdmin(req: NextRequest) {
  const session = getAdminSessionFromCookies(req.cookies) || getAdminSessionFromRequestHeaders(req.headers);
  if (!session) throw new Error("unauthorized");
}

async function handlePATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    await ensureAdmin(req);
    const { id } = await params;
    const body = await req.json().catch(() => ({}));
    const status = body.status as CodeStatus | undefined;
    if (!status || !Object.values(CodeStatus).includes(status)) {
      return NextResponse.json({ error: "Invalid status." }, { status: 400 });
    }

    const updated = await prisma.stimulationCode.update({
      where: { id },
      data: { status },
      select: { id: true, code: true, status: true },
    });

    return NextResponse.json({ code: updated });
  } catch (err) {
    const msg = (err as Error).message;
    if (msg === "unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (msg?.includes("Record to update not found")) {
      return NextResponse.json({ error: "Code not found." }, { status: 404 });
    }
    console.error("PATCH /api/admin/codes/[id] error", err);
    return NextResponse.json({ error: "Unable to update code." }, { status: 500 });
  }
}

export const PATCH = withAdmin(["ADMIN"], "EDIT", handlePATCH);
