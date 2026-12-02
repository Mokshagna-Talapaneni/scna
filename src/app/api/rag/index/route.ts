import { withAdmin } from "@/lib/admin-access";
import { NextRequest, NextResponse } from "next/server";
import { getAdminSessionFromCookies, getAdminSessionFromRequestHeaders } from "@/lib/auth";
import { indexDocuments } from "@/lib/rag";

async function ensureAdmin(req: NextRequest) {
  const session =
    getAdminSessionFromCookies(req.cookies) || getAdminSessionFromRequestHeaders(req.headers);
  if (!session) {
    throw new Error("unauthorized");
  }
}

async function handlePOST(req: NextRequest) {
  try {
    await ensureAdmin(req);
    const body = await req.json().catch(() => ({}));
    const documentIds = Array.isArray(body?.documentIds) ? body.documentIds : undefined;
    const includeDisabled = Boolean(body?.includeDisabled);

    const result = await indexDocuments({ documentIds, includeDisabled });
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    const msg = (err as Error).message;
    if (msg === "unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    console.error("POST /api/rag/index error", err);
    const friendly =
      msg === "OPENAI_API_KEY is not configured on the server"
        ? "Server is missing OPENAI_API_KEY."
        : "Unable to index documents.";
    return NextResponse.json({ error: friendly }, { status: 500 });
  }
}

export const POST = withAdmin(["ADMIN"], "EDIT", handlePOST);
