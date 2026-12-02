"use client";

import { useEffect, useRef, useState } from "react";
import { upload } from "@vercel/blob/client";

type RecordingStatus = "idle" | "starting" | "recording" | "stopping" | "uploading" | "complete" | "permission_denied" | "error";
type ServerStatus = "PENDING" | "FAILED" | "PERMISSION_DENIED";

type Props = {
  active: boolean;
  preview?: boolean;
  onFinished?: () => void;
};

const MAX_RECORDING_BYTES = 300 * 1024 * 1024;
async function sendRecording(status: ServerStatus, payload: {
  startedAt: Date; endedAt: Date; durationSec?: number; failureReason?: string | null; recordingId?: string;
}): Promise<{ recordingId: string; pathname: string } | null> {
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

  const uploadBlob = async (blobParts: Blob[], startedAt: Date, endedAt: Date) => {
    const shouldUpdateUi = !tearingDownRef.current;
    if (!blobParts.length) {
      await sendRecording("FAILED", {
        startedAt,
        endedAt,
        durationSec: 0,
        failureReason: "No video chunks were captured.",
      });
      if (shouldUpdateUi) {
        setStatus("error");
        setMessage("Camera started, but nothing was recorded.");
      }
      return;
    }

    const videoBlob = new Blob(blobParts, { type: "video/webm" });
    const durationSec = Math.max(1, Math.round((endedAt.getTime() - startedAt.getTime()) / 1000));
    if (shouldUpdateUi) {
      setStatus("uploading");
      setMessage("Uploading recording securely...");
    }

    let pending: { recordingId: string; pathname: string } | null = null;
    try {
      if (videoBlob.size > MAX_RECORDING_BYTES) throw new Error("Recording exceeds the upload size limit.");
      pending = await sendRecording("PENDING", { startedAt, endedAt, durationSec });
      if (!pending) throw new Error("Unable to prepare recording upload.");
      await upload(pending.pathname, videoBlob, {
        access: "private", contentType: "video/webm", multipart: true,
        handleUploadUrl: "/api/patient/recordings/upload",
      });
    } catch (err) {
      await sendRecording("FAILED", { startedAt, endedAt, durationSec,
        recordingId: pending?.recordingId, failureReason: (err as Error).message });
      if (shouldUpdateUi) { setStatus("error"); setMessage("Upload did not finish. Please contact the study team."); }
      return;
    }
    // Only the signed server callback may mark a recording UPLOADED.
    for (let attempt = 0; attempt < 20; attempt++) {
      try {
        const response = await fetch(`/api/patient/recordings?id=${encodeURIComponent(pending.recordingId)}`, { cache: "no-store" });
        const result = await response.json();
        if (response.ok && result.status === "UPLOADED") {
          if (shouldUpdateUi) { setStatus("complete"); setMessage("Recording saved. You can continue."); }
          return;
        }
      } catch { /* The completion callback may still be pending. */ }
      await new Promise((resolve) => setTimeout(resolve, 1500));
    }
    if (shouldUpdateUi) {
      setStatus("error");
      setMessage("Upload sent; confirmation is still pending. Please contact the study team if it does not appear.");
    }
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
    if (status === "recording" || status === "starting" || status === "uploading") {
      return;
    }
    if (!navigator?.mediaDevices?.getUserMedia) {
      setStatus("error");
      setMessage("Camera is not available on this device.");
      return;
    }
    setStatus("starting");
    setMessage(null);
    try {
      const stream = await ensureStream();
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
        void uploadBlob(chunksRef.current, startedAt, endTime).finally(() => finishedCallback.current?.());
      };
      recorder.start(1000);
      setStatus("recording");
      //setMessage("Recording ON. A preview is shown above.");
    } catch (err) {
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
    }
  };

  useEffect(() => {
    if (active && status === "idle") {
      void startRecording();
    }
    if (!active && ["complete", "error", "permission_denied"].includes(status)) finishedCallback.current?.();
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
    return () => {
      tearingDownRef.current = true;
      if (recorderRef.current && recorderRef.current.state === "recording") {
        recorderRef.current.stop();
      }
      cleanupStream();
    };
  }, []);

  const badgeClass =
    status === "recording" || status === "uploading" || status === "stopping"
      ? "recording-badge-on"
      : status === "permission_denied"
        ? "recording-badge-off"
        : "recording-badge-idle";

  const label =
    status === "recording" || status === "uploading" || status === "stopping"
      ? "Recording ON"
      : status === "permission_denied"
        ? "Camera unavailable"
        : status === "complete"
          ? "Recording saved"
          : status === "error" ? "Recording needs attention" : "Recording pending";

  return (
    <div className="recording-widget">
      <div className="recording-row">
        <span className={`recording-badge ${badgeClass}`} aria-hidden="true" />
        <span aria-hidden="true">{status === "complete" ? "✓" : status === "error" || status === "permission_denied" ? "⚠" : "●"}</span>
        <div>
          <div className="recording-label">{label}</div>
          <div className="recording-subtext">
            {status === "uploading" ? "Finishing and uploading..." : "Uploads after your session ends."}
          </div>
        </div>
      </div>

      {status !== "permission_denied" && (
        <div className="recording-preview">
          <video ref={videoRef} muted playsInline autoPlay />
        </div>
      )}

      {message && <div className="recording-message">{message}</div>}
    </div>
  );
}
