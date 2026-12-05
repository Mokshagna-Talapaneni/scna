import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { recordingPath } from "@/lib/videoStorage";
import { requirePatient, patientError } from "@/lib/patient-access";
import { readJsonLimited } from "@/lib/request-body";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  try {
    const { session, assignment } = await requirePatient(req);
    const body = await readJsonLimited(req, 4096) as Record<string, unknown>;
    if (!body || typeof body !== "object" || "storageKey" in body || "storageUrl" in body || "video" in body ||
        !["PENDING", "FAILED", "PERMISSION_DENIED"].includes(String(body.status))) {
      return NextResponse.json({ error: "Invalid recording request." }, { status: 400 });
    }
    const uploadRequestId = typeof body.uploadRequestId === "string" ? body.uploadRequestId : null;
    if (body.status === "PENDING" && (!uploadRequestId || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(uploadRequestId))) return NextResponse.json({ error: "Invalid upload request ID." }, { status: 400 });
    const status = body.status as "PENDING" | "FAILED" | "PERMISSION_DENIED";
    const failureReason = typeof body.failureReason === "string" ? body.failureReason.slice(0, 500) : null;
    if (body.recordingId !== undefined) {
      if (typeof body.recordingId !== "string" || status === "PENDING") return NextResponse.json({ error: "Invalid request." }, { status: 400 });
      const updated = await prisma.videoRecording.updateMany({
        where: { id: body.recordingId, patientId: session.patientRecordId, codeAssignmentId: session.codeAssignmentId, status: "PENDING" },
        data: { status, failureReason },
      });
      if (updated.count === 1) await prisma.patientActivity.create({ data: { patientId: session.patientRecordId, type: "RECORDING_FAILED", note: `Recording ${body.recordingId}: ${status}` } });
      return NextResponse.json({ ok: updated.count === 1 });
    }
    if (!assignment || assignment.status !== "ACTIVE") return NextResponse.json({ error: "No active session." }, { status: 409 });
    if (status === "PENDING" && !assignment.consents.some((c) => c.kind === "VIDEO" && c.choice)) return NextResponse.json({ error: "Video consent is required." }, { status: 403 });
    const startedAt = typeof body.startedAt === "string" ? new Date(body.startedAt) : new Date();
    const endedAt = typeof body.endedAt === "string" ? new Date(body.endedAt) : new Date();
    if (!Number.isFinite(startedAt.getTime()) || !Number.isFinite(endedAt.getTime()) || endedAt < startedAt ||
        endedAt.getTime() > Date.now() + 60_000 || endedAt.getTime() - startedAt.getTime() > 24 * 60 * 60 * 1000) {
      return NextResponse.json({ error: "Invalid recording time." }, { status: 400 });
    }
    const data = {
      patientId: session.patientRecordId, codeAssignmentId: assignment.id,
      sessionStartedAt: startedAt, sessionEndedAt: endedAt,
      durationSec: Math.round((endedAt.getTime() - startedAt.getTime()) / 1000), status, failureReason,
    };
    const recording = status === "PENDING" && uploadRequestId
      ? await prisma.videoRecording.upsert({ where: { uploadRequestId }, create: { ...data, uploadRequestId }, update: {} })
      : await prisma.videoRecording.create({ data });
    if (recording.patientId !== session.patientRecordId || recording.codeAssignmentId !== assignment.id) return NextResponse.json({ error: "Recording not found." }, { status: 404 });
    if (status !== "PENDING") await prisma.patientActivity.create({ data: { patientId: session.patientRecordId, type: "RECORDING_FAILED", note: `Recording ${recording.id}: ${status}` } });
    return NextResponse.json({ ok: true, recordingId: recording.id, pathname: recordingPath(recording.id), status: recording.status },
      { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return patientError(error); }
}

// The browser waits for the signed Blob completion callback, rather than claiming success.
export async function GET(req: NextRequest) {
  try {
  const { session } = await requirePatient(req);
  const id = req.nextUrl.searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Missing recording ID." }, { status: 400 });
  const recording = await prisma.videoRecording.findFirst({
    where: { id, patientId: session.patientRecordId, codeAssignmentId: session.codeAssignmentId }, select: { status: true },
  });
  return NextResponse.json(recording ?? { error: "Not found" },
    { status: recording ? 200 : 404, headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return patientError(error); }
}
