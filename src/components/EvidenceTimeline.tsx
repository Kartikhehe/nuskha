"use client";
import { useEffect, useState } from "react";
import type { Notebook } from "@/lib/view";
import { timelineSchema, type AlignmentData } from "@/lib/timeline";
import { formatTime } from "@/lib/kitchen";
type Moment = {
  id: string;
  t: number;
  lane: "Said" | "Done" | "Seen";
  text: string;
  src?: string;
  segmentId?: string;
  estimate?: boolean;
};
export function EvidenceTimeline({
  book,
  playhead,
  seek,
}: {
  book: Notebook;
  playhead: number;
  seek: (t: number) => void;
}) {
  const [data, setData] = useState<AlignmentData>(),
    [error, setError] = useState(false),
    [attempt, setAttempt] = useState(0),
    [zoom, setZoom] = useState(1);
  useEffect(() => {
    if (!book.alignmentUrl) return;
    const controller = new AbortController();
    fetch(book.alignmentUrl, { signal: controller.signal })
      .then(async (r) => {
        if (!r.ok) throw Error();
        return timelineSchema.parse(await r.json());
      })
      .then((d) => {
        setData(d);
        setError(false);
      })
      .catch(() => {
        if (!controller.signal.aborted) setError(true);
      });
    return () => controller.abort();
  }, [book.alignmentUrl, attempt]);
  const doc = book.doc!,
    moments: Moment[] = [
      ...(data?.segments ?? []).map((s) => ({ ...s, lane: "Said" as const })),
      ...(
        data?.actions ??
        doc.steps.map((s) => ({ id: s.id, t: s.tStart, text: s.title }))
      ).map((a) => ({ ...a, lane: "Done" as const })),
      ...doc.ingredients.flatMap((i) =>
        i.estimate.evidenceFrameKey && i.estimate.evidenceT !== undefined
          ? [
              {
                id: "i-" + i.id,
                t: i.estimate.evidenceT,
                lane: "Seen" as const,
                text: i.name + " · " + i.estimate.reasoning,
                src: book.images[i.estimate.evidenceFrameKey],
                estimate: true,
              },
            ]
          : [],
      ),
      ...doc.steps.flatMap((s) =>
        s.cue
          ? [
              {
                id: "cue-" + s.id,
                t: s.cue.t,
                lane: "Seen" as const,
                text: s.cue.caption,
                src: book.images[s.cue.readyFrameKey],
              },
            ]
          : [],
      ),
    ];
  const max = Math.max(
      1,
      ...moments.map((m) => m.t),
      ...doc.steps.map((s) => s.tEnd),
    ),
    width = 900 * zoom,
    x = (t: number) => 90 + (Math.min(t, max) / max) * (width - 150);
  const y = { Said: 54, Done: 126, Seen: 210 };
  const events = [...moments].sort((a, b) => a.t - b.t);
  return (
    <section
      className="panel stack evidence-timeline"
      id="evidence-timeline"
      aria-label="Evidence Timeline"
      tabIndex={-1}
    >
      <div className="section-heading">
        <div>
          <p className="eyebrow">THE RECORDING</p>
          <h2>Evidence timeline</h2>
        </div>
        <label>
          Zoom
          <select
            value={zoom}
            onChange={(e) => setZoom(Number(e.target.value))}
          >
            <option value={1}>1×</option>
            <option value={2}>2×</option>
            <option value={4}>4×</option>
          </select>
        </label>
      </div>
      <p>
        {doc.speechDetected === false
          ? "This recording has no detected spoken instructions. Follow the actions and frames below."
          : "Select a moment to follow the recording. Curves connect nearby speech and matching actions."}
      </p>
      {error && (
        <p role="status">
          The alignment could not be loaded.{" "}
          <button
            className="secondary"
            onClick={() => setAttempt((n) => n + 1)}
          >
            Reload alignment
          </button>
        </p>
      )}
      <div
        className="timeline-scroll"
        tabIndex={0}
        aria-label="Scrollable recording timeline"
      >
        <svg
          role="img"
          aria-label="Speech, cooking actions and visible changes over time. The list below has the same controls."
          viewBox={"0 0 " + width + " 272"}
          style={{ minWidth: width }}
        >
          {(["Said", "Done", "Seen"] as const).map((l) => (
            <g key={l}>
              <text x="5" y={y[l] + 5}>
                {l}
              </text>
              <line
                x1={75}
                x2={width - 25}
                y1={y[l]}
                y2={y[l]}
                stroke="currentColor"
                opacity=".22"
              />
            </g>
          ))}
          {moments
            .filter((m) => m.lane === "Done")
            .map((a) => {
              const s = moments.find((s) => s.id === a.segmentId);
              return s ? (
                <path
                  className="evidence-thread"
                  key={a.id}
                  d={`M${x(s.t)} 54 C${x(s.t)} 86 ${x(a.t)} 88 ${x(a.t)} 126`}
                  fill="none"
                  stroke="#4F7A3A"
                  strokeWidth="2"
                />
              ) : (
                <path
                  key={a.id}
                  d={`M${x(a.t)} 121 v-24`}
                  fill="none"
                  stroke="#B3261E"
                  strokeDasharray="3 4"
                />
              );
            })}
          {events.map((m) => (
            <g
              key={m.lane + m.id}
              onClick={() => seek(m.t)}
              style={{ cursor: "pointer" }}
            >
              <title>{formatTime(m.t) + " · " + m.text}</title>
              {m.src ? (
                <image
                  href={m.src}
                  x={x(m.t) - 22}
                  y={y[m.lane] - 14}
                  width={44}
                  height={28}
                />
              ) : (
                <circle
                  cx={x(m.t)}
                  cy={y[m.lane]}
                  r={6}
                  fill={m.lane === "Said" ? "#4F7A3A" : "#C94A17"}
                />
              )}{" "}
              {m.estimate && (
                <path d={`M${x(m.t)} 225 l6 6 -6 6 -6 -6 z`} fill="#E9A23B" />
              )}
            </g>
          ))}
          <line
            x1={x(playhead)}
            x2={x(playhead)}
            y1={18}
            y2={245}
            stroke="currentColor"
            strokeWidth="2"
          />
          <text x={x(playhead) - 12} y="262">
            {formatTime(playhead)}
          </text>
        </svg>
      </div>
      <details>
        <summary>Browse {events.length} moments by time</summary>
        <ol className="evidence-list">
          {events.map((m) => (
            <li key={m.lane + m.id}>
              <button onClick={() => seek(m.t)} className="secondary">
                {formatTime(m.t)} · {m.lane}
              </button>{" "}
              {m.text}
            </li>
          ))}
        </ol>
      </details>
    </section>
  );
}
