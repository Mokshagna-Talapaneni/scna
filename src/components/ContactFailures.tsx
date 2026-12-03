import { requireAdminPage } from "@/lib/admin-access";
import { prisma } from "@/lib/db";
import { getStudyTimezone } from "@/lib/patientCode";
import { formatStudyTime } from "@/lib/study-time";
export async function ContactFailures() {
  await requireAdminPage("/admin/contact-delivery-failures");
  const messages = await prisma.contactMessage.findMany({ where: { OR: [{ deliveredEmail: false }, { deliveredSms: false }] },
    orderBy: { createdAt: "desc" }, take: 25, include: { patient: { select: { patientId: true } } } });
  const timezone = await getStudyTimezone();
  return <section className="admin-panel"><h2>Contact delivery issues</h2>
    {!messages.length ? <p>✓ No delivery issues.</p> : <div className="table-wrapper"><table className="simple-table"><thead><tr>
      <th>Time</th><th>Patient ID</th><th>Email</th><th>SMS</th><th>Message</th>
    </tr></thead><tbody>{messages.map((message) => <tr key={message.id}>
      <td>{formatStudyTime(message.createdAt, timezone)}</td><td>{message.patient?.patientId ?? "—"}</td>
      <td>{message.deliveredEmail ? "✓ Sent" : `⚠ ${message.emailError ?? "Not sent"}`}</td>
      <td>{message.deliveredSms ? "✓ Sent" : `⚠ ${message.smsError ?? "Not sent"}`}</td><td>{message.message}</td>
    </tr>)}</tbody></table></div>}
  </section>;
}
