"use client";
import { useEffect, useRef } from "react";
import "@/styles/recording.css";

const INK = "#2b1d14",
  GAJAR = "#ae401a",
  CARROT = "#e89e53",
  KESAR = "#e9a23b",
  SKIN = "#c98b5e",
  WASH = "#f5eddf",
  STEEL = "#d9d3c6";
const HIDDEN_KEY = "nuskha-coach-hidden";

function Art({ children }: { children: React.ReactNode }) {
  return (
    <svg
      className="rec-art"
      viewBox="0 0 160 100"
      aria-hidden="true"
      focusable="false"
    >
      <g
        fill="none"
        stroke={INK}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {children}
      </g>
    </svg>
  );
}

function PhoneOnStand() {
  return (
    <Art>
      <path d="M80 80 62 97M80 80l18 17M80 80v17" />
      <rect x="73" y="74" width="14" height="6" rx="1.5" fill={STEEL} />
      <rect x="28" y="9" width="104" height="66" rx="9" fill="#fffdf8" />
      <rect x="37" y="15" width="86" height="54" rx="3" fill={WASH} />
      <circle cx="32.5" cy="42" r="1.4" fill={INK} />
      <g stroke={GAJAR} strokeWidth="2.4">
        <path d="M41 24v-5h6M119 24v-5h-6M41 60v5h6M119 60v5h-6" />
      </g>
      <path d="M68 34c-3-4 3-6 0-10m12 9c-3-5 3-7 0-12" strokeWidth="1.4" />
      <path d="M52 46q28 26 56 0Z" fill="#41503f" />
      <ellipse cx="80" cy="46" rx="28" ry="5" fill={CARROT} />
      <path d="M52 44c-6-2-8 4-3 6M108 44c6-2 8 4 3 6" />
      <path d="m93 25-13 20" strokeWidth="2.4" />
      <ellipse
        cx="94"
        cy="24"
        rx="7"
        ry="4.5"
        fill={SKIN}
        transform="rotate(-30 94 24)"
      />
      <ellipse cx="113" cy="42" rx="5" ry="4" fill={SKIN} />
    </Art>
  );
}

function ShowTheKatori() {
  return (
    <Art>
      <rect x="6" y="38" width="40" height="26" rx="5" fill="#fffdf8" />
      <rect x="11" y="42" width="30" height="18" rx="2" fill={WASH} />
      <circle cx="8.6" cy="51" r="1" fill={INK} />
      <path d="M50 51h24" strokeDasharray="3 4" strokeWidth="1.6" />
      <path d="M86 98 92 68h20l6 30" fill={GAJAR} />
      <ellipse cx="102" cy="64" rx="13" ry="7" fill={SKIN} />
      <path d="M90 60c-3-4-1-8 3-6" fill={SKIN} />
      <path d="M82 40h40q-4 18-20 18T82 40Z" fill={KESAR} />
      <ellipse cx="102" cy="40" rx="20" ry="3.5" fill="#f3c77b" />
      <path d="M119 12h32a7 7 0 0 1 7 7v8a7 7 0 0 1-7 7h-20l-8 7 1-7h-5a7 7 0 0 1-7-7v-8a7 7 0 0 1 7-7Z" />
      <text x="135" y="26" textAnchor="middle" fill={INK} stroke="none">
        ek katori
      </text>
    </Art>
  );
}

function KeepNoiseAway() {
  return (
    <Art>
      <rect x="6" y="50" width="40" height="26" rx="5" fill="#fffdf8" />
      <rect x="11" y="54" width="30" height="18" rx="2" fill={WASH} />
      <circle cx="8.6" cy="63" r="1" fill={INK} />
      <path d="M26 76v10M18 90h16" />
      <path
        d="M54 58h36M54 58l6-4m-6 4 6 4M90 58l-6-4m6 4-6 4"
        stroke={GAJAR}
        strokeWidth="2.2"
      />
      <circle cx="136" cy="22" r="14" fill="#fffdf8" />
      <g fill={STEEL}>
        <ellipse cx="136" cy="14" rx="4" ry="8" />
        <ellipse
          cx="136"
          cy="14"
          rx="4"
          ry="8"
          transform="rotate(120 136 22)"
        />
        <ellipse
          cx="136"
          cy="14"
          rx="4"
          ry="8"
          transform="rotate(240 136 22)"
        />
      </g>
      <circle cx="136" cy="22" r="2.5" fill={INK} />
      <path d="M136 36v8M128 45h16" />
      <path d="M118 53c-3-4 3-6 0-10m8 9c-3-4 3-6 0-10" strokeWidth="1.4" />
      <path d="M102 64h38v20a6 6 0 0 1-6 6h-26a6 6 0 0 1-6-6Z" fill={STEEL} />
      <path d="M99 64h44" strokeWidth="3" />
      <rect x="119" y="55" width="5" height="9" rx="1.5" fill={INK} />
      <path d="M143 64h14" strokeWidth="4" stroke={INK} />
    </Art>
  );
}

const tips = [
  {
    art: <PhoneOnStand />,
    title: "Phone sideways, on a stand",
    text: "Prop the phone sideways against a steel dabba or a stand. Keep the kadhai and Dadi’s hands in the frame from start to finish.",
  },
  {
    art: <ShowTheKatori />,
    title: "Show the katori once",
    text: "When she first measures, hold the katori or spoon up to the camera and say what it is. Then “one katori” means something.",
  },
  {
    art: <KeepNoiseAway />,
    title: "Fan and cooker away from the mic",
    text: "Switch off the fan near the phone and put the pressure cooker on the far burner. Her voice is the recipe, so don’t let the whistle win.",
  },
];

export function RecordingCoach() {
  const details = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    try {
      if (details.current && localStorage.getItem(HIDDEN_KEY) === "1")
        details.current.open = false;
    } catch {
      // Storage can be unavailable in private mode; the coach just stays open.
    }
  }, []);

  function remember(event: React.SyntheticEvent<HTMLDetailsElement>) {
    try {
      if (event.currentTarget.open) localStorage.removeItem(HIDDEN_KEY);
      else localStorage.setItem(HIDDEN_KEY, "1");
    } catch {
      // Ignore storage failures.
    }
  }

  return (
    <details ref={details} className="rec-coach" open onToggle={remember}>
      <summary>
        <span className="eyebrow">
          <i /> BEFORE YOU RECORD
        </span>
        <h2>How to record Dadi</h2>
        <span className="rec-coach-hint muted">
          Three small things that make a better recipe.
        </span>
      </summary>
      <ol className="rec-coach-cards">
        {tips.map((tip, i) => (
          <li key={tip.title} className="rec-coach-card">
            {tip.art}
            <h3>
              <span className="rec-coach-num" aria-hidden="true">
                {i + 1}
              </span>
              {tip.title}
            </h3>
            <p>{tip.text}</p>
          </li>
        ))}
      </ol>
    </details>
  );
}
