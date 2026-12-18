import { z } from "zod";
import { RecipeDocSchema, type RecipeDoc, type Evidence } from "./recipe";
import { findVagueQuantities, type Segment, type align } from "./kitchen";

export const timelineSchema = z.object({
  segments: z.array(
    z.object({
      id: z.string(),
      t: z.number(),
      end: z.number(),
      text: z.string(),
      // Mentions an ingredient but matched no visible action ("said, not seen").
      unmatched: z.boolean().optional(),
      // Contains a vague household measure such as "thoda sa".
      andaaz: z.boolean().optional(),
    }),
  ),
  actions: z.array(
    z.object({
      id: z.string(),
      t: z.number(),
      text: z.string(),
      segmentId: z.string().optional(),
      // A visible ingredient with no matching speech ("seen, not said").
      unmatched: z.boolean().optional(),
      // Ingredients the video model saw in this action.
      ingredients: z.array(z.string()).optional(),
    }),
  ),
});
export type AlignmentData = z.infer<typeof timelineSchema>;

export function buildAlignment(
  segments: Segment[],
  aligned: ReturnType<typeof align>,
): AlignmentData {
  const said = new Set(aligned.saidNotSeen);
  const vague = new Set(findVagueQuantities(segments).map((h) => h.t));
  return {
    segments: segments.map((s, i) => ({
      id: "speech-" + i,
      t: s.t,
      end: s.end,
      text: s.text,
      ...(said.has(s) && { unmatched: true }),
      ...(vague.has(s.t) && { andaaz: true }),
    })),
    actions: aligned.pairs.map((p, i) => ({
      id: "action-" + i,
      t: p.action.t,
      text: p.action.action,
      segmentId: p.speech ? "speech-" + segments.indexOf(p.speech) : undefined,
      ...(p.action.ingredients.length && {
        ingredients: p.action.ingredients,
      }),
      ...(!p.speech && p.action.ingredients.length && { unmatched: true }),
    })),
  };
}

/** Lowercase words with simple plurals folded ("beets" → "beet"). */
export function nameWords(name: string) {
  return name
    .toLowerCase()
    .normalize("NFC")
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
    .map((w) =>
      w.length > 3 && w.endsWith("oes")
        ? w.slice(0, -2)
        : w.length > 3 && w.endsWith("s") && !w.endsWith("ss")
          ? w.slice(0, -1)
          : w,
    );
}
const sameName = (a: string, b: string) =>
  nameWords(a).join(" ") === nameWords(b).join(" ");
/** True when every word of the ingredient's name appears in the text. */
function mentions(text: string, name: string) {
  const words = new Set(nameWords(text));
  const wanted = nameWords(name);
  return wanted.length > 0 && wanted.every((w) => words.has(w));
}

/**
 * Attach source evidence to every ingredient and step (recipe document v2).
 * Steps always cite the recorded frame at their own window. An ingredient
 * seen in an action cites that moment's frame. One that no frame, speech or
 * family confirmation supports is removed from the list and becomes a
 * question for the cook instead. Repeated names ("beet", "beets") are merged.
 */
