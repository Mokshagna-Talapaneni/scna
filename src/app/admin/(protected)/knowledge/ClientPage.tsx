"use client";

import { useAdminSession } from "@/components/AdminSessionContext";
import { formatStudyTime } from "@/lib/study-time";
import { useEffect, useMemo, useState } from "react";

type SourceType = "TEXT" | "URL" | "PDF";

type KnowledgeDocument = {
  id: string;
  title: string;
  sourceType: SourceType;
  contentText: string | null;
  sourceUrl: string | null;
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
};

type FormState = {
  id?: string;
  title: string;
  sourceType: SourceType;
  contentText: string;
  sourceUrl: string;
  enabled: boolean;
};

const emptyForm: FormState = {
  title: "",
  sourceType: "TEXT",
  contentText: "",
  sourceUrl: "",
  enabled: true,
};

export default function KnowledgeAdminPage() {
  const { timezone } = useAdminSession();
  const [documents, setDocuments] = useState<KnowledgeDocument[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [indexing, setIndexing] = useState(false);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const selectedTitle = useMemo(
    () => documents.find((d) => d.id === form.id)?.title ?? null,
    [documents, form.id]
  );

  const loadDocuments = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/knowledge");
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || "Unable to load sources.");
      setDocuments(json.documents || []);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDocuments();
  }, []);

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    try {
      let res: Response;
      if (form.sourceType === "PDF" && pdfFile) {
        const formData = new FormData();
        if (form.id) formData.set("id", form.id);
        formData.set("title", form.title);
        formData.set("enabled", String(form.enabled));
        formData.set("file", pdfFile);
        res = await fetch("/api/admin/knowledge/upload", {
          method: "POST",
          body: formData,
        });
      } else {
        if (form.sourceType === "PDF" && !form.id) {
          throw new Error("Please choose a PDF file to upload.");
        }
        const payload: Record<string, unknown> = {
          ...form,
          sourceType: form.sourceType,
          contentText: form.sourceType === "TEXT" ? form.contentText : undefined,
          sourceUrl: form.sourceType === "URL" ? form.sourceUrl : undefined,
        };
        res = await fetch("/api/admin/knowledge", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
      }
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || "Unable to save source.");
      setToast("Saved.");
      setForm(emptyForm);
      setPdfFile(null);
      await loadDocuments();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
      setTimeout(() => setToast(null), 3000);
    }
  };

  const handleEdit = (doc: KnowledgeDocument) => {
    setForm({
      id: doc.id,
      title: doc.title,
      sourceType: doc.sourceType,
      contentText: doc.contentText ?? "",
      sourceUrl: doc.sourceUrl ?? "",
      enabled: doc.enabled,
    });
    setPdfFile(null);
  };

  const handleToggle = async (doc: KnowledgeDocument) => {
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/knowledge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: doc.id, title: doc.title, enabled: !doc.enabled }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || "Unable to update source.");
      await loadDocuments();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const triggerIndex = async (documentId?: string) => {
    setIndexing(true);
    setError(null);
    try {
      const res = await fetch("/api/rag/index", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          documentIds: documentId ? [documentId] : undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || "Unable to index sources.");
      setToast(
        documentId ? "Document re-indexed." : `Indexed ${json.details?.length ?? 0} documents.`
      );
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setIndexing(false);
      setTimeout(() => setToast(null), 3000);
    }
  };

  return (
    <div className="admin-stack">
      <div className="breadcrumb">
        <a href="/admin">← Back to Admin Home</a>
      </div>
      <h1 className="page-title">Knowledge Sources</h1>
      <p className="page-subtitle">
        Add or edit the study materials used by the chatbot. Text and PDF sources are indexed; URLs
        are stored as references.
      </p>

      <div className="admin-grid-2col">
        <div className="admin-panel">
          <div className="panel-header-row">
            <h2 className="section-title">
              {form.id ? `Edit: ${selectedTitle ?? "Draft"}` : "Add new source"}
            </h2>
            <button className="btn btn-outline" onClick={() => setForm(emptyForm)} disabled={saving}>
              New
            </button>
          </div>

          <div className="stacked-form">
            <label className="form-label">
              Title
              <input
                className="form-input"
                value={form.title}
                onChange={(e) => setForm((prev) => ({ ...prev, title: e.target.value }))}
                placeholder="e.g., Troubleshooting FAQ"
              />
            </label>

            <label className="form-label">
              Source type
              <select
                className="form-input"
                value={form.sourceType}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, sourceType: e.target.value as SourceType }))
                }
              >
                <option value="TEXT">Text (paste content)</option>
                <option value="URL">URL (reference only)</option>
                <option value="PDF">PDF (upload)</option>
              </select>
            </label>

            {form.sourceType === "TEXT" && (
              <label className="form-label">
                Content
                <textarea
                  rows={10}
                  value={form.contentText}
                  onChange={(e) => setForm((prev) => ({ ...prev, contentText: e.target.value }))}
                  placeholder="Paste the approved study material here."
                />
              </label>
            )}

            {form.sourceType === "URL" && (
              <label className="form-label">
                URL
                <input
                  className="form-input"
                  value={form.sourceUrl}
                  onChange={(e) => setForm((prev) => ({ ...prev, sourceUrl: e.target.value }))}
                  placeholder="https://example.com/article"
                />
              </label>
            )}

            {form.sourceType === "PDF" && (
              <label className="form-label">
                PDF file
                <input
                  className="form-input"
                  type="file"
                  accept="application/pdf"
                  onChange={(e) => setPdfFile(e.target.files?.[0] ?? null)}
                />
                {pdfFile && (
                  <span className="form-hint">Selected: {pdfFile.name}</span>
                )}
              </label>
            )}

            <label className="form-label" style={{ flexDirection: "row", alignItems: "center", gap: "0.5rem" }}>
              <input
                type="checkbox"
                checked={form.enabled}
                onChange={(e) => setForm((prev) => ({ ...prev, enabled: e.target.checked }))}
              />
              Enabled for retrieval
            </label>

            {error && <p className="form-error">{error}</p>}
            {toast && <div className="toast toast-success">{toast}</div>}

            <div className="button-row">
              <button className="btn btn-outline" onClick={() => triggerIndex(form.id)} disabled={!form.id || indexing}>
                {indexing ? "Indexing..." : "Re-index this"}
              </button>
              <button className="btn btn-primary" onClick={handleSave} disabled={saving}>
                {saving ? "Saving..." : form.id ? "Save changes" : "Add source"}
              </button>
            </div>
          </div>
        </div>

        <div className="admin-panel">
          <div className="panel-header-row">
            <h2 className="section-title">Existing sources</h2>
            <button className="btn btn-outline" onClick={() => triggerIndex()} disabled={indexing}>
              {indexing ? "Indexing..." : "Re-index all"}
            </button>
          </div>

          {loading ? (
            <p>Loading sources...</p>
          ) : (
            <div className="table-wrapper">
              <table className="simple-table zebra">
                <thead>
                  <tr>
                    <th>Title</th>
                    <th>Type</th>
                    <th>Status</th>
                    <th>Updated</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {documents.map((doc) => (
                    <tr key={doc.id}>
                      <td>{doc.title}</td>
                      <td>{doc.sourceType}</td>
                      <td>{doc.enabled ? "Enabled" : "Disabled"}</td>
                      <td>{formatStudyTime(doc.updatedAt, timezone)}</td>
                      <td className="table-actions">
                        <button className="btn btn-outline" onClick={() => handleEdit(doc)}>
                          Edit
                        </button>
                        <button className="btn btn-outline" onClick={() => triggerIndex(doc.id)} disabled={indexing}>
                          Index
                        </button>
                        <button className="btn btn-outline" onClick={() => handleToggle(doc)} disabled={saving}>
                          {doc.enabled ? "Disable" : "Enable"}
                        </button>
                      </td>
                    </tr>
                  ))}
                  {!documents.length && (
                    <tr>
                      <td colSpan={5}>No knowledge sources added yet.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
