import Link from "next/link";
import { AlertInbox } from "@/components/AlertInbox";
import { ContactFailures } from "@/components/ContactFailures";
import { getStudyTimezone } from "@/lib/patientCode";
import { formatStudyTime, studyDayRange } from "@/lib/study-time";
import { requireAdminPage } from "@/lib/admin-access";
import { prisma } from "@/lib/db";
export default async function AdminDashboardPage() {
  await requireAdminPage("/admin");
  const now = new Date();
  const timezone = await getStudyTimezone();
  const settings = await prisma.studySettings.findFirst({ orderBy: { createdAt: "desc" } });
  const lowThreshold = settings?.lowCodeThreshold ?? 3;
  const inactiveDays = settings?.inactiveDaysThreshold ?? 7;
  const [patients, sessionsToday, openAlerts, recent, alerts, pendingAlerts] = await Promise.all([
    prisma.patient.findMany({ select: { id: true, patientId: true, status: true, lastLoginAt: true, createdAt: true, codes: { where: { status: "AVAILABLE" }, select: { id: true } } } }),
    prisma.codeAssignment.count({ where: { sessionStartedAt: studyDayRange(now, timezone) } }),
    prisma.adverseEventAlert.count({ where: { status: { in: ["NEW", "ACKNOWLEDGED"] } } }),
    prisma.codeAssignment.findMany({ where: { sessionStartedAt: { not: null } }, orderBy: { sessionStartedAt: "desc" }, take: 8,
      select: { id: true, patientId: true, sessionStartedAt: true, sessionCompletedAt: true, status: true, patient: { select: { patientId: true } }, preTreatmentSurvey: { select: { kssScore: true } } } }),
    prisma.adverseEventAlert.findMany({ where: { status: { in: ["NEW", "ACKNOWLEDGED"] } }, orderBy: { createdAt: "desc" }, take: 8,
      select: { id: true, patientIdentifier: true, item: true, score: true, occurredAt: true, status: true, deliveryStatus: true, deliveryError: true,
        acknowledgedBy: true, acknowledgedAt: true, acknowledgementNotes: true, resolvedBy: true, resolvedAt: true, resolutionNotes: true } }),
    prisma.surveyResponse.count({ where: { alertDispatchPending: true } }),
  ]);
  const active = patients.filter((p) => p.status === "ACTIVE");
  const low = active.filter((p) => p.codes.length <= lowThreshold);
  const inactive = active.filter((p) => (p.lastLoginAt ?? p.createdAt).getTime() < now.getTime() - inactiveDays * 86400000);
  const metrics = [
    { label: "Active participants", value: active.length, caption: "Enrolled and active", icon: "◎", href: "/admin/codes" },
    { label: "Sessions today", value: sessionsToday, caption: timezone, icon: "◷", href: "/admin/activity" },
    { label: "Open alerts", value: openAlerts, caption: "New or acknowledged", icon: "⚑", href: "#alert-inbox" },
    { label: "Low codes", value: low.length, caption: `${lowThreshold} or fewer available`, icon: "▤", href: "/admin/dashboard" },
    { label: "Inactive participants", value: inactive.length, caption: `No sign-in for ${inactiveDays}+ days`, icon: "○", href: "/admin/dashboard" },
  ];
  return <div className="admin-stack">
    <section className="dashboard-hero"><div><p className="eyebrow">Study team workspace</p><h1>Study overview</h1><p>Monitor sessions, follow up on alerts, and keep participants ready for their next visit.</p></div><Link className="btn" href="/admin/codes">Manage participants</Link></section>
    <section className="metric-grid" aria-label="Study summary">{metrics.map((metric) => <div className="metric-card" key={metric.label}><Link href={metric.href}><span className="metric-icon" aria-hidden="true">{metric.icon}</span><span className="metric-value">{metric.value}</span><span className="metric-label">{metric.label}</span><span className="metric-caption">{metric.caption}</span></Link></div>)}</section>
    <section className="admin-panel"><div className="panel-header-row"><div><h2>Recent sessions</h2><p className="page-subtitle">Actual session times · {timezone}</p></div><Link className="btn btn-outline" href="/admin/activity">All sessions</Link></div>
      {!recent.length ? <p>No sessions have started yet.</p> : <div className="table-wrapper"><table className="simple-table"><thead><tr><th>Participant</th><th>Started</th><th>Completed</th><th>KSS</th><th>Status</th><th>History</th></tr></thead><tbody>
        {recent.map((session) => <tr key={session.id}><td><strong>{session.patient.patientId}</strong></td><td>{formatStudyTime(session.sessionStartedAt, timezone)}</td><td>{formatStudyTime(session.sessionCompletedAt, timezone)}</td><td>{session.preTreatmentSurvey?.kssScore ?? "—"}</td><td><span className={`status-pill ${session.status === "REDEEMED" ? "status-active" : session.status === "ACTIVE" ? "chip-assigned" : "status-inactive"}`}>{session.status === "REDEEMED" ? "Completed" : session.status === "ACTIVE" ? "◷ In progress" : session.status === "EXPIRED" ? "Expired" : "Cancelled"}</span></td><td><Link href={`/admin/users/${session.patientId}`}>View history</Link></td></tr>)}
      </tbody></table></div>}
    </section>
    <div id="alert-inbox"><AlertInbox initialPending={pendingAlerts} initialAlerts={alerts.map((alert) => ({ ...alert, occurredAt: alert.occurredAt.toISOString(), acknowledgedAt: alert.acknowledgedAt?.toISOString() ?? null, resolvedAt: alert.resolvedAt?.toISOString() ?? null }))} /></div>
    <section className="admin-panel"><div className="panel-header-row"><h2>Ready for the next session</h2><Link href="/admin/dashboard">All follow-up</Link></div>
      {low.length === 0 ? <p>✓ All active participants have more than {lowThreshold} available codes.</p> : <div className="chip-row">{low.slice(0, 12).map((patient) => <Link className="pill-button" href={`/admin/codes/${patient.id}`} key={patient.id}>{patient.patientId} · {patient.codes.length === 0 ? "⚠ No available codes" : `${patient.codes.length} codes left`}</Link>)}</div>}
    </section>
    <ContactFailures />
  </div>;
}
