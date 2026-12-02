"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

export function AdminLogoutBar({ email, role }: { email: string; role: "ADMIN" | "SUB_ADMIN" }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  const logout = async () => {
    setLoading(true);
    try {
      await fetch("/api/admin/logout", { method: "POST" });
      router.replace("/admin/login");
    } catch {
      router.replace("/admin/login");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="admin-logout-bar">
      <div className="admin-logout-brand">
        <Image src="/icon.svg" alt="tDCS" width={24} height={24} />
        <span>Admin</span>
      </div>
      <div className="admin-logout-links">
{role === "ADMIN" && <><Link href="/admin/audit">Audit log</Link><Link href="/admin/security">Unlock account</Link></>}
        <Link className="pill-button pill-button-secondary" href="/admin">
          Admin home
        </Link>
        <Link className="pill-button pill-button-secondary" href="/">
          Back to main site
        </Link>
      </div>
      <div className="admin-logout-actions">
        <span className="admin-logout-text">{email} · {role}</span>
        <button className="pill-button pill-button-secondary" onClick={logout} disabled={loading}>
          {loading ? "Signing out..." : "Log out"}
        </button>
      </div>
    </div>
  );
}
