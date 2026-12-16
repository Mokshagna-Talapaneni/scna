"use client";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { useState, useRef } from "react";
import { AdminSearch } from "./AdminSearch";
import { PortalLinks } from "./PortalLinks";
const MAIN = [ ["/admin", "Overview"], ["/admin/codes", "Patients"], ["/admin/activity", "Sessions"], ["/admin/surveys", "Surveys"], ["/admin/recordings", "Recordings"], ["/admin/chatlogs", "Chat logs"], ["/admin/dashboard", "Follow-up"] ];
const SETTINGS = [ ["/admin/contact", "Study contact"], ["/admin/alert-settings", "Alert settings"], ["/admin/knowledge", "Knowledge sources"], ["/admin/admins", "Team accounts"], ["/admin/audit", "Audit log"] ];
export function AdminLogoutBar({ email, role }: { email: string; role: "ADMIN" | "SUB_ADMIN" }) {
  const menuButton = useRef<HTMLButtonElement>(null);
  const pathname = usePathname(); const router = useRouter();
  const [loading, setLoading] = useState(false); const [menu, setMenu] = useState(false); const [error, setError] = useState("");
  const links = (items: string[][]) => items.map(([href, label]) => <Link key={href} href={href} aria-current={(href === "/admin/codes" && pathname.startsWith("/admin/users")) || pathname === href || (href !== "/admin" && pathname.startsWith(href + "/")) ? "page" : undefined} onClick={() => setMenu(false)}>{label}</Link>);
  return <><header className="admin-topbar"><div className="scna-brand"><div className="brand-mark"><Image src="/icon.svg" alt="" width={32} height={32} /></div><div><strong>SCNA</strong><span>Sleep &amp; Circadian Neuromodulation Assistant</span></div></div>
    <PortalLinks portal="admin" />
    <AdminSearch /><div className="staff-identity"><span>{email}</span><span className="role-badge">{role === "ADMIN" ? "Admin" : "Sub-admin"}</span></div>
    <button className="btn btn-outline" disabled={loading} onClick={async () => { setLoading(true); setError(""); try { const r = await fetch("/api/admin/logout", { method: "POST" }); if (!r.ok) throw new Error(); router.replace("/admin/login"); } catch { setError("Unable to log out. Try again."); setLoading(false); } }}>{loading ? "Signing out…" : "Log out"}</button>
    <button ref={menuButton} className="btn btn-outline nav-toggle" aria-expanded={menu} aria-controls="admin-navigation" onClick={() => setMenu(!menu)}>Menu</button>
  </header>{error && <p role="alert">{error}</p>}
    <aside onKeyDown={(event) => { if (event.key === "Escape" && menu) { setMenu(false); menuButton.current?.focus(); } }} onBlur={(event) => { if (menu && !event.currentTarget.contains(event.relatedTarget)) setMenu(false); }} id="admin-navigation" className={`admin-sidebar ${menu ? "is-open" : ""}`}><nav aria-label="Study management"><p className="nav-section-label">Workspace</p>{links(MAIN)}{role === "ADMIN" && <><p className="nav-section-label">Administration</p>{links(SETTINGS)}</>}</nav><div className="sidebar-foot"><span>{email}</span><span>Study team workspace</span><Link href="/login">Participant sign-in</Link></div></aside>
  </>;
}
