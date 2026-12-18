/**
 * Live end-to-end check of the v2 loop on a sandbox deployment:
 * upload → recipe with evidence and measured cost → grounded question →
 * read-aloud → answer link → signed-out voice answer → merged recipe.
 *
 * Uses the disposable QA account in .qa/owner.json (or QA_ACCOUNT_FILE) and the credited
 * public sample recording. Prints only status words and counts, never tokens
 * or URLs. Pass --keep to leave the recipe in place (for sample export or
 * check-share-reports.mts, with --family-consent).
 */
import { readFileSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
import { Amplify } from "aws-amplify";
import { signIn, signOut, fetchAuthSession } from "aws-amplify/auth";
import { generateClient } from "aws-amplify/api";
import { PollyClient, SynthesizeSpeechCommand } from "@aws-sdk/client-polly";
import type { Schema } from "../amplify/data/resource";
import { NOTICE_VERSION } from "../src/lib/recipe";

const cfg = JSON.parse(readFileSync("amplify_outputs.json", "utf8"));
const qa = JSON.parse(
  readFileSync(process.env.QA_ACCOUNT_FILE ?? ".qa/owner.json", "utf8"),
);
if (
  qa.pool !== cfg.auth.user_pool_id ||
  !/^nuskha-qa-[\da-f-]+@example\.invalid$/.test(qa.email)
)
  throw Error("Use the disposable QA owner account for this sandbox.");
Amplify.configure(cfg);
const client = generateClient<Schema>();
const guestOps = new Set([
  "getAnswerQuestions",
  "beginAnswer",
  "submitAnswer",
  "answerStatus",
]);
const queries = new Set([
  "shelf",
  "openRecipe",
  "pipelineStatus",
  "speak",
  "getAnswerQuestions",
  "answerStatus",
  "getConsent",
]);
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function op(name: string, input: object): Promise<any> {
  // Like the app, send the ID token: its claims carry email_verified.
  const opts = guestOps.has(name)
    ? { authMode: "identityPool" as const }
    : {
        authMode: "userPool" as const,
        headers: {
          Authorization: String((await fetchAuthSession()).tokens?.idToken),
        },
      };
  const params = { input: JSON.stringify(input) };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const ops: any = queries.has(name) ? client.queries : client.mutations;
  const r = await ops[name](params, opts);
  if (r.errors?.length) throw Error(name + ": " + r.errors[0].message);
  return typeof r.data === "string" ? JSON.parse(r.data) : r.data;
}
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
// --family-consent records consent to family sharing, for share-link checks.
const shareConsent = process.argv.includes("--family-consent");
const step = (label: string, detail = "") =>
  console.log("✓ " + label + (detail ? " — " + detail : ""));

await signIn({
  username: qa.email,
  password: qa.password,
  options: { authFlowType: "USER_SRP_AUTH" },
});
// Remove recipes left by an interrupted earlier run.
for (const card of await op("shelf", {}))
  if (
    card.owned !== false &&
    card.title === "Beet, carrot, apple and ginger juice"
  )
    await op("removeRecipe", { id: card.id });
if (process.argv.includes("--cleanup")) {
  step("cleaned up");
  await signOut();
  process.exit(0);
}
const bytes = readFileSync("public/sample/recording.mp4");
const upload = await op("beginUpload", {
  title: "Beet, carrot, apple and ginger juice",
  cookName: "The Daily Vitamin",
  cookRelation: "Creator",
  languages: ["en-IN"],
  mime: "video/mp4",
  consent: true,
  purposes: { recipe: true, family: shareConsent, keepVideo: true },
  noticeVersion: NOTICE_VERSION,
  duration: 268.59,
  bytes: bytes.length,
});
const put = await fetch(upload.urls[0], { method: "PUT", body: bytes });
assert(put.ok, "video upload");
await op("finishUpload", {
  id: upload.id,
  parts: [{ PartNumber: 1, ETag: put.headers.get("etag") }],
});
const consent = await op("getConsent", { id: upload.id });
assert.equal(consent.noticeVersion, NOTICE_VERSION);
assert.equal(consent.purposes.family, shareConsent);
step("upload and consent record", "notice " + consent.noticeVersion);

const started = Date.now();
let status = "";
for (let i = 0; i < 120; i++) {
  try {
    status = (await op("startProcessing", { id: upload.id })).status;
  } catch (e) {
    if (!/Finish uploading|checking/i.test(String(e))) throw e;
  }
  if (["PROCESSING", "READY"].includes(status)) break;
  await wait(5000);
}
for (let i = 0; i < 180 && status !== "READY"; i++) {
  await wait(10000);
  const s = await op("pipelineStatus", { id: upload.id });
  status = s.status;
  if (status === "FAILED") throw Error("Pipeline failed: " + s.reason);
}
assert.equal(status, "READY");
step("pipeline", Math.round((Date.now() - started) / 1000) + " s");

const book = await op("openRecipe", { id: upload.id });
const doc = book.doc;
assert.equal(doc.v, 2, "evidence document");
const lines = [...doc.ingredients, ...doc.steps];
const backed = lines.filter((l) => l.evidence?.length).length;
const cost = doc.provenance.cost;
assert(cost && cost.usd > 0, "measured cost recorded");
step(
  "evidence",
  backed +
    "/" +
    lines.length +
    " lines backed, " +
    doc.puchoDadi.length +
    " questions",
);
step("measured cost", "$" + cost.usd.toFixed(4) + " (₹" + cost.inr + ")");

const asked = await op("askRecipe", {
  id: upload.id,
  question: "How much ginger goes in, and when?",
});
assert(["answered", "not_in_video"].includes(asked.status));
step(
  "ask",
  asked.status + ", " + (asked.citations?.length ?? 0) + " citations",
);
const spoken = await op("speak", {
  id: upload.id,
  stepId: doc.steps[0].id,
  lang: "en",
});
assert(spoken.url, "voice url");
step("read aloud");

if (!doc.puchoDadi.length)
  await op("addQuestion", {
    id: upload.id,
    revision: book.revision,
    question: "How much ginger do you use?",
    questionHi: "अदरक कितना डालती हैं?",
  });
const link = await op("createAnswerLink", { id: upload.id });
assert.match(link.token, /^[\w-]{43}$/);
step("answer link");
if (process.argv.includes("--link-only")) {
  // For the browser check: the token stays in the ignored .qa folder.
  writeFileSync(
    ".qa/pucho-link.json",
    JSON.stringify({ token: link.token, id: upload.id }),
    { mode: 0o600 },
  );
  step("link saved for the browser check");
  await signOut();
  process.exit(0);
}
await signOut();

const questions = await op("getAnswerQuestions", {
  token: link.token,
  lang: "hi",
});
assert(questions.questions.length > 0, "open questions");
const q = questions.questions[0];
assert((await fetch(q.audio)).ok, "question audio");
step("guest questions", questions.questions.length + " open, audio plays");
const polly = new PollyClient({ region: cfg.auth.aws_region });
const speech = await polly.send(
  new SynthesizeSpeechCommand({
    Engine: "neural",
    VoiceId: "Kajal",
    LanguageCode: "en-IN",
    OutputFormat: "mp3",
    Text: "About one inch of ginger, a small piece. Put it in with the carrots.",
  }),
);
const audio = await speech.AudioStream!.transformToByteArray();
const begun = await op("beginAnswer", {
  token: link.token,
  questionId: q.id,
  mime: "audio/mpeg",
  bytes: audio.length,
});
const sent = await fetch(begun.url, {
  method: "PUT",
  headers: { "Content-Type": "audio/mpeg" },
  body: Buffer.from(audio),
});
assert(sent.ok, "answer upload");
await op("submitAnswer", { token: link.token, answerId: begun.answerId });
let answer = { status: "PROCESSING", summary: "" };
for (let i = 0; i < 60 && answer.status === "PROCESSING"; i++) {
  await wait(5000);
  answer = await op("answerStatus", {
    token: link.token,
    answerId: begun.answerId,
  });
}
assert.equal(answer.status, "MERGED", "answer merged: " + answer.summary);
step("voice answer", answer.summary);

await signIn({
  username: qa.email,
  password: qa.password,
  options: { authFlowType: "USER_SRP_AUTH" },
});
const after = await op("openRecipe", { id: upload.id });
assert(after.doc.puchoDadi.some((x: { answeredAt?: string }) => x.answeredAt));
assert(after.revision > book.revision);
step(
  "merged into recipe",
  "revision " + book.revision + " → " + after.revision,
);
await op("revokeAnswerLink", { id: upload.id });
if (process.argv.includes("--keep")) console.log("Kept recipe " + upload.id);
else {
  await op("removeRecipe", { id: upload.id });
  step("cleaned up");
}
await signOut();
