"use client";

import { useEffect, useRef, useState } from "react";
import { upload } from "@vercel/blob/client";

type RecordingStatus = "idle" | "starting" | "recording" | "stopping" | "uploading" | "complete" | "permission_denied" | "error" | "skipped";
type ServerStatus = "PENDING" | "FAILED" | "PERMISSION_DENIED";

type Props = {
  active: boolean;
  preview?: boolean;
  onFinished?: () => void;
};

const MAX_RECORDING_BYTES = 300 * 1024 * 1024;
async function sendRecording(status: ServerStatus, payload: {
  startedAt: Date; endedAt: Date; durationSec?: number; failureReason?: string | null; recordingId?: string; uploadRequestId?: string;
}): Promise<{ recordingId: string; pathname: string; ok?: boolean } | null> {
  try {
    const res = await fetch("/api/patient/recordings", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status, ...payload }),
    });
    return res.ok ? await res.json() : null;
  } catch { return null; }
}

export default function RecordingWidget({ active, preview = false, onFinished }: Props) {
  const finishedCallback = useRef(onFinished);
  useEffect(() => { finishedCallback.current = onFinished; }, [onFinished]);
  const activeRef = useRef(active);
  const notifiedRef = useRef(false);
  useEffect(() => { activeRef.current = active; }, [active]);
  const notifyFinished = () => { if (!activeRef.current && !notifiedRef.current) { notifiedRef.current = true; finishedCallback.current?.(); } };
  const batchRef = useRef<{ blob: Blob; startedAt: Date; endedAt: Date; uploadRequestId: string; pending?: { recordingId: string; pathname: string } } | null>(null);
  const uploadingRef = useRef(false);
  const startingCaptureRef = useRef(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [attemptNumber, setAttemptNumber] = useState(1);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const startedAtRef = useRef<Date | null>(null);
  const tearingDownRef = useRef(false);

  const [status, setStatus] = useState<RecordingStatus>("idle");
  const [message, setMessage] = useState<string | null>(null);

  const cleanupStream = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  };

  const ensureStream = async () => {
    if (streamRef.current) {
      return streamRef.current;
    }
    return navigator.mediaDevices.getUserMedia({
      video: { width: 640, height: 480 },
      audio: true,
    });
  };

  const startPreview = async () => {
    if (!navigator?.mediaDevices?.getUserMedia) {
      setStatus("error");
      setMessage("Camera is not available on this device.");
      return;
    }
    if (streamRef.current) {
      if (videoRef.current) {
        videoRef.current.srcObject = streamRef.current;
        videoRef.current.play().catch(() => {});
      }
      return;
    }
    try {
      const stream = await ensureStream();
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play().catch(() => {});
      }
    } catch (err) {
      const errorName = (err as DOMException)?.name;
      const reason = (err as Error)?.message || "Unable to start camera.";
      const permissionIssue = errorName === "NotAllowedError" || errorName === "NotFoundError";
      setStatus(permissionIssue ? "permission_denied" : "error");
      setMessage("Camera unavailable. You can continue without a recording.");
      const now = new Date();
      await sendRecording(permissionIssue ? "PERMISSION_DENIED" : "FAILED", {
        startedAt: now,
        endedAt: now,
        durationSec: 0,
        failureReason: reason,
      });
    }
  };

  const confirmed = async (id: string) => {
    const response = await fetch(`/api/patient/recordings?id=${encodeURIComponent(id)}`, { cache: "no-store" });
    if (!response.ok) return false;
    return (await response.json()).status === "UPLOADED";
  };
  const uploadBatch = async () => {
    const batch = batchRef.current;
    if (!batch || uploadingRef.current) return;
    uploadingRef.current = true; setStatus("uploading"); setUploadProgress(0);
    try {
      for (let attempt = 1; attempt <= 3; attempt++) {
        setAttemptNumber(attempt); setMessage(attempt === 1 ? "Uploading recording securely…" : `Retrying upload (${attempt} of 3)…`);
        try {
          if (batch.blob.size > MAX_RECORDING_BYTES) throw new Error("Recording exceeds the upload size limit.");
          if (!batch.pending) {
            const pending = await sendRecording("PENDING", { startedAt: batch.startedAt, endedAt: batch.endedAt, uploadRequestId: batch.uploadRequestId });
            if (!pending) throw new Error("Unable to prepare upload.");
            batch.pending = pending;
          }
          if (!await confirmed(batch.pending.recordingId)) {
            await upload(batch.pending.pathname, batch.blob, { access: "private", contentType: "video/webm", multipart: true,
              handleUploadUrl: "/api/patient/recordings/upload", onUploadProgress: ({ percentage }) => setUploadProgress(Math.round(percentage)),
            });
          }
          setUploadProgress(100); setMessage("Upload sent. Waiting for secure confirmation…");
          for (let poll = 0; poll < 12; poll++) {
            if (await confirmed(batch.pending.recordingId)) {
              batchRef.current = null; setStatus("complete"); setMessage("Recording saved. You can continue."); notifyFinished(); return;
            }
            await new Promise((resolve) => setTimeout(resolve, 1500));
          }
        } catch { /* Reuse this recording ID and pathname; never enable overwrite. */ }
        if (attempt < 3) await new Promise((resolve) => setTimeout(resolve, attempt * 2000));
      }
      // The signed callback may still arrive. Keep the pending record and the in-memory
      // video for manual retry; only explicit abandonment marks it failed.
      setStatus("error"); setMessage("The recording could not be confirmed. You can retry, or continue without a saved recording.");
    } finally { uploadingRef.current = false; }
  };
  const uploadBlob = async (blobParts: Blob[], startedAt: Date, endedAt: Date) => {
    if (!blobParts.length) {
      await sendRecording("FAILED", { startedAt, endedAt, failureReason: "No video chunks were captured." });
      setStatus("error"); setMessage("No recording was captured. You can continue without a recording."); return;
    }
    batchRef.current = { blob: new Blob(blobParts, { type: "video/webm" }), startedAt, endedAt, uploadRequestId: crypto.randomUUID() };
    await uploadBatch();
  };
  const continueWithoutRecording = async () => {
    const batch = batchRef.current;
    if (batch && !batch.pending) {
      const pending = await sendRecording("PENDING", { startedAt: batch.startedAt, endedAt: batch.endedAt, uploadRequestId: batch.uploadRequestId });
      if (!pending) { setMessage("Unable to save recording status. Reconnect and try again."); return; }
      batch.pending = pending;
    }
    if (batch?.pending) {
      try {
        if (await confirmed(batch.pending.recordingId)) { batchRef.current = null; setStatus("complete"); setMessage("Recording saved."); notifyFinished(); return; }
      } catch { /* The failure report and FINISH call still require server access. */ }
      const result = await sendRecording("FAILED", { startedAt: batch.startedAt, endedAt: batch.endedAt,
        recordingId: batch.pending.recordingId, failureReason: "Participant continued after unsuccessful upload confirmation." });
      if (!result || result.ok === false) {
        try { if (await confirmed(batch.pending.recordingId)) { batchRef.current = null; setStatus("complete"); setMessage("Recording saved."); notifyFinished(); return; } } catch {}
        setMessage("Unable to save recording status. Reconnect and try again."); return;
      }
    }
    batchRef.current = null; setStatus("skipped"); setMessage("Recording not saved."); notifyFinished();
  };

  const stopRecording = () => {
    if (recorderRef.current && recorderRef.current.state === "recording") {
      setStatus("stopping");
      recorderRef.current.stop();
      cleanupStream();
    } else {
      cleanupStream();
    }
  };

  const startRecording = async () => {
    if (startingCaptureRef.current || status === "recording" || status === "starting" || status === "uploading") {
      return;
    }
    if (!navigator?.mediaDevices?.getUserMedia) {
      setStatus("error");
      setMessage("Camera is not available on this device.");
      return;
    }
    startingCaptureRef.current = true;
    setStatus("starting");
    setMessage(null);
    try {
      const stream = await ensureStream();
      if (tearingDownRef.current || !activeRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        if (!tearingDownRef.current) { setStatus("skipped"); setMessage("Recording did not start."); notifyFinished(); }
        return;
      }

      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play().catch(() => {});
      }
      const recorder = new MediaRecorder(stream, { mimeType: "video/webm", videoBitsPerSecond: 800_000, audioBitsPerSecond: 64_000 });
      recorderRef.current = recorder;
      chunksRef.current = [];
      const startedAt = new Date();
      startedAtRef.current = startedAt;
      recorder.ondataavailable = (evt) => {
        if (evt.data && evt.data.size > 0) {
          chunksRef.current.push(evt.data);
          if (chunksRef.current.reduce((size, chunk) => size + chunk.size, 0) >= MAX_RECORDING_BYTES && recorder.state === "recording") recorder.stop();
        }
      };
      recorder.onstop = () => {
        cleanupStream();
        const endTime = new Date();
        void uploadBlob(chunksRef.current, startedAt, endTime);
      };
      recorder.start(1000);
      setStatus("recording");
      //setMessage("Recording ON. A preview is shown above.");
    } catch (err) {
      cleanupStream();
      const now = new Date();
      const errorName = (err as DOMException)?.name;
      const reason = (err as Error)?.message || "Unable to start camera.";
      const permissionIssue = errorName === "NotAllowedError" || errorName === "NotFoundError";
      setStatus(permissionIssue ? "permission_denied" : "error");
      setMessage("Camera unavailable. You can continue without a recording.");
      await sendRecording(permissionIssue ? "PERMISSION_DENIED" : "FAILED", {
        startedAt: now,
        endedAt: now,
        durationSec: 0,
        failureReason: reason,
      });
    } finally { startingCaptureRef.current = false; }
  };

  useEffect(() => {
    if (active && status === "idle") {
      void startRecording();
    }
    if (!active && ["complete", "skipped", "permission_denied"].includes(status)) notifyFinished();
    if (!active && (status === "recording" || status === "starting")) {
      stopRecording();
    }
    if (!active && preview && status === "idle") {
      void startPreview();
    }
    if (!active && !preview && status === "idle") {
      cleanupStream();
    }
    // Note: startRecording, stopRecording, startPreview are stable functions that don't need to be in deps
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, preview, status]);

  useEffect(() => {
    tearingDownRef.current = false;
    return () => {
      tearingDownRef.current = true;
      if (recorderRef.current && recorderRef.current.state === "recording") {
        recorderRef.current.stop();
      }
      cleanupStream();
    };
  }, []);

  useEffect(() => {
    const needsWarning = status === "uploading" || status === "recording" || (status === "error" && !!batchRef.current);
    if (!needsWarning) return;
    const beforeUnload = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ""; };
    const linkClick = (event: MouseEvent) => {
      const link = (event.target as Element)?.closest?.("a[href]");
      if (link && !window.confirm("Your recording has not finished saving. Leaving may interrupt it. Leave this page?")) { event.preventDefault(); event.stopPropagation(); }
    };
    window.addEventListener("beforeunload", beforeUnload); document.addEventListener("click", linkClick, true);
    return () => { window.removeEventListener("beforeunload", beforeUnload); document.removeEventListener("click", linkClick, true); };
  }, [status]);

  const badgeClass =
    status === "recording" || status === "uploading" || status === "stopping"
      ? "recording-badge-on"
      : status === "permission_denied"
        ? "recording-badge-off"
        : "recording-badge-idle";

  const label = status === "uploading" ? "Uploading recording" : status === "stopping" ? "Finishing recording" : status === "recording" ? "Recording on" : status === "permission_denied" ? "Camera unavailable" : status === "complete" ? "Recording saved" : status === "error" ? "Recording needs attention" : status === "skipped" ? "Recording not saved" : "Recording pending";

  return (
    <div className="recording-widget">
      <div className="recording-row">
        <span className={`recording-badge ${badgeClass}`} aria-hidden="true" />
        <span aria-hidden="true">{status === "complete" ? "✓" : status === "error" || status === "permission_denied" ? "⚠" : "●"}</span>
        <div>
          <div className="recording-label">{label}</div>
          <div className="recording-subtext">
            {status === "uploading" ? "Finishing and uploading..." : "Uploads when you finish the instructions."}
          </div>
        </div>
      </div>

      {status !== "permission_denied" && (
        <div className="recording-preview">
          <video ref={videoRef} muted playsInline autoPlay />
        </div>
      )}

{status === "uploading" && <><progress value={uploadProgress} max={100} aria-label="Recording upload progress" /><p role="status">{uploadProgress}% · Attempt {attemptNumber} of 3</p></>}
      {message && <div className="recording-message" role={status === "error" ? "alert" : "status"}>{message}</div>}
      {status === "error" && <div className="button-row">{batchRef.current && <button type="button" onClick={() => void uploadBatch()}>Retry upload</button>}<button type="button" onClick={() => void continueWithoutRecording()}>Continue without a saved recording</button></div>}
    </div>
  );
}
