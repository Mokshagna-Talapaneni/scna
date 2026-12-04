import { prisma } from "./db";
import { processSurveyAlerts, deliverAlert } from "./alert-delivery";
export async function getAlertBatch() {
  const pending = await prisma.surveyResponse.findMany({ where: { alertDispatchPending: true }, select: { id: true }, orderBy: { createdAt: "asc" }, take: 10 });
  const retry = await prisma.adverseEventAlert.findMany({ where: { OR: [{ deliveryStatus: { in: ["PENDING", "FAILED"] } }, { deliveryStatus: "SENDING", deliveryClaimedAt: { lt: new Date(Date.now() - 10 * 60 * 1000) } }] }, select: { id: true }, orderBy: { deliveryClaimedAt: { sort: "asc", nulls: "first" } }, take: 10 });
  return { pending, retry };
}
export async function runAlertBatch(batch: Awaited<ReturnType<typeof getAlertBatch>>) {
  const results = await Promise.allSettled([...batch.pending.map((s) => processSurveyAlerts(s.id)), ...batch.retry.map((a) => deliverAlert(a.id))]);
  return { processed: results.length, failed: results.filter((result) => result.status === "rejected").length };
}
