import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { randomUUID, randomBytes } from "node:crypto";
import { join } from "node:path";
const dir = ".qa";
mkdirSync(dir, { recursive: true, mode: 0o700 });
const outputs = JSON.parse(readFileSync("amplify_outputs.json", "utf8"));
const aws = (...args: string[]) =>
  execFileSync(
    "aws",
    [
      "cognito-idp",
      ...args,
      "--region",
      outputs.auth.aws_region,
      "--no-cli-pager",
      "--output",
      "json",
    ],
    { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
  );
const pool = outputs.auth.user_pool_id;
const stacks = JSON.parse(
  execFileSync(
    "aws",
    [
      "cloudformation",
      "describe-stack-resources",
      "--physical-resource-id",
      pool,
      "--region",
      outputs.auth.aws_region,
      "--output",
      "json",
    ],
    { encoding: "utf8" },
  ),
).StackResources;
if (
  !stacks.some(
    (s: { StackName: string; PhysicalResourceId: string }) =>
      s.PhysicalResourceId === pool &&
      /^amplify-nuskha-.*-sandbox-/.test(s.StackName),
  ) ||
  !process.argv.includes("--sandbox")
)
  throw Error("Select a Nuskha sandbox with --sandbox.");
for (const label of ["owner", "editor", "viewer", "erasure"]) {
  const file = join(dir, label + ".json");
  if (existsSync(file)) continue;
  const email = "nuskha-qa-" + randomUUID() + "@example.invalid",
    password = randomBytes(32).toString("base64url") + "a1A!";
  const user = JSON.parse(
    aws(
      "admin-create-user",
      "--user-pool-id",
      pool,
      "--username",
      email,
      "--message-action",
      "SUPPRESS",
      "--user-attributes",
      "Name=email,Value=" + email,
      "Name=email_verified,Value=true",
    ),
  ).User;
  try {
    aws(
      "admin-set-user-password",
      "--user-pool-id",
      pool,
      "--username",
      user.Username,
      "--password",
      password,
      "--permanent",
    );
    writeFileSync(
      file,
      JSON.stringify({
        email,
        password,
        username: user.Username,
        pool,
        sub: user.Attributes.find((a: { Name: string }) => a.Name === "sub")
          .Value,
      }),
      { flag: "wx", mode: 0o600 },
    );
  } catch (error) {
    aws(
      "admin-delete-user",
      "--user-pool-id",
      pool,
      "--username",
      user.Username,
    );
    throw error;
  }
}
console.info("Disposable accounts ready in the private .qa directory.");
