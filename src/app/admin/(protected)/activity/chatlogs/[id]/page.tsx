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

export default async function SessionChatLogsPage(ctx: ParamsMaybePromise) {
  const timezone = await getStudyTimezone();
  const params = await Promise.resolve(ctx.params);
  const id = (params as { id?: string })?.id;
  await requireAdminPage(`/admin/activity/chatlogs/${id}`);
  if (!id) {
    notFound();
  }

  const assignment = await prisma.codeAssignment.findUnique({
    where: { id },
    include: {
      patient: { select: { patientId: true, firstName: true, lastName: true } },
      code: { select: { code: true } },
      chatLogs: {
        orderBy: { createdAt: "asc" },
        select: { id: true, role: true, page: true, content: true, createdAt: true },
      },
    },
  });

  if (!assignment) {
    notFound();
  }

  return (
    <div className="admin-stack">
      <div className="admin-panel">
        <div className="admin-header-row">
          <div>
            <h1 className="page-title">Session Chat Logs</h1>
            <p className="page-subtitle">
              {formatName(assignment.patient?.firstName, assignment.patient?.lastName)}
              {assignment.patient?.patientId ? ` · ${assignment.patient?.patientId}` : ""}
              {assignment.code?.code ? ` · Code ${assignment.code.code}` : ""}
              {assignment.assignedFor ? ` · ${assignment.assignedFor.toISOString().slice(0, 10)}` : ""}
            </p>
          </div>
          <Link className="pill-button pill-button-secondary" href="/admin/activity">
            Back to sessions
          </Link>
        </div>

        {assignment.chatLogs.length === 0 ? (
          <p className="page-subtitle">No chat logs for this session.</p>
        ) : (
          <div className="table-wrapper">
            <table className="simple-table">
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Role</th>
                  <th>Page</th>
                  <th>Content</th>
                </tr>
              </thead>
              <tbody>
                {assignment.chatLogs.map((log) => (
                  <tr key={log.id}>
                    <td>{formatStudyTime(log.createdAt, timezone)}</td>
                    <td>{log.role}</td>
                    <td>{log.page || "—"}</td>
                    <td style={{ whiteSpace: "pre-wrap", maxWidth: "520px" }}>{log.content}</td>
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
