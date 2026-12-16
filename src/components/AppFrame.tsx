"use client";
import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { PATIENT_STEPS } from "@/lib/patient-progress";
import { StudyContactButton, StudyContactInfo, StudyContactProvider } from "./StudyContact";
import { SessionConnectionStatus } from "./SessionConnectionStatus";
import { PortalLinks } from "./PortalLinks";
let memoryContrast = false;
function contrastSnapshot() {
  try { const value = localStorage.getItem("scna-high-contrast"); return value === null ? memoryContrast : value === "true"; } catch { return memoryContrast; }
}
function subscribeContrast(listener: () => void) {
  window.addEventListener("storage", listener); window.addEventListener("scna-contrast-change", listener);
  return () => { window.removeEventListener("storage", listener); window.removeEventListener("scna-contrast-change", listener); };
}
function toggleContrast(value: boolean) {
  memoryContrast = value;
  try { localStorage.setItem("scna-high-contrast", String(value)); } catch {}
  window.dispatchEvent(new Event("scna-contrast-change"));
}
export function AppFrame({ children }: { children: ReactNode }) {
  const pathname = usePathname(); const admin = pathname.startsWith("/admin");
  const [resumePath, setResumePath] = useState("/instructions");
  useEffect(() => { if (pathname !== "/resources") return; let active = true; fetch("/api/patient/session", { cache: "no-store" }).then((r) => r.ok ? r.json() : null).then((data) => { if (active && PATIENT_STEPS.some((step) => step.path === data?.resumePath)) setResumePath(data.resumePath); }).catch(() => {}); return () => { active = false; }; }, [pathname]);
  const contrast = useSyncExternalStore(subscribeContrast, contrastSnapshot, () => false);
  useEffect(() => { document.documentElement.dataset.contrast = contrast ? "high" : "standard"; }, [contrast]);
  const index = PATIENT_STEPS.findIndex((step) => step.path === (pathname === "/resources" ? resumePath : pathname));
  return <StudyContactProvider><div className={`application ${admin ? "workspace-mode" : "participant-mode"}`}>
    <a className="skip-link" href="#main-content">Skip to main content</a>
    {!admin && <header className="site-header"><div className="site-header-inner">
      <div className="scna-brand"><div className="brand-mark"><Image src="/icon.svg" alt="" width={36} height={36} /></div><div><strong>SCNA</strong><span>Sleep &amp; Circadian<br className="brand-break" /> Neuromodulation Assistant</span></div></div>
      {pathname === "/login" && <PortalLinks portal="patient" />}
      <div className="header-actions">{pathname === "/resources" && <Link className="btn btn-outline" href={resumePath}>Return to session</Link>}<button className="btn btn-outline" aria-pressed={contrast} onClick={() => toggleContrast(!contrast)}>High contrast {contrast ? "on" : "off"}</button><StudyContactButton /></div>
    </div>{index >= 0 && <nav className="patient-progress" aria-label="Session progress"><ol>{PATIENT_STEPS.map((step, i) => <li key={step.path} className={i < index ? "complete" : i === index ? "current" : ""} aria-current={i === index ? "step" : undefined}>
      <span className="progress-marker" aria-hidden="true">{i < index ? "✓" : i + 1}</span><span>{step.label}</span>
    </li>)}</ol><progress max={PATIENT_STEPS.length - 1} value={index} aria-label="Session progress" /></nav>}</header>}
    {admin && pathname === "/admin/login" && <header className="site-header"><div className="site-header-inner"><div className="scna-brand"><div className="brand-mark">S</div><div><strong>SCNA</strong><span>Study team access</span></div></div><PortalLinks portal="admin-login" /></div></header>}
    <SessionConnectionStatus />
    <main id="main-content" className={`workspace-main ${index === 3 ? "instructions-main" : ""}`}><div className="page-container">{children}</div></main>
    <footer className="site-footer"><div><Image src="/ua/ua-logo.png" alt="The University of Arizona" width={112} height={54} style={{ objectFit: "contain" }} /><p>Pain Neuroscience Research Lab · College of Nursing · The University of Arizona</p></div>{!admin && <StudyContactInfo />}</footer>
  </div></StudyContactProvider>;
}
