import { processSurveyAlerts } from "@/lib/alert-delivery";
import { after, NextRequest, NextResponse } from "next/server";
import { clearPatientSession } from "@/lib/auth";
import { requirePatient, patientError } from "@/lib/patient-access";
import { completeSession } from "@/lib/complete-session";
import { validatePostSurvey, SurveyValidationError } from "@/lib/survey-validation";
import { readJsonLimited } from "@/lib/request-body";
export const maxDuration = 60;
export async function POST(req: NextRequest) {
  try {
    const { session } = await requirePatient(req, true);
    const answers = validatePostSurvey(await readJsonLimited(req, 8192));
const result = await completeSession(session, answers);
    // Alert creation and all provider calls run after the participant response. The
    // durable pending flag makes scheduler/DB/provider failures visible and retryable.
    if (result.survey.alertDispatchPending) {
      try { after(async () => { try { await processSurveyAlerts(result.survey.id); } catch { console.error("Alert processing remains pending."); } }); }
      catch { console.error("Alert processing could not be scheduled; retained for retry."); }
    }
    const response = NextResponse.json({ ok: true }, { headers: { "Cache-Control": "private, no-store" } });
    clearPatientSession(response);
    return response;
  } catch (error) {
    if (error instanceof SurveyValidationError) return NextResponse.json({ error: error.message }, { status: 400 });
    return patientError(error);
  }
}
