import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { fetchPrivateBlob } from "@/lib/videoStorage";
import { withAdmin, ALL_ADMIN_ROLES } from "@/lib/admin-access";
export const runtime = "nodejs";

async function handleGET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const recording = await prisma.videoRecording.findUnique({ where: { id }, select: { storageKey: true, status: true } });
  if (!recording || recording.status !== "UPLOADED" || !recording.storageKey) {
    return NextResponse.json({ error: "Recording unavailable." }, { status: 404 });
  }
const range = req.headers.get("range");
  if (range && !/^bytes=(?:\d+-\d*|-\d+)$/.test(range)) return new NextResponse(null, { status: 416 });
  const blob = await fetchPrivateBlob(recording.storageKey, range);
  const contentRange = blob.headers.get("content-range");
  const length = blob.headers.get("content-length");
  return new NextResponse(blob.stream, { status: contentRange ? 206 : 200, headers: {
    "Accept-Ranges": "bytes",
    ...(contentRange ? { "Content-Range": contentRange } : {}),
    ...(length ? { "Content-Length": length } : {}),
    "Content-Type": "video/webm",
    "Content-Disposition": 'inline; filename="session-recording.webm"',
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  } });
}
export const GET = withAdmin(ALL_ADMIN_ROLES, "STREAM", handleGET);
