import { Amplify } from "aws-amplify";
import { signIn, fetchAuthSession } from "aws-amplify/auth";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
const cfg = JSON.parse(readFileSync("amplify_outputs.json", "utf8"));
const qa = JSON.parse(readFileSync(".qa/erasure.json", "utf8"));
if (
  qa.pool !== cfg.auth.user_pool_id ||
  !/^nuskha-qa-[\da-f-]+@example\.invalid$/.test(qa.email)
)
  throw Error("Use the disposable erasure account in this sandbox.");
Amplify.configure(cfg);
await signIn({
  username: qa.email,
  password: qa.password,
  options: { authFlowType: "USER_SRP_AUTH" },
});
const token = (await fetchAuthSession()).tokens.idToken.toString();
const op = async (name, input, verb = "mutation") => {
  const response = await fetch(cfg.data.url, {
    method: "POST",
    headers: { authorization: token, "content-type": "application/json" },
    body: JSON.stringify({
      query: verb + " Q($input: AWSJSON!){" + name + "(input:$input)}",
      variables: { input: JSON.stringify(input) },
    }),
  });
  const result = await response.json();
  if (result.errors) throw Error(name + " " + result.errors[0].message);
  return JSON.parse(result.data[name]);
};
await op("saveProfile", { name: "Kitchen QA", language: "hi" });
assert.deepEqual(await op("getProfile", {}, "query"), {
  name: "Kitchen QA",
  language: "hi",
});
const bytes = readFileSync("public/sample/recording.mp4");
const upload = await op("beginUpload", {
  title: "Account erasure test",
  cookName: "Test cook",
  cookRelation: "Cook",
  languages: ["en-IN"],
  mime: "video/mp4",
  consent: true,
  duration: 268.59,
  bytes: bytes.length,
});
const put = await fetch(upload.urls[0], { method: "PUT", body: bytes });
assert(put.ok);
await op("finishUpload", {
  id: upload.id,
  parts: [{ PartNumber: 1, ETag: put.headers.get("etag") }],
});
const manifest = await op("exportRecipe", { id: upload.id }, "query");
assert.equal(manifest.files.length, 1);
assert.equal(
  (await fetch(manifest.files[0].url, { headers: { Range: "bytes=0-15" } }))
    .status,
  206,
);
await op("eraseAccount", { confirmation: "DELETE" });
await assert.rejects(
  () => op("openRecipe", { id: upload.id }, "query"),
  /deletion is in progress/,
);
let removed = false;
for (let i = 0; i < 48; i++) {
  await new Promise((r) => setTimeout(r, 5000));
  try {
    execFileSync(
      "aws",
      [
        "cognito-idp",
        "admin-get-user",
        "--user-pool-id",
        qa.pool,
        "--username",
        qa.username,
        "--region",
        cfg.auth.aws_region,
      ],
      { stdio: ["ignore", "pipe", "pipe"] },
    );
  } catch (e) {
    if (!String(e.stderr).includes("UserNotFoundException"))
      throw Error("Unable to check erasure");
    removed = true;
    break;
  }
}
assert(removed, "Deletion workflow has not completed");
const retired = await fetch(manifest.files[0].url);
assert([403, 404].includes(retired.status));
console.info(
  "PASS: verified profile, original upload, signed export, erasure lock, Cognito removal and source removal.",
);
