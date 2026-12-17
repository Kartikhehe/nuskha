import { readFile, writeFile, mkdir } from "node:fs/promises";
try {
  const raw = JSON.parse(await readFile("amplify_outputs.json", "utf8"));
  const { auth, data, version } = raw;
  if (!auth || !data) {
    console.info("Awaiting backend deployment.");
    process.exit(0);
  }
  await mkdir("public", { recursive: true });
  await writeFile(
    "public/aws-config.json",
    JSON.stringify({ version, auth, data }),
  );
} catch (error) {
  if (error.code !== "ENOENT") throw error;
  console.info("Build without a deployed backend configuration.");
}
