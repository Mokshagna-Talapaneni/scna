import { getStudyTimezone } from "@/lib/patientCode";
import { formatStudyTime } from "@/lib/study-time";
import { requireAdminPage } from "@/lib/admin-access";
import Link from "next/link";
import { prisma } from "@/lib/db";
import { CodeStatus, PatientStatus } from "@prisma/client";

function formatName(firstName?: string | null, lastName?: string | null) {
  return [firstName, lastName].filter(Boolean).join(" ") || "Unnamed patient";
}


function daysAgo(date?: Date | null) {
  if (!date) return Infinity;
  const now = new Date();
  const diff = now.getTime() - date.getTime();
  return Math.floor(diff / (1000 * 60 * 60 * 24));
}

export default async function AdminDashboardPage() {
  const timezone = await getStudyTimezone();
  await requireAdminPage("/admin/dashboard");
  const settings =
    (await prisma.studySettings.findFirst({
      orderBy: { createdAt: "desc" },
    })) ??
    ({ lowCodeThreshold: 3, inactiveDaysThreshold: 7, chatQuotaExceededAt: null });

  const patients = await prisma.patient.findMany({
    select: {
      id: true,
      patientId: true,
      firstName: true,
      lastName: true,
      status: true,
      lastLoginAt: true,
      createdAt: true,
      codes: {
        select: { status: true },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  const lowRemaining = patients
    .map((p) => {
      const available = p.codes.filter((c) => c.status === CodeStatus.AVAILABLE).length;
      return { patient: p, available };
    })
    .filter((p) => p.available <= settings.lowCodeThreshold);

  const inactive = patients.filter(
    (p) => daysAgo(p.lastLoginAt ?? p.createdAt) >= settings.inactiveDaysThreshold && p.status === PatientStatus.ACTIVE
  );

  return (
    <div className="admin-panel">
      <div className="breadcrumb">
        <Link href="/admin">← Back to Admin Home</Link>
      </div>
      <h1 className="page-title">Alerts Dashboard</h1>
      <p className="page-subtitle">
        Showing patients with low remaining codes (≤ {settings.lowCodeThreshold}) and inactive patients (no login in
        last {settings.inactiveDaysThreshold} days).
      </p>

      <section>
        <h3 className="section-title">Low Remaining Codes</h3>
        {lowRemaining.length === 0 ? (
          <p className="page-subtitle">All patients have sufficient codes.</p>
        ) : (
          <div className="table-wrapper">
            <table className="simple-table">
              <thead>
                <tr>
                  <th>Patient ID</th>
                  <th>Name</th>
                  <th>Available codes</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {lowRemaining.map(({ patient, available }) => (
                  <tr key={patient.id}>
                    <td>{patient.patientId}</td>
                    <td>{formatName(patient.firstName, patient.lastName)}</td>
                    <td>{available} {patient.status === "ACTIVE" && available === 0 && <span className="chip chip-warning">⚠ No available codes</span>}</td>
                    <td>{patient.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section>
        <h3 className="section-title">Inactive Patients</h3>
        {inactive.length === 0 ? (
          <p className="page-subtitle">No inactive patients based on the configured threshold.</p>
        ) : (
          <div className="table-wrapper">
            <table className="simple-table">
              <thead>
                <tr>
                  <th>Patient ID</th>
                  <th>Name</th>
                  <th>Last login</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {inactive.map((p) => (
                  <tr key={p.id}>
                    <td>{p.patientId}</td>
                    <td>{formatName(p.firstName, p.lastName)}</td>
                    <td>{formatStudyTime(p.lastLoginAt, timezone)}</td>
                    <td>{p.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
