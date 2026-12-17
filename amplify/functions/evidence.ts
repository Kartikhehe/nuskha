import { z } from "zod";
import { GetObjectCommand } from "@aws-sdk/client-s3";
import type { ContentBlock } from "@aws-sdk/client-bedrock-runtime";
import {
  ActionSchema,
  align,
  findVagueQuantities,
  type Segment,
} from "../../src/lib/kitchen";
import {
  RecipeDocSchema,
  estimate,
  type RecipeDoc,
} from "../../src/lib/recipe";
import { ask } from "./nova";
import { s3, bucket, type Row } from "./db";
import { basisSchema, supportsQuantity } from "../../src/lib/grounding";
const observation = z.object({
  useful: z.boolean(),
  instruction: z.string().max(450),
  measures: z
    .array(
      z.object({
        ingredient: z.string().min(1).max(80),
        frame: z.number().int(),
        basis: basisSchema,
        quote: z.string().max(300).optional(),
        estimate,
      }),
    )
    .max(12),
  unresolved: z.array(z.string().max(80)).max(18),
  cue: z
    .object({
      earlier: z.number().int(),
      ready: z.number().int(),
      caption: z.string().min(1).max(300),
    })
    .nullable(),
});
export async function reviewEvidence(
  row: Row,
  actions: z.infer<typeof ActionSchema>[],
  segments: Segment[],
  frames: string[],
) {
  const observations = [];
  const models = new Set<string>();
  const observed = actions
    .filter((a) => a.t < row.durationSec && a.ingredients.length)
    .sort((a, b) => a.t - b.t);
  const candidates =
    observed.length <= 6
      ? observed
      : Array.from(
          { length: 6 },
          (_, i) => observed[Math.round((i * (observed.length - 1)) / 5)],
        );
  for (const action of candidates) {
    const start = Math.max(0, Math.floor(action.t) - 2);
    const next = actions.find((a) => a.t > action.t);
    const end = Math.min(
      frames.length - 1,
      Math.ceil(row.durationSec) - 1,
      Math.ceil(next?.t ?? action.t + 8),
      start + 32,
    );
    if (end < start) continue;
    const n = Math.min(8, end - start + 1);
    const times = Array.from({ length: n }, (_, i) =>
      Math.round(start + (i * (end - start)) / Math.max(1, n - 1)),
    );
    const blocks = await Promise.all(
      times.map(async (t) => {
        const obj = await s3.send(
          new GetObjectCommand({ Bucket: bucket, Key: frames[t] }),
        );
        return [
          { text: "Recording time " + t + " seconds" },
          {
            image: {
              format: "jpeg",
              source: { bytes: await obj.Body!.transformToByteArray() },
            },
          },
        ] as ContentBlock[];
      }),
    );
    const lines = segments.filter((s) => s.end >= start - 8 && s.t <= end + 5);
    const { value, modelId } = await ask(
      observation,
      "Inspect these ordered frames of a kitchen recording. Candidate action: " +
        action.action +
        ". Nearby actual speech: " +
        JSON.stringify(lines) +
        '. Return JSON {useful:boolean,instruction:string,measures:[{ingredient:string,frame:integer,basis:"count"|"scale"|"graduation"|"speech"|"unknown",quote?:string,estimate:{low:number,high:number,unit:"g"|"ml"|"tsp"|"tbsp"|"cup"|"piece"|"pinch",confidence:"low"|"medium"|"high",method:"spoken"|"visual"|"household-default",reasoning:string}}],unresolved:[ingredient names],cue:null or {earlier:integer,ready:integer,caption:string}}. All frame references must be recording times provided. Describe one clear instruction supported by these frames. Accept only directly countable pieces (name them as pieces), a legible scale or marked graduation, or an exact nearby speech quotation with a quantity. Otherwise use unresolved. State what is visible and any uncertainty. A labelled ingredient on a board alone does not establish quantity. Never substitute amounts from a typical recipe. Do not count pieces of a chopped vegetable as entire vegetables. For uncertain amounts return unresolved names. If a visible change helps a first-timer (ingredients loaded, chunks becoming smooth, mixture ready to pour), select two different times whose frames demonstrate it and describe the visible difference. Return useful false for ads or titles.',
      blocks.flat(),
      row.id,
    );
    models.add(modelId);
    if (!value.useful) continue;
    const unresolved = new Set(value.unresolved);
    const measures = value.measures
      .filter(
        (m) =>
          times.includes(m.frame) &&
          supportsQuantity(
            m.basis,
            m.estimate,
            m.quote ?? "",
            lines.map((s) => s.text),
          ),
      )
      .map((m) => ({
        ...m,
        estimate: {
          ...m.estimate,
          evidenceT: m.frame,
          evidenceFrameKey: frames[m.frame],
        },
      }));
    for (const m of value.measures)
      if (!measures.some((v) => v.ingredient === m.ingredient))
        unresolved.add(m.ingredient);
    const c = value.cue;
    const cue =
      c &&
      times.includes(c.earlier) &&
      times.includes(c.ready) &&
      c.earlier < c.ready
        ? {
            caption: c.caption,
            t: c.ready,
            notYetFrameKey: frames[c.earlier],
            readyFrameKey: frames[c.ready],
          }
        : undefined;
    observations.push({
      action,
      tStart: start,
      tEnd: Math.max(start + 0.01, end),
      instruction: value.instruction,
      measures,
      unresolved: [...unresolved],
      cue,
    });
  }
  return { observations, models: [...models], calls: candidates.length };
}
export function evidenceDraft(
  row: Row,
  review: Awaited<ReturnType<typeof reviewEvidence>>,
  segments: Segment[],
  aligned: ReturnType<typeof align>,
  modelIds: string[],
  turns: number,
): RecipeDoc {
  const ingredients: RecipeDoc["ingredients"] = [],
    steps: RecipeDoc["steps"] = [],
    questions: RecipeDoc["puchoDadi"] = [];
  const ids = new Map<string, string>();
  const question = (name: string, t: number) => {
    if (questions.some((q) => q.question.includes("“" + name + "”"))) return;
    questions.push({
      id: "q-" + questions.length,
      t,
      kind: "unmeasurable",
      question: "How much “" + name + "” did you use?",
      questionHi: "आपने “" + name + "” कितना लिया था?",
      why: "The recording does not establish the quantity.",
    });
  };
  for (const obs of review.observations) {
    const ingredientIds: string[] = [];
    for (const m of obs.measures) {
      const name = m.ingredient.trim().toLowerCase();
      let id = ids.get(name);
      if (!id) {
        id = "ingredient-" + ids.size;
        ids.set(name, id);
        ingredients.push({ id, name: m.ingredient, estimate: m.estimate });
      }
      ingredientIds.push(id);
    }
    for (const name of obs.unresolved) question(name, obs.tStart);
    steps.push({
      id: "step-" + (steps.length + 1),
      order: steps.length + 1,
      title:
        obs.instruction.split(/[.!?]/)[0].slice(0, 90) || "Watch this step",
      instruction: obs.instruction || obs.action.action,
      tStart: obs.tStart,
      tEnd: obs.tEnd,
      ingredientIds: [...new Set(ingredientIds)],
      cue: obs.cue,
    });
  }
  for (const hit of findVagueQuantities(segments)) question(hit.text, hit.t);
  for (const s of aligned.saidNotSeen.slice(0, 10))
    questions.push({
      id: "q-" + questions.length,
      kind: "said-not-seen",
      t: s.t,
      question:
        "What were you adding when you said “" + s.text.slice(0, 180) + "”?",
      questionHi: "यह कहते समय आप क्या डाल रहे थे?",
      why: "The ingredient was heard outside a matched visible action.",
    });
  return RecipeDocSchema.parse({
    v: 1,
    title: row.title,
    servings: 1,
    batchYieldUnknown: true,
    needsReview: true,
    totalMinutes: 0,
    summary:
      "Follow the observed steps and compare the frames. The cook can fill in the missing measures.",
    ingredients,
    steps,
    puchoDadi: questions,
    alignment: {
      matched: aligned.pairs.filter((p) => p.speech).length,
      saidNotSeen: aligned.saidNotSeen.length,
      seenNotSaid: aligned.seenNotSaid.length,
    },
    provenance: {
      transcribeJob: row.attempt,
      models: modelIds,
      agentTurns: turns,
      generatedAt: new Date().toISOString(),
    },
  });
}
