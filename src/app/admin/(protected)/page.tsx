import Link from "next/link";
import { prisma } from "@/lib/db";
import { CodeStatus, PatientStatus } from "@prisma/client";

function formatName(firstName?: string | null, lastName?: string | null) {
  return [firstName, lastName].filter(Boolean).join(" ") || "Unnamed patient";
}

function formatDate(date?: Date | null) {
  if (!date) return "—";
  return date.toISOString().slice(0, 10);
}

function daysAgo(date?: Date | null) {
  if (!date) return Infinity;
  const now = new Date();
  const diff = now.getTime() - date.getTime();
  return Math.floor(diff / (1000 * 60 * 60 * 24));
}

export default async function AdminDashboardPage() {
  const settings =
    (await prisma.studySettings.findFirst({
      orderBy: { createdAt: "desc" },
    })) ??
    (await prisma.studySettings.create({
      data: {},
    }));

  const patients = await prisma.patient.findMany({
    select: {
      id: true,
      patientId: true,
      firstName: true,
      lastName: true,
      status: true,
      lastLoginAt: true,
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
    (p) => daysAgo(p.lastLoginAt) >= settings.inactiveDaysThreshold && p.status === PatientStatus.ACTIVE
  );

  const quotaExceededAt = settings.chatQuotaExceededAt;
  const hasQuotaAlert = Boolean(quotaExceededAt);
  const hasAlerts = lowRemaining.length > 0 || inactive.length > 0 || hasQuotaAlert;

  return (
    <div className="admin-stack">
      <div className="admin-panel">
        <h1 className="page-title">Admin Home</h1>
        <p className="page-subtitle">Quick links to manage patients, codes, and chat logs.</p>

        <div className="admin-nav-grid">
          <Link className="admin-nav-card" href="/admin/dashboard">
            <h2>Alerts Dashboard</h2>
            <p>Low codes and inactive patients.</p>
          </Link>
          <Link className="admin-nav-card" href="/admin/codes">
            <h2>Patients</h2>
            <p>Create patients, edit details, reset PINs, manage codes.</p>
          </Link>
          <Link className="admin-nav-card" href="/admin/activity">
            <h2>Activity</h2>
            <p>Surveys, chat logs, and recordings in one timeline.</p>
          </Link>
          <Link className="admin-nav-card" href="/admin/contact">
            <h2>Contact Settings</h2>
            <p>Set study team email and phone for emergency messages.</p>
          </Link>
          <Link className="admin-nav-card" href="/admin/knowledge">
            <h2>Knowledge Sources</h2>
            <p>Manage study materials for the chatbot.</p>
          </Link>
          <Link className="admin-nav-card" href="/admin/admins">
            <h2>Admin Accounts</h2>
            <p>Create or remove admin access.</p>
          </Link>
        </div>
      </div>

      <div className="admin-panel">
        <h2 className="section-title">Alerts</h2>
        {!hasAlerts && <p className="page-subtitle">No alerts to show.</p>}
        {hasAlerts && (
          <div className="chip-row">
            <span className="chip chip-available">Low codes: {lowRemaining.length}</span>
            <span className="chip chip-inactive">Inactive: {inactive.length}</span>
            {hasQuotaAlert && <span className="chip chip-warning">Chat API quota exceeded</span>}
          </div>
        )}
        {hasAlerts && (
          <div className="table-wrapper">
            <table className="simple-table zebra">
              <thead>
                <tr>
                  <th>Type</th>
                  <th>Patient</th>
                  <th>Detail</th>
                </tr>
              </thead>
              <tbody>
                {hasQuotaAlert && (
                  <tr>
                    <td>Chat quota exceeded</td>
                    <td>—</td>
                    <td>Last seen: {formatDate(quotaExceededAt)}</td>
                  </tr>
                )}
                {lowRemaining.map(({ patient, available }) => (
                  <tr key={`low-${patient.id}`}>
                    <td>Low codes</td>
                    <td>{formatName(patient.firstName, patient.lastName)} ({patient.patientId})</td>
                    <td>{available} available</td>
                  </tr>
                ))}
                {inactive.map((p) => (
                  <tr key={`inactive-${p.id}`}>
                    <td>Inactive</td>
                    <td>{formatName(p.firstName, p.lastName)} ({p.patientId})</td>
                    <td>Last login: {formatDate(p.lastLoginAt)}</td>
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
