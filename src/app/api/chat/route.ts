import { NextRequest, NextResponse } from "next/server";
import OpenAI from "openai";

export const runtime = "nodejs"; // use Node runtime

const CHAT_MODEL = process.env.CHAT_MODEL ?? "gpt-4o-mini";

const openaiClient = () => {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    throw new Error("OPENAI_API_KEY is not configured on the server");
  }
  return new OpenAI({ apiKey });
};

type ChatMessage = {
  role: "user" | "assistant";
  content: string;
};

export async function POST(req: NextRequest) {
  try {
    const client = openaiClient();
    const body = await req.json();
    const messages = (body?.messages || []) as ChatMessage[];

    // Very defensive: only keep user/assistant roles and truncate to last ~10 turns.
    const trimmedHistory = messages.slice(-10).map((m) => ({
      role: m.role,
      content: m.content ?? "",
    }));

    const systemMessage = {
      role: "system" as const,
      content:
        "You are a chatbot embedded in a neuromodulation treatment instruction website. " +
        "Your only job is to help patients understand and follow the on-screen instructions " +
        "by rephrasing them in simpler words and answering basic questions about using the site. " +
        "You MUST NOT provide medical advice, diagnosis, or change stimulation settings. " +
        "If the user asks about symptoms, side effects, dose changes, whether it is safe to proceed, " +
        "or any other medical concern, you MUST reply that you cannot give medical advice and tell them " +
        "to contact their clinician or, in an emergency, call local emergency services (e.g., 911 in the U.S.). " +
        "Keep answers short, clear, and friendly.",
    };

    const response = await client.chat.completions.create({
      model: CHAT_MODEL,
      messages: [systemMessage, ...trimmedHistory],
      temperature: 0.4,
    });

    // const response = await client.chat.completions.create({
    //   model: "gpt-4o-mini-tts",
    //   messages: [systemMessage, ...trimmedHistory],
    //   temperature: 0.4,
    // });

    const reply =
      response.choices[0]?.message?.content ??
      "I'm sorry, but I couldn't generate a response. Please try again.";

    return NextResponse.json({ reply });
  } catch (err) {
    console.error("Error in /api/chat:", err);
    return NextResponse.json(
      { error: "Something went wrong while contacting the chat service." },
      { status: 500 }
    );
  }
}
