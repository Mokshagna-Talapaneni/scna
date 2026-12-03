import { after, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { withAdmin } from "@/lib/admin-access";
import { processSurveyAlerts, deliverAlert } from "@/lib/alert-delivery";
export const maxDuration = 60;
async function handlePOST() {
  const pending = await prisma.surveyResponse.findMany({ where: { alertDispatchPending: true }, select: { id: true }, take: 10 });
  const retry = await prisma.adverseEventAlert.findMany({ where: { OR: [{ deliveryStatus: { in: ["PENDING", "FAILED"] } }, { deliveryStatus: "SENDING", deliveryClaimedAt: { lt: new Date(Date.now() - 10 * 60 * 1000) } }] }, select: { id: true }, take: 10 });
  after(async () => { await Promise.allSettled([...pending.map((s) => processSurveyAlerts(s.id)), ...retry.map((a) => deliverAlert(a.id))]); });
  return NextResponse.json({ ok: true, queued: pending.length + retry.length });
}
export const POST = withAdmin(["ADMIN"], "RETRY_ALERT_DELIVERY", handlePOST);
