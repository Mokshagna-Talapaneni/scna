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
      select: { storageUrl: true },
    });

    if (!recording) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    if (!recording.storageUrl) {
      return NextResponse.json({ error: "Recording is not available." }, { status: 400 });
    }

    const range = req.headers.get("range");
    const upstream = await fetchPrivateBlob(recording.storageUrl, range ? { range } : undefined);
    const headers = new Headers();
    const contentType = upstream.headers.get("content-type") || "video/webm";
    headers.set("Content-Type", contentType);
    headers.set("Cache-Control", "private, max-age=0, must-revalidate");

    const contentLength = upstream.headers.get("content-length");
    if (contentLength) headers.set("Content-Length", contentLength);
    headers.set("Accept-Ranges", "bytes");

    if (range) {
      const contentRange = upstream.headers.get("content-range");
      if (contentRange) headers.set("Content-Range", contentRange);
    }

    return new NextResponse(upstream.body, {
      status: upstream.status === 206 ? 206 : 200,
      headers,
    });
  } catch (err) {
    const msg = (err as Error).message;
    if (msg === "unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    console.error("GET /api/admin/recordings/[id]/stream error", err);
    return NextResponse.json({ error: "Unable to stream recording." }, { status: 500 });
  }
}
