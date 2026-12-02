import { NextRequest, NextResponse } from "next/server";
import OpenAI from "openai";
import { prisma } from "@/lib/db";
import { buildContextWindow, retrieveRelevantChunks } from "@/lib/rag";
import { getTodayAssignmentForPatient } from "@/lib/patientCode";
import { getPatientSessionFromCookies } from "@/lib/auth";

export const runtime = "nodejs";

type ChatMessage = {
  role: "user" | "assistant";
  content: string;
};

const CHAT_MODEL = process.env.CHAT_MODEL ?? "gpt-4o-mini";
const FALLBACKS = {
  noMaterials: "I’m not sure based on the study materials. Please contact the study team.",
  quotaExceeded: "The chat service is temporarily unavailable. Please contact the study team.",
  missingApiKey: "The chat service is temporarily unavailable. Please contact the study team.",
  serverError: "Something went wrong. Please contact the study team.",
};

const openaiClient = () => {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    throw new Error("OPENAI_API_KEY is not configured on the server");
  }
  return new OpenAI({ apiKey });
};

async function resolvePatientRecordId(req: NextRequest, providedId?: string | null) {
  const session = getPatientSessionFromCookies(req.cookies);
  if (session?.patientRecordId) return session.patientRecordId;
  if (!providedId) return null;
  const match = await prisma.patient.findFirst({
    where: { OR: [{ id: providedId }, { patientId: providedId }] },
    select: { id: true },
  });
  return match?.id ?? null;
}

function buildSystemPrompt() {
  return [
    "You are a safety-first assistant for patients doing at-home neuromodulation training.",
    "Use ONLY the provided study materials to answer.",
    "If the materials do not cover the question, say: \"I’m not sure based on the study materials. Please contact the study team.\"",
    "Never give medical advice, never change device settings, and never suggest new treatments.",
    "If the user mentions emergencies, severe symptoms, or device problems, tell them to stop and contact the study team, or call emergency services (like 911 in the U.S.).",
    "Keep sentences short, clear, and kind for older adults.",
  ].join(" ");
}

async function getStudySettingsId() {
  const existing = await prisma.studySettings.findFirst({
    orderBy: { createdAt: "desc" },
    select: { id: true },
  });
  if (existing) return existing.id;
  const created = await prisma.studySettings.create({ data: {}, select: { id: true } });
  return created.id;
}

async function setQuotaAlert(isExceeded: boolean) {
  const id = await getStudySettingsId();
  await prisma.studySettings.update({
    where: { id },
    data: { chatQuotaExceededAt: isExceeded ? new Date() : null },
  });
}

function isQuotaError(err: unknown) {
  const anyErr = err as {
    status?: number;
    code?: string;
    error?: { code?: string };
    message?: string;
  };
  return (
    anyErr?.status === 429 ||
    anyErr?.code === "insufficient_quota" ||
    anyErr?.error?.code === "insufficient_quota" ||
    (typeof anyErr?.message === "string" && anyErr.message.includes(" 429 "))
  );
}

async function respondWithFallback(args: {
  latestUser: ChatMessage;
  patientRecordId: string | null;
  assignment: { id: string } | null;
  pageContext: string | null;
  started: number;
  message: string;
  modelName: string;
  retrieved?: { chunk: { id: string; documentId: string; chunkIndex: number; document: { title: string } }; score: number }[];
}) {
  const {
    latestUser,
    patientRecordId,
    assignment,
    pageContext,
    started,
    message,
    modelName,
  } = args;
  const retrievedMeta = (args.retrieved ?? []).map((r) => ({
    chunkId: r.chunk.id,
    documentId: r.chunk.documentId,
    chunkIndex: r.chunk.chunkIndex,
    title: r.chunk.document.title,
    score: r.score,
  }));
  await prisma.chatLog.createMany({
    data: [
      {
        role: "user",
        content: latestUser.content,
        patientId: patientRecordId,
        codeAssignmentId: assignment?.id ?? null,
        page: pageContext,
        createdAt: new Date(started),
      },
      {
        role: "assistant",
        content: message,
        patientId: patientRecordId,
        codeAssignmentId: assignment?.id ?? null,
        page: pageContext,
        modelName,
        retrievedChunks: retrievedMeta,
        createdAt: new Date(),
      },
    ],
  });

  return NextResponse.json({
    message: { role: "assistant", content: message },
    retrieved: retrievedMeta,
  });
}

