import { requirePatientPage } from "@/lib/patient-access";
import type { ReactNode } from "react";
export const dynamic = "force-dynamic";
export default async function PatientLayout({ children }: { children: ReactNode }) {
  await requirePatientPage("instructions");
  return children;
}
