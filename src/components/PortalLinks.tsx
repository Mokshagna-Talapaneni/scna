import Link from "next/link";

export function PortalLinks({ portal }: { portal: "patient" | "admin-login" | "admin" }) {
  return (
    <nav className="portal-links" aria-label="Choose a portal">
      <Link href="/login" className={`btn ${portal === "patient" ? "btn-primary" : "btn-outline"}`}
        aria-current={portal === "patient" ? "location" : undefined}>Patient Login</Link>
      <Link href={portal === "admin-login" ? "/admin/login" : "/admin"} className={`btn ${portal !== "patient" ? "btn-primary" : "btn-outline"}`}
        aria-current={portal !== "patient" ? "location" : undefined}>
        {portal === "admin" ? "Admin Home" : "Admin"}
      </Link>
    </nav>
  );
}
