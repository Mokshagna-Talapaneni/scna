import { ReactNode } from "react";
import { requireAdminPage } from "@/lib/admin-access";
import { getStudyTimezone } from "@/lib/patientCode";
import { AdminLogoutBar } from "@/components/AdminLogoutBar";
import { AdminSessionProvider } from "@/components/AdminSessionContext";
export const dynamic = "force-dynamic";
export default async function AdminProtectedLayout({ children }: { children: ReactNode }) {
  const session = await requireAdminPage("/admin");
  const timezone = await getStudyTimezone();
  return <AdminSessionProvider role={session.role} timezone={timezone}>
    <div className="admin-shell"><div className="admin-shell-inner">
      <AdminLogoutBar email={session.email} role={session.role} />
      {children}
    </div></div>
  </AdminSessionProvider>;
}