export async function POST(req: NextRequest) {
  const started = Date.now();
  let body: { messages?: ChatMessage[]; pageContext?: string; patientContext?: { patientId?: string } } | null = null;
  try {
    body = await req.json();
    const messages = (body?.messages || []) as ChatMessage[];
    const pageContext = typeof body?.pageContext === "string" ? body.pageContext : null;
    const providedPatientId =
      typeof body?.patientContext?.patientId === "string" ? body.patientContext.patientId : null;

    const latestUser = [...messages].reverse().find((m) => m.role === "user");
    if (!latestUser?.content) {
      return NextResponse.json({ error: "User message is required." }, { status: 400 });
    }

    const patientRecordId = await resolvePatientRecordId(req, providedPatientId);
    const assignment = patientRecordId
      ? await getTodayAssignmentForPatient(patientRecordId)
      : null;

    let retrieved: Awaited<ReturnType<typeof retrieveRelevantChunks>> = [];
    try {
      retrieved = await retrieveRelevantChunks(latestUser.content, { topK: 6 });
    } catch (err) {
      if (isQuotaError(err)) {
        await setQuotaAlert(true);
        return await respondWithFallback({
          latestUser,
          patientRecordId,
          assignment,
          pageContext,
          started,
          message: FALLBACKS.quotaExceeded,
          modelName: "fallback_quota_exceeded",
        });
      }
      if ((err as Error).message === "OPENAI_API_KEY is not configured on the server") {
        return await respondWithFallback({
          latestUser,
          patientRecordId,
          assignment,
          pageContext,
          started,
          message: FALLBACKS.missingApiKey,
          modelName: "fallback_missing_api_key",
        });
      }
      throw err;
    }
    const contextText = buildContextWindow(retrieved);
    if (!retrieved.length) {
      return await respondWithFallback({
        latestUser,
        patientRecordId,
        assignment,
        pageContext,
        started,
        message: FALLBACKS.noMaterials,
        modelName: "fallback_no_materials",
      });
    }

    const systemPrompt = buildSystemPrompt();
    const userPrompt = [
      "Study materials:\n",
      contextText || "No approved study materials are available for this question.",
      "\n\nPatient question:\n",
      latestUser.content,
      "\n\nRespond with a brief, supportive answer using only the study materials above.",
      "If the materials do not cover this, say you are not sure and ask them to contact the study team.",
    ].join("");

    const client = openaiClient();
    const completionStart = Date.now();
    let completion;
    try {
      completion = await client.chat.completions.create({
        model: CHAT_MODEL,
        temperature: 0.2,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
      });
    } catch (err) {
      if (isQuotaError(err)) {
        await setQuotaAlert(true);
        return await respondWithFallback({
          latestUser,
          patientRecordId,
          assignment,
          pageContext,
          started,
          message: FALLBACKS.quotaExceeded,
          modelName: "fallback_quota_exceeded",
          retrieved,
        });
      }
      if ((err as Error).message === "OPENAI_API_KEY is not configured on the server") {
        return await respondWithFallback({
          latestUser,
          patientRecordId,
          assignment,
          pageContext,
          started,
          message: FALLBACKS.missingApiKey,
          modelName: "fallback_missing_api_key",
          retrieved,
        });
      }
      throw err;
    }
    const latency = Date.now() - completionStart;

    const answer =
      completion.choices[0]?.message?.content?.trim() ??
      FALLBACKS.serverError;

    const retrievedMeta = retrieved.map((r) => ({
      chunkId: r.chunk.id,
      documentId: r.chunk.documentId,
      chunkIndex: r.chunk.chunkIndex,
      title: r.chunk.document.title,
      score: r.score,
    }));

    // Store user and assistant turns
    await prisma.chatLog.createMany({
      data: [
        {
          role: "user",
          content: latestUser.content,
          patientId: patientRecordId,
          codeAssignmentId: assignment?.id ?? null,
          page: pageContext,
          createdAt: new Date(started),
        },
        {
          role: "assistant",
          content: answer,
          patientId: patientRecordId,
          codeAssignmentId: assignment?.id ?? null,
          page: pageContext,
          modelName: CHAT_MODEL,
          responseLatencyMs: latency,
          retrievedChunks: retrievedMeta,
          createdAt: new Date(),
        },
      ],
    });

    await setQuotaAlert(false);

    return NextResponse.json({
      message: { role: "assistant", content: answer },
      retrieved: retrievedMeta,
    });
  } catch (err) {
    const msg = (err as Error).message;
    console.error("Error in /api/chat/rag:", err);
    const messages = (body?.messages || []) as ChatMessage[];
    const pageContext = typeof body?.pageContext === "string" ? body.pageContext : null;
    const providedPatientId =
      typeof body?.patientContext?.patientId === "string" ? body.patientContext.patientId : null;
    const latestUser = [...messages].reverse().find((m) => m.role === "user");
    if (!latestUser?.content) {
      return NextResponse.json({ error: "User message is required." }, { status: 400 });
    }
    const patientRecordId = await resolvePatientRecordId(req, providedPatientId);
    const assignment = patientRecordId
      ? await getTodayAssignmentForPatient(patientRecordId)
      : null;
    if (msg === "OPENAI_API_KEY is not configured on the server") {
      return await respondWithFallback({
        latestUser,
        patientRecordId,
        assignment,
        pageContext,
        started,
        message: FALLBACKS.missingApiKey,
        modelName: "fallback_missing_api_key",
      });
    }
    return await respondWithFallback({
      latestUser,
      patientRecordId,
      assignment,
      pageContext,
      started,
      message: FALLBACKS.serverError,
      modelName: "fallback_server_error",
    });
  }
}
