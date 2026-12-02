import { requireAdminPage } from "@/lib/admin-access";
import type { ReactNode } from "react";
export default async function RestrictedLayout({ children }: { children: ReactNode }) {
  await requireAdminPage("/admin/knowledge", ["ADMIN"]);
  return children;
}
