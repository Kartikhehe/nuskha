// Publish the built static frontend to a manually managed Amplify Hosting app.
import { execFileSync } from "node:child_process";
import { readFile, mkdtemp, rm, access } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { securityHeaders } from "../next.config.mjs";
const region = "us-east-1",
  branch = "main",
  name = "nuskha";
const aws = (...args) =>
  JSON.parse(
    execFileSync(
      "aws",
      [
        "amplify",
        ...args,
        "--region",
        region,
        "--output",
        "json",
        "--no-cli-pager",
      ],
      { encoding: "utf8" },
    ),
  );
const rules = ["recipe", "r", "pucho"].flatMap((prefix) =>
  ["/<key>/", "/<key>"].map((suffix) => ({
    source: "/" + prefix + suffix,
    target: "/" + prefix + "/view/index.html",
    status: "200",
  })),
);
rules.unshift(
  ...["/app/r/<key>/timeline/", "/app/r/<key>/timeline"].map((source) => ({
    source,
    target: "/app/r/view/timeline/index.html",
    status: "200",
  })),
  ...["/app/family/<key>/book/", "/app/family/<key>/book"].map((source) => ({
    source,
    target: "/app/family/view/book/index.html",
    status: "200",
  })),
  ...["/app/family/<key>/dictionary/", "/app/family/<key>/dictionary"].map(
    (source) => ({
      source,
      target: "/app/family/view/dictionary/index.html",
      status: "200",
    }),
  ),
);
const headers =
  "customHeaders:\n  - pattern: '**/*'\n    headers:\n" +
  securityHeaders
    .map(
      (h) =>
        "      - key: " + h.key + "\n        value: " + JSON.stringify(h.value),
    )
    .join("\n");
await access("out/index.html");
const config = JSON.parse(await readFile("out/aws-config.json", "utf8"));
if (!config.auth?.user_pool_id || !config.data?.url)
  throw Error("Build against a deployed backend first.");
const apps = aws("list-apps").apps.filter((a) => a.name === name);
if (apps.length > 1)
  throw Error("Select the intended Amplify app before publishing.");
let app = apps[0];
if (app && app.tags?.Project !== "Nuskha")
  throw Error("The existing app name belongs to a different deployment.");
if (!app)
  app = aws(
    "create-app",
    "--name",
    name,
    "--platform",
    "WEB",
    "--tags",
    "Project=Nuskha",
    "--custom-rules",
    JSON.stringify(rules),
    "--custom-headers",
    headers,
  ).app;
else
  aws(
    "update-app",
    "--app-id",
    app.appId,
    "--custom-rules",
    JSON.stringify(rules),
    "--custom-headers",
    headers,
  );
if (
  !aws("list-branches", "--app-id", app.appId).branches.some(
    (b) => b.branchName === branch,
  )
)
  aws(
    "create-branch",
    "--app-id",
    app.appId,
    "--branch-name",
    branch,
    "--stage",
    "PRODUCTION",
  );
const dir = await mkdtemp(join(tmpdir(), "nuskha-deploy-"));
try {
  const archive = join(dir, "site.zip");
  execFileSync("zip", ["-qr", archive, "."], { cwd: "out" });
  const deployment = aws(
    "create-deployment",
    "--app-id",
    app.appId,
    "--branch-name",
    branch,
  );
  const uploaded = await fetch(deployment.zipUploadUrl, {
    method: "PUT",
    body: await readFile(archive),
  });
  if (!uploaded.ok) throw Error("Artifact upload failed: " + uploaded.status);
  aws(
    "start-deployment",
    "--app-id",
    app.appId,
    "--branch-name",
    branch,
    "--job-id",
    deployment.jobId,
  );
  for (let i = 0; i < 120; i++) {
    const status = aws(
      "get-job",
      "--app-id",
      app.appId,
      "--branch-name",
      branch,
      "--job-id",
      deployment.jobId,
    ).job.summary.status;
    if (status === "SUCCEED") {
      console.info("Live at https://" + branch + "." + app.defaultDomain);
      break;
    }
    if (["FAILED", "CANCELLED"].includes(status) || i === 119)
      throw Error("Hosting job " + deployment.jobId + " status " + status);
    await new Promise((resolve) => setTimeout(resolve, 5000));
  }
} finally {
  await rm(dir, { recursive: true, force: true });
}
