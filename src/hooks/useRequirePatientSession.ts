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
        const res = await fetch("/api/patient/code", { method: "GET" });
        if (!active) return;
        if (res.status === 401) {
          router.replace("/login");
        }
      } catch {
        // ignore network errors; allow page to try again
      } finally {
        if (active) setChecking(false);
      }
    };
    check();
    return () => {
      active = false;
    };
  }, [router]);

  return checking;
}
