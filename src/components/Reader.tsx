"use client";
import { useRef, useState } from "react";
import { Play, Minus, Plus, ChefHat, Volume2 } from "lucide-react";
import { EvidenceTimeline } from "./EvidenceTimeline";
import { features } from "@/config/features";
import { unit, type Evidence } from "@/lib/recipe";
import type { Notebook } from "@/lib/view";
import { formatTime } from "@/lib/kitchen";
import { fidelity } from "@/lib/timeline";
import { useT } from "@/lib/i18n";
import { Frame, MeasureChip, Voice, sourceLine } from "./reader/parts";
import { PuchoPanel } from "./reader/PuchoPanel";
import { AskRecipe, type AskResult } from "./reader/AskRecipe";
import { CookMode } from "./reader/CookMode";

export type Correction = {
  id: string;
  value: number;
  unit: typeof unit._output;
};
export type ReaderActions = {
  save?: (c: Correction) => Promise<void>;
  ask?: (question: string, mode: "grounded" | "general") => Promise<AskResult>;
  addQuestion?: (question: string, questionHi?: string) => Promise<void>;
  speak?: (stepId: string, lang: "hi" | "en") => Promise<string>;
  createAnswerLink?: () => Promise<string>;
  revokeAnswerLink?: () => Promise<void>;
};
type Tab = "recipe" | "timeline" | "pucho" | "history";

