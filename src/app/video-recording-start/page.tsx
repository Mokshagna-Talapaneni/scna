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
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraStarting, setCameraStarting] = useState(false);
  const [saving, setSaving] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  useEffect(() => {
    if (choice !== true || checking) return;
    let cancelled = false;
    let stream: MediaStream | null = null;
    Promise.resolve().then(async () => {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error("Camera unavailable");
      const result = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      if (cancelled) { result.getTracks().forEach((track) => track.stop()); return; }
      stream = result;
      if (videoRef.current) videoRef.current.srcObject = result;
      setCameraReady(true); setCameraStarting(false);
    }).catch(() => { if (!cancelled) { setCameraReady(false); setCameraStarting(false); setCameraError("Camera unavailable. You can continue without a recording."); } });
    return () => { cancelled = true; stream?.getTracks().forEach((track) => track.stop()); };
  }, [choice, checking]);
  const choose = (value: boolean) => { if (value === choice) return; setChoice(value); setCameraError(null); setCameraReady(false); setCameraStarting(value); };
  const save = async () => {
    setSaving(true); setError(null);
    try {
      const response = await fetch("/api/patient/consent", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind: "VIDEO", choice }) });
      if (!response.ok) throw new Error((await response.json()).error || "Unable to save consent.");
      router.replace("/before-treatment-survey");
    } catch (error) { setError((error as Error).message); }
    finally { setSaving(false); }
  };
  const previewLabel = cameraStarting ? "Starting camera…" : cameraReady ? "Preview on" : cameraError ? "Camera unavailable" : "Preview off";
  return <div className="video-start-root camera-page">
    <div className="patient-page-heading"><span className="patient-eyebrow">Camera</span><h1 className="page-title">Video Recording Check</h1></div>
    {choice !== false && <div className="camera-preview-card"><div className="camera-preview-heading"><h2>Camera preview</h2><span className={`camera-state ${cameraReady ? "is-ready" : ""}`} role="status"><span aria-hidden="true">{cameraReady ? "✓" : cameraError ? "⚠" : "○"}</span> {previewLabel}</span></div>
      <div className="camera-stage">
        {choice === true && <video ref={videoRef} autoPlay muted playsInline className={`video-start-video ${cameraReady ? "is-ready" : ""}`} aria-label="Your camera preview" />}
        {!cameraReady && <div className="camera-empty-state"><svg aria-hidden="true" width="64" height="64" viewBox="0 0 64 64" fill="none"><rect x="8" y="18" width="34" height="28" rx="8" stroke="currentColor" strokeWidth="2.5"/><path d="m42 27 13-7v24l-13-7" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round"/><path d="M20 32h10m-5-5v10" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"/></svg><p>{cameraStarting ? "Starting camera…" : cameraError ? "Camera unavailable" : "Camera preview is off."}</p></div>}
      </div>
    </div>}
    <section className="camera-choice-section" aria-labelledby="camera-choice-heading"><h2 id="camera-choice-heading">Video recording consent</h2>
      <div className="video-start-consent">{VIDEO_CONSENT_TEXT.trim().split("\n").filter((line) => line.trim()).map((line, i) => <p key={i}>{line.trim()}</p>)}</div>
      <div className="video-start-buttons"><button type="button" disabled={checking || saving} aria-pressed={choice === true} className="camera-choice" onClick={() => choose(true)}><span className="choice-indicator" aria-hidden="true">{choice === true ? "✓" : ""}</span><span>Yes</span></button>
        <button type="button" disabled={checking || saving} aria-pressed={choice === false} className="camera-choice" onClick={() => choose(false)}><span className="choice-indicator" aria-hidden="true">{choice === false ? "✓" : ""}</span><span>No</span></button></div>
    </section>
    {cameraError && <p className="notice-warning" role="status">⚠ {cameraError}</p>}
    {checking && <p role="status">Checking your session…</p>}
    {error && <p role="alert" className="form-error">{error}</p>}
    <div className="camera-continue"><p>{choice === null ? "Select Yes or No to continue." : "Next: Before-Treatment Survey"}</p><button className="btn btn-primary" disabled={choice === null || saving || checking || cameraStarting} onClick={save}>{saving ? "Saving…" : error ? "Retry" : "Continue"}</button></div>
  </div>;
}
