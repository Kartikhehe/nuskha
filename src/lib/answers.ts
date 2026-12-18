import { z } from "zod";
import { RecipeDocSchema, unit, type RecipeDoc } from "./recipe";

/** What the merge step concluded from the cook's spoken answer. */
export const OutcomeSchema = z.object({
  outcome: z.enum(["quantity", "note", "unclear"]),
  ingredientId: z.string().max(64).optional(),
  ingredientName: z.string().trim().min(1).max(80).optional(),
  low: z.number().positive().max(1e6).optional(),
  high: z.number().positive().max(1e6).optional(),
  unit: unit.optional(),
  noteEn: z.string().trim().min(1).max(600),
});
export type Outcome = z.infer<typeof OutcomeSchema>;

export type AnswerMeta = {
  questionId: string;
  answerId: string;
  transcript: string;
  audioKey: string;
  by: string;
  at: string;
};

const stepAt = (doc: RecipeDoc, t?: number) => {
  if (t === undefined) return doc.steps[0];
  return (
    doc.steps.find((s) => s.tStart <= t && s.tEnd >= t) ??
    [...doc.steps].sort(
      (a, b) => Math.abs(a.tStart - t) - Math.abs(b.tStart - t),
    )[0]
  );
};
const clip = (s: string) => s.trim().slice(0, 600);

/**
 * Merge a voice answer into the recipe. The question keeps her words and
 * audio. A stated amount confirms (or adds) an ingredient; anything else
 * becomes a note on the step where the question arose. Every change carries
 * dadi-answer evidence pointing at her recording.
 */
export function applyAnswer(
  source: RecipeDoc,
  meta: AnswerMeta,
  raw: Outcome,
): { doc: RecipeDoc; changed: string; ingredientId?: string } {
  const result = OutcomeSchema.parse(raw);
  const doc = structuredClone(source);
  const q = doc.puchoDadi.find((x) => x.id === meta.questionId);
  if (!q) throw Error("Question unavailable");
  if (q.answeredAt) throw Error("Question already answered");
  const heard = clip(meta.transcript);
  q.answer = clip(result.noteEn);
  if (heard) q.answerHi = heard;
  q.answeredBy = meta.by;
  q.answeredAt = meta.at;
  q.answerAudioKey = meta.audioKey;
  const evidence = {
    kind: "dadi-answer" as const,
    by: meta.by,
    at: meta.at,
    segmentId: meta.answerId,
    audioKey: meta.audioKey,
  };
  const low = result.low ?? result.high,
    high = result.high ?? result.low;
  if (result.outcome === "quantity" && low && high && result.unit) {
    const [lo, hi] = low <= high ? [low, high] : [high, low];
    let ingredient =
      doc.ingredients.find((i) => i.id === result.ingredientId) ??
      (result.ingredientName
        ? doc.ingredients.find(
            (i) =>
              i.name.toLowerCase() === result.ingredientName!.toLowerCase(),
          )
        : undefined);
    if (!ingredient) {
      if (!result.ingredientName) throw Error("Ingredient name missing");
      const step = stepAt(doc, q.t);
      ingredient = {
        id: "answer-" + meta.answerId.slice(0, 8),
        name: result.ingredientName,
        estimate: {
          low: lo,
          high: hi,
          unit: result.unit,
          confidence: "high",
          method: "dadi-answer",
          reasoning: clip(meta.by + " said: “" + (heard || q.answer) + "”"),
        },
      };
      doc.ingredients.push(ingredient);
      step.ingredientIds.push(ingredient.id);
    }
    ingredient.confirmed = {
      value: (lo + hi) / 2,
      unit: result.unit,
      by: "cook",
      name: meta.by,
      at: meta.at,
      audioKey: meta.audioKey,
    };
    ingredient.evidence = [...(ingredient.evidence ?? []), evidence];
    return {
      doc: RecipeDocSchema.parse(doc),
      changed: "Confirmed " + ingredient.name,
      ingredientId: ingredient.id,
    };
  }
  const step = stepAt(doc, q.t);
  step.notes = [
    ...(step.notes ?? []),
    {
      text: q.answer,
      ...(heard && { textHi: heard }),
      by: meta.by,
      at: meta.at,
      audioKey: meta.audioKey,
    },
  ].slice(-20);
  step.evidence = [...(step.evidence ?? []), evidence];
  return {
    doc: RecipeDocSchema.parse(doc),
    changed:
      result.outcome === "note"
        ? "Added a note to step " + step.order
        : "Kept the answer to " + "“" + q.question.slice(0, 60) + "”",
  };
}
