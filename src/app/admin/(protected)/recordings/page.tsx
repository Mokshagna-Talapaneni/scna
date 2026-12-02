import { getStudyTimezone } from "@/lib/patientCode";
import { formatStudyTime } from "@/lib/study-time";
import { requireAdminPage } from "@/lib/admin-access";
import Link from "next/link";
import { prisma } from "@/lib/db";
import { VideoRecordingStatus } from "@prisma/client";

function formatName(firstName?: string | null, lastName?: string | null) {
  return [firstName, lastName].filter(Boolean).join(" ") || "Unnamed patient";
}


function formatDuration(sec?: number | null) {
  if (typeof sec !== "number" || !Number.isFinite(sec)) return "—";
  const minutes = Math.floor(sec / 60);
  const seconds = sec % 60;
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}

function statusClass(status: VideoRecordingStatus) {
  switch (status) {
    case "UPLOADED":
      return "recording-status recording-status-uploaded";
    case "PERMISSION_DENIED":
      return "recording-status recording-status-permission";
    default:
      return "recording-status recording-status-failed";
  }
}

export default async function AdminRecordingsPage() {
  const timezone = await getStudyTimezone();
  await requireAdminPage("/admin/recordings");
  const recordings = await prisma.videoRecording.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      patient: {
        select: { patientId: true, firstName: true, lastName: true },
      },
    },
    take: 200,
  });

  return (
    <div className="admin-stack">
      <div className="admin-panel">
        <h1 className="page-title">Session Recordings</h1>
        <p className="page-subtitle">
          Review camera recordings captured during patient sessions. Videos stay private and require admin access to download.
        </p>
        {recordings.length === 0 && <p className="page-subtitle">No recordings yet.</p>}
        {recordings.length > 0 && (
          <div className="table-wrapper">
            <table className="simple-table zebra">
              <thead>
                <tr>
                  <th>Patient</th>
                  <th>Session start</th>
                  <th>Duration</th>
                  <th>Status</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {recordings.map((rec) => (
                  <tr key={rec.id}>
                    <td>
                      <div>{formatName(rec.patient?.firstName, rec.patient?.lastName)}</div>
                      <div className="recording-subtext">{rec.patient?.patientId || "—"}</div>
                    </td>
                    <td>{formatStudyTime(rec.sessionStartedAt, timezone)}</td>
                    <td>{formatDuration(rec.durationSec)}</td>
                    <td>
                      <span className={statusClass(rec.status)}>{rec.status}</span>
                      {rec.failureReason && <div className="recording-subtext">{rec.failureReason}</div>}
                    </td>
                    <td>
                      {rec.status === VideoRecordingStatus.UPLOADED && rec.storageKey ? (
                        <div className="pill-group">
                          <Link className="pill-button pill-button-secondary" href={`/admin/recordings/${rec.id}`}>
                            View
                          </Link>
                          <Link
                            className="pill-button pill-button-secondary"
                            href={`/api/admin/recordings/${rec.id}/download`}
                          >
                            Download
                          </Link>
                        </div>
                      ) : (
                        <span className="recording-subtext">Not available</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
