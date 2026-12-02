"use client";

import { useAdminSession } from "@/components/AdminSessionContext";
import { formatStudyTime } from "@/lib/study-time";
import { useMemo, useState } from "react";

type RecordingRow = {
  id: string;
  status: string;
  sessionStartedAt: string;
  durationSec: number | null;
  failureReason: string | null;
  storageKey: string | null;
};


function formatDuration(sec?: number | null) {
  if (typeof sec !== "number" || !Number.isFinite(sec)) return "—";
  const minutes = Math.floor(sec / 60);
  const seconds = sec % 60;
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}

export default function RecordingSessionViewer({
  recordings,
  defaultRecordingId,
}: {
  recordings: RecordingRow[];
  defaultRecordingId: string;
}) {
  const { timezone } = useAdminSession();
  const [selectedId, setSelectedId] = useState(defaultRecordingId);

  const selected = useMemo(
    () => recordings.find((rec) => rec.id === selectedId) ?? recordings[0],
    [recordings, selectedId]
  );

  if (!recordings.length || !selected) {
    return <p className="page-subtitle">No recordings are available for this session.</p>;
  }

  return (
    <div className="admin-stack">
      <div className="admin-panel">
        <h2 className="section-title">Recordings</h2>
        <div className="admin-filter-grid">
          <label className="form-label">
            Select recording
            <select className="form-input" value={selectedId} onChange={(e) => setSelectedId(e.target.value)}>
              {recordings.map((rec, idx) => (
                <option key={rec.id} value={rec.id}>
                  #{idx + 1} · {formatStudyTime(rec.sessionStartedAt, timezone)} · {rec.status}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="table-wrapper">
          <table className="simple-table">
            <thead>
              <tr>
                <th>Started</th>
                <th>Duration</th>
                <th>Status</th>
                <th>Failure reason</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>{formatStudyTime(selected.sessionStartedAt, timezone)}</td>
                <td>{formatDuration(selected.durationSec)}</td>
                <td>{selected.status}</td>
                <td>{selected.failureReason || "—"}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <div className="admin-panel">
        <h2 className="section-title">Playback</h2>
        {!selected.storageKey ? (
          <p className="page-subtitle">Recording is not available.</p>
        ) : (
          <div className="recording-player">
            <video controls preload="metadata" src={`/api/admin/recordings/${selected.id}/stream`} />
          </div>
        )}
      </div>
    </div>
  );
}
