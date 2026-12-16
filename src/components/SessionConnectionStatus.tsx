"use client";
import { useEffect, useState } from "react";
export function SessionConnectionStatus() {
  const [networkOffline, setNetworkOffline] = useState(false);
  const [sessionOffline, setSessionOffline] = useState(false);
  useEffect(() => {
    const network = () => setNetworkOffline(!navigator.onLine);
    const session = (event: Event) => setSessionOffline(Boolean((event as CustomEvent<boolean>).detail));
    network(); window.addEventListener("online", network); window.addEventListener("offline", network); window.addEventListener("patient-session-offline", session);
    return () => { window.removeEventListener("online", network); window.removeEventListener("offline", network); window.removeEventListener("patient-session-offline", session); };
  }, []);
  return networkOffline || sessionOffline ? <p className="offline-banner" role="status"><span aria-hidden="true">⚠ </span>You appear to be offline. Reconnect and we&apos;ll continue.</p> : null;
}
