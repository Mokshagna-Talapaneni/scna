import OpenAI from "openai";
import { prisma } from "@/lib/db";
import { KnowledgeChunk, KnowledgeDocument } from "@prisma/client";

const DEFAULT_EMBEDDING_MODEL = process.env.EMBEDDING_MODEL ?? "text-embedding-3-small";
const CHUNK_SIZE_WORDS = 850;
const CHUNK_OVERLAP_WORDS = 120;

const openaiClient = () => {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    throw new Error("OPENAI_API_KEY is not configured on the server");
  }
  return new OpenAI({ apiKey });
};

function cleanText(input: string) {
  return input.replace(/\s+/g, " ").trim();
}

export function chunkText(
  text: string,
  chunkSize: number = CHUNK_SIZE_WORDS,
  overlap: number = CHUNK_OVERLAP_WORDS
) {
  const words = cleanText(text).split(" ");
  const chunks: { content: string; chunkIndex: number }[] = [];
  if (!words.length) return chunks;

  let start = 0;
  let index = 0;
  while (start < words.length) {
    const slice = words.slice(start, start + chunkSize);
    const content = slice.join(" ").trim();
    if (content) {
      chunks.push({ content, chunkIndex: index });
    }
    start += chunkSize - overlap;
    index += 1;
  }
  return chunks;
}

export async function embedText(text: string) {
  const client = openaiClient();
  const cleaned = text.trim();
  if (!cleaned) return [];
  const resp = await client.embeddings.create({
    model: DEFAULT_EMBEDDING_MODEL,
    input: cleaned,
  });
  return resp.data?.[0]?.embedding ?? [];
}

type IndexOptions = {
  documentIds?: string[];
  includeDisabled?: boolean;
};

export async function indexDocuments(options: IndexOptions = {}) {
  const { documentIds, includeDisabled } = options;
  const docs = await prisma.knowledgeDocument.findMany({
    where: {
      ...(documentIds?.length ? { id: { in: documentIds } } : {}),
      ...(includeDisabled ? {} : { enabled: true }),
    },
  });

  const results: { documentId: string; chunkCount: number }[] = [];

  for (const doc of docs) {
    const content = doc.contentText?.trim() ?? "";
    if (!content) {
      await prisma.knowledgeChunk.deleteMany({ where: { documentId: doc.id } });
      results.push({ documentId: doc.id, chunkCount: 0 });
      continue;
    }

    const chunks = chunkText(content);
    const embedded: { chunkIndex: number; content: string; embedding: number[] }[] = [];

    for (const c of chunks) {
      const embedding = await embedText(c.content);
      if (!embedding.length) {
        throw new Error(`Embedding failed for document ${doc.id} chunk ${c.chunkIndex}`);
      }
      embedded.push({ ...c, embedding });
    }

    await prisma.$transaction([
      prisma.knowledgeChunk.deleteMany({ where: { documentId: doc.id } }),
      prisma.knowledgeChunk.createMany({
        data: embedded.map((c) => ({
          documentId: doc.id,
          chunkIndex: c.chunkIndex,
          content: c.content,
          embedding: c.embedding,
        })),
      }),
    ]);

    results.push({ documentId: doc.id, chunkCount: embedded.length });
  }

  return { indexed: results.length, details: results };
}

type Retrieved = {
  chunk: KnowledgeChunk & { document: KnowledgeDocument };
  score: number;
};

function cosineSimilarity(a: number[], b: number[]) {
  if (!a.length || !b.length || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i += 1) {
    const x = a[i];
    const y = b[i];
    dot += x * y;
    normA += x * x;
    normB += y * y;
  }
  if (!normA || !normB) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

export async function retrieveRelevantChunks(
  query: string,
  opts: { topK?: number; documentIds?: string[] } = {}
): Promise<Retrieved[]> {
  const embedding = await embedText(query);
  if (!embedding.length) return [];
  const topK = opts.topK ?? 6;

  const chunks = await prisma.knowledgeChunk.findMany({
    where: {
      ...(opts.documentIds?.length
        ? { documentId: { in: opts.documentIds } }
        : { document: { enabled: true } }),
    },
    include: { document: true },
  });

  const scored = chunks
    .map((chunk) => ({
      chunk,
      score: cosineSimilarity(embedding, chunk.embedding),
    }))
    .filter((c) => c.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, topK);

  return scored;
}

export function buildContextWindow(chunks: Retrieved[]) {
  return chunks
    .map(
      ({ chunk, score }) =>
        `Title: ${chunk.document.title}\nChunk #${chunk.chunkIndex} (score ${score.toFixed(
          3
        )}):\n${chunk.content}`
    )
    .join("\n\n");
}
