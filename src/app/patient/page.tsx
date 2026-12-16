import Link from "next/link";
import { redirect } from "next/navigation";
import { getPatientSession } from "@/lib/auth";
import { PatientAccessError, requirePatientIdentity } from "@/lib/patient-access";
import { getTodayAssignmentForPatient } from "@/lib/patientCode";

export const dynamic = "force-dynamic";

export default async function PatientHomePage() {
  let session;
  try {
    session = await requirePatientIdentity(await getPatientSession());
  } catch (error) {
    if (error instanceof PatientAccessError) redirect("/login");
    throw error;
  }
  const assignment = await getTodayAssignmentForPatient(session.patientRecordId);
  const completed = assignment?.status === "REDEEMED" || Boolean(assignment?.sessionCompletedAt);

  return (
    <section>
      <h1 className="page-title">You're signed in</h1>
      <p className="page-subtitle">
        {completed
          ? "You have already completed today's session. Thank you!"
          : "No session code is available right now. Please contact the study team."}
      </p>
      <Link href="/login" className="btn btn-outline">Back to Patient Login</Link>
    </section>
  );
}
