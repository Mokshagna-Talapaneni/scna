"use client";

import { useMemo, useState } from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";

type ResourceLink = { label: string; href: string };

const RESOURCE_LINKS: ResourceLink[] = [
  { label: "Frequently Asked Questions & Answers", href: "/resources#faq" },
  { label: "What is tDCS?", href: "/resources#what-is-tdcs" },
  { label: "Why tDCS for pain?", href: "/resources#why-tdcs" },
  { label: "What should I expect?", href: "/resources#what-to-expect" },
  { label: "Links to resources", href: "/resources#links" },
];

export default function ResourceDock() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  const shouldHide = useMemo(() => pathname === "/login" || pathname === "/patient" || pathname === "/exit" || pathname?.startsWith("/admin"), [pathname]);
  if (shouldHide) return null;

  return (
    <div className="resource-dock">
      {open && (
        <div className="resource-dock-panel" role="dialog" aria-label="Information repository">
          <div className="resource-dock-header">
            <span>Information Repository</span>
            <button className="resource-dock-close" onClick={() => setOpen(false)} aria-label="Close">
              ✕
            </button>
          </div>
          <div className="resource-dock-body">
            <p className="resource-dock-subtitle">
              Quick links to answers and study materials.
            </p>
            <ul className="resource-dock-list">
              {RESOURCE_LINKS.map((link) => (
                <li key={link.href}>
                  <Link href={link.href} onClick={() => setOpen(false)}>
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
      <button className="resource-dock-toggle" onClick={() => setOpen((prev) => !prev)}>
        {open ? "Close resources" : "Resources"}
      </button>
    </div>
  );
}
