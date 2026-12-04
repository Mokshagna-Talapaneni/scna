import { requireAdminLayout } from "@/lib/admin-access";
import type { ReactNode } from "react";
export default async function AlertSettingsLayout({ children }: { children: ReactNode }) {
  await requireAdminLayout(["ADMIN"]);
  return children;
}
