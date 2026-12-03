import { getStudyTimezone } from "@/lib/patientCode";
import { formatStudyTime } from "@/lib/study-time";
import { requireAdminPage } from "@/lib/admin-access";
import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import RecordingSessionViewer from "./RecordingSessionViewer";

function formatName(firstName?: string | null, lastName?: string | null) {
  return [firstName, lastName].filter(Boolean).join(" ") || "Unnamed patient";
}


type ParamsMaybePromise = { params: Promise<{ id: string }> };

export default async function RecordingSessionPage(ctx: ParamsMaybePromise) {
  const timezone = await getStudyTimezone();
  const params = await Promise.resolve(ctx.params);
  const id = (params as { id?: string })?.id;
  await requireAdminPage(`/admin/activity/recordings/${id}`);
  if (!id) {
    notFound();
  }

  const assignment = await prisma.codeAssignment.findUnique({
    where: { id },
    include: {
      patient: { select: { patientId: true, firstName: true, lastName: true } },
      code: { select: { code: true } },
      recordings: {
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          status: true,
          sessionStartedAt: true,
          durationSec: true,
          failureReason: true,
          storageKey: true,
        },
      },
    },
  });

  if (!assignment) {
    notFound();
  }

  const recordings = assignment.recordings.map((rec) => ({
    ...rec,
    sessionStartedAt: rec.sessionStartedAt.toISOString(),
  }));

  return (
    <div className="admin-stack">
      <div className="admin-panel">
        <div className="admin-header-row">
          <div>
            <h1 className="page-title">Session Recordings</h1>
            <p className="page-subtitle">
              {formatName(assignment.patient?.firstName, assignment.patient?.lastName)}
              {assignment.patient?.patientId ? ` · ${assignment.patient?.patientId}` : ""}
              {assignment.code?.code ? ` · Code ${assignment.code.code}` : ""}
              {` · Session started: ${formatStudyTime(assignment.sessionStartedAt, timezone)}`}
            </p>
          </div>
          <Link className="pill-button pill-button-secondary" href="/admin/activity">
            Back to sessions
          </Link>
        </div>
      </div>

      <RecordingSessionViewer
        recordings={recordings}
        defaultRecordingId={recordings[0]?.id ?? ""}
      />
    </div>
  );
}
