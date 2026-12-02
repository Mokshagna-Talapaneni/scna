import Link from "next/link";
import { requireAdminPage } from "@/lib/admin-access";
import { prisma } from "@/lib/db";
import { getStudyTimezone } from "@/lib/patientCode";
export default async function AuditPage({ searchParams }: { searchParams: Promise<{ cursor?: string }> }) {
  await requireAdminPage("/admin/audit", ["ADMIN"]);
  const { cursor } = await searchParams;
  const timezone = await getStudyTimezone();
  const logs = await prisma.auditLog.findMany({ orderBy: [{ timestamp: "desc" }, { id: "desc" }], take: 100,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
  });
  return <div className="admin-panel"><h1 className="page-title">Audit log</h1>
    <p>Times shown in {timezone}. Actor identifiers remain available after account deletion.</p>
    <div className="table-wrapper"><table className="simple-table"><thead><tr>
      <th>Time</th><th>Actor</th><th>Role</th><th>Action</th><th>Target</th>
    </tr></thead><tbody>{logs.map((log) => <tr key={log.id}>
      <td>{new Intl.DateTimeFormat("en-US", { timeZone: timezone, dateStyle: "medium", timeStyle: "long" }).format(log.timestamp)}</td>
      <td>{log.actor}</td><td>{log.role}</td><td>{log.action}</td><td>{log.target}</td>
    </tr>)}</tbody></table></div>
    {logs.length === 100 && <Link href={`/admin/audit?cursor=${logs[99].id}`}>Older entries →</Link>}
  </div>;
}
