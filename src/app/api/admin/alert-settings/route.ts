import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { withAdmin } from "@/lib/admin-access";
import { DEFAULT_ALERT_SETTINGS, validateAlertSettings } from "@/lib/alert-rules";
import { readJsonLimited } from "@/lib/request-body";
async function handleGET() {
  const settings = await prisma.alertSettings.findUnique({ where: { id: "default-alert-settings" } }) ?? DEFAULT_ALERT_SETTINGS;
  return NextResponse.json({ settings });
}
async function handlePUT(req: NextRequest) {
  let settings;
  try { settings = validateAlertSettings(await readJsonLimited(req, 4096)); }
  catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Invalid settings." }, { status: 400 }); }
  await prisma.alertSettings.upsert({ where: { id: "default-alert-settings" }, create: { id: "default-alert-settings", ...settings }, update: settings });
  return NextResponse.json({ ok: true });
}
export const GET = withAdmin(["ADMIN"], "VIEW", handleGET);
export const PUT = withAdmin(["ADMIN"], "EDIT_ALERT_SETTINGS", handlePUT);
