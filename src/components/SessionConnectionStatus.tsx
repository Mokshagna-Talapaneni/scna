"use client";
import { useEffect, useState } from "react";
export function SessionConnectionStatus() {
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    const update = (event: Event) => setOffline(Boolean((event as CustomEvent<boolean>).detail));
    window.addEventListener("patient-session-offline", update);
    return () => window.removeEventListener("patient-session-offline", update);
  }, []);
  return offline ? <p role="status">You appear to be offline. Reconnect and we&apos;ll continue.</p> : null;
}
