/**
 * Narration: one edge-tts file per scene, with sentence timings for the
 * subtitles. Lines are cached by their text, so only changed lines are
 * spoken again.
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { build, mode, pub, seconds } from "./lib";
import { line, scenes } from "./script";

export type Cue = { start: number; end: number; text: string };
export type Narration = Record<string, { file: string; seconds: number; cues: Cue[] }>;

const voices = ["en-IN-NeerjaNeural", "en-IN-PrabhatNeural"];
const rate = "-4%";
const dir = join(pub, "audio");
mkdirSync(dir, { recursive: true });

const time = (t: string) => {
  const [h, m, s] = t.replace(",", ".").split(":");
  return Number(h) * 3600 + Number(m) * 60 + Number(s);
};

function parseSrt(text: string): Cue[] {
  return text
    .trim()
    .split(/\r?\n\r?\n/)
    .map((block) => {
      const rows = block.split(/\r?\n/);
      const at = rows.findIndex((r) => r.includes("-->"));
      const [a, b] = rows[at].split("-->").map((x) => time(x.trim()));
      return { start: a, end: b, text: rows.slice(at + 1).join(" ").trim() };
    })
    .filter((c) => c.text);
}

function speak(text: string, base: string) {
  for (const voice of voices) {
    try {
      execFileSync("edge-tts", [
        "--voice",
        voice,
        "--rate=" + rate,
        "--text",
        text,
        "--write-media",
        base + ".mp3",
        "--write-subtitles",
        base + ".srt",
      ]);
      return voice;
    } catch {
      console.warn("Voice " + voice + " failed; trying the next one.");
    }
  }
  throw Error("No narration voice is available");
}

const cut = mode();
const out: Narration = {};
for (const s of scenes) {
  const text = line(s, cut);
  if (!text) continue;
  const name = s.id + "-" + createHash("sha1").update(text).digest("hex").slice(0, 8);
  const base = join(dir, name);
  if (!existsSync(base + ".mp3")) {
    const voice = speak(text, base);
    console.info(s.id + ": spoken by " + voice);
  }
  out[s.id] = {
    file: "audio/" + name + ".mp3",
    seconds: seconds(base + ".mp3"),
    cues: parseSrt(readFileSync(base + ".srt", "utf8")),
  };
}
writeFileSync(join(build, "narration.json"), JSON.stringify(out, null, 2));
const total = Object.values(out).reduce((a, n) => a + n.seconds, 0);
console.info(cut + " cut narration: " + total.toFixed(1) + " s over " + Object.keys(out).length + " lines");
