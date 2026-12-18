"use client";
import { Amplify } from "aws-amplify";
import { fetchAuthSession } from "aws-amplify/auth";
import { generateClient } from "aws-amplify/api";
import type { Schema } from "../../amplify/data/resource";
import { z } from "zod";
import { RecipeDocSchema } from "./recipe";
export const cardSchema = z.object({
  owned: z.boolean().optional(),
  id: z.uuid(),
  title: z.string(),
  cookName: z.string(),
  cookRelation: z.string(),
  status: z.string(),
  createdAt: z.string(),
  answeredAt: z.string().optional(),
  familyId: z.string().optional(),
  hero: z.url().optional(),
});
export const bookSchema = z.object({
  id: z.string(),
  title: z.string(),
  cookName: z.string(),
  cookRelation: z.string(),
  status: z.string(),
  revision: z.number(),
  failureReason: z.string().optional(),
  doc: RecipeDocSchema.optional(),
  video: z.string().optional(),
  captions: z.string().optional(),
  alignmentUrl: z.string().optional(),
  images: z.record(z.string(), z.string()),
  audio: z.record(z.string(), z.string()).optional(),
  hasShare: z.boolean().optional(),
  share: z
    .object({
      expiresAt: z.number(),
      clips: z.boolean(),
      faces: z.number(),
      images: z.number(),
    })
    .optional(),
  hasAnswerLink: z.boolean().optional(),
  videoRemoved: z.boolean().optional(),
  purposes: z
    .object({
      recipe: z.literal(true),
      family: z.boolean(),
      keepVideo: z.boolean(),
    })
    .optional(),
  role: z.enum(["owner", "editor", "viewer"]).optional(),
  familyId: z.string().optional(),
  credit: z
    .object({
      creator: z.string(),
      work: z.string(),
      source: z.url({ protocol: /^https$/ }),
      license: z.string(),
      licenseUrl: z.url({ protocol: /^https$/ }),
      changes: z.string(),
    })
    .optional(),
});
export const transferSchema = z.object({
  id: z.uuid(),
  partSize: z.number().int().positive(),
  urls: z.array(z.url()),
  done: z.array(z.object({ PartNumber: z.number(), ETag: z.string() })),
});
let init: Promise<void> | undefined;
export function configure() {
  if (!init)
    init = fetch("/aws-config.json", { cache: "no-store" })
      .then(async (r) => {
        if (!r.ok)
          throw Error("The family notebook service is being configured.");
        const config = await r.json();
        if (!config.auth?.user_pool_id || !config.data?.url)
          throw Error("Notebook service unavailable.");
        Amplify.configure(config);
      })
      .catch((e) => {
        init = undefined;
        throw e;
      });
  return init;
}
type Op =
  | "listFamilies"
  | "getFamily"
  | "recipeHistory"
  | "getMediaUrls"
  | "createFamily"
  | "createInvite"
  | "acceptInvite"
  | "revokeInvite"
  | "changeMember"
  | "addCook"
  | "assignFamily"
  | "beginUpload"
  | "resumeUpload"
  | "finishUpload"
  | "startProcessing"
  | "editRecipe"
  | "createShareLink"
  | "revokeShareLink"
  | "removeRecipe"
  | "exportRecipe"
  | "getProfile"
  | "saveProfile"
  | "eraseAccount"
  | "shelf"
  | "openRecipe"
  | "pipelineStatus"
  | "getSharedRecipe"
  | "createAnswerLink"
  | "revokeAnswerLink"
  | "askRecipe"
  | "addQuestion"
  | "speak"
  | "getConsent"
  | "dropVideo"
  | "saveKit"
  | "getDictionary"
  | "getAnswerQuestions"
  | "beginAnswer"
  | "submitAnswer"
  | "answerStatus"
  | "reportPage"
  | "listReports"
  | "resolveReport";
const queries = [
  "listFamilies",
  "getFamily",
  "recipeHistory",
  "getMediaUrls",
  "exportRecipe",
  "getProfile",
  "shelf",
  "openRecipe",
  "pipelineStatus",
  "getSharedRecipe",
  "speak",
  "getConsent",
  "getDictionary",
  "getAnswerQuestions",
  "answerStatus",
  "listReports",
] as const;
type QueryOp = (typeof queries)[number];
const queryOps = new Set<Op>(queries);
/** Operations a signed-out visitor may call with a capability token. */
const guestOps = new Set<Op>([
  "getSharedRecipe",
  "getAnswerQuestions",
  "beginAnswer",
  "submitAnswer",
  "answerStatus",
  "reportPage",
]);
export async function request<T>(
  op: Op,
  input: object,
  schema: z.ZodType<T>,
): Promise<T> {
  await configure();
  const client = generateClient<Schema>();
  const params = { input: JSON.stringify(input) };
  const guest = guestOps.has(op);
  const idToken = guest
    ? undefined
    : (await fetchAuthSession()).tokens?.idToken?.toString();
  const opts = guest
    ? { authMode: "identityPool" as const }
    : {
        authMode: "userPool" as const,
        ...(idToken && { headers: { Authorization: idToken } }),
      };
  const response = queryOps.has(op)
    ? await client.queries[op as QueryOp](params, opts)
    : await client.mutations[op as Exclude<Op, QueryOp>](params, opts);
  if (response.errors?.length) throw Error(response.errors[0].message);
  const raw = response.data;
  return schema.parse(typeof raw === "string" ? JSON.parse(raw) : raw);
}
export function message(e: unknown) {
  return e instanceof Error ? e.message : "Please try again.";
}
