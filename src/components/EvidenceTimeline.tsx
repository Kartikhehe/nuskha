"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Notebook } from "@/lib/view";
import { timelineSchema, type AlignmentData } from "@/lib/timeline";
import { formatTime } from "@/lib/kitchen";

type Lane = "Said" | "Done" | "Seen";
type Moment = {
  key: string;
  t: number;
  lane: Lane;
  text: string;
  src?: string;
  andaaz?: boolean;
  broken?: boolean;
  link?: string;
};
const LANE_Y: Record<Lane, number> = { Said: 58, Done: 138, Seen: 222 };
const LANE_HELP: Record<Lane, string> = {
  Said: "what the cook said",
  Done: "what her hands did",
  Seen: "frames used as evidence",
};
const PAD_LEFT = 136,
  PAD_RIGHT = 28,
  HEIGHT = 290;

/**
 * Said, Done and Seen on one clock. Curved threads join speech to the action
 * it explains; broken threads mark speech nobody saw and actions nobody named.
 */
export function EvidenceTimeline({
  book,
  playhead,
  seek,
}: {
  book: Notebook;
  playhead: number;
  seek: (t: number) => void;
}) {
  const doc = book.doc!;
  const [data, setData] = useState<AlignmentData>(),
    [failed, setFailed] = useState(false),
    [attempt, setAttempt] = useState(0),
    [zoom, setZoom] = useState(1),
    [focus, setFocus] = useState<Moment>();
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!book.alignmentUrl) return;
    const controller = new AbortController();
    fetch(book.alignmentUrl, { signal: controller.signal })
      .then(async (r) => {
        if (!r.ok) throw Error("alignment");
        return timelineSchema.parse(await r.json());
      })
      .then((d) => {
        setData(d);
        setFailed(false);
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [book.alignmentUrl, attempt]);

  const moments = useMemo<Moment[]>(() => {
    const said: Moment[] = (data?.segments ?? []).map((s) => ({
      key: s.id,
      t: s.t,
      lane: "Said",
      text: "“" + s.text + "”",
      andaaz: s.andaaz,
      broken: s.unmatched,
    }));
    const done: Moment[] = data
      ? data.actions.map((a) => ({
          key: a.id,
          t: a.t,
          lane: "Done",
          text: a.text,
          link: a.segmentId,
          broken: a.unmatched,
        }))
      : doc.steps.map((s) => ({
          key: s.id,
          t: s.tStart,
          lane: "Done",
          text: s.title,
        }));
    const seen: Moment[] = [
      ...doc.ingredients.flatMap((i) =>
        i.estimate.evidenceFrameKey && i.estimate.evidenceT !== undefined
          ? [
              {
                key: "i-" + i.id,
                t: i.estimate.evidenceT,
                lane: "Seen" as const,
                text:
                  i.name +
                  ": " +
                  i.estimate.low +
                  "–" +
                  i.estimate.high +
                  " " +
                  i.estimate.unit +
                  ". " +
                  i.estimate.reasoning,
                src: book.images[i.estimate.evidenceFrameKey],
                andaaz: true,
              },
            ]
          : [],
      ),
      ...doc.steps.flatMap((s) =>
        s.cue
          ? [
              {
                key: "cue-" + s.id,
                t: s.cue.t,
                lane: "Seen" as const,
                text: "Cue: " + s.cue.caption,
                src: book.images[s.cue.readyFrameKey],
              },
            ]
          : [],
      ),
    ];
    return [...said, ...done, ...seen].sort((a, b) => a.t - b.t);
  }, [data, doc, book.images]);

  const end = Math.max(
    1,
    ...moments.map((m) => m.t),
    ...doc.steps.map((s) => s.tEnd),
  );
  const width = Math.max(720, 900 * zoom);
  const x = (t: number) =>
    PAD_LEFT +
    (Math.min(Math.max(t, 0), end) / end) * (width - PAD_LEFT - PAD_RIGHT);
  const said = new Map(
    moments.filter((m) => m.lane === "Said").map((m) => [m.key, m]),
  );
  const counts = {
    matched: moments.filter((m) => m.lane === "Done" && m.link).length,
    saidNotSeen: moments.filter((m) => m.lane === "Said" && m.broken).length,
    seenNotSaid: moments.filter((m) => m.lane === "Done" && m.broken).length,
    andaaz: moments.filter((m) => m.andaaz).length,
  };

  // Keep the playhead in view when zoomed in.
  useEffect(() => {
    const el = scroller.current;
    if (!el || zoom === 1) return;
    const px = (x(playhead) / width) * el.scrollWidth;
    if (px < el.scrollLeft + 40 || px > el.scrollLeft + el.clientWidth - 40)
      el.scrollTo({ left: px - el.clientWidth / 2 });
    // x depends only on end/width, which zoom and moments determine.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playhead, zoom, width]);

  const activate = (m: Moment) => {
    setFocus(m);
    seek(m.t);
  };
  const key = (m: Moment) => (e: React.KeyboardEvent) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      activate(m);
    }
  };
  return (
    <section
      className="evidence-timeline stack"
      id="evidence-timeline"
      aria-labelledby="timeline-title"
      tabIndex={-1}
    >
      <div className="section-heading">
        <div>
          <p className="eyebrow">SAID · DONE · SEEN</p>
          <h2 id="timeline-title">Evidence timeline</h2>
        </div>
        <div className="row zoom" role="group" aria-label="Zoom">
          {[1, 2, 4].map((z) => (
            <button
              key={z}
              className={"secondary" + (zoom === z ? " on" : "")}
              aria-pressed={zoom === z}
              onClick={() => setZoom(z)}
            >
              {z}×
            </button>
          ))}
        </div>
      </div>
      <p className="muted">
        {doc.speechDetected === false
          ? "This recording has no detected speech, so every line rests on what the camera saw."
          : `${counts.matched} actions are tied to what was said. ${counts.saidNotSeen} things were said off camera, ${counts.seenNotSaid} were done without a word.`}{" "}
        Select any moment to play it.
      </p>
      {failed && (
        <p role="status">
          The alignment could not be loaded.{" "}
          <button
            className="secondary"
            onClick={() => setAttempt((n) => n + 1)}
          >
            Try again
          </button>
        </p>
      )}
      <div
        className="timeline-scroll"
        ref={scroller}
        tabIndex={0}
        aria-label="Timeline, scroll sideways when zoomed"
      >
        <svg
          viewBox={`0 0 ${width} ${HEIGHT}`}
          style={{ minWidth: zoom === 1 ? undefined : width }}
          aria-labelledby="timeline-desc"
        >
          <desc id="timeline-desc">
            Three lanes over the recording time: what was said, what was done
            and frames used as evidence. A list with the same moments follows.
          </desc>
          {(Object.keys(LANE_Y) as Lane[]).map((lane) => (
            <g key={lane} className="lane">
              <text x="8" y={LANE_Y[lane] - 4} className="lane-name">
                {lane}
              </text>
              <text x="8" y={LANE_Y[lane] + 12} className="lane-help">
                {LANE_HELP[lane]}
              </text>
              <line
                x1={PAD_LEFT - 8}
                x2={width - PAD_RIGHT + 8}
                y1={LANE_Y[lane]}
                y2={LANE_Y[lane]}
              />
            </g>
          ))}
          {moments
            .filter((m) => m.lane === "Done" && m.link && said.has(m.link))
            .map((m, i) => {
              const s = said.get(m.link!)!;
              return (
                <path
                  key={"thread-" + m.key}
                  className="thread"
                  style={{ animationDelay: Math.min(i * 40, 1200) + "ms" }}
                  d={`M${x(s.t)} ${LANE_Y.Said + 7} C${x(s.t)} ${LANE_Y.Said + 45} ${x(m.t)} ${LANE_Y.Done - 45} ${x(m.t)} ${LANE_Y.Done - 7}`}
                />
              );
            })}
          {moments
            .filter((m) => m.broken)
            .map((m) => {
              const y0 = m.lane === "Said" ? LANE_Y.Said + 7 : LANE_Y.Done - 7;
              const y1 = m.lane === "Said" ? y0 + 32 : y0 - 32;
              return (
                <g key={"broken-" + m.key} className="broken">
                  <path d={`M${x(m.t)} ${y0} V${y1}`} />
                  <path
                    d={`M${x(m.t) - 4} ${y1 - 4} l8 8 M${x(m.t) + 4} ${y1 - 4} l-8 8`}
                  />
                </g>
              );
            })}
          {moments.map((m) => {
            const cx = x(m.t),
              cy = LANE_Y[m.lane];
            const label =
              formatTime(m.t) + ", " + m.lane + ": " + m.text.slice(0, 140);
            return (
              <g
                key={m.lane + m.key}
                className={"moment" + (focus?.key === m.key ? " active" : "")}
                role="button"
                tabIndex={0}
                aria-label={label}
                onClick={() => activate(m)}
                onKeyDown={key(m)}
              >
                <title>{label}</title>
                {m.src ? (
                  <>
                    <rect
                      x={cx - 25}
                      y={cy - 17}
                      width="50"
                      height="34"
                      rx="3"
                      className="thumb-frame"
                    />
                    <image
                      href={m.src}
                      x={cx - 23}
                      y={cy - 15}
                      width="46"
                      height="30"
                      preserveAspectRatio="xMidYMid slice"
                    />
                  </>
                ) : (
                  <circle
                    cx={cx}
                    cy={cy}
                    r={m.lane === "Said" ? 5.5 : 6.5}
                    className={"dot " + m.lane.toLowerCase()}
                  />
                )}
                {m.andaaz && (
                  <path
                    className="andaaz"
                    d={`M${cx} ${cy + (m.src ? 20 : 10)} l7 7 -7 7 -7 -7 z`}
                  />
                )}
              </g>
            );
          })}
          <g className="playhead" aria-hidden="true">
            <line x1={x(playhead)} x2={x(playhead)} y1={24} y2={HEIGHT - 28} />
            <text x={x(playhead)} y={HEIGHT - 10} textAnchor="middle">
              {formatTime(playhead)}
            </text>
          </g>
        </svg>
      </div>
      <ul className="legend" aria-label="Legend">
        <li>
          <i className="lg-thread" /> said and done together
        </li>
        <li>
          <i className="lg-broken" /> said, not seen / seen, not said
        </li>
        <li>
          <i className="lg-andaaz" /> andaaz: a measure estimated from evidence
        </li>
      </ul>
      {focus && (
        <div className="panel focus-card" aria-live="polite">
          <p className="eyebrow">
            {formatTime(focus.t)} · {focus.lane.toUpperCase()}
            {focus.broken &&
              (focus.lane === "Said"
                ? " · SAID, NOT SEEN"
                : " · SEEN, NOT SAID")}
          </p>
          <p>{focus.text}</p>
        </div>
      )}
      <details>
        <summary>All {moments.length} moments as a list</summary>
        <ol className="evidence-list">
          {moments.map((m) => (
            <li key={"li-" + m.lane + m.key}>
              <button className="secondary" onClick={() => activate(m)}>
                {formatTime(m.t)} · {m.lane}
              </button>{" "}
              {m.text}
              {m.broken &&
                (m.lane === "Said" ? " (said, not seen)" : " (seen, not said)")}
            </li>
          ))}
        </ol>
      </details>
    </section>
  );
}