export function Reader({
  book,
  actions = {},
  history,
}: {
  book: Notebook;
  actions?: ReaderActions;
  history?: React.ReactNode;
}) {
  const doc = book.doc!;
  const t = useT();
  const cook = book.cookRelation || book.cookName;
  const audio = book.audio ?? {};
  const [servings, setServings] = useState(doc.servings),
    [cooking, setCooking] = useState(false),
    [notice, setNotice] = useState(""),
    [playhead, setPlayhead] = useState(0),
    [tab, setTab] = useState<Tab>(() =>
      typeof window !== "undefined" && location.pathname.includes("/timeline")
        ? "timeline"
        : "recipe",
    );
  const player = useRef<HTMLVideoElement>(null),
    stop = useRef<number | undefined>(undefined),
    openButton = useRef<HTMLButtonElement>(null);
  const seek = (time: number) => {
    setPlayhead(time);
    stop.current = undefined;
    const v = player.current;
    if (v) v.currentTime = time;
  };
  const play = (start: number, end: number) => {
    const v = player.current;
    if (!v) return;
    stop.current = end;
    v.currentTime = start;
    void v
      .play()
      .catch(() => setNotice("Use the video controls to start playback."));
  };
  const inspect = (e?: Evidence[]) => {
    const moment = e?.find((x) => "t" in x);
    setTab("timeline");
    if (moment && "t" in moment) seek(moment.t);
    requestAnimationFrame(() =>
      document.getElementById("evidence-timeline")?.focus(),
    );
  };
  const why = (e?: Evidence[]) =>
    features.timeline && e?.length ? (
      <button className="text-link why" onClick={() => inspect(e)}>
        {t("reader.why")}
      </button>
    ) : null;
  const factor = servings / doc.servings;
  const f = fidelity(doc);
  const tabs: [Tab, string][] = [
    ["recipe", "Recipe"],
    ...(features.timeline ? [["timeline", "Timeline"] as [Tab, string]] : []),
    ...(doc.puchoDadi.length
      ? [["pucho", "Pucho " + cook] as [Tab, string]]
      : []),
    ...(history ? [["history", "History"] as [Tab, string]] : []),
  ];
  // A real frame as the poster, so the player is never a blank box.
  const posterKey = doc.steps
    .flatMap((s) => s.evidence ?? [])
    .find((e) => e.kind === "frame" && book.images[e.frameKey]);
  const video = book.video ? (
    <video
      ref={player}
      controls
      crossOrigin="anonymous"
      preload="metadata"
      poster={
        posterKey?.kind === "frame"
          ? book.images[posterKey.frameKey]
          : undefined
      }
      playsInline
      src={book.video}
      onLoadedMetadata={(e) => {
        // A printed cookbook QR code opens the recipe at a moment: #t=95
        const t = Number(/^#t=(\d+(?:\.\d+)?)$/.exec(location.hash)?.[1]);
        if (!Number.isFinite(t) || t <= 0) return;
        e.currentTarget.currentTime = t;
        setPlayhead(t);
        e.currentTarget.scrollIntoView({ block: "center" });
      }}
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
  type Step = (typeof doc.steps)[number];
  const clip = (s: Step) =>
    book.video ? (
      <button className="secondary row" onClick={() => play(s.tStart, s.tEnd)}>
        <Play size={14} /> {t("reader.play")} · {formatTime(s.tStart)}
      </button>
    ) : null;
  const cue = (s: Step) =>
    s.cue && (
      <aside className="cue">
        <h4>{t("reader.lookFor")}</h4>
        <div className="cue-photos">
          {s.cue.notYetFrameKey && (
            <figure>
              <Frame
                src={book.images[s.cue.notYetFrameKey]}
                alt="Earlier state in the pan"
              />
              <figcaption>{t("reader.notYet")}</figcaption>
            </figure>
          )}
          <figure>
            <Frame src={book.images[s.cue.readyFrameKey]} alt={s.cue.caption} />
            <figcaption>{t("reader.ready")}</figcaption>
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
    <div className="reader">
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
      <header className="reader-title">
        <p className="eyebrow">
          <i /> FROM {book.cookName.toUpperCase()}’S KITCHEN
        </p>
        <h1>{book.title}</h1>
        {doc.titleHi && <p lang="hi">{doc.titleHi}</p>}
        <p className="lede">{doc.summary}</p>
        {features.timeline && f.lines > 0 && (
          <p className="fidelity">
            <strong>
              {f.backed} of {f.lines}
            </strong>{" "}
            lines backed by {cook}’s words or video
            {f.family > 0 && <> · {f.family} confirmed by family</>}
            {f.cook > 0 && (
              <>
                {" "}
                · {f.cook} answered by {cook}
              </>
            )}
          </p>
        )}
        {doc.needsReview && (
          <p className="muted">
            Some parts need a family check. Verified frames and open questions
            are included below.
          </p>
        )}
        <div className="row">
          {features.cookMode && (
            <button
              ref={openButton}
              className="btn"
              onClick={() => {
                setCooking(true);
                setNotice("");
              }}
            >
              <ChefHat size={17} /> {t("reader.cook")}
            </button>
          )}
          <span>
            {doc.steps.length} steps ·{" "}
            {doc.totalMinutes
              ? doc.totalMinutes + " minutes"
              : "Timing needs a family check"}
          </span>
        </div>
      </header>
      <div className="tabs" role="tablist" aria-label="Recipe sections">
        {tabs.map(([id, label]) => (
          <button
            key={id}
            role="tab"
            id={"tab-" + id}
            aria-selected={tab === id}
            aria-controls="reader-panel"
            className={tab === id ? "on" : ""}
            onClick={() => setTab(id)}
          >
            {label}
            {id === "pucho" && doc.puchoDadi.some((q) => !q.answeredAt) && (
              <span className="count">
                {doc.puchoDadi.filter((q) => !q.answeredAt).length}
              </span>
            )}
          </button>
        ))}
      </div>
      <div className="notebook">
        <aside className="notebook-side">
          <div className="player">
            {!cooking && video}
            {!book.video && (
              <p className="muted">
                {book.videoRemoved
                  ? "The original video was deleted at the family’s request. The recipe and its frames remain."
                  : "Shared recipe and selected evidence frames."}
              </p>
            )}
          </div>
          {doc.speechDetected === false && (
            <p className="muted">
              No spoken instructions were detected. These steps use visual
              evidence.
            </p>
          )}
          <div className={tab === "recipe" ? "" : "desktop-only"}>
            <h2>{t("reader.ingredients")}</h2>
            {doc.batchYieldUnknown ? (
              <p className="muted">
                Amounts refer to the recorded batch. Serving yield needs a
                family check.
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
                <span>
                  {servings} {t("reader.servings")}
                </span>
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
              <p className="scale-note">{t("reader.scaleNote")}</p>
            )}
            {!doc.ingredients.length && (
              <p>Open Pucho {cook} to check quantities.</p>
            )}
            {doc.ingredients.map((i) => {
              const e = i.estimate,
                c = i.confirmed;
              return (
                <details key={i.id} className="ingredient">
                  <summary>
                    <strong>{i.name}</strong>
                    <MeasureChip i={i} factor={factor} />
                  </summary>
                  <p className="muted">{sourceLine(i, cook)}</p>
                  {i.said && (
                    <blockquote>
                      <span lang="hi">{i.said.text}</span>
                      {i.said.textRoman !== i.said.text && (
                        <>
                          <br />
                          <i>{i.said.textRoman}</i>
                        </>
                      )}
                    </blockquote>
                  )}
                  <Frame
                    src={book.images[e.evidenceFrameKey ?? ""]}
                    alt={"Evidence for " + i.name}
                  />
                  <p>{e.reasoning}</p>
                  {c?.by === "cook" && (
                    <Voice
                      src={c.audioKey ? audio[c.audioKey] : undefined}
                      label={"Hear " + cook}
                    />
                  )}
                  {why(i.evidence)}
                  {actions.save && (
                    <form
                      className="stack"
                      onSubmit={async (ev) => {
                        ev.preventDefault();
                        const values = new FormData(ev.currentTarget);
                        try {
                          await actions.save!({
                            id: i.id,
                            value: Number(values.get("amount")),
                            unit: unit.parse(values.get("unit")),
                          });
                          setNotice(i.name + " confirmed by family.");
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
          </div>
        </aside>
        <div id="reader-panel" role="tabpanel" aria-labelledby={"tab-" + tab}>
          {tab === "recipe" && (
            <>
              <h2>{t("reader.stove")}</h2>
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
                  {s.notes?.map((n, k) => (
                    <blockquote key={k} className="her-words">
                      {n.textHi && <q lang="hi">{n.textHi}</q>}
                      <p>{n.text}</p>
                      <footer>
                        <Volume2 size={13} aria-hidden="true" /> {n.by}
                      </footer>
                      <Voice
                        src={n.audioKey ? audio[n.audioKey] : undefined}
                        label={"Hear " + n.by}
                      />
                    </blockquote>
                  ))}
                  <div className="row">
                    {why(s.evidence)}
                    {clip(s)}
                  </div>
                  {cue(s)}
                </article>
              ))}
              {features.ask && actions.ask && (
                <AskRecipe
                  cook={cook}
                  ask={actions.ask}
                  addQuestion={actions.addQuestion}
                  seek={(time) => seek(time)}
                />
              )}
            </>
          )}
          {tab === "timeline" && features.timeline && (
            <EvidenceTimeline book={book} playhead={playhead} seek={seek} />
          )}
          {tab === "pucho" && (
            <PuchoPanel
              doc={doc}
              cook={cook}
              audio={audio}
              seek={(time) => {
                seek(time);
              }}
              hasLink={book.hasAnswerLink}
              createLink={
                features.puchoVoice ? actions.createAnswerLink : undefined
              }
              revokeLink={actions.revokeAnswerLink}
            />
          )}
          {tab === "history" && history}
        </div>
      </div>
      {cooking && (
        <CookMode
          steps={doc.steps}
          cook={cook}
          video={video}
          clip={clip}
          cue={cue}
          speak={actions.speak}
          onClose={() => {
            setCooking(false);
            player.current?.pause();
            openButton.current?.focus();
          }}
        />
      )}
      <p role="status" aria-live="polite">
        {notice}
      </p>
    </div>
  );
}
