import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { Mode } from "./script";

export const here = dirname(fileURLToPath(import.meta.url));
export const root = resolve(here, "..");
export const build = join(here, "build");
export const pub = join(build, "public");
export const fps = 30;

/**
 * The family cut needs demo-assets/dadi.json, which describes the family's
 * own recording. Without it the sample cut is built.
 */
export type Family = {
  /** File in demo-assets/, e.g. "dadi-halwa.mp4". */
  video: string;
  /** Seconds of her clip that open the film, with an English caption. */
  open: { from: number; to: number; caption: string; words: string };
  /** Her recipe on the demo account, already processed. */
  recipeId: string;
  /** Cook's name and relation as typed on the upload page. */
  cook: string;
  relation: string;
  dish: string;
};

export function family(): Family | undefined {
  const file = join(root, "demo-assets", "dadi.json");
  if (!existsSync(file)) return undefined;
  const f = JSON.parse(readFileSync(file, "utf8")) as Family;
  if (!existsSync(join(root, "demo-assets", f.video)))
    throw Error("demo-assets/dadi.json names a video that is not there");
  return f;
}

export const mode = (): Mode => (family() ? "family" : "sample");

export function seconds(file: string) {
  return Number(
    execFileSync("ffprobe", [
      "-v",
      "error",
      "-show_entries",
      "format=duration",
      "-of",
      "csv=p=0",
      file,
    ])
      .toString()
      .trim(),
  );
}

export const json = <T>(file: string): T =>
  JSON.parse(readFileSync(file, "utf8")) as T;
