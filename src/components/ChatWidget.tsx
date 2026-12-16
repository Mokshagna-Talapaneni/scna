"use client";

import { useState } from "react";
import { usePathname } from "next/navigation";

type ChatMessage = {
  id: number;
  role: "user" | "assistant";
  content: string;
};

export default function ChatWidget() {
  const pathname = usePathname();
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (pathname === "/login" || pathname === "/patient" || pathname === "/exit" || pathname?.startsWith("/admin")) return null;

  const toggleOpen = () => {
    setIsOpen((prev) => !prev);
    setError(null);
  };

  const handleSend = async () => {
    const trimmed = input.trim();
    if (!trimmed || isSending) return;

    const newMessage: ChatMessage = {
      id: Date.now(),
      role: "user",
      content: trimmed,
    };

    const history = [...messages, newMessage];
    setMessages(history);
    setInput("");
    setIsSending(true);
    setError(null);

    try {
      const res = await fetch("/api/chat/rag", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          messages: history.map((m) => ({
            role: m.role,
            content: m.content,
          })),
          pageContext: typeof window !== "undefined" ? window.location.pathname : undefined,
        }),
      });

      if (res.status === 401) { setError("Please sign in to use the assistant."); return; }
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        throw new Error(data?.error || "Request failed");
      }

      const data = await res.json();
      const replyText: string = data.message?.content ?? data.reply ?? "";

      const replyMessage: ChatMessage = {
        id: Date.now() + 1,
        role: "assistant",
        content: replyText,
      };

      setMessages((prev) => [...prev, replyMessage]);
    } catch (e) {
      console.error(e);
      setError(
        "I’m having trouble connecting right now. Please try again in a moment."
      );
    } finally {
      setIsSending(false);
    }
  };

  const handleKeyDown: React.KeyboardEventHandler<HTMLTextAreaElement> = (
    e
  ) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <div className="chat-widget-container">
      {isOpen && (
        <div className="chat-widget-panel">
          <div className="chat-widget-header">
            <div className="chat-widget-title">
              <span>Ask Dr. Chatty!</span>
              <span className="chat-widget-mode">
                <span className="chat-widget-dot" aria-hidden /> Study Materials Mode
              </span>
            </div>
            <button
              type="button"
              className="chat-widget-close"
              onClick={toggleOpen}
              aria-label="Close chat"
            >
              ✕
            </button>
          </div>

          <div className="chat-widget-body">
            {messages.length === 0 && (
              <div className="chat-widget-empty">
                I answer using approved study materials to keep you safe. You can ask me to repeat
                or explain steps in simpler words. I cannot give medical advice.
              </div>
            )}

            {messages.map((m) => (
              <div
                key={m.id}
                className={
                  "chat-message " +
                  (m.role === "user"
                    ? "chat-message-user"
                    : "chat-message-assistant")
                }
              >
                <div className="chat-message-bubble">{m.content}</div>
              </div>
            ))}

            {isSending && (
              <div className="chat-message chat-message-assistant">
                <div className="chat-message-bubble chat-typing" aria-live="polite">
                  <span className="chat-typing-dot" />
                  <span className="chat-typing-dot" />
                  <span className="chat-typing-dot" />
                </div>
              </div>
            )}

            {error && <div className="chat-error">{error}</div>}
          </div>

          <div className="chat-widget-input">
            <textarea
              rows={2}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Type your question here..."
            />
            <button
              type="button"
              className="btn btn-primary chat-send-button"
              onClick={handleSend}
              disabled={isSending || !input.trim()}
            >
              {isSending ? "Sending..." : "Send"}
            </button>
          </div>
        </div>
      )}

      <button
        type="button"
        className="chat-widget-toggle"
        onClick={toggleOpen}
      >
        {isOpen ? "Close" : "Ask Dr. Chatty!"}
      </button>
    </div>
  );
}
