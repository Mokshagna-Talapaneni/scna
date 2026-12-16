import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requirePatientIdentity, patientError, PatientAccessError } from "@/lib/patient-access";
import { getPatientSessionFromCookies } from "@/lib/auth";
import { deliverContact } from "@/lib/contact-delivery";
import { readJsonLimited } from "@/lib/request-body";
export const runtime = "nodejs";
export async function POST(req: NextRequest) {
  try {
    const session = await requirePatientIdentity(getPatientSessionFromCookies(req.cookies));
    const body = await readJsonLimited(req, 8192) as { message?: string };
    if (typeof body?.message !== "string" || !body.message.trim() || body.message.length > 4000) throw new PatientAccessError(400, "Enter a message of 1–4000 characters.");
    const settings = await prisma.contactSettings.findFirst({ orderBy: { createdAt: "desc" } });
    const record = await prisma.contactMessage.create({ data: { patientId: session.patientRecordId, message: body.message.trim(),
      studyEmail: settings?.studyEmail, studyPhone: settings?.studyPhone, emailError: "Pending", smsError: "Pending" } });
    const { emailSent, smsSent } = await deliverContact(settings?.studyEmail ?? "", settings?.studyPhone ?? "", session.patientId, body.message.trim());
    await prisma.contactMessage.update({ where: { id: record.id }, data: { deliveredEmail: emailSent, deliveredSms: smsSent,
      emailError: emailSent ? null : "Email was not accepted by the provider.", smsError: smsSent ? null : "SMS was not accepted by the provider." } });
    return NextResponse.json({ ok: emailSent || smsSent, phone: settings?.studyPhone ?? null, email: emailSent ? "sent" : "failed", sms: smsSent ? "sent" : "failed",
      ...(!emailSent && !smsSent ? { error: "Neither email nor SMS was sent. Please try again." } : {}) }, { status: emailSent || smsSent ? 200 : 502 });
  } catch (error) { return patientError(error); }
}
