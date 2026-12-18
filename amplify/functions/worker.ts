import { Metrics, MetricUnit } from "@aws-lambda-powertools/metrics";
import { Tracer } from "@aws-lambda-powertools/tracer";
import { MediaConvertClient, ProbeCommand } from "@aws-sdk/client-mediaconvert";
import {
  GetTranscriptionJobCommand,
  StartTranscriptionJobCommand,
  TranscribeClient,
} from "@aws-sdk/client-transcribe";
import { z } from "zod";
import { ActionSchema } from "../../src/lib/kitchen";
import { RecipeDocSchema } from "../../src/lib/recipe";
import {
  readRow,
  updateRow,
  objectText,
  put,
  frameRoot,
  rawRoot,
  bucket,
  log,
  clear,
  type Row,
} from "./db";
import { ask, video, meter, resetMeter } from "./nova";
import { measureRecipe } from "./measure";
import { answerStage } from "./merge";
import { keys as listKeys } from "./db";
import { estimateRunCost, type RunUsage } from "../../src/lib/cost";
const mc = new MediaConvertClient({}),
  speech = new TranscribeClient({});
export const timelineSchema = z.object({
  actions: z.array(ActionSchema).min(1).max(250),
  visibleIngredients: z.array(z.string()),
  dishGuess: z.string(),
});
async function processStage(event: unknown) {
  const { id, attempt, op } = z
    .object({
      id: z.uuid(),
      attempt: z.string().regex(/^recipe-[\w-]+$/),
      op: z.enum([
        "gate",
        "watch",
        "transcribe",
        "poll",
        "measure",
        "publish",
        "failed",
      ]),
    })
    .parse(event);
  const r = await readRow(id);
  if (!r || r.attempt !== attempt || r.status === "DELETING")
    throw Error("Attempt closed");
  const guard = "attempt=:a AND attribute_exists(id) AND #k0 <> :deleted";
  const status = (state: string, extra: Record<string, unknown> = {}) =>
    updateRow(id, { status: state, ...extra }, guard, {
      ":a": attempt,
      ":deleted": "DELETING",
    });
  const base = { id, attempt },
    f = frameRoot(r),
    raw = rawRoot(r),
    source = "s3://" + bucket + "/" + r.videoKey;
  log.info("Kitchen stage", { recipeId: id, op });
  if (op !== "failed") {
    try {
      return await runStage(r);
    } finally {
      // Persist this stage's metered model use; publish adds it up.
      if (meter.inputTokens || meter.outputTokens || meter.guardrailUnits)
        await put(
          f + "usage/" + op + "-" + Date.now() + ".json",
          JSON.stringify(meter),
        );
      else if (op === "poll")
        await put(f + "usage/poll-" + Date.now() + ".json", "{}");
    }
  }
  return runStage(r);
  async function runStage(r: Row) {
    if (op === "failed") {
      await status("FAILED", {
        failureReason:
          "Processing stopped before the notebook was ready. Check that the clip has audible speech and visible cooking, then retry.",
      });
      return base;
    }
    if (op === "gate") {
      const probe = await mc.send(
        new ProbeCommand({ InputFiles: [{ FileUrl: source }] }),
      );
      const c = probe.ProbeResults?.[0]?.Container;
      let reason = "";
      if (
        !c?.Duration ||
        c.Duration > 600 ||
        !c.Tracks?.some((t) => t.TrackType === "video") ||
        !["mp4", "quicktime", "webm", "matroska"].includes(c.Format ?? "")
      )
        reason =
          "Choose a decodable MP4, MOV or WebM cooking video up to ten minutes long.";
      else if (!c.Tracks.some((t) => t.TrackType === "audio"))
        reason =
          "This recording has no audio track. Please include the cook’s commentary.";
      if (!reason) {
        const { value } = await ask(
          z.object({
            isCooking: z.boolean(),
            unsafe: z.boolean(),
            dishGuess: z.string(),
          }),
          "Is this a cooking demonstration suitable for a family recipe? Return {isCooking:boolean,unsafe:boolean,dishGuess:string}.",
          [video(r)],
          id,
        );
        if (!value.isCooking || value.unsafe)
          reason =
            "This clip could not be used as a family cooking demonstration.";
      }
      if (reason) {
        await clear(r.root);
        await status("REJECTED", { failureReason: reason });
        return { ...base, accepted: false };
      }
      await status("PROCESSING", { durationSec: c!.Duration });
      return {
        ...base,
        accepted: true,
        source,
        destination: "s3://" + bucket + "/" + f + "kitchen",
      };
    }
    if (op === "watch") {
      const result = await ask(
        timelineSchema,
        "Watch the complete recording in temporal order. Return {actions:[{t:seconds,action:short English description,ingredients:[visible ingredient names],utensil?:string,heat?:string}],visibleIngredients:[string],dishGuess:string}. Include changes in colour or texture. Only record observable actions. Duration is " +
          r.durationSec +
          " seconds.",
        [video(r)],
        id,
      );
      await put(f + "timeline.json", JSON.stringify(result));
      return base;
    }
    if (op === "transcribe") {
      const args = {
        TranscriptionJobName: attempt,
        Media: { MediaFileUri: source },
        OutputBucketName: bucket,
        OutputKey: raw + "words.json",
      };
      try {
        await speech.send(
          new StartTranscriptionJobCommand({
            ...args,
            ...(r.languages.length > 1
              ? {
                  IdentifyMultipleLanguages: true,
                  LanguageOptions: ["hi-IN", "en-IN"],
                }
              : { LanguageCode: r.languages[0] as "hi-IN" | "en-IN" }),
          }),
        );
      } catch (e) {
        if (
          e instanceof Error &&
          e.name === "BadRequestException" &&
          r.languages.length > 1
        ) {
          await speech.send(
            new StartTranscriptionJobCommand({
              ...args,
              LanguageCode: "hi-IN",
            }),
          );
        } else if (!(e instanceof Error && e.name === "ConflictException"))
          throw e;
      }
      return base;
    }
    if (op === "poll") {
      const job = (
        await speech.send(
          new GetTranscriptionJobCommand({ TranscriptionJobName: attempt }),
        )
      ).TranscriptionJob;
      if (job?.TranscriptionJobStatus === "FAILED")
        throw Error("Speech recognition failed");
      return { status: job?.TranscriptionJobStatus };
    }
    if (op === "measure") {
      await measureRecipe(r);
      return base;
    }
    const doc = RecipeDocSchema.parse(
      JSON.parse(await objectText(f + "recipe.json")),
    );
    const hero =
      doc.steps.find((s) => s.cue)?.cue?.readyFrameKey ??
      doc.ingredients.find((i) => i.estimate.evidenceFrameKey)?.estimate
        .evidenceFrameKey;
    doc.provenance.cost = await measuredCost(f, r.durationSec);
    await status("READY", {
      doc,
      title: r.title === "Family recipe" ? doc.title : r.title,
      heroFrameKey: hero ?? "",
      revision: r.revision + 1,
    });
    const single = metrics.singleMetric();
    single.addMetric(
      "RecipeCostUSD",
      MetricUnit.NoUnit,
      doc.provenance.cost.usd,
    );
    if (doc.provenance.ignoredSegments)
      metrics
        .singleMetric()
        .addMetric(
          "IgnoredSpeechSegments",
          MetricUnit.Count,
          doc.provenance.ignoredSegments,
        );
    if (r.purposes && !r.purposes.keepVideo) {
      // The cook agreed to a recipe, not to keeping the recording.
      await clear(r.root);
      await clear(f + "kitchen-preview");
      await updateRow(
        id,
        { videoRemoved: true },
        "attempt=:a AND attribute_exists(id)",
        { ":a": attempt },
      );
    }
    return base;
  }
}

