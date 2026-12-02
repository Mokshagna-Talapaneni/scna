import { withAdmin } from "@/lib/admin-access";
import { NextRequest, NextResponse } from "next/server";
import { DocumentSourceType } from "@prisma/client";
import { prisma } from "@/lib/db";
import { getAdminSessionFromCookies, getAdminSessionFromRequestHeaders } from "@/lib/auth";
import pdf from "pdf-parse";

const MAX_PDF_BYTES = 10 * 1024 * 1024;
const MAX_CONTENT_CHARS = 500_000;

async function ensureAdmin(req: NextRequest) {
  const session =
    getAdminSessionFromCookies(req.cookies) || getAdminSessionFromRequestHeaders(req.headers);
  if (!session) {
    throw new Error("unauthorized");
  }
}

function normalizeTitle(input?: string | null, fallback?: string) {
  const title = (input ?? "").trim();
  if (title) return title;
  if (fallback) {
    return fallback.replace(/\.pdf$/i, "").trim() || "PDF document";
  }
  return "PDF document";
}

async function handlePOST(req: NextRequest) {
  try {
    await ensureAdmin(req);
    const formData = await req.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "PDF file is required." }, { status: 400 });
    }
    if (file.type && file.type !== "application/pdf") {
      return NextResponse.json({ error: "Only PDF files are supported." }, { status: 400 });
    }
    if (file.size > MAX_PDF_BYTES) {
      return NextResponse.json(
        { error: "PDF is too large. Please upload a file under 10MB." },
        { status: 400 }
      );
    }

    const id = typeof formData.get("id") === "string" ? (formData.get("id") as string) : undefined;
    const title = normalizeTitle(
      typeof formData.get("title") === "string" ? (formData.get("title") as string) : null,
      file.name
    );
    const enabled = String(formData.get("enabled") ?? "true") === "true";

    const buffer = Buffer.from(await file.arrayBuffer());
    const parsed = await pdf(buffer);
    const text = (parsed.text ?? "").trim();
    if (!text) {
      return NextResponse.json({ error: "No readable text found in PDF." }, { status: 400 });
    }

    const contentText = text.length > MAX_CONTENT_CHARS ? text.slice(0, MAX_CONTENT_CHARS) : text;

    const data = {
      title,
      sourceType: DocumentSourceType.PDF,
      contentText,
      sourceUrl: null,
      enabled,
    };

    const doc = id
      ? await prisma.knowledgeDocument.update({ where: { id }, data })
      : await prisma.knowledgeDocument.create({ data });

    return NextResponse.json({ document: doc });
  } catch (err) {
    const msg = (err as Error).message;
    if (msg === "unauthorized") return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    console.error("POST /api/admin/knowledge/upload error", err);
    return NextResponse.json({ error: "Unable to upload PDF source." }, { status: 500 });
  }
}

export const POST = withAdmin(["ADMIN"], "EDIT", handlePOST);
