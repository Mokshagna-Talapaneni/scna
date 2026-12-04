import { after, NextResponse } from "next/server";
import { withAdmin } from "@/lib/admin-access";
import { getAlertBatch, runAlertBatch } from "@/lib/alert-queue";
export const maxDuration = 60;
async function handlePOST() {
  const batch = await getAlertBatch();
  after(async () => { await runAlertBatch(batch); });
  return NextResponse.json({ ok: true, queued: batch.pending.length + batch.retry.length });
}
export const POST = withAdmin(["ADMIN"], "RETRY_ALERT_DELIVERY", handlePOST);
