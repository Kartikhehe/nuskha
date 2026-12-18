/**
 * Live check of face-blurred family links and "Report this page" on a
 * sandbox deployment. Needs a READY recipe owned by the QA account (run
 * check-voice.mts --keep first) and a public-domain test portrait:
 *
 *   FACE_JPEG=/path/portrait.jpg QA_ACCOUNT_FILE=.qa/viewer.json \
 *     npx tsx scripts/check-share-reports.mts
 *
 * It swaps one of the QA recipe's frames for the portrait, makes a link,
 * and asks Rekognition whether the public copy still shows a face. The QA
 * user joins the admins group only for the review step. Prints status words
 * and counts only, never tokens or URLs.
 */
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
import { Amplify } from "aws-amplify";
import { signIn, signOut, fetchAuthSession } from "aws-amplify/auth";
import { generateClient } from "aws-amplify/api";
import { PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import {
  DetectFacesCommand,
  RekognitionClient,
} from "@aws-sdk/client-rekognition";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, GetCommand } from "@aws-sdk/lib-dynamodb";
import type { Schema } from "../amplify/data/resource";

const cfg = JSON.parse(readFileSync("amplify_outputs.json", "utf8"));
const qa = JSON.parse(
  readFileSync(process.env.QA_ACCOUNT_FILE ?? ".qa/owner.json", "utf8"),
);
if (
  qa.pool !== cfg.auth.user_pool_id ||
  !/^nuskha-qa-[\da-f-]+@example\.invalid$/.test(qa.email)
)
  throw Error("Use a disposable QA account for this sandbox.");
const face = readFileSync(
  process.env.FACE_JPEG ?? assert.fail("Set FACE_JPEG"),
);
Amplify.configure(cfg);
const client = generateClient<Schema>();
const region = cfg.auth.aws_region as string;
const s3 = new S3Client({ region }),
  rekognition = new RekognitionClient({ region });
const guestOps = new Set(["getSharedRecipe", "reportPage"]);
const queries = new Set([
  "shelf",
  "openRecipe",
  "getSharedRecipe",
  "listReports",
]);
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function op(name: string, input: object): Promise<any> {
  const opts = guestOps.has(name)
    ? { authMode: "identityPool" as const }
    : {
        authMode: "userPool" as const,
        headers: {
          Authorization: String(
            (await fetchAuthSession({ forceRefresh: true })).tokens?.idToken,
          ),
        },
      };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const ops: any = queries.has(name) ? client.queries : client.mutations;
  const r = await ops[name]({ input: JSON.stringify(input) }, opts);
  if (r.errors?.length) throw Error(name + ": " + r.errors[0].message);
  return typeof r.data === "string" ? JSON.parse(r.data) : r.data;
}
const step = (label: string, detail = "") =>
  console.log("✓ " + label + (detail ? " — " + detail : ""));
const aws = (...args: string[]) =>
  execFileSync("aws", [...args, "--region", region, "--output", "json"], {
    encoding: "utf8",
  });
async function facesIn(url: string) {
  const bytes = new Uint8Array(await (await fetch(url)).arrayBuffer());
  return (
    await rekognition.send(new DetectFacesCommand({ Image: { Bytes: bytes } }))
  ).FaceDetails?.length;
}

await signIn({
  username: qa.email,
  password: qa.password,
  options: { authFlowType: "USER_SRP_AUTH" },
});
const card = (await op("shelf", {})).find(
  (c: { owned?: boolean; status: string }) =>
    c.owned !== false && c.status === "READY",
);
assert.ok(card, "The QA account needs a READY recipe (check-voice --keep).");
const book = await op("openRecipe", { id: card.id });
// The API hands out aliases (image-1, …), never storage keys. Read the real
// key of the first ready cue from the recipe table with operator access.
const tables = JSON.parse(
  aws(
    "lambda",
    "get-function-configuration",
    "--function-name",
    process.env.API_FUNCTION ?? assert.fail("Set API_FUNCTION"),
    "--query",
    "Environment.Variables",
  ),
);
const db = DynamoDBDocumentClient.from(new DynamoDBClient({ region }));
const row = (
  await db.send(
    new GetCommand({ TableName: tables.RECIPE_TABLE, Key: { id: card.id } }),
  )
).Item!;
const index = row.doc.steps.findIndex(
  (s: { cue?: unknown }) => s.cue,
) as number;
assert.ok(index >= 0, "The QA recipe has no ready cue.");
const cueKey: string = row.doc.steps[index].cue.readyFrameKey;
const alias = (b: { doc: { steps: { cue: { readyFrameKey: string } }[] } }) =>
  b.doc.steps[index].cue.readyFrameKey;
