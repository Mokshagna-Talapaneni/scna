import { requireAdminPage } from "@/lib/admin-access";
import ClientPage from "./ClientPage";
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requireAdminPage(`/admin/codes/${id}`);
  return <ClientPage />;
}
