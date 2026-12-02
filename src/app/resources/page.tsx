export default function ResourcesPage() {
  return (
    <div>
      <h1 className="page-title">Study Information Repository</h1>
      <p className="page-subtitle">
        Quick explanations and trusted links related to tDCS and this study.
      </p>

      <section id="faq" className="stacked-form">
        <h2 className="section-title">Frequently Asked Questions & Answers</h2>
        <p className="page-subtitle">
          This section contains short, plain-language answers to common questions.
        </p>
        <ul className="step-list">
          <li>What if I forget my PIN? Contact the study team.</li>
          <li>Can I do multiple sessions in one day? Follow the study team’s guidance.</li>
          <li>What if I feel discomfort? Stop and contact the study team.</li>
        </ul>
      </section>

      <section id="what-is-tdcs" className="stacked-form">
        <h2 className="section-title">What is tDCS?</h2>
        <p className="step-body">
          Transcranial direct current stimulation (tDCS) is a non-invasive technique that
          delivers a low electrical current through the scalp to targeted brain regions.
        </p>
      </section>

      <section id="why-tdcs" className="stacked-form">
        <h2 className="section-title">Why tDCS for pain?</h2>
        <p className="step-body">
          This study explores whether tDCS can help manage pain by modulating brain activity.
        </p>
      </section>

      <section id="what-to-expect" className="stacked-form">
        <h2 className="section-title">What should I expect?</h2>
        <ul className="step-list">
          <li>Follow the on-screen instructions step by step.</li>
          <li>You may feel mild tingling or warmth during stimulation.</li>
          <li>Complete the short survey after finishing your session.</li>
        </ul>
      </section>

      <section id="links" className="stacked-form">
        <h2 className="section-title">Links to resources</h2>
        <p className="page-subtitle">Your study team can add more links here as needed.</p>
        <ul className="step-list">
          <li>
            <a href="#" aria-disabled="true">
              Study overview (link placeholder)
            </a>
          </li>
          <li>
            <a href="#" aria-disabled="true">
              tDCS safety guidelines (link placeholder)
            </a>
          </li>
          <li>
            <a href="#" aria-disabled="true">
              Research articles and publications (link placeholder)
            </a>
          </li>
        </ul>
      </section>
    </div>
  );
}
