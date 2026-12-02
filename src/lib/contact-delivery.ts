import { Resend } from "resend";
import twilio from "twilio";
export async function deliverContact(email: string, phone: string, patientId: string, message: string) {
  const emailTask = async () => {
    if (!process.env.RESEND_API_KEY || !process.env.RESEND_FROM_EMAIL || !email) return false;
    try {
      const result = await new Resend(process.env.RESEND_API_KEY).emails.send({ from: process.env.RESEND_FROM_EMAIL,
        to: email, subject: `Study contact: ${patientId}`, text: `Patient ID: ${patientId}\n\n${message}` });
      return !result.error && !!result.data?.id;
    } catch { return false; }
  };
  const smsTask = async () => {
    if (!process.env.TWILIO_ACCOUNT_SID || !process.env.TWILIO_AUTH_TOKEN || !process.env.TWILIO_FROM_NUMBER || !phone) return false;
    try {
      const result = await twilio(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN).messages.create({
        from: process.env.TWILIO_FROM_NUMBER, to: phone, body: `Study contact from ${patientId}: ${message}`,
      });
      return !!result.sid && !["failed", "undelivered"].includes(result.status);
    } catch { return false; }
  };
  const [emailSent, smsSent] = await Promise.all([emailTask(), smsTask()]);
  return { emailSent, smsSent };
}
