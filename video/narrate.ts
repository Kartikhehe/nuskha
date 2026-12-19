/**
 * Narration: one edge-tts file per scene, with sentence timings for the
 * subtitles. Lines are cached by their text, so only changed lines are
 * spoken again.
 */
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { build, mode, pub, seconds } from "./lib";
import { line, scenes } from "./script";

export type Cue = { start: number; end: number; text: string };
export type Narration = Record<
  string,
  { file: string; seconds: number; spoken: number; cues: Cue[] }
>;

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

/** When the voice stops: the voice files end with nearly a second of silence. */
function spokenUntil(file: string, length: number) {
  const log = spawnSync("ffmpeg", ["-hide_banner", "-i", file, "-af", "silencedetect=noise=-45dB:d=0.1", "-f", "null", "-"]).stderr.toString();
  const starts = [...log.matchAll(/silence_start: ([\d.]+)/g)].map((m) => Number(m[1]));
  const ends = [...log.matchAll(/silence_end: ([\d.]+)/g)].map((m) => Number(m[1]));
  const last = starts.at(-1);
  return last !== undefined && (ends.length < starts.length || Math.abs(ends.at(-1)! - length) < 0.06)
    ? last
    : length;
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
  const length = seconds(base + ".mp3");
  out[s.id] = {
    file: "audio/" + name + ".mp3",
    seconds: length,
    spoken: spokenUntil(base + ".mp3", length),
    cues: parseSrt(readFileSync(base + ".srt", "utf8")),
  };
}
writeFileSync(join(build, "narration.json"), JSON.stringify(out, null, 2));
const total = Object.values(out).reduce((a, n) => a + n.seconds, 0);
console.info(cut + " cut narration: " + total.toFixed(1) + " s over " + Object.keys(out).length + " lines");
