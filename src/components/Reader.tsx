"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { EvidenceTimeline } from "./EvidenceTimeline";
import { features } from "@/config/features";
import type { Evidence } from "@/lib/recipe";
import Image from "next/image";
import {
  Play,
  Minus,
  Plus,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  X,
  ChefHat,
} from "lucide-react";
import type { Notebook } from "@/lib/view";
import { formatTime } from "@/lib/kitchen";
import { unit } from "@/lib/recipe";
export type Correction = {
  id: string;
  value: number;
  unit: typeof unit._output;
};
const amount = (n: number) =>
  new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 }).format(n);
function Frame({ src, alt }: { src?: string; alt: string }) {
  return src ? (
    <Image unoptimized width={640} height={360} src={src} alt={alt} />
  ) : null;
}
export function Reader({
  book,
  save,
}: {
  book: Notebook;
  save?: (c: Correction) => Promise<void>;
}) {
  const doc = book.doc!;
  const [servings, setServings] = useState(doc.servings),
    [cook, setCook] = useState(false),
    [step, setStep] = useState(0),
    [timer, setTimer] = useState<number | null>(null),
    [left, setLeft] = useState(0),
    [notice, setNotice] = useState("");
  const [showTimeline, setShowTimeline] = useState(
    () =>
      typeof window !== "undefined" && location.pathname.includes("/timeline"),
  );
  const [playhead, setPlayhead] = useState(0);
  const player = useRef<HTMLVideoElement>(null),
    stop = useRef<number | undefined>(undefined),
    panel = useRef<HTMLDivElement>(null),
    touch = useRef(0),
    openButton = useRef<HTMLButtonElement>(null);
  const seek = (t: number) => {
    setPlayhead(t);
    stop.current = undefined;
    const v = player.current;
    if (v) v.currentTime = t;
  };
  const inspect = (e?: Evidence[]) => {
    const moment = e?.find((x) => "t" in x);
    setShowTimeline(true);
    if (moment && "t" in moment) seek(moment.t);
    requestAnimationFrame(() =>
      document.getElementById("evidence-timeline")?.focus(),
    );
  };
  const why = (e?: Evidence[]) =>
    features.timeline && e?.length ? (
      <button className="text-link" onClick={() => inspect(e)}>
        Why?
      </button>
    ) : null;
  const move = useCallback(
    (n: number) => {
      setStep((x) => Math.min(doc.steps.length - 1, Math.max(0, x + n)));
      setTimer(null);
      player.current?.pause();
    },
    [doc.steps.length],
  );
  const close = useCallback(() => {
    setCook(false);
    setTimer(null);
    if (document.fullscreenElement)
      void document.exitFullscreen().catch(() => {});
    openButton.current?.focus();
  }, []);
  useEffect(() => {
    if (!cook) return;
    const prior = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    panel.current?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") move(1);
      if (e.key === "ArrowLeft") move(-1);
      if (e.key === "Escape") close();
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
    };
  }, [cook, move, close]);
  useEffect(() => {
    if (timer === null) return;
    const tick = () => {
      const n = Math.max(0, Math.ceil((timer - Date.now()) / 1000));
      setLeft(n);
      if (!n) {
        setTimer(null);
        setNotice("Timer finished.");
      }
    };
    tick();
    const handle = setInterval(tick, 250);
    return () => clearInterval(handle);
  }, [timer]);
  const play = (start: number, end: number) => {
    const v = player.current;
    if (!v) return;
    stop.current = end;
    v.currentTime = start;
    void v
      .play()
      .catch(() => setNotice("Use the video controls to start playback."));
  };
  const video = book.video ? (
    <video
      ref={player}
      controls
      crossOrigin="anonymous"
      preload="metadata"
      playsInline
      src={book.video}
      onTimeUpdate={() => {
        const v = player.current;
        if (v) setPlayhead(v.currentTime);
        if (v && stop.current !== undefined && v.currentTime >= stop.current) {
          v.pause();
          stop.current = undefined;
        }
      }}
    >
      {book.captions && (
        <track
          kind="captions"
          label="Original speech"
          srcLang="hi"
          src={book.captions}
        />
      )}
    </video>
  ) : null;
  const current = doc.steps[step];
  const clipButton = (s: typeof current) =>
    book.video ? (
      <button className="secondary row" onClick={() => play(s.tStart, s.tEnd)}>
        <Play size={14} /> Play {book.cookRelation}’s clip ·{" "}
        {formatTime(s.tStart)}
      </button>
    ) : null;
  const cue = (s: typeof current) =>
    s.cue && (
      <aside className="cue">
        <h4>What to look for</h4>
        <div className="cue-photos">
          {s.cue.notYetFrameKey && (
            <figure>
              <Frame
                src={book.images[s.cue.notYetFrameKey]}
                alt="Earlier state in the pan"
              />
              <figcaption>Not yet</figcaption>
            </figure>
          )}
          <figure>
            <Frame src={book.images[s.cue.readyFrameKey]} alt={s.cue.caption} />
            <figcaption>Ready</figcaption>
          </figure>
        </div>
        <p>{s.cue.caption}</p>
        {s.cue.quoteHi && <q lang="hi">{s.cue.quoteHi}</q>}
        {s.cue.quoteRoman && (
          <p>
            <i>{s.cue.quoteRoman}</i>
          </p>
        )}
      </aside>
    );
  return (
    <>
      {book.credit && (
        <aside className="sample-credit">
          <strong>Public sample recording</strong>
          <span>
            {book.credit.work} by {book.credit.creator}. {book.credit.changes}
          </span>
          <a href={book.credit.source}>Original video</a>
          <a href={book.credit.licenseUrl}>{book.credit.license}</a>
        </aside>
      )}
      {doc.needsReview && (
        <p className="panel">
          Some parts need a family check. Verified frames and open questions are
          included below.
        </p>
      )}
      <header className="reader-title">
        <p className="eyebrow">
          <i /> FROM {book.cookName.toUpperCase()}’S KITCHEN
        </p>
        <h1>{book.title}</h1>
        {doc.titleHi && <p lang="hi">{doc.titleHi}</p>}
        <p className="lede">{doc.summary}</p>
        <div className="row">
          <button
            ref={openButton}
            className="btn"
            onClick={() => {
              setCook(true);
              setStep(0);
              setNotice("");
            }}
          >
            <ChefHat size={17} /> Start Cook Mode
          </button>
          <span>
            {doc.steps.length} steps ·{" "}
            {doc.totalMinutes
              ? doc.totalMinutes + " minutes"
              : "Timing needs a family check"}
          </span>
        </div>
      </header>
      {features.timeline && (
        <>
          <div className="row timeline-controls">
            <button
              className="secondary"
              aria-expanded={showTimeline}
              onClick={() => setShowTimeline((x) => !x)}
            >
              {showTimeline
                ? "Hide evidence timeline"
                : "Open evidence timeline"}
            </button>
            <span>
              {
                [...doc.ingredients, ...doc.steps].filter(
                  (l) => l.evidence?.length,
                ).length
              }{" "}
              of {doc.ingredients.length + doc.steps.length} lines have linked
              evidence.
            </span>
          </div>
          {showTimeline && (
            <EvidenceTimeline book={book} playhead={playhead} seek={seek} />
          )}
        </>
      )}
      <div className="notebook">
        <aside>
          <h2>The recording</h2>
          {doc.speechDetected === false && (
            <p className="muted">
              No spoken instructions were detected. These steps use visual
              evidence.
            </p>
          )}
          {!cook && video}
          {!book.video && <p>Shared recipe and selected evidence frames.</p>}
          <h2>Ingredients</h2>
          {doc.batchYieldUnknown ? (
            <p className="muted">
              Amounts refer to the recorded batch. Serving yield needs a family
              check.
            </p>
          ) : (
            <div className="row">
              <button
                aria-label="Fewer servings"
                className="secondary"
                disabled={servings <= 1}
                onClick={() => setServings((s) => s - 1)}
              >
                <Minus size={14} />
              </button>
              <span>{servings} servings</span>
              <button
                aria-label="More servings"
                className="secondary"
                disabled={servings >= 100}
                onClick={() => setServings((s) => s + 1)}
              >
                <Plus size={14} />
              </button>
            </div>
          )}
          {servings !== doc.servings && (
            <p>
              Bigger batches take longer. Watch for the cook’s cue when deciding
              when it’s ready.
            </p>
          )}
          {!doc.ingredients.length && (
            <p>Open the family questions below to check quantities.</p>
          )}
          {doc.ingredients.map((i) => {
            const e = i.estimate,
              c = i.confirmed,
              factor = servings / doc.servings;
            return (
              <details key={i.id} className="ingredient">
                <summary>
                  <strong>{i.name}</strong>
                  <span className={"chip " + (c ? "confirmed" : "")}>
                    {c
                      ? amount(c.value * factor) + " " + c.unit
                      : amount(e.low * factor) +
                        "–" +
                        amount(e.high * factor) +
                        " " +
                        e.unit +
                        " (est.)"}
                  </span>
                </summary>
                <p>
                  {c
                    ? "Confirmed by family"
                    : e.confidence + " confidence · " + e.method}
                </p>
                {i.said && (
                  <blockquote>
                    {i.said.text}
                    <br />
                    <i>{i.said.textRoman}</i>
                  </blockquote>
                )}
                <Frame
                  src={book.images[e.evidenceFrameKey ?? ""]}
                  alt={"Evidence for " + i.name}
                />
                <p>{e.reasoning}</p>
                {why(i.evidence)}
                {save && (
                  <form
                    className="stack"
                    onSubmit={async (ev) => {
                      ev.preventDefault();
                      const values = new FormData(ev.currentTarget);
                      try {
                        await save({
                          id: i.id,
                          value: Number(values.get("amount")),
                          unit: unit.parse(values.get("unit")),
                        });
                        setNotice("Confirmed by family.");
                      } catch {
                        setNotice(
                          "Could not save this correction. Reload and try again.",
                        );
                      }
                    }}
                  >
                    <label>
                      Family measure for {doc.servings} servings{" "}
                      <input
                        type="number"
                        name="amount"
                        min=".001"
                        step="any"
                        max="1000000"
                        required
                        defaultValue={c?.value ?? ""}
                      />
                    </label>
                    <select
                      name="unit"
                      aria-label="Unit"
                      defaultValue={c?.unit ?? e.unit}
                    >
                      {unit.options.map((u) => (
                        <option key={u}>{u}</option>
                      ))}
                    </select>
                    <button className="secondary">
                      Confirm family measure
                    </button>
                  </form>
                )}
              </details>
            );
          })}
        </aside>
        <div>
          <h2>At the stove</h2>
          {doc.steps.map((s) => (
            <article className="recipe-step" key={s.id}>
              <p className="eyebrow">
                STEP {s.order} · {formatTime(s.tStart)}
              </p>
              <h3>{s.title}</h3>
              <p>{s.instruction}</p>
              <div className="row">
                {s.heat && <span className="chip">{s.heat} heat</span>}
                {s.minutes && <span>{s.minutes} min</span>}
              </div>
              {s.quote && (
                <blockquote>
                  <q lang="hi">{s.quote.hi}</q>
                  <br />
                  <i>{s.quote.roman}</i>
                  <br />
                  {s.quote.en}
                </blockquote>
              )}
              {why(s.evidence)}
              {clipButton(s)}
              {cue(s)}
            </article>
          ))}
        </div>
      </div>
      {doc.puchoDadi.length > 0 && (
        <section className="panel">
          <p className="eyebrow">FAMILY QUESTIONS</p>
          <h2>Pucho {book.cookRelation}</h2>
          {doc.puchoDadi.map((q) => (
            <article key={q.id}>
              <strong>{q.question}</strong>
              <p lang="hi">{q.questionHi}</p>
              <small>{q.why}</small>
            </article>
          ))}
          <a
            className="text-link"
            href={
              "https://wa.me/?text=" +
              encodeURIComponent(
                doc.puchoDadi
                  .map((q) => q.question + "\n" + q.questionHi)
                  .join("\n\n"),
              )
            }
            target="_blank"
            rel="noreferrer"
          >
            Open questions in WhatsApp <ArrowRight size={14} />
          </a>
        </section>
      )}
      {cook && (
        <div
          className="cook-overlay"
          role="dialog"
          aria-modal="true"
          aria-label="Cook Mode"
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
                COOK MODE · STEP {step + 1} OF {doc.steps.length}
              </p>
              <button className="secondary" onClick={close}>
                <X size={16} /> Close
              </button>
            </div>
            <h2>{current.title}</h2>
            <p className="lede">{current.instruction}</p>
            {current.heat && <span className="chip">{current.heat} heat</span>}
            {video}
            {clipButton(current)}
            {cue(current)}
            <div className="row">
              {current.minutes && (
                <button
                  className="secondary"
                  onClick={() => {
                    if (timer) setTimer(null);
                    else {
                      setLeft(Math.ceil(current.minutes! * 60));
                      setTimer(Date.now() + current.minutes! * 60000);
                    }
                  }}
                >
                  {timer
                    ? "Stop timer · " + formatTime(left)
                    : "Start " + current.minutes + " min timer"}
                </button>
              )}
              <button
                className="secondary"
                disabled={!step}
                onClick={() => move(-1)}
              >
                <ChevronLeft /> Previous
              </button>
              <button
                className="btn"
                onClick={() =>
                  step + 1 === doc.steps.length ? close() : move(1)
                }
              >
                {step + 1 === doc.steps.length ? "Finish" : "Next step"}
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
        </div>
      )}
      <p role="status" aria-live="polite">
        {notice}
      </p>
    </>
  );
}
