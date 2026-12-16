"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
export function AdminSearch() {
  const [query, setQuery] = useState(""); const [results, setResults] = useState<{ id: string; patientId: string; status: string }[]>([]);
  const [message, setMessage] = useState(""); const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!query.trim()) { setResults([]); setMessage(""); return; }
    const controller = new AbortController();
    const timer = setTimeout(async () => { setMessage("Searching…"); try {
      const response = await fetch(`/api/admin/search?q=${encodeURIComponent(query)}`, { signal: controller.signal, cache: "no-store" });
      if (!response.ok) throw new Error("Search unavailable. Please try again.");
      const data = await response.json(); setResults(data.patients); setMessage(data.patients.length ? `${data.patients.length} matching Patient IDs` : "No matching Patient IDs.");
    } catch (error) { if (!controller.signal.aborted) { setResults([]); setMessage((error as Error).message); } } }, 250);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [query]);
  return <div className="admin-global-search" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}>
    <label className="sr-only" htmlFor="global-patient-search">Search Patient ID</label><span aria-hidden="true">⌕</span><input id="global-patient-search" placeholder="Search Patient ID…" autoComplete="off" maxLength={100} value={query} onFocus={() => setOpen(true)} onChange={(e) => { setOpen(true); setQuery(e.target.value); }} onKeyDown={(e) => { if (e.key === "Escape") setOpen(false); }} aria-controls="patient-search-results" />
    {open && query.trim() && <div id="patient-search-results" className="search-results"><p role="status">{message}</p>{results.map((patient) => <Link key={patient.id} href={`/admin/users/${patient.id}`} onClick={() => setOpen(false)}><strong>{patient.patientId}</strong><span>{patient.status}</span></Link>)}</div>}
  </div>;
}
