import Image from "next/image";
import type { ReactNode } from "react";
import type { InstructionStep } from "@/lib/instruction-steps";
export function InstructionStepContent({ step, codePanel }: { step: InstructionStep; codePanel?: ReactNode }) {
  return <div className="instructions-layout">
    <div className="instructions-text"><h2 className="step-title">{step.title}</h2>
      {step.description && <p className="step-body">{step.description}</p>}
      {step.bullets && <ul className="step-list">{step.bullets.map((item, i) => <li key={i}>{item}</li>)}</ul>}
      {codePanel}
    </div>
    <div className="instructions-image-wrapper"><div className="instructions-image-frame">
      <Image src={step.image} alt={step.imageAlt} fill sizes="(max-width: 800px) calc(100vw - 80px), (max-width: 1150px) 520px, 400px" className="instructions-image" />
    </div></div>
  </div>;
}
