"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useRequirePatientSession } from "@/hooks/useRequirePatientSession";

const RECORDING_CONSENT_TEXT = `
**TODO**: Please provide consent for video recording.

By choosing "Yes" you consent to video recording during the session.
If you choose "No", the preview will stop, and you may continue without video.
`;

export default function VideoRecordingStartPage() {
  const router = useRouter();
  const [previewEnabled, setPreviewEnabled] = useState(true);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  useRequirePatientSession();

  const stopPreview = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  };

  const startPreview = async () => {
    setIsLoading(true);
    setCameraError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: true,
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.muted = true;
        videoRef.current.playsInline = true;
        videoRef.current.play().catch(() => {});
      }
    } catch (err) {
      stopPreview();
      setPreviewEnabled(false);
      setCameraError(
        (err as Error)?.message ||
          "Camera unavailable. You can continue without a recording."
      );
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (typeof window !== "undefined") {
      window.localStorage.setItem("videoRecordingConsent", previewEnabled ? "yes" : "no");
    }
    if (!previewEnabled) {
      stopPreview();
      return;
    }

    void startPreview();

    return () => {
      stopPreview();
    };
    // Note: startPreview is defined inside component but doesn't need to be in deps
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [previewEnabled]);

  const handleContinue = () => {
    router.push("/instructions");
  };

  return (
    <div className="video-start-root">
      <div className="video-start-header">
        <h1 className="page-title">Video Recording Check</h1>
        <p className="page-subtitle">
          Confirm your camera preview before you start the instructions.
        </p>
      </div>

      <div className="video-start-preview">
        <div className="video-start-frame">
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className="video-start-video"
          />
          {!previewEnabled && (
            <div className="video-start-overlay">Preview is off.</div>
          )}
          {isLoading && (
            <div className="video-start-overlay">Starting camera...</div>
          )}
        </div>
        {cameraError && <div className="video-start-error">{cameraError}</div>}
      </div>

      <div className="video-start-consent">
        {RECORDING_CONSENT_TEXT.split("\n").map((line, idx) =>
          line.trim() ? (
            <p key={idx}>{line}</p>
          ) : (
            <div key={idx} style={{ height: "0.5rem" }} />
          )
        )}
      </div>

      <div className="video-start-buttons">
        <button
          className={`btn video-consent-button ${
            previewEnabled ? "btn-primary is-active" : "btn-outline"
          }`}
          onClick={() => setPreviewEnabled(true)}
        >
          Yes
        </button>
        <button
          className={`btn video-consent-button ${
            !previewEnabled ? "btn-primary is-active" : "btn-outline"
          }`}
          onClick={() => setPreviewEnabled(false)}
        >
          No
        </button>
      </div>

      <div className="button-row video-start-continue">
        <button className="btn btn-primary" onClick={handleContinue}>
          Continue to Instructions
        </button>
      </div>
    </div>
  );
}
