import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { fetchPrivateBlob } from "@/lib/videoStorage";
import { getAdminSessionFromCookies, getAdminSessionFromRequestHeaders } from "@/lib/auth";

export const runtime = "nodejs";

async function ensureAdmin(req: NextRequest) {
  const session =
    getAdminSessionFromCookies(req.cookies) ||
    getAdminSessionFromRequestHeaders(req.headers);
  if (!session) {
    throw new Error("unauthorized");
  }
}

function buildFilename(patientId?: string | null, startedAt?: Date | null) {
  const safeId = patientId?.replace(/[^a-zA-Z0-9_-]/g, "") || "patient";
  const stamp = startedAt ? startedAt.toISOString().replace(/[:]/g, "-") : "recording";
  return `${safeId}-${stamp}.webm`;
}

type ParamsMaybePromise = { params: { id: string } } | { params: Promise<{ id: string }> };

export async function GET(req: NextRequest, ctx: ParamsMaybePromise) {
  try {
    await ensureAdmin(req);
    const params = await Promise.resolve(ctx.params);
    const id = (params as { id?: string })?.id;
    if (!id) {
      return NextResponse.json({ error: "Invalid recording id" }, { status: 400 });
    }
    const recording = await prisma.videoRecording.findUnique({
      where: { id },
      include: { patient: { select: { patientId: true } } },
    });

    if (!recording) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    if (!recording.storageUrl) {
      return NextResponse.json({ error: "Recording is not available for download." }, { status: 400 });
    }

    const upstream = await fetchPrivateBlob(recording.storageUrl);
    const headers = new Headers();
    const contentType = upstream.headers.get("content-type") || "video/webm";
    headers.set("Content-Type", contentType);
    headers.set(
      "Content-Disposition",
      `attachment; filename="${buildFilename(recording.patient?.patientId, recording.sessionStartedAt)}"`
    );
    headers.set("Cache-Control", "private, max-age=0, must-revalidate");

    return new NextResponse(upstream.body, {
      status: 200,
      headers,
    });
  } catch (err) {
    const msg = (err as Error).message;
    if (msg === "unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    console.error("GET /api/admin/recordings/[id]/download error", err);
    return NextResponse.json({ error: "Unable to download recording." }, { status: 500 });
  }
}
