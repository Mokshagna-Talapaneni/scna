"use client";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
type Contact = { studyEmail: string; studyPhone: string } | null;
const Context = createContext<Contact>(null);
export function StudyContactProvider({ children }: { children: ReactNode }) {
  const [contact, setContact] = useState<Contact>(null);
  useEffect(() => { let active = true;
    const refresh = () => { void fetch("/api/study/contact", { cache: "no-store" }).then((r) => r.ok ? r.json() : null).then((data) => { if (active) setContact(data?.contact ?? null); }).catch(() => {}); };
    refresh(); window.addEventListener("online", refresh);
    return () => { active = false; window.removeEventListener("online", refresh); };
  }, []);
  return <Context.Provider value={contact}>{children}</Context.Provider>;
}
export function StudyContactInfo() {
  const contact = useContext(Context);
  return <div className="study-contact-info"><span>Study team</span>{contact?.studyPhone && <a href={`tel:${contact.studyPhone.replace(/[^+\d]/g, "")}`}>{contact.studyPhone}</a>}{contact?.studyEmail && <a href={`mailto:${contact.studyEmail}`}>{contact.studyEmail}</a>}{!contact && <span>Contact details are currently unavailable.</span>}</div>;
}
export function StudyContactButton() {
  const pathname = usePathname();
  const dialog = useRef<HTMLDialogElement>(null);
  const [message, setMessage] = useState(""); const [feedback, setFeedback] = useState("");
  const [busy, setBusy] = useState(false); const [failed, setFailed] = useState(false);
  const canMessage = !["/login", "/exit", "/"].includes(pathname);
  return <><button type="button" className="btn btn-primary contact-button" onClick={() => dialog.current?.showModal()}>Contact Study Team</button>
    <dialog ref={dialog} className="contact-dialog" aria-labelledby="study-contact-heading"><div className="dialog-heading"><h2 id="study-contact-heading">Contact Study Team</h2><button className="icon-button" aria-label="Close contact dialog" onClick={() => dialog.current?.close()}>×</button></div>
      <StudyContactInfo />
      {canMessage && <form onSubmit={async (event) => { event.preventDefault(); setBusy(true); setFeedback(""); setFailed(false);
        try {
          const response = await fetch("/api/patient/contact", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ message }) });
          const result = await response.json(); if (!response.ok) throw new Error(result.error || "Unable to send. Please try again.");
          setFeedback(result.email === "sent" && result.sms === "sent" ? "Your message was sent to the study team." : `Your message was sent. If this is urgent, also call the study team${result.phone ? ` at ${result.phone}` : ""}.`); setMessage("");
        } catch (error) { setFailed(true); setFeedback((error as Error).message); } finally { setBusy(false); }
      }}><label htmlFor="global-contact-message">Message<textarea id="global-contact-message" rows={5} maxLength={4000} value={message} onChange={(e) => setMessage(e.target.value)} required /></label>
        <button type="submit" className="btn btn-primary" disabled={busy || !message.trim()}>{busy ? "Sending…" : failed ? "Retry" : "Send message"}</button>
      </form>}
      {feedback && <p role={failed ? "alert" : "status"} className={failed ? "form-error" : "notice-success"}>{failed ? "⚠ " : "✓ "}{feedback}</p>}
    </dialog>
  </>;
}
