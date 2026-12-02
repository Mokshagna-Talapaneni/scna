import { NextRequest, NextResponse } from "next/server";
import { ActivityType, VideoRecordingStatus } from "@prisma/client";
import { getPatientSessionFromCookies } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { isValidVercelBlobUrl, uploadRecordingBlob } from "@/lib/videoStorage";
import { getTodayAssignmentForPatient } from "@/lib/patientCode";

export const runtime = "nodejs";

function parseDate(value: FormDataEntryValue | null) {
  if (!value || typeof value !== "string") return null;
  const d = new Date(value);
  return isNaN(d.getTime()) ? null : d;
}

function parseDuration(value: FormDataEntryValue | null) {
  if (!value || typeof value !== "string") return null;
  const num = Number(value);
  return Number.isFinite(num) ? Math.round(num) : null;
}

export async function POST(req: NextRequest) {
  const session = getPatientSessionFromCookies(req.cookies);
  if (!session) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  try {
    const form = await req.formData();
    const rawStatus = typeof form.get("status") === "string" ? (form.get("status") as string) : "";
    const normalizedStatus = rawStatus?.toUpperCase() as keyof typeof VideoRecordingStatus;
    const validStatus =
      Object.keys(VideoRecordingStatus).includes(normalizedStatus) && normalizedStatus
        ? (normalizedStatus as VideoRecordingStatus)
        : VideoRecordingStatus.FAILED;

    const sessionStartedAt = parseDate(form.get("sessionStartedAt")) ?? new Date();
    const sessionEndedAt = parseDate(form.get("sessionEndedAt"));
    const durationSec = parseDuration(form.get("durationSec"));
    let failureReason =
      typeof form.get("failureReason") === "string" ? (form.get("failureReason") as string) : null;
    const storageKeyInput =
      typeof form.get("storageKey") === "string" ? (form.get("storageKey") as string) : null;
    const storageUrlInput =
      typeof form.get("storageUrl") === "string" ? (form.get("storageUrl") as string) : null;
    if (failureReason && failureReason.length > 500) {
      failureReason = failureReason.slice(0, 500);
    }

    let storageKey: string | null = null;
    let storageUrl: string | null = null;
    let finalStatus: VideoRecordingStatus = validStatus;

    if (finalStatus === VideoRecordingStatus.UPLOADED) {
      const videoFile = form.get("video");
      if (videoFile instanceof Blob) {
        try {
          const uploaded = await uploadRecordingBlob(
            videoFile,
            session.patientId || session.patientRecordId
          );
          storageKey = uploaded.storageKey;
          storageUrl = uploaded.storageUrl;
        } catch (err) {
          finalStatus = VideoRecordingStatus.FAILED;
          failureReason = (err as Error)?.message || "Unable to save recording.";
        }
      } else if (storageUrlInput) {
        if (!isValidVercelBlobUrl(storageUrlInput)) {
          return NextResponse.json({ error: "Invalid storage URL." }, { status: 400 });
        }
        storageKey = storageKeyInput;
        storageUrl = storageUrlInput;
      } else {
        return NextResponse.json({ error: "Video file or storage URL is required." }, { status: 400 });
      }
    }

    const recording = await prisma.videoRecording.create({
      data: {
        patientId: session.patientRecordId,
        codeAssignmentId: (await getTodayAssignmentForPatient(session.patientRecordId))?.id ?? null,
        sessionStartedAt,
        sessionEndedAt: sessionEndedAt ?? sessionStartedAt,
        durationSec: durationSec ?? null,
        status: finalStatus,
        storageKey,
        storageUrl,
        failureReason,
      },
    });

    if (finalStatus !== VideoRecordingStatus.UPLOADED) {
      await prisma.patientActivity.create({
        data: {
          patientId: session.patientRecordId,
          type: ActivityType.SESSION_COMPLETE,
          note:
            finalStatus === VideoRecordingStatus.PERMISSION_DENIED
              ? `Video recording permission denied${failureReason ? `: ${failureReason}` : ""}`
              : `Video recording failed${failureReason ? `: ${failureReason}` : ""}`,
        },
      });
    }

    return NextResponse.json({ ok: true, recordingId: recording.id, status: recording.status });
  } catch (err) {
    console.error("POST /api/patient/recordings error", err);
    return NextResponse.json({ error: "Unable to save recording." }, { status: 500 });
  }
}
