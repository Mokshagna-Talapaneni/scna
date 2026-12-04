import { consentNotConfigured, CONSENT_CONFIGURATION_ERROR } from "@/lib/consent";
import { requirePatientPage } from "@/lib/patient-access";
import type { ReactNode } from "react";
export const dynamic = "force-dynamic";
export default async function PatientLayout({ children }: { children: ReactNode }) {
  await requirePatientPage("consent");
  if (consentNotConfigured()) return <p role="alert">{CONSENT_CONFIGURATION_ERROR}</p>;
  return children;
}
