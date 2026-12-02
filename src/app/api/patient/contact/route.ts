import { NextRequest, NextResponse } from "next/server";
import { Resend } from "resend";
import twilio from "twilio";
import { prisma } from "@/lib/db";
import { getPatientSessionFromCookies } from "@/lib/auth";

type ContactBody = {
  message?: string;
};

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  const session = getPatientSessionFromCookies(req.cookies);
  if (!session) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

  const body = (await req.json().catch(() => ({}))) as ContactBody;
  const message = body.message?.trim();
  if (!message) {
    return NextResponse.json({ error: "Message is required." }, { status: 400 });
  }

  const patient = await prisma.patient.findUnique({
    where: { id: session.patientRecordId },
    select: { id: true, patientId: true, firstName: true, lastName: true },
  });
  if (!patient) return NextResponse.json({ error: "Patient not found" }, { status: 401 });

  const settings = await prisma.contactSettings.findFirst({
    orderBy: { createdAt: "desc" },
  });
  if (!settings) {
    return NextResponse.json({ error: "Study contact settings are not configured." }, { status: 500 });
  }

  const resendApiKey = process.env.RESEND_API_KEY;
  const resendFrom = process.env.RESEND_FROM_EMAIL;
  const twilioSid = process.env.TWILIO_ACCOUNT_SID;
  const twilioToken = process.env.TWILIO_AUTH_TOKEN;
  const twilioFrom = process.env.TWILIO_FROM_NUMBER;

  if (!resendApiKey || !resendFrom) {
    return NextResponse.json({ error: "Email provider is not configured." }, { status: 500 });
  }
  if (!twilioSid || !twilioToken || !twilioFrom) {
    return NextResponse.json({ error: "SMS provider is not configured." }, { status: 500 });
  }

  const displayName = [patient.firstName, patient.lastName].filter(Boolean).join(" ");
  const patientLabel = displayName ? `${displayName} (${patient.patientId})` : patient.patientId;
  const subject = `Urgent message from patient ${patient.patientId}`;
  const emailText = `Patient: ${patientLabel}\n\nMessage:\n${message}`;
  const smsText = `Urgent from ${patient.patientId}: ${message}`;

  let deliveredEmail = false;
  let deliveredSms = false;
  const errors: string[] = [];

  try {
    const resend = new Resend(resendApiKey);
    await resend.emails.send({
      from: resendFrom,
      to: settings.studyEmail,
      subject,
      text: emailText,
    });
    deliveredEmail = true;
  } catch (err) {
    errors.push("email");
    console.error("POST /api/patient/contact email error", err);
  }

  try {
    const client = twilio(twilioSid, twilioToken);
    await client.messages.create({
      from: twilioFrom,
      to: settings.studyPhone,
      body: smsText,
    });
    deliveredSms = true;
  } catch (err) {
    errors.push("sms");
    console.error("POST /api/patient/contact sms error", err);
  }

  await prisma.contactMessage.create({
    data: {
      patientId: patient.id,
      message,
      deliveredEmail,
      deliveredSms,
      studyEmail: settings.studyEmail,
      studyPhone: settings.studyPhone,
    },
  });

  if (errors.length) {
    return NextResponse.json({ error: "Failed to send contact message." }, { status: 502 });
  }

  return NextResponse.json({ ok: true });
}
