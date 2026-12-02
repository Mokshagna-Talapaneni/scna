import { NextRequest, NextResponse } from "next/server";
import { clearPatientSession } from "@/lib/auth";
import { requirePatient, patientError } from "@/lib/patient-access";
import { completeSession } from "@/lib/complete-session";
import { validatePostSurvey, SurveyValidationError } from "@/lib/survey-validation";
import { readJsonLimited } from "@/lib/request-body";
export async function POST(req: NextRequest) {
  try {
    const { session } = await requirePatient(req, true);
    const answers = validatePostSurvey(await readJsonLimited(req, 8192));
    await completeSession(session, answers);
    const response = NextResponse.json({ ok: true }, { headers: { "Cache-Control": "private, no-store" } });
    clearPatientSession(response);
    return response;
  } catch (error) {
    if (error instanceof SurveyValidationError) return NextResponse.json({ error: error.message }, { status: 400 });
    return patientError(error);
  }
}
