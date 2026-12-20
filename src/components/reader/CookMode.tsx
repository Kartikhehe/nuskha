"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, X, Mic, MicOff, Timer } from "lucide-react";
import type { RecipeDoc } from "@/lib/recipe";
import { formatTime } from "@/lib/kitchen";
import { useT } from "@/lib/i18n";
import { usePrefs } from "@/lib/prefs";
import { Voice } from "./parts";

type Step = RecipeDoc["steps"][number];
type Recognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult:
    | ((e: {
        results: ArrayLike<ArrayLike<{ transcript: string }>> & {
          length: number;
        };
      }) => void)
    | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
  start(): void;
  stop(): void;
};
const recognitionCtor = () =>
  typeof window === "undefined"
    ? undefined
    : (((window as unknown as Record<string, unknown>).SpeechRecognition ??
        (window as unknown as Record<string, unknown>)
          .webkitSpeechRecognition) as (new () => Recognition) | undefined);
const forward = /\b(agla|aage|next|forward)\b|अगला|आगे/i,
  backward = /\b(peeche|pichhe|pichla|back|previous)\b|पीछे|पिछला/i;

export function CookMode({
  steps,
  cook,
  video,
  clip,
  cue,
  speak,
  onClose,
}: {
  steps: Step[];
  cook: string;
  video: React.ReactNode;
  clip: (s: Step) => React.ReactNode;
  cue: (s: Step) => React.ReactNode;
  speak?: (stepId: string, lang: "hi" | "en") => Promise<string>;
  onClose: () => void;
}) {
  const t = useT(),
    { lang } = usePrefs();
  const [step, setStep] = useState(0),
    [deadline, setDeadline] = useState<number | null>(null),
    [left, setLeft] = useState(0),
    [notice, setNotice] = useState(""),
    [listening, setListening] = useState(false);
  const panel = useRef<HTMLDivElement>(null),
    touch = useRef(0),
    recognition = useRef<Recognition | null>(null);
  const current = steps[step];
  const move = useCallback(
    (n: number) => {
      setStep((x) => Math.min(steps.length - 1, Math.max(0, x + n)));
      setDeadline(null);
    },
    [steps.length],
  );
  useEffect(() => {
    const prior = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    panel.current?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") move(1);
      if (e.key === "ArrowLeft") move(-1);
      if (e.key === "Escape") onClose();
      if (e.key === "Tab") {
        const focusable = panel.current?.querySelectorAll<HTMLElement>(
          "button:not(:disabled), video[controls]",
        );
        if (!focusable?.length) return;
        const first = focusable[0],
          last = focusable[focusable.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener("keydown", key);
    let lock: WakeLockSentinel | undefined,
      active = true;
    const wake = async () => {
      try {
        if (document.visibilityState === "visible" && navigator.wakeLock) {
          const next = await navigator.wakeLock.request("screen");
          if (active) lock = next;
          else await next.release();
        }
      } catch {}
    };
    void wake();
    document.addEventListener("visibilitychange", wake);
    return () => {
      active = false;
      document.body.style.overflow = prior;
      window.removeEventListener("keydown", key);
      document.removeEventListener("visibilitychange", wake);
      void lock?.release();
      recognition.current?.stop();
    };
  }, [move, onClose]);
  useEffect(() => {
    if (deadline === null) return;
    const tick = () => {
      const n = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setLeft(n);
      if (!n) {
        setDeadline(null);
        setNotice(t("cook.timerDone") + " " + t("reader.scaleNote"));
        navigator.vibrate?.([400, 200, 400, 200, 400]);
      }
    };
    tick();
    const handle = setInterval(tick, 250);
    return () => clearInterval(handle);
  }, [deadline, t]);
  const Ctor = recognitionCtor();
  function toggleListening() {
    if (listening) {
      recognition.current?.stop();
      recognition.current = null;
      setListening(false);
      return;
    }
    if (!Ctor) return;
    const r = new Ctor();
    r.lang = "hi-IN";
    r.continuous = true;
    r.interimResults = false;
    r.onresult = (e) => {
      const heard = e.results[e.results.length - 1][0].transcript;
      if (forward.test(heard)) move(1);
      else if (backward.test(heard)) move(-1);
    };
    // Browsers stop listening after silence; keep going until switched off.
    r.onend = () => {
      if (recognition.current === r) r.start();
    };
    r.onerror = () => {
      recognition.current = null;
      setListening(false);
      setNotice("Voice commands stopped. Use the buttons.");
    };
    recognition.current = r;
    try {
      r.start();
      setListening(true);
    } catch {
      recognition.current = null;
    }
  }
  return (
    <div
      className="cook-overlay"
      role="dialog"
      aria-modal="true"
      aria-label={t("cook.title")}
      ref={panel}
      tabIndex={-1}
      onTouchStart={(e) => {
        touch.current = e.touches[0].clientX;
      }}
      onTouchEnd={(e) => {
        const d = e.changedTouches[0].clientX - touch.current;
        if (Math.abs(d) > 65) move(d < 0 ? 1 : -1);
      }}
    >
      <div className="cook-inner">
        <div className="section-heading">
          <p className="eyebrow">
            {t("cook.title").toUpperCase()} · {t("cook.step")} {step + 1}{" "}
            {t("cook.of")} {steps.length}
          </p>
          <button className="secondary row" onClick={onClose}>
            <X size={16} /> {t("cook.close")}
          </button>
        </div>
        <progress max={steps.length} value={step + 1} aria-hidden="true" />
        <h2>{current.title}</h2>
        <p className="lede cook-instruction">{current.instruction}</p>
        <div className="row">
          {current.heat && <span className="chip">{current.heat} heat</span>}
          {speak && (
            <Voice
              key={current.id + lang}
              src={() => speak(current.id, lang)}
              label={t("cook.read")}
            />
          )}
          {current.quote && speak && lang === "en" && (
            <Voice
              key={current.id + "hi"}
              src={() => speak(current.id, "hi")}
              label="हिंदी में सुनिए"
            />
          )}
        </div>
        {current.notes?.map((n, i) => (
          <blockquote key={i} className="her-words">
            {n.textHi && <q lang="hi">{n.textHi}</q>}
            <p>{n.text}</p>
            <footer>— {n.by}</footer>
          </blockquote>
        ))}
        {video}
        {clip(current)}
        {cue(current)}
        {current.minutes && (
          <div className="cook-timer">
            <button
              className={deadline ? "btn big" : "secondary big"}
              onClick={() => {
                if (deadline) setDeadline(null);
                else {
                  setLeft(Math.ceil(current.minutes! * 60));
                  setDeadline(Date.now() + current.minutes! * 60000);
                }
              }}
            >
              <Timer size={22} />
              {deadline
                ? t("cook.stopTimer") + " · " + formatTime(left)
                : current.minutes + " " + t("cook.timer")}
            </button>
            <small className="muted">
              The clock is a guide. {cook}’s cue above decides when it’s ready.
            </small>
          </div>
        )}
        <div className="row cook-nav">
          <button
            className="secondary row"
            disabled={!step}
            onClick={() => move(-1)}
          >
            <ChevronLeft /> {t("cook.prev")}
          </button>
          <button
            className="btn"
            onClick={() => (step + 1 === steps.length ? onClose() : move(1))}
          >
            {step + 1 === steps.length ? t("cook.finish") : t("cook.next")}
            <ChevronRight size={16} />
          </button>
        </div>
        {Ctor && (
          <div className="row">
            <button
              className="secondary row"
              aria-pressed={listening}
              onClick={toggleListening}
            >
              {listening ? <MicOff size={16} /> : <Mic size={16} />}{" "}
              {t("cook.listen")}
            </button>
          </div>
        )}
        <p role="status" aria-live="polite">
          {notice}
        </p>
      </div>
    </div>
  );
}
