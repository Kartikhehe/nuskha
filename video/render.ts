/**
 * Plans the edit from the narration timings and the captured clips, renders
 * it with Remotion, levels the sound to −14 LUFS, writes the subtitles and
 * the narration text, renders the thumbnail and checks the result.
 *
 *   npx tsx render.ts
 */
import { execFileSync, spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { bundle } from "@remotion/bundler";
import { renderMedia, renderStill, selectComposition } from "@remotion/renderer";
import QRCode from "qrcode";
import { build, family, fps, here, json, mode, pub, root, seconds } from "./lib";
import type { Narration, Cue } from "./narrate";
import type { Plan, PlanScene, PlanShot } from "./remotion/plan";
import { line, repo_url, scenes, shotsFor, site_url } from "./script";

const cut = mode();
const fam = family();
const narration = json<Narration>(join(build, "narration.json"));
const out = join(root, "submission", "video");
mkdirSync(out, { recursive: true });

const lead = 0.35,
  tail = 0.45,
  fade = 9;
const F = (s: number) => Math.round(s * fps);

/* ---------- assets the composition reads ---------- */

mkdirSync(join(pub, "fonts"), { recursive: true });
const font = (pkg: string, file: string, as: string) =>
  copyFileSync(join(root, "node_modules", pkg, "files", file), join(pub, "fonts", as));
font("@fontsource-variable/fraunces", "fraunces-latin-wght-normal.woff2", "fraunces-normal.woff2");
font("@fontsource-variable/fraunces", "fraunces-latin-wght-italic.woff2", "fraunces-italic.woff2");
font("@fontsource-variable/manrope", "manrope-latin-wght-normal.woff2", "manrope.woff2");
font("@fontsource/tiro-devanagari-hindi", "tiro-devanagari-hindi-devanagari-400-normal.woff2", "tiro.woff2");
await QRCode.toFile(join(pub, "qr.png"), site_url, {
  width: 600,
  margin: 1,
  color: { dark: "#2b1d14", light: "#fffdf8" },
});
if (fam) {
  copyFileSync(join(root, "demo-assets", fam.video), join(pub, "dadi.mp4"));
  execFileSync("ffmpeg", ["-y", "-v", "error", "-ss", String(fam.open.from + 1), "-i", join(pub, "dadi.mp4"), "-frames:v", "1", "-q:v", "2", join(pub, "thumb.jpg")]);
} else copyFileSync(join(root, "public/sample/cue-5.jpg"), join(pub, "thumb.jpg"));

/* ---------- the plan ---------- */

/** Seconds into a narration line at which `word` is spoken (approximate). */
function wordTime(cues: Cue[], word: string, after: number) {
  for (const c of cues) {
    if (c.end < after) continue;
    const i = c.text.toLowerCase().indexOf(word.toLowerCase());
    if (i >= 0) return Math.max(after, c.start + (i / c.text.length) * (c.end - c.start));
  }
  throw Error('Callout word "' + word + '" is not in the narration');
}

const planned: PlanScene[] = [];
let at = 0;
for (const s of scenes) {
  const n = line(s, cut) ? narration[s.id] : undefined;
  if (line(s, cut) && !n) throw Error(s.id + ": run narrate.ts first");
  const dadi =
    s.kind === "dadi" && fam
      ? { file: "dadi.mp4", from: F(fam.open.from), dur: F(fam.open.to - fam.open.from), caption: fam.open.caption, words: fam.open.words }
      : undefined;
  let secs = n ? lead + n.spoken + tail : 0;
  if (dadi) secs = dadi.dur / fps + 1.1;
  if (s.kind === "outro") secs += 2.2;
  const dur = F(Math.max(s.min ?? 0, secs));

  // Type lines follow the narration's sentences.
  const lines = s.type ?? [];
  const typeAt = lines.map((_, i) => {
    if (!n) return F(0.2 + i * 0.6);
    if (n.cues.length >= lines.length) {
      const k = lines.length > 1 ? Math.round((i * (n.cues.length - 1)) / (lines.length - 1)) : 0;
      return F(lead + n.cues[k].start);
    }
    return F(lead + (i * n.seconds) / lines.length);
  });

  const list = shotsFor(s, cut);
  const total = list.reduce((a, x) => a + (x.weight ?? 1), 0);
  let pos = 0;
  const shots: PlanShot[] = list.map((x, i) => {
    const file = join(pub, "clips", x.clip + ".mp4");
    if (!existsSync(file)) throw Error("Missing clip " + x.clip + ": run capture.ts");
    const len = Math.floor(seconds(file) * fps);
    const slot = i === list.length - 1 ? dur - pos : Math.round((dur * (x.weight ?? 1)) / total);
    const trim = F(x.from ?? 0);
    const avail = len - trim - 2;
    // Screen captures may run up to 1.5× to fit; speech never changes speed.
    const rate = Math.min(1.5, Math.max(1, avail / (slot + fade)));
    const shot: PlanShot = {
      clip: x.clip,
      start: pos,
      dur: slot,
      trim,
      rate,
      play: Math.max(1, Math.min(slot + fade, Math.floor(avail / rate))),
      frame: x.frame ?? "browser",
      url: x.url,
    };
    pos += slot;
    return shot;
  });

  let after = 0;
  const callouts = (s.callouts ?? []).map((c) => {
    const t = wordTime(n!.cues, c.at, after);
    after = t;
    return { text: c.text, at: F(lead + t) };
  });

  planned.push({
    id: s.id,
    kind: s.kind ?? (list.length ? "clip" : "type"),
    theme: s.theme,
    start: at,
    dur,
    audio: n ? { file: n.file, at: F(lead) } : undefined,
    type: lines,
    typeAt,
    shots,
    callouts,
    sampleCredit: cut === "sample" && Boolean(s.sampleCredit),
    dadi,
  });
  at += dur;
}

const plan: Plan = {
  fps,
  total: at,
  fade,
  scenes: planned,
  site: site_url,
  repo: repo_url,
  credit: "Sample recording: “Beet Carrot Apple Ginger Juice”, The Daily Vitamin, CC BY 3.0",
  // The sample's blender carries a brand name; the chalkboard side does not.
  thumb: { image: "thumb.jpg", position: fam ? "center" : "100% center" },
};
writeFileSync(join(build, "plan.json"), JSON.stringify(plan, null, 2));
console.info(cut + " cut: " + (at / fps).toFixed(1) + " s planned");
if (at / fps > 175) throw Error("The plan is longer than 2:55; shorten the narration");

/* ---------- subtitles and narration text ---------- */

const stamp = (t: number) => {
  const ms = Math.round(t * 1000);
  const p = (n: number, w = 2) => String(n).padStart(w, "0");
  return `${p(Math.floor(ms / 3600000))}:${p(Math.floor(ms / 60000) % 60)}:${p(Math.floor(ms / 1000) % 60)},${p(ms % 1000, 3)}`;
};
/** Long sentences become several short subtitles, timed by length. */
function pieces(c: Cue): Cue[] {
  if (c.text.length <= 84) return [c];
  const parts = c.text.split(/(?<=[,:;])\s+/);
  const chunks: string[] = [];
  for (const p of parts) {
    if (chunks.length && (chunks.at(-1)! + " " + p).length <= 84) chunks[chunks.length - 1] += " " + p;
    else chunks.push(p);
  }
  const len = chunks.reduce((a, x) => a + x.length, 0);
  let t = c.start;
  return chunks.map((x) => {
    const d = ((c.end - c.start) * x.length) / len;
    const cue = { start: t, end: t + d, text: x };
    t += d;
    return cue;
  });
}
const wrap = (t: string) => {
  if (t.length <= 42) return t;
  const mid = t.lastIndexOf(" ", Math.ceil(t.length / 2) + 6);
  return mid > 0 ? t.slice(0, mid) + "\n" + t.slice(mid + 1) : t;
};
const subs: Cue[] = [];
for (const s of planned) {
  const t0 = s.start / fps;
  if (s.dadi) subs.push({ start: t0, end: t0 + s.dadi.dur / fps, text: "Dadi: " + s.dadi.caption });
  const n = narration[s.id];
  if (s.audio && n) for (const c of n.cues) for (const p of pieces(c)) subs.push({ start: t0 + lead + p.start, end: t0 + lead + p.end, text: p.text });
}
// Spoken cues can overlap by a few milliseconds; players show one at a time.
subs.sort((a, b) => a.start - b.start);
for (let i = 0; i + 1 < subs.length; i++) subs[i].end = Math.min(subs[i].end, subs[i + 1].start - 0.001);
writeFileSync(
  join(out, "nuskha-demo.srt"),
  subs.map((c, i) => `${i + 1}\n${stamp(c.start)} --> ${stamp(c.end)}\n${wrap(c.text)}\n`).join("\n"),
);
writeFileSync(
  join(out, "narration.txt"),
  scenes
    .map((s) => {
      const text = line(s, cut);
      const start = planned.find((p) => p.id === s.id)!.start / fps;
      const m = Math.floor(start / 60),
        sec = Math.floor(start % 60);
      return `[${m}:${String(sec).padStart(2, "0")}] ` + (text ?? "(Dadi's own voice: " + fam?.open.caption + ")");
    })
    .join("\n\n") + "\n",
);

/* ---------- render ---------- */

const serveUrl = await bundle({ entryPoint: join(here, "remotion/index.ts"), publicDir: pub });
const inputProps = { plan };
// Remotion's own headless shell can fail to load its ICU data on macOS; the
// installed Chrome (CHROME_PATH) renders the same frames.
const browser = process.env.CHROME_PATH
  ? { browserExecutable: process.env.CHROME_PATH, chromeMode: "chrome-for-testing" as const }
  : {};
const thumbOnly = process.env.THUMB_ONLY === "1";
const thumb = await selectComposition({ serveUrl, id: "Thumb", inputProps, ...browser });
await renderStill({ composition: thumb, serveUrl, output: join(here, "thumbnail.png"), inputProps, ...browser });
if (thumbOnly) {
  console.info("Wrote video/thumbnail.png");
  process.exit(0);
}
const film = await selectComposition({ serveUrl, id: "Film", inputProps, ...browser });
const raw = join(build, "film-raw.mp4");
let shown = -1;
await renderMedia({
  ...browser,
  composition: film,
  serveUrl,
  codec: "h264",
  outputLocation: raw,
  inputProps,
  crf: 18,
  x264Preset: "veryfast",
  audioCodec: "aac",
  // Two tabs and a bounded frame cache keep an 8 GB laptop comfortable.
  concurrency: Number(process.env.RENDER_CONCURRENCY ?? 2),
  offthreadVideoCacheSizeInBytes: 512 * 1024 * 1024,
  onProgress: ({ progress }) => {
    const p = Math.floor(progress * 10);
    if (p !== shown) console.info("rendering " + p * 10 + "%"), (shown = p);
  },
});

/* ---------- sound: −14 LUFS, peaks under −1 dBTP ---------- */

const norm = "loudnorm=I=-14:TP=-1.5:LRA=11";
const first = spawnSync("ffmpeg", ["-hide_banner", "-i", raw, "-af", norm + ":print_format=json", "-f", "null", "-"]).stderr.toString();
const m = JSON.parse(first.slice(first.lastIndexOf("{"), first.lastIndexOf("}") + 1)) as Record<string, string>;
const final = join(out, "nuskha-demo.mp4");
execFileSync("ffmpeg", [
  "-y", "-v", "error", "-i", raw, "-c:v", "copy",
  "-af", `${norm}:measured_I=${m.input_i}:measured_TP=${m.input_tp}:measured_LRA=${m.input_lra}:measured_thresh=${m.input_thresh}:offset=${m.target_offset}:linear=true,aresample=48000`,
  "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", final,
]);

/* ---------- checks ---------- */

const length = seconds(final);
const ebu = spawnSync("ffmpeg", ["-hide_banner", "-i", final, "-af", "ebur128=peak=true", "-f", "null", "-"]).stderr.toString();
const summary = ebu.slice(ebu.lastIndexOf("Summary:"));
const lufs = Number(/I:\s+(-?[\d.]+) LUFS/.exec(summary)?.[1]);
const peak = Number(/Peak:\s+(-?[\d.]+) dBFS/.exec(summary)?.[1]);
const quiet = spawnSync("ffmpeg", ["-hide_banner", "-i", final, "-af", "silencedetect=noise=-45dB:d=1.2", "-f", "null", "-"]).stderr.toString();
const gaps = [...quiet.matchAll(/silence_end: ([\d.]+) \| silence_duration: ([\d.]+)/g)]
  .map((g) => ({ end: Number(g[1]), d: Number(g[2]) }))
  .filter((g) => g.end < length - 0.5);
const video = execFileSync("ffprobe", ["-v", "error", "-select_streams", "v", "-show_entries", "stream=width,height,r_frame_rate,codec_name", "-of", "csv=p=0", final]).toString().trim();
const report = [
  ["Length", length.toFixed(1) + " s", length <= 175],
  ["Video", video, video.startsWith("h264,1920,1080,30/1")],
  ["Loudness", lufs.toFixed(1) + " LUFS", Math.abs(lufs + 14) <= 1],
  ["True peak", peak.toFixed(1) + " dBTP", peak < -1],
  ["Silent gaps over 1.2 s", gaps.length ? gaps.map((g) => (g.end - g.d).toFixed(1) + " s").join(", ") : "none", gaps.length === 0],
] as const;
for (const [name, value, ok] of report) console.info((ok ? "✓ " : "✗ ") + name + ": " + value);
console.info("Wrote " + final + ", its .srt and narration.txt, and video/thumbnail.png");
if (report.some((r) => !r[2])) process.exitCode = 1;
