import { z } from "zod";
import { RecipeDocSchema, type RecipeDoc, type Evidence } from "./recipe";
import { type Segment, type align } from "./kitchen";
export const timelineSchema = z.object({
  segments: z.array(
    z.object({
      id: z.string(),
      t: z.number(),
      end: z.number(),
      text: z.string(),
    }),
  ),
  actions: z.array(
    z.object({
      id: z.string(),
      t: z.number(),
      text: z.string(),
      segmentId: z.string().optional(),
    }),
  ),
});
export type AlignmentData = z.infer<typeof timelineSchema>;
export function buildAlignment(
  segments: Segment[],
  aligned: ReturnType<typeof align>,
): AlignmentData {
  return {
    segments: segments.map((s, i) => ({
      id: "speech-" + i,
      t: s.t,
      end: s.end,
      text: s.text,
    })),
    actions: aligned.pairs.map((p, i) => ({
      id: "action-" + i,
      t: p.action.t,
      text: p.action.action,
      segmentId: p.speech ? "speech-" + segments.indexOf(p.speech) : undefined,
    })),
  };
}
export function migrateEvidence(
  source: RecipeDoc,
  timeline: AlignmentData,
  frameAt?: (t: number) => string | undefined,
): RecipeDoc {
  const doc = structuredClone(source);
  for (const i of doc.ingredients) {
    const evidence: Evidence[] = [];
    if (i.estimate.evidenceFrameKey && i.estimate.evidenceT !== undefined)
      evidence.push({
        kind: "frame",
        frameKey: i.estimate.evidenceFrameKey,
        t: i.estimate.evidenceT,
      });
    const speech =
      i.said &&
      timeline.segments.find((s) => s.t <= i.said!.t && s.end >= i.said!.t);
    if (speech)
      evidence.push({ kind: "speech", t: speech.t, segmentId: speech.id });
    if (i.confirmed)
      evidence.push({ kind: "family", by: "family", at: i.confirmed.at });
    if (evidence.length) i.evidence = evidence;
  }
  for (const s of doc.steps) {
    const evidence: Evidence[] = [];
    if (s.cue)
      evidence.push({
        kind: "frame",
        frameKey: s.cue.readyFrameKey,
        t: s.cue.t,
      });
    const a = timeline.actions.find((a) => a.t >= s.tStart && a.t <= s.tEnd);
    if (a && !s.cue) {
      const key = frameAt?.(a.t);
      if (key) evidence.push({ kind: "frame", t: a.t, frameKey: key });
    }
    if (a?.segmentId) {
      const seg = timeline.segments.find((item) => item.id === a.segmentId);
      if (seg) evidence.push({ kind: "speech", t: seg.t, segmentId: seg.id });
    }
    if (evidence.length) s.evidence = evidence;
  }
  if ([...doc.ingredients, ...doc.steps].every((x) => x.evidence?.length))
    doc.v = 2;
  return RecipeDocSchema.parse(doc);
}
export function mapEvidenceKeys(
  doc: RecipeDoc,
  alias: (key: string) => string,
) {
  for (const line of [...doc.ingredients, ...doc.steps])
    for (const e of line.evidence ?? [])
      if (e.kind === "frame") e.frameKey = alias(e.frameKey);
}
