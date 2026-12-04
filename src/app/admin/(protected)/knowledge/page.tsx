import { requireAdminPage } from "@/lib/admin-access";
import ClientPage from "./ClientPage";
export default async function Page() {
  await requireAdminPage("/admin/knowledge", ["ADMIN"]);
  return <ClientPage />;
}