/** Add up what this run metered; Transcribe and MediaConvert bill by duration. */
async function measuredCost(root: string, durationSec: number) {
  const files = await listKeys(root + "usage/");
  const usage: RunUsage = {
    inputTokens: 0,
    outputTokens: 0,
    transcribeSeconds: Math.max(15, Math.ceil(durationSec)),
    mediaConvertMinutes: Math.ceil(durationSec / 60),
    pollyCharacters: 0,
    guardrailTextUnits: 0,
    // Fixed states plus three per transcription poll (wait, check, choice).
    stateTransitions: 12,
  };
  for (const key of files) {
    if (key.includes("/usage/poll-")) usage.stateTransitions += 3;
    const m = z
      .object({
        inputTokens: z.number().default(0),
        outputTokens: z.number().default(0),
        guardrailUnits: z.number().default(0),
      })
      .parse(JSON.parse((await objectText(key)) || "{}"));
    usage.inputTokens += m.inputTokens;
    usage.outputTokens += m.outputTokens;
    usage.guardrailTextUnits += m.guardrailUnits;
  }
  const cost = estimateRunCost(usage);
  return { usd: cost.usd, inr: cost.inr, usage };
}

const metrics = new Metrics({
  namespace: "Nuskha",
  serviceName: "KitchenPipeline",
});
const tracer = new Tracer({ serviceName: "KitchenPipeline" });
export async function handler(event: unknown) {
  resetMeter();
  const answer = z
    .object({ op: z.string().startsWith("answer"), answerId: z.uuid() })
    .safeParse(event);
  if (answer.success) {
    metrics.addDimension("Stage", answer.data.op);
    try {
      return await answerStage(event);
    } catch (error) {
      metrics.addMetric("StageErrors", MetricUnit.Count, 1);
      throw error;
    } finally {
      metrics.publishStoredMetrics();
    }
  }
  const stage = z.object({ op: z.string().max(32), id: z.uuid() }).parse(event);
  const started = Date.now();
  metrics.addDimension("Stage", stage.op);
  tracer.putAnnotation("recipeId", stage.id);
  try {
    return await processStage(event);
  } catch (error) {
    metrics.addMetric("StageErrors", MetricUnit.Count, 1);
    throw error;
  } finally {
    metrics.addMetric(
      "StageDuration",
      MetricUnit.Milliseconds,
      Date.now() - started,
    );
    metrics.publishStoredMetrics();
  }
}