export function migrateEvidence(
  source: RecipeDoc,
  timeline: AlignmentData,
  frameAt?: (t: number) => string | undefined,
): RecipeDoc {
  const doc = structuredClone(source);
  const speechAt = (t: number) =>
    timeline.segments.find((s) => s.t <= t + 0.5 && s.end >= t - 0.5);
  // Merge repeated ingredients into the first, keeping step references.
  const kept: typeof doc.ingredients = [];
  for (const i of doc.ingredients) {
    const first = kept.find((k) => sameName(k.name, i.name));
    if (!first) {
      kept.push(i);
      continue;
    }
    for (const s of doc.steps)
      s.ingredientIds = [
        ...new Set(s.ingredientIds.map((id) => (id === i.id ? first.id : id))),
      ];
  }
  doc.ingredients = kept;
  for (const i of doc.ingredients) {
    const evidence: Evidence[] = [...(i.evidence ?? [])];
    const has = (kind: Evidence["kind"]) =>
      evidence.some((e) => e.kind === kind);
    if (
      !has("frame") &&
      i.estimate.evidenceFrameKey &&
      i.estimate.evidenceT !== undefined
    )
      evidence.push({
        kind: "frame",
        frameKey: i.estimate.evidenceFrameKey,
        t: i.estimate.evidenceT,
      });
    const speech = i.said && !has("speech") ? speechAt(i.said.t) : undefined;
    if (speech)
      evidence.push({ kind: "speech", t: speech.t, segmentId: speech.id });
    if (!has("frame") && frameAt) {
      const seen = timeline.actions.find((a) =>
        a.ingredients
          ? a.ingredients.some((n) => sameName(n, i.name))
          : mentions(a.text, i.name),
      );
      const key = seen && frameAt(seen.t);
      if (seen && key)
        evidence.push({ kind: "frame", frameKey: key, t: seen.t });
    }
    if (i.confirmed?.by === "family" && !has("family"))
      evidence.push({
        kind: "family",
        by: i.confirmed.name ?? "family",
        at: i.confirmed.at,
      });
    if (evidence.length) i.evidence = evidence;
  }
  const unsupported = doc.ingredients.filter((i) => !i.evidence?.length);
  if (unsupported.length) {
    const gone = new Set(unsupported.map((i) => i.id));
    doc.ingredients = doc.ingredients.filter((i) => !gone.has(i.id));
    for (const s of doc.steps)
      s.ingredientIds = s.ingredientIds.filter((id) => !gone.has(id));
    for (const i of unsupported) {
      if (doc.puchoDadi.some((q) => mentions(q.question, i.name))) continue;
      doc.puchoDadi.push({
        id: "unsupported-" + i.id,
        kind: "unmeasurable",
        question: "How much “" + i.name + "” did you use?",
        questionHi: "आपने “" + (i.nameHi ?? i.name) + "” कितना लिया था?",
        why: "Nothing in the recording showed or said this amount.",
        ...(i.said && { t: i.said.t }),
      });
    }
  }
  for (const s of doc.steps) {
    const evidence: Evidence[] = [...(s.evidence ?? [])];
    if (!evidence.some((e) => e.kind === "frame")) {
      if (s.cue)
        evidence.push({
          kind: "frame",
          frameKey: s.cue.readyFrameKey,
          t: s.cue.t,
        });
      else {
        const action = timeline.actions.find(
          (a) => a.t >= s.tStart && a.t <= s.tEnd,
        );
        const t = action?.t ?? s.tStart;
        const key = frameAt?.(t);
        if (key) evidence.push({ kind: "frame", t, frameKey: key });
      }
    }
    if (!evidence.some((e) => e.kind === "speech")) {
      const action = timeline.actions.find(
        (a) => a.t >= s.tStart && a.t <= s.tEnd && a.segmentId,
      );
      const seg = action
        ? timeline.segments.find((x) => x.id === action.segmentId)
        : s.quote
          ? speechAt(s.tStart)
          : undefined;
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

/** "23 of 25 lines backed by the cook's words or video · 2 confirmed by family" */
export function fidelity(doc: RecipeDoc) {
  const lines = [...doc.ingredients, ...doc.steps];
  const backed = lines.filter((l) =>
    l.evidence?.some(
      (e) =>
        e.kind === "frame" || e.kind === "speech" || e.kind === "dadi-answer",
    ),
  ).length;
  const family = doc.ingredients.filter(
    (i) => i.confirmed?.by === "family",
  ).length;
  const cook =
    doc.ingredients.filter((i) => i.confirmed?.by === "cook").length +
    doc.steps.reduce((n, s) => n + (s.notes?.length ?? 0), 0);
  return { lines: lines.length, backed, family, cook };
}
