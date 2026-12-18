import { mkdir, writeFile, rename, mkdtemp, rm } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { GetObjectCommand } from "@aws-sdk/client-s3";
import { mapEvidenceKeys } from "../src/lib/timeline";
import { RecipeDocSchema } from "../src/lib/recipe";
import {
  readRow,
  frameRoot,
  bucket,
  s3,
  objectText,
} from "../amplify/functions/db";
async function main() {
  const id = process.argv[2];
  if (!id || !process.argv.includes("--public-release-approved"))
    throw Error(
      "Supply a recipe ID and --public-release-approved after confirming permission for public use.",
    );
  if (!process.env.RECIPE_TABLE || !bucket)
    throw Error(
      "Set RECIPE_TABLE and MEDIA_BUCKET for the selected deployment.",
    );
  const row = await readRow(id);
  if (!row?.doc || row.status !== "READY")
    throw Error("Select a READY recipe.");
  const doc = structuredClone(RecipeDocSchema.parse(row.doc));
  const root = frameRoot(row);
  const dest = "public/sample";
  await mkdir("public", { recursive: true });
  // Stage outside public so interrupted downloads cannot enter a hosting archive.
  const stagingRoot = await mkdtemp(".sample-export-");
  const staging = join(stagingRoot, "next");
  const previous = join(stagingRoot, "previous");
  let keepBackup = false;
  try {
    await mkdir(staging);
    const images: Record<string, string> = {};
    const map = new Map<string, string>();
    const copy = async (key: string, name: string) => {
      const o = await s3.send(
        new GetObjectCommand({ Bucket: bucket, Key: key }),
      );
      await writeFile(
        join(staging, name),
        await o.Body!.transformToByteArray(),
      );
    };
    const frame = async (key: string) => {
      if (!key.startsWith(root)) throw Error("Frame outside recipe");
      if (map.has(key)) return map.get(key)!;
      const alias = "cue-" + (map.size + 1);
      map.set(key, alias);
      await copy(key, alias + ".jpg");
      images[alias] = "/sample/" + alias + ".jpg";
      return alias;
    };
    for (const i of doc.ingredients)
      if (i.estimate.evidenceFrameKey)
        i.estimate.evidenceFrameKey = await frame(i.estimate.evidenceFrameKey);
    for (const s of doc.steps)
      if (s.cue) {
        s.cue.readyFrameKey = await frame(s.cue.readyFrameKey);
        if (s.cue.notYetFrameKey)
          s.cue.notYetFrameKey = await frame(s.cue.notYetFrameKey);
      }
    const evidenceKeys = new Set<string>();
    mapEvidenceKeys(doc, (k) => {
      evidenceKeys.add(k);
      return k;
    });
    for (const k of evidenceKeys) await frame(k);
    mapEvidenceKeys(doc, (k) => map.get(k)!);
    if (doc.v === 2) await copy(root + "alignment.json", "alignment.json");
    const video =
      "recording." +
      ({ "video/mp4": "mp4", "video/webm": "webm", "video/quicktime": "mov" }[
        row.mime
      ] ?? "mp4");
    await copy(row.videoKey, video);
    await writeFile(
      join(staging, "captions.vtt"),
      await objectText(root + "captions.vtt"),
    );
    doc.provenance.transcribeJob = "Approved public recording";
    const credit = process.env.SAMPLE_CREDIT_JSON
      ? JSON.parse(process.env.SAMPLE_CREDIT_JSON)
      : undefined;
    const packet = {
      credit,
      id: "sample",
      status: "READY",
      revision: 1,
      title: row.title,
      cookName: row.cookName,
      cookRelation: row.cookRelation,
      doc,
      images,
      alignmentUrl: doc.v === 2 ? "/sample/alignment.json" : undefined,
      video: "/sample/" + video,
      captions: "/sample/captions.vtt",
    };
    await writeFile(
      join(staging, "recipe.json"),
      JSON.stringify(packet, null, 2),
    );
    const lock = ".sample-release-lock";
    await mkdir(lock);
    try {
      if (existsSync(dest)) await rename(dest, previous);
      try {
        await rename(staging, dest);
      } catch (error) {
        if (existsSync(previous)) {
          keepBackup = true;
          await rename(previous, dest);
          keepBackup = false;
        }
        throw error;
      }
    } finally {
      await rm(lock, { recursive: true });
    }
    console.info("Approved sample exported with", map.size, "evidence frames.");
  } finally {
    if (!keepBackup) await rm(stagingRoot, { recursive: true, force: true });
  }
}
main().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
