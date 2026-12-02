import { withAdmin } from "@/lib/admin-access";
import { NextRequest, NextResponse } from "next/server";
import { DocumentSourceType } from "@prisma/client";
import { prisma } from "@/lib/db";
import { getAdminSessionFromCookies, getAdminSessionFromRequestHeaders } from "@/lib/auth";

async function ensureAdmin(req: NextRequest) {
  const session =
    getAdminSessionFromCookies(req.cookies) || getAdminSessionFromRequestHeaders(req.headers);
  if (!session) {
    throw new Error("unauthorized");
  }
}

function normalizeSourceType(value?: string | null) {
  if (!value) return DocumentSourceType.TEXT;
  const upper = value.toUpperCase();
  if (upper === "URL") return DocumentSourceType.URL;
  if (upper === "PDF") return DocumentSourceType.PDF;
  return DocumentSourceType.TEXT;
}

async function handleGET(req: NextRequest) {
  try {
    await ensureAdmin(req);
    const { searchParams } = new URL(req.url);
    const enabledParam = searchParams.get("enabled");
    const where =
      enabledParam === null
        ? {}
        : {
            enabled: enabledParam === "true",
          };

    const documents = await prisma.knowledgeDocument.findMany({
      where,
      orderBy: { createdAt: "desc" },
    });
    return NextResponse.json({ documents });
  } catch (err) {
    const msg = (err as Error).message;
    if (msg === "unauthorized") return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    console.error("GET /api/admin/knowledge error", err);
    return NextResponse.json({ error: "Unable to load knowledge sources." }, { status: 500 });
  }
}

async function handlePOST(req: NextRequest) {
  try {
    await ensureAdmin(req);
    const body = await req.json().catch(() => ({}));
    const id = typeof body?.id === "string" ? body.id : undefined;
    const title = (body?.title ?? "").trim();
    const enabled = body?.enabled ?? true;

    const existing = id
      ? await prisma.knowledgeDocument.findUnique({ where: { id } })
      : null;

    if (id && !existing) {
      return NextResponse.json({ error: "Document not found." }, { status: 404 });
    }

    const sourceType = normalizeSourceType(body?.sourceType ?? existing?.sourceType);
    const incomingContent =
      sourceType === DocumentSourceType.TEXT || sourceType === DocumentSourceType.PDF
        ? (body?.contentText ?? undefined)
        : undefined;
    const incomingUrl = sourceType === DocumentSourceType.URL ? (body?.sourceUrl ?? undefined) : undefined;

    const contentText =
      incomingContent !== undefined
        ? (incomingContent ?? "").trim()
        : existing?.contentText ?? "";
    const sourceUrl =
      incomingUrl !== undefined ? (incomingUrl ?? "").trim() : existing?.sourceUrl ?? "";

    if (!title) {
      return NextResponse.json({ error: "Title is required." }, { status: 400 });
    }

    if (sourceType === DocumentSourceType.TEXT && !contentText) {
      return NextResponse.json({ error: "Content text is required for TEXT sources." }, { status: 400 });
    }

    if (sourceType === DocumentSourceType.URL && !sourceUrl) {
      return NextResponse.json({ error: "URL is required for URL sources." }, { status: 400 });
    }

    const data = {
      title,
      sourceType,
      contentText: contentText || null,
      sourceUrl: sourceUrl || null,
      enabled: Boolean(enabled),
    };

    const doc = id
      ? await prisma.knowledgeDocument.update({
          where: { id },
          data,
        })
      : await prisma.knowledgeDocument.create({ data });

    return NextResponse.json({ document: doc });
  } catch (err) {
    const msg = (err as Error).message;
    if (msg === "unauthorized") return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    console.error("POST /api/admin/knowledge error", err);
    return NextResponse.json({ error: "Unable to save knowledge source." }, { status: 500 });
  }
}

export const GET = withAdmin(["ADMIN"], "VIEW", handleGET);

export const POST = withAdmin(["ADMIN"], "EDIT", handlePOST);
