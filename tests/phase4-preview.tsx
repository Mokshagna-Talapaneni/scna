// Actual UI components with fake services supplied by the local-only harness.
// No production preview route or participant data is exposed.
import { AppFrame } from "../src/components/AppFrame";
import AdminLayout from "../src/app/admin/(protected)/layout";
import Dashboard from "../src/app/admin/(protected)/page";
import SessionFilters from "../src/app/admin/(protected)/activity/ClientPage";
import ChatFilters from "../src/app/admin/(protected)/chatlogs/ClientPage";
import Filters from "../src/app/admin/(protected)/surveys/ClientPage";
import Camera from "../src/app/video-recording-start/page";
import Login from "../src/app/login/page";
import Consent from "../src/app/consent/page";
import Before from "../src/app/before-treatment-survey/page";
import Survey from "../src/app/survey/page";
import Exit from "../src/app/exit/page";
import { InstructionStepContent } from "../src/components/InstructionStepContent";
import { INSTRUCTION_STEPS } from "../src/lib/instruction-steps";
export async function preview(kind: "admin" | "camera" | "login" | "instructions" | "filters" | "consent" | "before" | "survey" | "exit", step = 0) {
  const content = kind === "admin" ? await AdminLayout({ children: await Dashboard() }) : kind === "filters" ? await AdminLayout({ children: step === 1 ? <SessionFilters /> : step === 2 ? <ChatFilters /> : <Filters /> })
    : kind === "camera" ? <Camera /> : kind === "consent" ? <Consent /> : kind === "before" ? <Before /> : kind === "survey" ? <Survey /> : kind === "exit" ? <Exit />
    : kind === "instructions" ? <div className="instructions-root"><div className="instructions-shell">
      <aside className="instructions-island"><div className="recording-widget"><p>○ Recording pending</p><p>Fake-data layout preview</p></div></aside>
      <div className="instructions-panel"><h1 className="page-title">tDCS Instructions</h1><p className="step-header">Step {step + 1} of {INSTRUCTION_STEPS.length}</p><InstructionStepContent step={INSTRUCTION_STEPS[step]} /><div className="button-row"><button>Back</button><button>Next</button></div></div>
    </div></div> : <Login />;
  return <AppFrame>{content}</AppFrame>;
}
