import { createHash, timingSafeEqual } from "node:crypto";
import { list } from "@vercel/blob";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export const maxDuration = 15;
const headers = { "Cache-Control": "private, no-store" };
const probeTimeout = 5_000;

async function check(probe: () => Promise<unknown>) {
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      probe(),
      new Promise<never>((_, reject) => {
        timeout = setTimeout(() => reject(new Error("Probe timed out")), probeTimeout);
      }),
    ]);
    return "ok";
  } catch {
    return "unavailable";
  } finally {
    clearTimeout(timeout);
  }
}

async function checkEmail() {
  const { RESEND_API_KEY, RESEND_FROM_EMAIL } = process.env;
  if (!RESEND_API_KEY || !RESEND_FROM_EMAIL) throw new Error("Email not configured");
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${RESEND_API_KEY}`,
      "Content-Type": "application/json",
      "Idempotency-Key": `scna-health/${Math.floor(Date.now() / 600_000)}`,
    },
    body: JSON.stringify({
      from: RESEND_FROM_EMAIL,
      to: ["delivered@resend.dev"],
      subject: "SCNA synthetic health check",
      text: "Synthetic probe. No participant data.",
    }),
    signal: AbortSignal.timeout(probeTimeout),
  });
  if (!response.ok) throw new Error("Email probe was not accepted");
  const result = await response.json() as { id?: string };
  if (!result.id) throw new Error("Email probe was not confirmed");
}

// POST because the email probe creates a simulated send in Resend.
export async function POST(request: Request) {
  const secret = process.env.CRON_SECRET;
  const digest = (value: string) => createHash("sha256").update(value).digest();
  if (!secret || !timingSafeEqual(digest(request.headers.get("authorization") ?? ""), digest(`Bearer ${secret}`))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers });
  }

  const [database, blob, email] = await Promise.all([
    check(() => prisma.$queryRaw`SELECT 1`),
    check(() => list({ prefix: "_health/", limit: 1, abortSignal: AbortSignal.timeout(probeTimeout) })),
    check(checkEmail),
  ]);
  const checks = { database, blob, email };
  const ok = Object.values(checks).every((status) => status === "ok");
  return NextResponse.json({ ok, checks }, { status: ok ? 200 : 503, headers });
}
