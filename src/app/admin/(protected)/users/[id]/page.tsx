import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { ActivityType, CodeStatus } from "@prisma/client";

type PageProps = {
  params: { id: string } | Promise<{ id: string }>;
};

function formatName(first?: string | null, last?: string | null) {
  return [first, last].filter(Boolean).join(" ") || "Unnamed patient";
}

function formatDate(date?: Date | null) {
  if (!date) return "—";
  return date.toISOString().slice(0, 10);
}

function buildCalendar(activities: { createdAt: Date; type: ActivityType }[], days = 30) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const list: { date: Date; items: ActivityType[] }[] = [];
  for (let i = 0; i < days; i++) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    const key = d.toISOString().slice(0, 10);
    const items = activities
      .filter((a) => a.createdAt.toISOString().slice(0, 10) === key)
      .map((a) => a.type);
    list.push({ date: d, items });
  }
  return list;
}

export default async function PatientDetailPage({ params }: PageProps) {
  const resolved = await Promise.resolve(params);
  const id = resolved?.id;
  if (!id) {
    notFound();
  }
  const patient = await prisma.patient.findUnique({
    where: { id },
    include: {
      codes: { select: { status: true } },
      codeAssignments: { select: { assignedFor: true, code: { select: { code: true } } }, orderBy: { assignedFor: "desc" }, take: 20 },
      activities: { select: { createdAt: true, type: true }, orderBy: { createdAt: "desc" }, take: 200 },
    },
  });

  if (!patient) {
    return (
      <div className="admin-panel">
        <div className="breadcrumb">
          <Link href="/admin/users">← Back to Patients</Link>
        </div>
        <h1 className="page-title">Patient not found</h1>
      </div>
    );
  }

  const counts = {
    available: patient.codes.filter((c) => c.status === CodeStatus.AVAILABLE).length,
    assigned: patient.codes.filter((c) => c.status === CodeStatus.ASSIGNED).length,
    used: patient.codes.filter((c) => c.status === CodeStatus.USED).length,
    inactive: patient.codes.filter((c) => c.status === CodeStatus.INACTIVE).length,
    total: patient.codes.length,
  };

  const calendar = buildCalendar(patient.activities);

  return (
    <div className="admin-panel">
      <div className="breadcrumb">
        <Link href="/admin/users">← Back to Patients</Link>
      </div>
      <h1 className="page-title">Patient Detail</h1>
      <p className="page-subtitle">{patient.patientId} · {formatName(patient.firstName, patient.lastName)}</p>

      <section>
        <h3 className="section-title">Profile</h3>
        <div className="stacked-form">
          <div>Status: {patient.status}</div>
          <div>DOB: {formatDate(patient.dob)}</div>
          <div>Last login: {formatDate(patient.lastLoginAt)}</div>
          <div>Codes: {counts.available} available / {counts.total} total</div>
        </div>
      </section>

      <section>
        <h3 className="section-title">Assignment History (latest 20)</h3>
        <div className="table-wrapper">
          <table className="simple-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Code</th>
              </tr>
            </thead>
            <tbody>
              {patient.codeAssignments.map((a, idx) => (
                <tr key={idx}>
                  <td>{formatDate(a.assignedFor)}</td>
                  <td>{a.code.code}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section>
        <h3 className="section-title">Activity (last 30 days)</h3>
        <div className="calendar-grid">
          {calendar.map((day) => (
            <div
              key={day.date.toISOString()}
              className={`calendar-cell ${day.items.length ? "calendar-cell-active" : ""}`}
              title={day.items.join(", ") || "No activity"}
            >
              <div className="calendar-date">{day.date.getDate()}</div>
              <div className="calendar-tags">
                {day.items.map((t, i) => (
                  <span key={i} className="calendar-tag">{t}</span>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
