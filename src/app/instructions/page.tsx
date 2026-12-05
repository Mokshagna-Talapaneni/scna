"use client";

import { useRouter } from "next/navigation";
import Image from "next/image";
import { useEffect, useState, type ReactNode } from "react";
import RecordingWidget from "@/components/RecordingWidget";
import { useRequirePatientSession } from "@/hooks/useRequirePatientSession";

type InstructionStep = {
  title: string;
  description?: string;
  bullets?: ReactNode[];
  image: string;
  imageAlt: string;
};

const STEPS: InstructionStep[] = [
  {
    title: "Step 1: Open the SNAPpad",
    description: "Use the easy-tear tab to open the SNAPpad.",
    image: "/tdcs/step1_open_snappad.png",
    imageAlt: "Open the SNAPpad using the easy-tear tab.",
  },
  {
    title: "Step 2: Attach the SNAPpad to the tDCS cap",
    bullets: [
      "Take the tDCS cap out of the bag.",
      "Attach the sponge to the tDCS cap snap connector using the metal end of the sponge.",
      "There are 2 snap connectors on the cap, so 2 sponges will be used.",
    ],
    image: "/tdcs/step2_attach_snappad_cap.png",
    imageAlt: "Attach the SNAPpad sponges to the tDCS cap snap connectors.",
  },
  {
    title: "Step 3: Ensure the sponges are placed properly",
    bullets: [
      "Ensure the circular sponge retainers are matched with the circular holes in the tDCS cap.",
    ],
    image: "/tdcs/step3_sponges_placed.png",
    imageAlt: "Sponges aligned with circular retainers on the tDCS cap.",
  },
  {
    title: "Step 4: Wear the cap",
    bullets: [
      "Wear the strap on the back of your head.",
      "Each sponge should be located on its designated location (top of the head and front of the head).",
      "A white triangle next to the “front” sponge should be pointed down towards the nose.",
    ],
    image: "/tdcs/step4_wear_cap.png",
    imageAlt: "Participant wearing the tDCS cap in the correct position.",
  },
  {
    title: "Step 5: Connect the cap and tDCS remote",
    bullets: [
      "Connect the red wire into the red port.",
      "Connect the black wire into the black port.",
    ],
    image: "/tdcs/step5_connect_cap_remote.png",
    imageAlt: "Red and black wires connected from cap to tDCS remote.",
  },
  {
    title: "Step 6: Turn on the tDCS remote",
    bullets: [
      "Hold the power button for 5 seconds to turn on the tDCS remote.",
      "Press any key to get to the main menu.",
      "Choose option 1 for stimulation.",
    ],
    image: "/tdcs/step6_turn_on_remote.png",
    imageAlt: "Turning on the tDCS remote and selecting stimulation.",
  },
  {
    title: "Step 7: Check stimulation quality",
    bullets: [
      "The remote will now tell you the connection quality of the sponge with your head.",
      "There are 3 possible readings: poor, moderate, and good.",
      "Ensure the stimulation quality is either moderate or good to continue.",
      "Once it is either moderate or good, press the # key.",
    ],
    image: "/tdcs/step7_check_quality.png",
    imageAlt: "Remote showing stimulation connection quality.",
  },
  {
    title: "Step 8: What to do if connection quality is poor",
    bullets: [
      "If connection quality is poor, move hair from under the sponge out.",
      "This will increase the area of contact between the skin and sponge.",
    ],
    image: "/tdcs/step8_poor_quality_hair.png",
    imageAlt: "Adjusting hair under the sponge to improve connection quality.",
  },
  {
    title: "Step 9: Enter the unique DOS code",
    bullets: [
      "Today’s Code is automatically assigned to you.",
      "Enter the 6-digit code followed by the # key (e.g. 123456#).",
    ],
    image: "/tdcs/step9_enter_dos_code.png",
    imageAlt: "Entering a unique 6-digit DOS code on the remote.",
  },
  {
    title: "Step 10: Start the stimulation",
      bullets: [
        "A blue box should now appear. Press any key to continue.",
        "You should now see a 20-minute timer appear.",
        "This is how you know the stimulation is proceeding properly.",
        <strong key="contact-warning">
          If the stimulation suddenly stops, fails to operate, or if you are prompted to restart the session with a new
          code, please contact the study team immediately before proceeding.
        </strong>,
      ],
      image: "/tdcs/step10_start_stimulation.png",
      imageAlt: "Remote showing a 20-minute stimulation timer.",
    },
  {
    title: "Step 11: End the stimulation",
    bullets: [
      "A blue box will appear once the 20-minute timer counts down to 0.",
      "Press any button EXCEPT the power button to turn the remote off.",
    ],
    image: "/tdcs/step11_end_stimulation.png",
    imageAlt: "Screen showing that stimulation has ended.",
  },
];

