import { withAdmin, ALL_ADMIN_ROLES } from "@/lib/admin-access";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getAdminSessionFromCookies, getAdminSessionFromRequestHeaders } from "@/lib/auth";

type ContactSettingsBody = {
  studyEmail?: string;
  studyPhone?: string;
};

async function ensureAdmin(req: NextRequest) {
  const session = getAdminSessionFromCookies(req.cookies) || getAdminSessionFromRequestHeaders(req.headers);
  if (!session) throw new Error("unauthorized");
}

function normalizePhone(value: string) {
  return value.replace(/\s+/g, "");
}

async function handleGET(req: NextRequest) {
  try {
    await ensureAdmin(req);
    const settings = await prisma.contactSettings.findFirst({
      orderBy: { createdAt: "desc" },
    });
    return NextResponse.json({ settings });
  } catch (err) {
    const msg = (err as Error).message;
    if (msg === "unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    console.error("GET /api/admin/contact-settings error", err);
    return NextResponse.json({ error: "Unable to fetch contact settings." }, { status: 500 });
  }
}

async function handlePUT(req: NextRequest) {
  try {
    await ensureAdmin(req);
    const body = (await req.json().catch(() => ({}))) as ContactSettingsBody;
    const studyEmail = body.studyEmail?.trim();
    const studyPhoneRaw = body.studyPhone?.trim();

    if (!studyEmail || !studyPhoneRaw) {
      return NextResponse.json({ error: "Study email and phone are required." }, { status: 400 });
    }

    const studyPhone = normalizePhone(studyPhoneRaw);

    const settings = await prisma.contactSettings.upsert({
      where: { id: "default-contact" },
      create: {
        id: "default-contact",
        studyEmail,
        studyPhone,
      },
      update: {
        studyEmail,
        studyPhone,
      },
    });

    return NextResponse.json({ settings });
  } catch (err) {
    const msg = (err as Error).message;
    if (msg === "unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    console.error("PUT /api/admin/contact-settings error", err);
    return NextResponse.json({ error: "Unable to save contact settings." }, { status: 500 });
  }
}

export const GET = withAdmin(ALL_ADMIN_ROLES, "VIEW", handleGET);

export const PUT = withAdmin(["ADMIN"], "EDIT", handlePUT);
