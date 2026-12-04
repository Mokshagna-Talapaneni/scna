import { timingSafeEqual, createHash } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { getAlertBatch, runAlertBatch } from "@/lib/alert-queue";
export const maxDuration = 60;
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const digest = (value: string) => createHash("sha256").update(value).digest();
  if (!secret || !timingSafeEqual(digest(req.headers.get("authorization") || ""), digest(`Bearer ${secret}`))) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const result = await runAlertBatch(await getAlertBatch());
    return NextResponse.json(result, { status: result.failed ? 500 : 200, headers: { "Cache-Control": "no-store" } });
  } catch { console.error("GET /api/cron/alerts error", "Alert processing failed"); return NextResponse.json({ error: "Alert processing failed" }, { status: 500 }); }
}
