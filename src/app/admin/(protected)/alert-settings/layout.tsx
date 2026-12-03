import { requireAdminPage } from "@/lib/admin-access";
import type { ReactNode } from "react";
export default async function AlertSettingsLayout({ children }: { children: ReactNode }) {
  await requireAdminPage("/admin/alert-settings", ["ADMIN"]);
  return children;
}
