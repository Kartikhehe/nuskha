"use client";
import { useState } from "react";

const states = [
  {
    chip: "≈ 1 tsp",
    kind: "estimate",
    label: "Estimate",
    text: "She said “thoda sa ghee”. Nuskha read the spoon in the frame at 2:14 and wrote down its best guess, marked as a guess.",
  },
  {
    chip: "1 tsp",
    kind: "learned",
    label: "Learned",
    text: "Her “thoda sa” of ghee has been confirmed twice before, so Nuskha uses her own measure instead of a generic one.",
  },
  {
    chip: "1 tsp ✓",
    kind: "confirmed",
    label: "Confirmed",
    text: "She answered by voice: “ek chhota chammach”. The amount is now hers, with her voice attached.",
  },
] as const;

/** A small, illustrative walk through how one vague measure firms up. */
export function ThodaChip() {
  const [i, setI] = useState(0);
  const s = states[i];
  return (
    <figure className="thoda-demo">
      <p className="thoda-line">
        <span lang="hi">थोड़ा सा घी</span> · thoda sa ghee{" "}
        <button
          className={"chip measure-chip " + s.kind}
          onClick={() => setI((i + 1) % states.length)}
          aria-describedby="thoda-text"
        >
          {s.chip}
        </button>
      </p>
      <ol className="thoda-steps" aria-label="How a measure firms up">
        {states.map((x, n) => (
          <li key={x.kind} className={n === i ? "on" : ""}>
            <button onClick={() => setI(n)} aria-pressed={n === i}>
              {x.label}
            </button>
          </li>
        ))}
      </ol>
      <figcaption id="thoda-text" aria-live="polite">
        {s.text}
      </figcaption>
      <small className="muted">Illustration. Tap the measure.</small>
    </figure>
  );
}