await s3.send(
  new PutObjectCommand({
    Bucket: cfg.storage.bucket_name,
    Key: cueKey,
    Body: face,
    ContentType: "image/jpeg",
  }),
);
assert.ok(((await facesIn(book.images[alias(book)])) ?? 0) > 0);
step("private frame shows a face", "owner view is unchanged");

const made = await op("createShareLink", {
  id: card.id,
  days: 7,
  clips: false,
});
assert.ok(made.faces >= 1, "Rekognition found no face");
step(
  "link created",
  `${made.images} photos checked, ${made.faces} face blurred`,
);
const shared = await op("getSharedRecipe", { token: made.token });
assert.equal(await facesIn(shared.images[alias(shared)]), 0);
assert.equal(shared.video, undefined);
step("public copy has no detectable face", "and no recording");

const forever = await op("createShareLink", {
  id: card.id,
  days: 0,
  clips: true,
});
const withVideo = await op("getSharedRecipe", { token: forever.token });
assert.ok(withVideo.video, "recording missing from a clips link");
const owned = await op("openRecipe", { id: card.id });
assert.ok(owned.share.expiresAt > Date.now() / 1000 + 50 * 365 * 86400);
assert.equal(owned.share.clips, true);
await op("getSharedRecipe", { token: made.token }).then(
  () => assert.fail("replaced link still works"),
  () => undefined,
);
step("until-revoked link with recording", "old link stopped working");

assert.deepEqual(
  await op("reportPage", {
    page: "share",
    token: forever.token,
    reason: "privacy",
    details: "QA check of the report flow",
  }),
  { received: true },
);
step("report sent while signed out");
await op("listReports", {}).then(
  () => assert.fail("a non-reviewer listed reports"),
  (e: Error) => assert.match(e.message, /reviewers/),
);
step("non-reviewer refused");

const username = JSON.parse(
  aws(
    "cognito-idp",
    "list-users",
    "--user-pool-id",
    cfg.auth.user_pool_id,
    "--filter",
    `email = "${qa.email}"`,
  ),
).Users[0].Username;
const group = [
  "--user-pool-id",
  cfg.auth.user_pool_id,
  "--username",
  username,
  "--group-name",
  "admins",
];
aws("cognito-idp", "admin-add-user-to-group", ...group);
try {
  const reports = await op("listReports", {});
  const mine = reports.find(
    (r: { details: string; status: string }) =>
      r.details === "QA check of the report flow" && r.status === "open",
  );
  assert.ok(mine?.linkLive, "report missing or link not live");
  step("reviewer sees the report", `“${mine.recipeTitle}”, link live`);
  await op("resolveReport", { id: mine.id, action: "revoke-link" });
  await op("getSharedRecipe", { token: forever.token }).then(
    () => assert.fail("revoked link still works"),
    () => undefined,
  );
  const after = (await op("listReports", {})).find(
    (r: { id: string }) => r.id === mine.id,
  );
  assert.equal(after.status, "resolved");
  step("reviewer revoked the link", after.action);
  // Leave no QA reports in the reviewer's list.
  const ledger = tables.LEDGER_TABLE;
  aws(
    "dynamodb",
    "delete-item",
    "--table-name",
    ledger,
    "--key",
    JSON.stringify({ id: { S: "report:" + mine.id } }),
  );
  step("QA report removed");
} finally {
  aws("cognito-idp", "admin-remove-user-from-group", ...group);
  step("QA user left the admins group");
}
await signOut();