const START_STIM_INDEX = 9; // zero-based index: Step 10

export default function InstructionsPage() {
  const [progressLoaded, setProgressLoaded] = useState(false);
  const [failedStep, setFailedStep] = useState<number | null>(null);
  const [currentStep, setCurrentStep] = useState(0);
  const router = useRouter();
  const [codeStatus, setCodeStatus] = useState<{
    code: string | null;
    status: "loading" | "assigned" | "not_assigned" | "no_code_available" | "unauthenticated" | "error";
    message?: string;
    codeId?: string;
  }>({
    code: null,
    status: "loading",
  });
  const [isRequestingCode, setIsRequestingCode] = useState(false);
  const [showConfirmRefresh, setShowConfirmRefresh] = useState(false);
  const [showContactModal, setShowContactModal] = useState(false);
  const [contactMessage, setContactMessage] = useState("");
  const [contactLoading, setContactLoading] = useState(false);
  const [contactResult, setContactResult] = useState<string | null>(null);
  const [contactError, setContactError] = useState<string | null>(null);
  const [recordingLatched, setRecordingLatched] = useState(true);
  const [recordingAllowed, setRecordingAllowed] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [stepError, setStepError] = useState<string | null>(null);
  const [savingStep, setSavingStep] = useState(false);
  const checking = useRequirePatientSession();

  const step = STEPS[currentStep];
  const isFirst = currentStep === 0;
  const isLast = currentStep === STEPS.length - 1;
  const isTodayCodeStep = currentStep === 8; // zero-based index for step 9
  const isRecordingActive = recordingLatched && recordingAllowed;

  const enterStep = async (index: number) => {
    if (savingStep || finishing) return;
    setSavingStep(true); setStepError(null); setFailedStep(index);
    try {
      const response = await fetch("/api/patient/session", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ event: "STEP", step: index }) });
      if (!response.ok) throw new Error((await response.json()).error || "Unable to save session progress.");
      setCurrentStep(index); setFailedStep(null);
    } catch (error) { setStepError((error as Error).message); }
    finally { setSavingStep(false); }
  };
  const finishInstructions = async () => {
    setSavingStep(true); setStepError(null);
    try {
      const response = await fetch("/api/patient/session", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ event: "FINISH" }) });
      if (!response.ok) throw new Error((await response.json()).error || "Unable to save session progress.");
      router.replace("/survey");
    } catch (error) { setStepError((error as Error).message); setFinishing(false); }
    finally { setSavingStep(false); }
  };
  const goNext = async () => {
    if (checking || !progressLoaded || savingStep || finishing) return;
    if (!isLast) await enterStep(currentStep + 1);
    else if (!recordingAllowed || !recordingLatched) await finishInstructions();
    else { setFinishing(true); setRecordingLatched(false); }
  };
  const loadProgress = async () => {
    setStepError(null);
    try {
      const response = await fetch("/api/patient/session", { cache: "no-store" });
      const session = await response.json();
      if (!response.ok) throw new Error(session.error || "Unable to load session.");
      if (session.resumePath !== "/instructions") { router.replace(session.resumePath || "/consent"); return; }
      setCurrentStep(session.instructionStep ?? 0); setRecordingAllowed(session.videoConsent === true); setProgressLoaded(true);
    } catch (error) { setStepError((error as Error).message); }
  };
  useEffect(() => { void loadProgress(); /* Load server-owned progress once per page visit. */
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const goBack = () => { if (!isFirst) void enterStep(currentStep - 1); };

  const skipToStartStimulation = () => {
    void enterStep(START_STIM_INDEX);
  };

  const contactTeam = () => {
    setContactError(null);
    setContactMessage("");
    setShowContactModal(true);
  };

  const sendContactMessage = async () => {
    if (!contactMessage.trim()) {
      setContactError("Please enter your message.");
      return;
    }
    setContactLoading(true);
    setContactError(null);
    try {
      const res = await fetch("/api/patient/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: contactMessage.trim() }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.error || "Unable to send message.");
      }
      setShowContactModal(false);
      setContactResult(json.email === "sent" && json.sms === "sent" ? "Your message was sent to the study team." : `Your message was sent. If this is urgent, also call the study team at ${json.phone || "the study contact number"}.`);
    } catch (err) {
      setContactError((err as Error).message);
    } finally {
      setContactLoading(false);
    }
  };

  const fetchTodayCode = async (opts?: { assignIfMissing?: boolean; refresh?: boolean }) => {
    const { assignIfMissing = false, refresh = false } = opts || {};
    const method = refresh ? "PATCH" : assignIfMissing ? "POST" : "GET";
    setIsRequestingCode(assignIfMissing || refresh);
    try {
      const res = await fetch("/api/patient/code", { method, ...(refresh ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify({ codeId: codeStatus.codeId }) } : {}) });
      const json = await res.json().catch(() => ({}));

      if (res.status === 401) {
        setCodeStatus({
          code: null,
          status: "unauthenticated",
          message: "Please log in to view your code.",
        });
        return;
      }

      if (!res.ok) {
        throw new Error(json?.error || "Unable to fetch today's code.");
      }

      setCodeStatus({
        code: json.code ?? null,
        codeId: json.codeId,
        status: json.status ?? "assigned",
        message:
          json.status === "assigned"
            ? "Today’s Code is ready."
            : json.status === "no_code_available"
              ? "No code is available right now. Contact the study team."
              : undefined,
      });
    } catch (err) {
      setCodeStatus({
        code: null,
        status: "error",
        message: (err as Error).message,
      });
    } finally {
      setIsRequestingCode(false);
    }
  };

  useEffect(() => {
    fetchTodayCode();
    // Initial load; refresh requests explicitly pass the latest displayed code ID.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const renderTodayCodePanel = () => {
    return (
      <div className="code-panel">
        <div className="code-panel-header">
          <div>
            <p className="code-panel-label">Today’s Code</p>
            <p className="code-panel-status">
              {codeStatus.status === "loading" && "Checking your code..."}
              {codeStatus.status === "assigned" && "Today’s Code assigned"}
              {codeStatus.status === "not_assigned" && "No code assigned yet"}
              {codeStatus.status === "no_code_available" && "No code available—contact study team"}
              {codeStatus.status === "unauthenticated" && "Please log in again"}
              {codeStatus.status === "error" && "Unable to load code"}
            </p>
          </div>
          <div className="pill-group">
            <button
              type="button"
              className="pill-button pill-button-primary"
              onClick={() => setShowConfirmRefresh(true)}
              disabled={isRequestingCode || codeStatus.status === "loading"}
            >
              Get new code
            </button>
          </div>
        </div>

        <div className="code-panel-body">
          {codeStatus.status === "assigned" && codeStatus.code ? (
            <div className="code-value">{codeStatus.code}</div>
          ) : (
            <div className="code-placeholder">Code not available</div>
          )}
          {codeStatus.message && <p className="code-hint">{codeStatus.message}</p>}
          {(codeStatus.status === "not_assigned" || codeStatus.status === "no_code_available") && (
            <p className="code-hint">
              If you do not see a code, please contact the study team before proceeding.
            </p>
          )}
        </div>
      </div>
    );
  };

  if (!progressLoaded) return <section className="instructions-panel"><h1>Instructions</h1>{stepError ? <><p role="alert">{stepError}</p><button onClick={loadProgress}>Retry</button></> : <p role="status">Loading your session…</p>}</section>;

  return (
    <div className="instructions-root">
      {contactResult && <p role="status">{contactResult}</p>}
      <div className="instructions-shell">
        <aside className="instructions-island">
          <RecordingWidget active={isRecordingActive && !checking} preview={recordingAllowed && !checking} onFinished={() => { if (finishing) void finishInstructions(); }} />
        </aside>

        <div className="instructions-panel">
          {/* Top-right buttons like in the prototype: emergency + skip */}
          <div className="instructions-top-bar">
            <button
              type="button"
              className="pill-button pill-button-secondary"
              onClick={skipToStartStimulation}
            >
              Skip to “Start Stimulation”
            </button>

            <button
              type="button"
              className="pill-button pill-button-primary"
              onClick={contactTeam}
            >
              Contact Study Team
            </button>
          </div>

          <div className="instructions-header">
            <h1 className="page-title">tDCS Instructions</h1>
            {stepError && <p role="alert">⚠ {stepError} <button onClick={() => failedStep !== null ? enterStep(failedStep) : finishInstructions()}>Retry</button></p>}
            {finishing && <p role="status">Finishing the recording before opening the survey…</p>}
            <p className="step-header">
              Step {currentStep + 1} of {STEPS.length}
            </p>
          </div>

          <div className="instructions-layout">
            <div className="instructions-text">
              <h2 className="step-title">{step.title}</h2>

              {step.description && (
                <p className="step-body">{step.description}</p>
              )}

              {step.bullets && (
                <ul className="step-list">
                  {step.bullets.map((item, i) => (
                    <li key={i}>{item}</li>
                  ))}
                </ul>
              )}

              {isTodayCodeStep && renderTodayCodePanel()}
            </div>

            <div className="instructions-image-wrapper">
              <div className="instructions-image-frame">
                <Image
                  src={step.image}
                  alt={step.imageAlt}
                  fill
                  sizes="(max-width: 768px) 100vw, 45vw"
                  className="instructions-image"
                />
              </div>
            </div>
          </div>

          <div className="button-row">
            <button
              type="button"
              className="btn btn-outline"
              disabled={isFirst || savingStep || finishing}
              onClick={goBack}
            >
              Back
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={checking || savingStep || finishing}
              onClick={goNext}
            >
              {isLast ? "Go to Survey" : "Next"}
            </button>
          </div>
        </div>
      </div>

      {showConfirmRefresh && (
        <div className="modal-backdrop">
          <div className="modal">
            <h3 className="section-title">Get a new code?</h3>
            <p className="page-subtitle">
              Your current code will be marked as used and a new code will be assigned. Continue?
            </p>
            <div className="button-row">
              <button className="btn btn-outline" onClick={() => setShowConfirmRefresh(false)}>
                Cancel
              </button>
              <button
                className="btn btn-primary"
                onClick={async () => {
                  setShowConfirmRefresh(false);
                  await fetchTodayCode({ refresh: true });
                }}
              >
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}

      {showContactModal && (
        <div className="modal-backdrop">
          <div className="modal">
            <h3 className="section-title">Contact Study Team</h3>
            <p className="page-subtitle">
              Please describe your issue. This will be sent to the study team via email and SMS.
            </p>
            <div className="form-field">
              <label className="form-label">
                Message
                <textarea
                  rows={4}
                  className="form-input"
                  placeholder="Describe the issue or urgent question..."
                  value={contactMessage}
                  onChange={(e) => setContactMessage(e.target.value)}
                />
              </label>
              {contactError && <p className="form-error">{contactError}</p>}
            </div>
            <div className="button-row">
              <button
                className="btn btn-outline"
                onClick={() => setShowContactModal(false)}
                disabled={contactLoading}
              >
                Cancel
              </button>
              <button className="btn btn-primary" onClick={sendContactMessage} disabled={contactLoading}>
                {contactLoading ? "Sending..." : contactError ? "Retry" : "Send message"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
