import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";

function formatName(firstName?: string | null, lastName?: string | null) {
  return [firstName, lastName].filter(Boolean).join(" ") || "Unnamed patient";
}

function formatDateTime(value?: Date | null) {
  if (!value) return "—";
  return value.toISOString().replace("T", " ").slice(0, 16);
}

type ParamsMaybePromise = { params: { id: string } } | { params: Promise<{ id: string }> };

export default async function RecordingPlayerPage(ctx: ParamsMaybePromise) {
  const params = await Promise.resolve(ctx.params);
  const id = (params as { id?: string })?.id;
  if (!id) {
    notFound();
  }

  const recording = await prisma.videoRecording.findUnique({
    where: { id },
    include: { patient: { select: { patientId: true, firstName: true, lastName: true } } },
  });

  if (!recording) {
    notFound();
  }

  return (
    <div className="admin-stack">
      <div className="admin-panel">
        <div className="admin-header-row">
          <div>
            <h1 className="page-title">Recording Playback</h1>
            <p className="page-subtitle">
              {formatName(recording.patient?.firstName, recording.patient?.lastName)}
              {recording.patient?.patientId ? ` · ${recording.patient?.patientId}` : ""}
              {recording.sessionStartedAt ? ` · ${formatDateTime(recording.sessionStartedAt)}` : ""}
            </p>
          </div>
          <Link className="pill-button pill-button-secondary" href="/admin/recordings">
            Back to recordings
          </Link>
        </div>

        {!recording.storageUrl ? (
          <p className="page-subtitle">Recording is not available.</p>
        ) : (
          <div className="recording-player">
            <video
              controls
              preload="metadata"
              src={`/api/admin/recordings/${recording.id}/stream`}
            />
          </div>
        )}
      </div>
    </div>
  );
}
