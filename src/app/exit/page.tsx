export default function ExitPage() {
  return (
    <div>
      <h1 className="page-title">Session Complete</h1>
      <p className="page-subtitle">
        Thank you for completing your session. Please follow the instructions below
        before you leave.
      </p>

      <div className="scroll-box">
        <p style={{ marginBottom: "0.75rem", fontSize: "1.05rem" }}>
          1) Turn off the stimulation device and remove the electrodes.
        </p>
        <p style={{ marginBottom: "0.75rem", fontSize: "1.05rem" }}>
          2) Clean your skin and store all equipment as instructed by your clinician.
        </p>
        <p style={{ marginBottom: "0.75rem", fontSize: "1.05rem" }}>
          3) If you experience discomfort, dizziness, or any concerning symptoms,
          contact your clinician or emergency services.
        </p>
        <p style={{ marginBottom: "0.75rem", fontSize: "1.05rem" }}>
          4) You may now close this page.
        </p>
      </div>
    </div>
  );
}
