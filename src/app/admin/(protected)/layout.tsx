import { ReactNode } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getAdminSessionFromCookies } from "@/lib/auth";
import { AdminLogoutBar } from "@/components/AdminLogoutBar";

type Props = { children: ReactNode };

export default async function AdminProtectedLayout({ children }: Props) {
  const store = await cookies();
  const session = getAdminSessionFromCookies(store);
  if (!session) {
    redirect("/admin/login");
  }
  return (
    <div className="admin-shell">
      <div className="admin-shell-inner">
        <AdminLogoutBar />
        {children}
      </div>
    </div>
  );
}
