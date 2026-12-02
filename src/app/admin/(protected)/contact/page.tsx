"use client";

import { useEffect, useState } from "react";

type ContactSettings = {
  studyEmail: string;
  studyPhone: string;
};

export default function AdminContactSettingsPage() {
  const [form, setForm] = useState<ContactSettings>({ studyEmail: "", studyPhone: "" });
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    const loadSettings = async () => {
      setLoading(true);
      try {
        const res = await fetch("/api/admin/contact-settings");
        const json = await res.json();
        if (!res.ok) throw new Error(json?.error || "Unable to load contact settings.");
        if (json.settings) {
          setForm({
            studyEmail: json.settings.studyEmail || "",
            studyPhone: json.settings.studyPhone || "",
          });
        }
      } catch (err) {
        setError((err as Error).message);
      } finally {
        setLoading(false);
      }
    };
    loadSettings();
  }, []);

  const saveSettings = async () => {
    setSaving(true);
    setSaved(false);
    setError(null);
    try {
      const res = await fetch("/api/admin/contact-settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || "Unable to save contact settings.");
      setForm({
        studyEmail: json.settings.studyEmail || "",
        studyPhone: json.settings.studyPhone || "",
      });
      setSaved(true);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="admin-panel">
      <div className="breadcrumb">
        <a href="/admin">← Back to Admin Home</a>
      </div>
      <h1 className="page-title">Contact Study Team</h1>
      <p className="page-subtitle">Set the study team email and phone used for patient emergency messages.</p>

      {loading && <p>Loading...</p>}
      {error && <p className="form-error">{error}</p>}
      {saved && <p className="page-subtitle">Settings saved.</p>}

      <div className="stacked-form">
        <label className="form-label">
          Study team email
          <input
            className="form-input"
            type="email"
            value={form.studyEmail}
            onChange={(e) => setForm((prev) => ({ ...prev, studyEmail: e.target.value }))}
            placeholder="studyteam@example.com"
          />
        </label>
        <label className="form-label">
          Study team phone (SMS)
          <input
            className="form-input"
            value={form.studyPhone}
            onChange={(e) => setForm((prev) => ({ ...prev, studyPhone: e.target.value }))}
            placeholder="+1 555 555 0123"
          />
        </label>
        <div className="button-row">
          <button className="btn btn-primary" onClick={saveSettings} disabled={saving}>
            {saving ? "Saving..." : "Save settings"}
          </button>
        </div>
      </div>
    </div>
  );
}
