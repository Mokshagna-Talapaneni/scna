"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
export function useRequirePatientSession() {
  const router = useRouter();
  const [checking, setChecking] = useState(true);
  useEffect(() => {
    let active = true;
    const check = async () => {
      try {
        const response = await fetch("/api/patient/session", { cache: "no-store" });
        if (!active) return;
        if (response.status === 401) router.replace("/login");
        if (response.ok) setChecking(false);
      } catch { /* Keep the flow blocked until the server can confirm access. */ }
    };
    const visible = () => { if (document.visibilityState === "visible") void check(); };
    void check();
    window.addEventListener("pageshow", check);
    window.addEventListener("online", check);
    document.addEventListener("visibilitychange", visible);
    return () => { active = false; window.removeEventListener("pageshow", check); window.removeEventListener("online", check); document.removeEventListener("visibilitychange", visible); };
  }, [router]);
  return checking;
}
