import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdminPage } from "@/lib/admin-access";
import { prisma } from "@/lib/db";
import { getStudyTimezone } from "@/lib/patientCode";
import { formatStudyTime, formatCalendarDate } from "@/lib/study-time";
export default async function PatientHistory({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ cursor?: string }> }) {
  const { id } = await params;
  await requireAdminPage(`/admin/users/${id}`);
  const patient = await prisma.patient.findUnique({ where: { id }, select: { patientId: true, firstName: true, lastName: true, dob: true, status: true } });
  if (!patient) notFound();
  const timezone = await getStudyTimezone();
  const { cursor } = await searchParams;
  const sessions = await prisma.codeAssignment.findMany({ where: { patientId: id }, orderBy: [{ assignedAt: "desc" }, { id: "desc" }], take: 20,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    include: { preTreatmentSurvey: true, code: { select: { code: true } },
      surveyResponses: { select: { painScore: true, itchingScore: true, headacheScore: true, fatigueScore: true, dizzinessScore: true, burningScore: true,
        otherEffect1Label: true, otherEffect1Score: true, otherEffect2Label: true, otherEffect2Score: true, otherEffect3Label: true, otherEffect3Score: true }, orderBy: { createdAt: "asc" } },
      recordings: { select: { id: true, status: true, sessionStartedAt: true, failureReason: true }, orderBy: { createdAt: "asc" } },
      chatLogs: { select: { id: true, role: true, content: true, createdAt: true }, orderBy: { createdAt: "asc" } },
      adverseEventAlerts: { select: { id: true, item: true, score: true, status: true, deliveryStatus: true, occurredAt: true, acknowledgedAt: true, acknowledgedBy: true, resolvedAt: true, resolvedBy: true, acknowledgementNotes: true, resolutionNotes: true }, orderBy: { occurredAt: "asc" } },
    } });
  return <div className="admin-stack"><div className="admin-panel"><h1>Patient history · {patient.patientId}</h1>
    <p>{[patient.firstName, patient.lastName].filter(Boolean).join(" ")} · DOB {formatCalendarDate(patient.dob)} · {patient.status}</p>
    <Link href={`/admin/codes/${id}`}>Manage patient and codes</Link><p>Times shown in {timezone}.</p>
  </div>{!sessions.length && <p>No sessions yet.</p>}
    {sessions.map((session) => <article key={session.id} className="admin-panel">
      <h2>Session · {formatStudyTime(session.sessionStartedAt, timezone)}</h2><p>Code: {session.code.code} · {session.status}</p>
      <dl><dt>Started</dt><dd>{formatStudyTime(session.sessionStartedAt, timezone)}</dd><dt>Stimulation</dt><dd>{formatStudyTime(session.stimulationStartedAt, timezone)}</dd><dt>Completed</dt><dd>{formatStudyTime(session.sessionCompletedAt, timezone)}</dd><dt>KSS</dt><dd>{session.preTreatmentSurvey?.kssScore ?? "—"}</dd></dl>
      <h3>Survey scores</h3>{session.surveyResponses.length ? session.surveyResponses.map((survey, index) => <dl key={index}>{Object.entries(survey).map(([key, value]) => <div key={key}><dt>{key.replace(/([A-Z])/g, " $1")}</dt><dd>{value ?? "—"}</dd></div>)}</dl>) : <p>No survey submitted.</p>}
      <h3>Recordings</h3>{session.recordings.map((recording) => <p key={recording.id}>{formatStudyTime(recording.sessionStartedAt, timezone)} · {recording.status} {recording.failureReason}
        {recording.status === "UPLOADED" && <> · <Link href={`/admin/recordings/${recording.id}`}>Play recording</Link> · <a href={`/api/admin/recordings/${recording.id}/download`}>Download</a></>}</p>)}
      <details><summary>Chats ({session.chatLogs.length})</summary>{session.chatLogs.map((chat) => <p key={chat.id}>{formatStudyTime(chat.createdAt, timezone)} · {chat.role}: {chat.content}</p>)}</details>
      <h3>Alerts</h3>{session.adverseEventAlerts.map((alert) => <div key={alert.id}><p>{alert.status === "RESOLVED" ? "✓" : "⚠"} {alert.item}: {alert.score} · {alert.status} · Email {alert.deliveryStatus} · {formatStudyTime(alert.occurredAt, timezone)}</p>
        {alert.acknowledgedAt && <p>Acknowledged: {alert.acknowledgedBy} · {formatStudyTime(alert.acknowledgedAt, timezone)} · {alert.acknowledgementNotes}</p>}
        {alert.resolvedAt && <p>Resolved: {alert.resolvedBy} · {formatStudyTime(alert.resolvedAt, timezone)} · {alert.resolutionNotes}</p>}</div>)}
    </article>)}
    {sessions.length === 20 && <Link href={`/admin/users/${id}?cursor=${sessions[19].id}`}>Older sessions</Link>}
  </div>;
}
