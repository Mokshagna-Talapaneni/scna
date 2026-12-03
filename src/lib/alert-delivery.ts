import { randomUUID } from "crypto";
import { prisma } from "./db";
import { lockPatient } from "./patientCode";
import { alertEmailText, type AlertPayload } from "./alert-rules";
export async function processSurveyAlerts(surveyId: string) {
  const survey = await prisma.surveyResponse.findUnique({ where: { id: surveyId } });
  if (!survey?.alertDispatchPending || !survey.alertPayload || !survey.codeAssignmentId) return;
  const payload = survey.alertPayload as unknown as AlertPayload;
  await prisma.$transaction(async (tx) => {
    await lockPatient(tx, survey.patientId);
    await tx.adverseEventAlert.createMany({ data: payload.items.map(({ item, score }) => ({
      patientId: survey.patientId, codeAssignmentId: survey.codeAssignmentId!, surveyResponseId: survey.id,
      patientIdentifier: payload.patientIdentifier, item, score, threshold: payload.threshold, recipients: payload.recipients,
      timezone: payload.timezone, occurredAt: survey.createdAt,
    })), skipDuplicates: true });
    await tx.surveyResponse.update({ where: { id: survey.id }, data: { alertDispatchPending: false } });
  });
  const alerts = await prisma.adverseEventAlert.findMany({ where: { surveyResponseId: survey.id }, select: { id: true } });
  await Promise.allSettled(alerts.map((alert) => deliverAlert(alert.id)));
}
export async function deliverAlert(id: string) {
  const attemptId = randomUUID();
  const now = new Date();
  const claimed = await prisma.adverseEventAlert.updateMany({ where: { id, OR: [
    { deliveryStatus: { in: ["PENDING", "FAILED"] } }, { deliveryStatus: "SENDING", deliveryClaimedAt: { lt: new Date(now.getTime() - 10 * 60 * 1000) } },
  ] }, data: { deliveryStatus: "SENDING", deliveryClaimedAt: now, deliveryAttemptId: attemptId, deliveryAttempts: { increment: 1 }, deliveryError: null } });
  if (claimed.count !== 1) return;
  const alert = await prisma.adverseEventAlert.findUnique({ where: { id } });
  if (!alert) return;
  let providerMessageId: string;
  try {
    if (!process.env.RESEND_API_KEY || !process.env.RESEND_FROM_EMAIL) throw new Error("Email configuration unavailable");
    // The installed SDK predates HTTP idempotency options. Use Resend's documented
    // API header, not an email-message header. Never log request headers/body.
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST", headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json", "Idempotency-Key": `adverse-alert/${alert.id}` },
      body: JSON.stringify({ from: process.env.RESEND_FROM_EMAIL, to: alert.recipients,
        subject: "Study adverse-effect alert", text: alertEmailText(alert) }), signal: AbortSignal.timeout(10_000),
    });
    const body = await response.json() as { id?: string };
    if (!response.ok || !body.id) throw new Error("Email not accepted");
    providerMessageId = body.id;
  } catch {
    await prisma.adverseEventAlert.updateMany({ where: { id, deliveryAttemptId: attemptId }, data: { deliveryStatus: "FAILED", deliveryError: "Email was not accepted or confirmation was unavailable. Retry from the admin inbox." } });
    return;
  }
  await prisma.$transaction(async (tx) => {
    const updated = await tx.adverseEventAlert.updateMany({ where: { id, deliveryAttemptId: attemptId, deliveryStatus: "SENDING" }, data: { deliveryStatus: "SENT", sentAt: new Date(), providerMessageId, deliveryError: null } });
    if (updated.count === 1) await tx.patientActivity.create({ data: { patientId: alert.patientId, type: "ALERT_SENT", note: `Alert ${id} accepted by email provider` } });
  });
}
