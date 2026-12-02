import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { fetchPrivateBlob } from "@/lib/videoStorage";
import { withAdmin, ALL_ADMIN_ROLES } from "@/lib/admin-access";
export const runtime = "nodejs";

async function handleGET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const recording = await prisma.videoRecording.findUnique({ where: { id }, select: { storageKey: true, status: true } });
  if (!recording || recording.status !== "UPLOADED" || !recording.storageKey) {
    return NextResponse.json({ error: "Recording unavailable." }, { status: 404 });
  }
  const blob = await fetchPrivateBlob(recording.storageKey);
  return new NextResponse(blob.stream, { headers: {
    "Content-Type": "video/webm",
    "Content-Disposition": 'attachment; filename="session-recording.webm"',
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  } });
}
export const GET = withAdmin(ALL_ADMIN_ROLES, "DOWNLOAD", handleGET);
