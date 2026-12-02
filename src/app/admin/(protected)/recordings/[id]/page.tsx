import { getStudyTimezone } from "@/lib/patientCode";
import { formatStudyTime } from "@/lib/study-time";
import { requireAdminPage } from "@/lib/admin-access";
import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";

function formatName(firstName?: string | null, lastName?: string | null) {
  return [firstName, lastName].filter(Boolean).join(" ") || "Unnamed patient";
}


type ParamsMaybePromise = { params: Promise<{ id: string }> };

export default async function RecordingPlayerPage(ctx: ParamsMaybePromise) {
  const timezone = await getStudyTimezone();
  const params = await Promise.resolve(ctx.params);
  const id = (params as { id?: string })?.id;
  await requireAdminPage(`/admin/recordings/${id}`);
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
              {recording.sessionStartedAt ? ` · ${formatStudyTime(recording.sessionStartedAt, timezone)}` : ""}
            </p>
          </div>
          <Link className="pill-button pill-button-secondary" href="/admin/recordings">
            Back to recordings
          </Link>
        </div>

        {!recording.storageKey ? (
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
