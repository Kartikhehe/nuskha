import { z } from "zod";
const line = z.string().trim().min(1).max(600),
  time = z.number().min(0).max(600),
  id = z.string().regex(/^[\w-]{1,64}$/);
export const unit = z.enum(["g", "ml", "tsp", "tbsp", "cup", "piece", "pinch"]);
export const estimate = z
  .object({
    low: z.number().positive(),
    high: z.number().positive(),
    unit,
    confidence: z.enum(["low", "medium", "high"]),
    method: z.enum([
      "spoken",
      "visual",
      "household-default",
      "learned",
      "dadi-answer",
    ]),
    evidenceT: time.optional(),
    evidenceFrameKey: z.string().optional(),
    reasoning: line,
    learnedFrom: z.number().int().positive().optional(),
  })
  .refine((e) => e.high >= e.low, "Invalid quantity range");
export const EvidenceSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("frame"), t: time, frameKey: z.string().min(1) }),
  z.object({ kind: z.literal("speech"), t: time, segmentId: id }),
  z.object({ kind: z.literal("family"), by: line, at: z.iso.datetime() }),
  z.object({
    kind: z.literal("dadi-answer"),
    by: line,
    at: z.iso.datetime(),
    segmentId: id,
    audioKey: z.string().optional(),
  }),
]);
export type Evidence = z.infer<typeof EvidenceSchema>;
const ingredient = z.object({
  evidence: z.array(EvidenceSchema).min(1).optional(),
  id,
  name: line,
  nameHi: line.optional(),
  said: z.object({ text: line, textRoman: line, t: time }).optional(),
  estimate,
  confirmed: z
    .object({
      value: z.number().positive(),
      unit,
      // "family": a member typed the measure. "cook": the cook said it in a voice answer.
      by: z.enum(["family", "cook"]),
      name: line.optional(),
      at: z.iso.datetime(),
      audioKey: z.string().optional(),
    })
    .optional(),
});
const step = z.object({
  evidence: z.array(EvidenceSchema).min(1).optional(),
  id,
  order: z.number().int().positive(),
  title: line,
  instruction: line,
  tStart: time,
  tEnd: time,
  heat: z.enum(["low", "medium", "high", "off"]).optional(),
  minutes: z.number().positive().max(1440).optional(),
  quote: z.object({ hi: line, roman: line, en: line }).optional(),
  ingredientIds: z.array(id),
  notes: z
    .array(
      z.object({
        text: line,
        textHi: line.optional(),
        by: line,
        at: z.iso.datetime(),
        audioKey: z.string().optional(),
      }),
    )
    .max(20)
    .optional(),
  cue: z
    .object({
      caption: line,
      quoteHi: line.optional(),
      quoteRoman: line.optional(),
      notYetFrameKey: z.string().optional(),
      readyFrameKey: z.string(),
      t: time,
    })
    .optional(),
});
export const RecipeDocSchema = z
  .object({
    v: z.union([z.literal(1), z.literal(2)]),
    title: line,
    titleHi: line.optional(),
    servings: z.number().int().min(1).max(100),
    totalMinutes: z.number().nonnegative(),
    summary: line,
    needsReview: z.boolean().optional(),
    batchYieldUnknown: z.boolean().optional(),
    speechDetected: z.boolean().optional(),
    ingredients: z.array(ingredient).max(80),
    steps: z.array(step).min(1).max(100),
    puchoDadi: z
      .array(
        z.object({
          id,
          question: line,
          questionHi: line,
          why: line,
          t: time.optional(),
          kind: z.enum([
            "said-not-seen",
            "seen-not-said",
            "unmeasurable",
            "unclear-heat",
            "unclear-time",
            "other",
          ]),
          answer: line.optional(),
          answerHi: line.optional(),
          answeredBy: line.optional(),
          answeredAt: z.iso.datetime().optional(),
          answerAudioKey: z.string().optional(),
        }),
      )
      .max(80),
    alignment: z.object({
      matched: z.number().int().nonnegative(),
      saidNotSeen: z.number().int().nonnegative(),
      seenNotSaid: z.number().int().nonnegative(),
    }),
    provenance: z.object({
      ignoredSegments: z.number().int().nonnegative().optional(),
      transcribeJob: line,
      models: z.array(line),
      agentTurns: z.number().int().nonnegative(),
      generatedAt: z.iso.datetime(),
      cost: z
        .object({
          usd: z.number().nonnegative(),
          inr: z.number().nonnegative(),
          usage: z.record(z.string(), z.number().nonnegative()),
        })
        .optional(),
    }),
  })
  .superRefine((doc, ctx) => {
    if (
      doc.v === 2 &&
      [...doc.ingredients, ...doc.steps].some((line) => !line.evidence?.length)
    )
      ctx.addIssue({
        code: "custom",
        message: "Each line requires source evidence",
      });
    const known = new Set(doc.ingredients.map((i) => i.id));
    const used = new Set(doc.steps.flatMap((s) => s.ingredientIds));
    if (
      known.size !== doc.ingredients.length ||
      [...known].some((id) => !used.has(id)) ||
      [...used].some((id) => !known.has(id))
    )
      ctx.addIssue({ code: "custom", message: "Check ingredient references" });
    doc.steps.forEach((s, i) => {
      if (
        s.order !== i + 1 ||
        s.tEnd <= s.tStart ||
        (i > 0 && s.tStart < doc.steps[i - 1].tStart)
      )
        ctx.addIssue({
          code: "custom",
          message: "Steps must follow the recording",
          path: ["steps", i],
        });
    });
  });
export type RecipeDoc = z.infer<typeof RecipeDocSchema>;
export const mediaTypes = [
  "video/mp4",
  "video/quicktime",
  "video/webm",
] as const;
export const UploadSchema = z.object({
  title: z.string().trim().max(100),
  cookName: z.string().trim().min(1).max(80),
  cookRelation: z.string().trim().min(1).max(50),
  languages: z
    .array(z.enum(["hi-IN", "en-IN"]))
    .min(1)
    .max(2),
  mime: z.enum(mediaTypes),
  bytes: z.number().int().positive().max(500000000),
  duration: z.number().positive().max(600),
  consent: z.literal(true),
  // Older clients send only the boolean above; the server then records the
  // original single-purpose notice.
  purposes: z
    .object({
      recipe: z.literal(true),
      family: z.boolean(),
      keepVideo: z.boolean(),
    })
    .optional(),
  noticeVersion: z.string().max(20).optional(),
  familyId: z.uuid().optional(),
  cookId: z.uuid().optional(),
});
export const NOTICE_VERSION = "2026-12-18";
export type Purposes = { recipe: true; family: boolean; keepVideo: boolean };
export type UploadInput = z.infer<typeof UploadSchema>;
