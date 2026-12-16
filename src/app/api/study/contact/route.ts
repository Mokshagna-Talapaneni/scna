import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
// Public study-team contact information only; never participant or provider settings.
export async function GET() {
  const contact = await prisma.contactSettings.findFirst({ orderBy: { createdAt: "desc" }, select: { studyEmail: true, studyPhone: true } });
  return NextResponse.json({ contact }, { headers: { "Cache-Control": "no-store" } });
}
