import { NextRequest, NextResponse } from "next/server";
import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { requirePatient } from "@/lib/patient-access";
import { prisma } from "@/lib/db";
import { MAX_RECORDING_BYTES, recordingPath } from "@/lib/videoStorage";
import { readJsonLimited } from "@/lib/request-body";

class ClientError extends Error { name = "ClientError"; }

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  try {
    const body = await readJsonLimited(req, 16 * 1024).catch(() => { throw new ClientError("Invalid upload request"); }) as HandleUploadBody;
    if (!body || !["blob.generate-client-token", "blob.upload-completed"].includes(body.type) || !body.payload || typeof body.payload !== "object") throw new ClientError("Invalid upload request");
    const result = await handleUpload({
      request: req, body,
      onBeforeGenerateToken: async (pathname) => {
        const { session, assignment } = await requirePatient(req);
        if (!assignment.consents.some((c) => c.kind === "VIDEO" && c.choice)) throw new ClientError("Video consent is required");
        const match = /^recordings\/([a-zA-Z0-9_-]+)\.webm$/.exec(pathname);
        if (!match) throw new ClientError("Invalid path");
        const recording = await prisma.videoRecording.findFirst({
          where: { id: match[1], patientId: session.patientRecordId, codeAssignmentId: session.codeAssignmentId, status: "PENDING", patient: { status: "ACTIVE" } },
          select: { id: true, patientId: true },
        });
        if (!recording || pathname !== recordingPath(recording.id)) throw new ClientError("Recording unavailable");
        return {
          allowedContentTypes: ["video/webm"], maximumSizeInBytes: MAX_RECORDING_BYTES,
          addRandomSuffix: false, allowOverwrite: false,
          validUntil: Math.min(session.exp * 1000, Date.now() + 60 * 60 * 1000),
          tokenPayload: JSON.stringify({ recordingId: recording.id, patientId: recording.patientId, pathname }),
        };
      },
      // This is a signed Vercel callback, not a browser request with a patient cookie.
      // handleUpload verifies its signature before invoking this function.
      onUploadCompleted: async ({ blob, tokenPayload }) => {
        if (!tokenPayload) throw new ClientError("Missing upload identity");
const payload = (() => { try { return JSON.parse(tokenPayload); } catch { throw new ClientError("Invalid upload identity"); } })() as { recordingId: string; patientId: string; pathname: string };
        if (!payload || typeof payload.recordingId !== "string" || typeof payload.patientId !== "string" || typeof payload.pathname !== "string") throw new ClientError("Invalid upload identity");
        if (blob.pathname !== payload.pathname || blob.pathname !== recordingPath(payload.recordingId)) throw new ClientError("Path mismatch");
        const recording = await prisma.videoRecording.findFirst({
          where: { id: payload.recordingId, patientId: payload.patientId }, select: { status: true, storageKey: true },
        });
        if (!recording) throw new ClientError("Recording unavailable");
        if (recording.status === "UPLOADED" && recording.storageKey === blob.pathname) return;
        if (recording.status !== "PENDING") throw new ClientError("Recording is not pending");
        await prisma.videoRecording.updateMany({
          where: { id: payload.recordingId, patientId: payload.patientId, status: "PENDING" },
          data: { storageKey: blob.pathname, storageUrl: null, status: "UPLOADED", failureReason: null },
        });
      },
    });
    return NextResponse.json(result);
} catch (error) {
    const validation = error instanceof ClientError || (error instanceof Error && /(?:Missing|Invalid) callback signature$/.test(error.message));
    console.error("POST /api/patient/recordings/upload error", validation ? "Validation failure" : "Unexpected failure");
    return NextResponse.json({ error: "Unable to process upload." }, { status: validation ? 400 : 500 });
  }
}
