/**
 * Upgrade the reviewed public sample to the evidence document (v2) without
 * changing its reviewed text. Evidence comes from the original run's watch
 * timeline, and each cited frame is cut from public/sample/recording.mp4 at
 * the observed second.
 *
 *   npx tsx scripts/upgrade-sample.mts <path-to-original-timeline.json>
 */
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { z } from "zod";
import { align, ActionSchema } from "../src/lib/kitchen";
import { buildAlignment, migrateEvidence } from "../src/lib/timeline";
import { RecipeDocSchema } from "../src/lib/recipe";

const source = process.argv[2];
if (!source) throw Error("Pass the original run's timeline.json.");
const dir = "public/sample";
const packet = JSON.parse(readFileSync(dir + "/recipe.json", "utf8"));
const raw = JSON.parse(readFileSync(source, "utf8"));
const actions = z.array(ActionSchema).parse((raw.value ?? raw).actions);
// The licensed clip has music and no speech, so there are no segments.
const alignment = buildAlignment([], align([], actions));
const images: Record<string, string> = packet.images;
const frameAt = (t: number) => {
  const name = "frame-" + Math.round(t);
  const file = dir + "/" + name + ".jpg";
  if (!existsSync(file))
    execFileSync("ffmpeg", [
      "-loglevel",
      "error",
      "-ss",
      String(t),
      "-i",
      dir + "/recording.mp4",
      "-frames:v",
      "1",
      "-vf",
      "scale=640:-2",
      "-q:v",
      "5",
      file,
    ]);
  images[name] = "/sample/" + name + ".jpg";
  return name;
};
const doc = migrateEvidence(
  RecipeDocSchema.parse(packet.doc),
  alignment,
  frameAt,
);
if (doc.v !== 2) throw Error("Some sample lines still lack evidence.");
writeFileSync(
  dir + "/alignment.json",
  JSON.stringify(alignment, null, 2) + "\n",
);
writeFileSync(
  dir + "/recipe.json",
  JSON.stringify(
    { ...packet, doc, images, alignmentUrl: "/sample/alignment.json" },
    null,
    2,
  ) + "\n",
);
console.log(
  "Upgraded: " +
    [...doc.ingredients, ...doc.steps].filter((l) => l.evidence?.length)
      .length +
    " lines backed, " +
    Object.keys(images).length +
    " images.",
);
