"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
export function useRequirePatientSession() {
  const router = useRouter();
  const [checking, setChecking] = useState(true);
  useEffect(() => {
    let active = true, running = false;
    let timeout: ReturnType<typeof setTimeout> | undefined;
    const signalOffline = (offline: boolean) => window.dispatchEvent(new CustomEvent("patient-session-offline", { detail: offline }));
    const check = async () => {
      if (running) return;
      running = true;
      if (!timeout) timeout = setTimeout(() => { if (active) signalOffline(true); }, 10_000);
      try {
        const response = await fetch("/api/patient/session", { cache: "no-store", signal: AbortSignal.timeout(10_000) });
        if (!active) return;
        if (response.status === 401) router.replace("/login");
        if (response) {
          clearTimeout(timeout); timeout = undefined; signalOffline(false);
          if (response.ok) setChecking(false);
        }
      } catch { /* Timer provides visible feedback; online/poll events retry safely. */ }
      finally { running = false; }
    };
    const visible = () => { if (document.visibilityState === "visible") void check(); };
    void check();
    const interval = setInterval(visible, 15_000);
    window.addEventListener("pageshow", check); window.addEventListener("online", check); document.addEventListener("visibilitychange", visible);
    return () => { active = false; clearTimeout(timeout); clearInterval(interval); signalOffline(false); window.removeEventListener("pageshow", check); window.removeEventListener("online", check); document.removeEventListener("visibilitychange", visible); };
  }, [router]);
  return checking;
}
