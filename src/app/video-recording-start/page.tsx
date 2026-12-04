"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useRequirePatientSession } from "@/hooks/useRequirePatientSession";
import { VIDEO_CONSENT_TEXT } from "@/lib/consent";
export default function VideoRecordingStartPage() {
  const router = useRouter();
  const checking = useRequirePatientSession();
  const [choice, setChoice] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  useEffect(() => {
    if (choice !== true || checking) return;
    if (!navigator.mediaDevices?.getUserMedia) { setCameraError("Camera unavailable. You can continue without a recording."); return; }
    let cancelled = false;
    let stream: MediaStream | null = null;
    navigator.mediaDevices.getUserMedia({ video: true, audio: false }).then((result) => {
      if (cancelled) { result.getTracks().forEach((track) => track.stop()); return; }
      stream = result;
      if (videoRef.current) videoRef.current.srcObject = result;
    }).catch(() => { if (!cancelled) setCameraError("Camera unavailable. You can continue without a recording."); });
    return () => { cancelled = true; stream?.getTracks().forEach((track) => track.stop()); };
  }, [choice, checking]);
  const save = async () => {
    setSaving(true); setError(null);
    try {
      const response = await fetch("/api/patient/consent", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind: "VIDEO", choice }) });
      if (!response.ok) throw new Error((await response.json()).error || "Unable to save consent.");
      router.replace("/before-treatment-survey");
    } catch (error) { setError((error as Error).message); }
    finally { setSaving(false); }
  };
  return <div className="video-start-root"><h1 className="page-title">Video Recording Check</h1>
        <div className="video-start-consent">
      {VIDEO_CONSENT_TEXT.trim().split("\n").filter((line) => line.trim()).map((line, i) => (
        <p key={i}>{line.trim()}</p>
      ))}
    </div>
    <div className="video-start-buttons">
      <button className="btn btn-outline" aria-pressed={choice === true} onClick={() => setChoice(true)}>Yes</button>
      <button className="btn btn-outline" aria-pressed={choice === false} onClick={() => setChoice(false)}>No</button>
    </div>
    {choice === true && <video ref={videoRef} autoPlay muted playsInline className="video-start-video" />}
    {cameraError && <p role="status">⚠ {cameraError}</p>}
    {choice === null && <p>Select Yes or No to continue.</p>}
    {error && <p role="alert">⚠ {error}</p>}
    <button className="btn btn-primary" disabled={choice === null || saving || checking} onClick={save}>{saving ? "Saving…" : error ? "Retry" : "Continue"}</button>
  </div>;
}
