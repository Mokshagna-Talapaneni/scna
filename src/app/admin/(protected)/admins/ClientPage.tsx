"use client";

import { useAdminSession } from "@/components/AdminSessionContext";
import { formatStudyTime } from "@/lib/study-time";
import { useEffect, useState } from "react";

type AdminRow = {
  id: string;
  email: string;
  role: "ADMIN" | "SUB_ADMIN";
  name: string | null;
  createdAt: string;
  updatedAt: string;
};

export default function AdminAccountsPage() {
  const { timezone } = useAdminSession();
  const [admins, setAdmins] = useState<AdminRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({ email: "", password: "", name: "", role: "SUB_ADMIN" });
  const [formError, setFormError] = useState<string | null>(null);
  const [formLoading, setFormLoading] = useState(false);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: "success" | "error"; message: string } | null>(null);

  const fetchAdmins = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/admins");
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || "Unable to load admins.");
      setAdmins(json.admins || []);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAdmins();
  }, []);

  const submitAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!form.email || !form.password) {
      setFormError("Email and password are required.");
      return;
    }
    setFormLoading(true);
    try {
      const res = await fetch("/api/admin/admins", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || "Unable to create admin.");
      setToast({ type: "success", message: "Admin created." });
      setForm({ email: "", password: "", name: "", role: "SUB_ADMIN" });
      fetchAdmins();
    } catch (err) {
      setFormError((err as Error).message);
    } finally {
      setFormLoading(false);
    }
  };

  const deleteAdmin = async (id: string) => {
    try {
      const res = await fetch(`/api/admin/admins/${id}`, { method: "DELETE" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || "Unable to delete admin.");
      setToast({ type: "success", message: "Admin deleted." });
      fetchAdmins();
    } catch (err) {
      setToast({ type: "error", message: (err as Error).message });
    }
  };

  const changeRole = async (id: string, role: string) => {
    try {
      const response = await fetch(`/api/admin/admins/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ role }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Unable to change role.");
      setToast({ type: "success", message: "Role changed. This account must sign in again." });
      await fetchAdmins();
    } catch (error) { setToast({ type: "error", message: (error as Error).message }); }
  };

  const confirmDeleteEmail = confirmId ? admins.find((a) => a.id === confirmId)?.email : null;

  return (
    <div className="admin-page-container">
      {toast && <div className={`toast ${toast.type === "error" ? "toast-error" : "toast-success"}`}>{toast.message}</div>}
      {confirmId && (
        <div className="modal-backdrop">
          <div className="modal">
            <h3 className="section-title">Remove admin?</h3>
            <p className="page-subtitle">This will remove admin access for {confirmDeleteEmail || "this account"}.</p>
            <div className="button-row">
              <button className="btn btn-outline" onClick={() => setConfirmId(null)}>
                Cancel
              </button>
              <button
                className="btn btn-danger"
                onClick={() => {
                  if (confirmId) deleteAdmin(confirmId);
                  setConfirmId(null);
                }}
              >
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="admin-panel">
        <h1 className="page-title">Admin Accounts</h1>
        <p className="page-subtitle">Create or remove admin users. Make sure to keep at least one active admin.</p>

        <form className="stacked-form" onSubmit={submitAdmin}>
          <label className="form-label">
            Email
            <input
              className="form-input"
              type="email"
              value={form.email}
              onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
              required
            />
          </label>
          <label className="form-label">
            Password
            <input
              className="form-input"
              type="password" minLength={12} maxLength={72}
              value={form.password}
              onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
              required
            />
          </label>
          <label className="form-label">
            Name (optional)
            <input
              className="form-input"
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
            />
          </label>
          <label className="form-label">Role
            <select className="form-input" value={form.role} onChange={(e) => setForm((f) => ({ ...f, role: e.target.value }))}>
              <option value="SUB_ADMIN">SUB_ADMIN</option><option value="ADMIN">ADMIN</option>
            </select>
          </label>
          {formError && <p className="form-error">{formError}</p>}
          <div className="button-row">
            <button className="btn btn-primary" type="submit" disabled={formLoading}>
              {formLoading ? "Creating..." : "Create Admin"}
            </button>
          </div>
        </form>
      </div>

      <div className="admin-panel">
        <h2 className="section-title">Existing admins</h2>
        {loading && <p>Loading admins...</p>}
        {error && <p className="form-error">{error}</p>}
        <div className="table-wrapper sticky-header">
          <table className="simple-table zebra">
            <thead>
              <tr>
                <th>Email</th>
                <th>Name</th><th>Role</th>
                <th>Created</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {admins.map((a) => (
                <tr key={a.id}>
                  <td>{a.email}</td>
                  <td>{a.name || "—"}</td><td><select aria-label={`Role for ${a.email}`} value={a.role} onChange={(e) => changeRole(a.id, e.target.value)}><option value="SUB_ADMIN">SUB_ADMIN</option><option value="ADMIN">ADMIN</option></select></td>
                  <td>{formatStudyTime(a.createdAt, timezone)}</td>
                  <td>
                    <button className="pill-button pill-button-danger" onClick={() => setConfirmId(a.id)}>
                      Remove
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
