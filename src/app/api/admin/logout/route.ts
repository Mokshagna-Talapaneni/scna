import { withAdmin, ALL_ADMIN_ROLES } from "@/lib/admin-access";
import { NextResponse } from "next/server";
import { clearAdminSession } from "@/lib/auth";

async function handlePOST() {
  const res = NextResponse.json({ ok: true });
  clearAdminSession(res);
  return res;
}

export const POST = withAdmin(ALL_ADMIN_ROLES, "EDIT", handlePOST);
