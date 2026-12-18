"use client";
import type { AudioMetrics, RecordingMetrics } from "./quality";

const TOTAL_MS = 20000;
const METADATA_MS = 8000;
const SEEK_MS = 2500;
const AUDIO_MS = 12000;
const AUDIO_BYTES = 16 * 1024 * 1024;
const AUDIO_SECONDS = 90;
const FRAMES = 12;
const FRAME_W = 64;
const FRAME_H = 36;
const CLIP = 0.99;

function abortError() {
  return new DOMException("The recording check was cancelled.", "AbortError");
}

// Waits for a promise, but gives up after `ms` or when the signal aborts.
function limit<T>(
  work: Promise<T>,
  ms: number,
  signal?: AbortSignal,
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    if (signal?.aborted) return reject(abortError());
    const stop = () => {
      clearTimeout(timer);
      reject(abortError());
    };
    const timer = setTimeout(
      () => {
        signal?.removeEventListener("abort", stop);
        reject(new Error("Timed out."));
      },
      Math.max(0, ms),
    );
    signal?.addEventListener("abort", stop, { once: true });
    work.then(
      (v) => {
        clearTimeout(timer);
        signal?.removeEventListener("abort", stop);
        resolve(v);
      },
      (e) => {
        clearTimeout(timer);
        signal?.removeEventListener("abort", stop);
        reject(e);
      },
    );
  });
}

function once(target: EventTarget, ok: string, fail = "error") {
  return new Promise<void>((resolve, reject) => {
    const done = (e: Event) => {
      target.removeEventListener(ok, done);
      target.removeEventListener(fail, done);
      if (e.type === ok) resolve();
      else reject(new Error("This video could not be read on this device."));
    };
    target.addEventListener(ok, done);
    target.addEventListener(fail, done);
  });
}

async function readMetadata(
  video: HTMLVideoElement,
  deadline: number,
  signal?: AbortSignal,
) {
  if (video.readyState < HTMLMediaElement.HAVE_METADATA)
    await limit(
      once(video, "loadedmetadata"),
      Math.min(METADATA_MS, deadline - Date.now()),
      signal,
    );
  // Some recorders write WebM without a duration; seeking far ahead makes
  // the browser work it out.
  if (!Number.isFinite(video.duration)) {
    const known = once(video, "durationchange").catch(() => undefined);
    video.currentTime = Number.MAX_SAFE_INTEGER;
    await limit(known, Math.min(4000, deadline - Date.now()), signal).catch(
      (e) => {
        if (signal?.aborted) throw e;
      },
    );
    const rewound = once(video, "seeked");
    video.currentTime = 0;
    await limit(
      rewound,
      Math.min(SEEK_MS, deadline - Date.now()),
      signal,
    ).catch((e) => {
      if (signal?.aborted) throw e;
    });
  }
  return {
    duration: Number.isFinite(video.duration) ? video.duration : NaN,
    width: video.videoWidth,
    height: video.videoHeight,
  };
}

async function sampleBrightness(
  video: HTMLVideoElement,
  duration: number,
  deadline: number,
  signal?: AbortSignal,
) {
  const values: number[] = [];
  if (!Number.isFinite(duration) || duration <= 0 || !video.videoWidth)
    return values;
  const canvas = document.createElement("canvas");
  canvas.width = FRAME_W;
  canvas.height = FRAME_H;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return values;
  for (let i = 0; i < FRAMES; i++) {
    if (signal?.aborted) throw abortError();
    const left = deadline - Date.now();
    if (left <= 0) break;
    try {
      const seeked = once(video, "seeked");
      video.currentTime = (duration * (i + 0.5)) / FRAMES;
      await limit(seeked, Math.min(SEEK_MS, left), signal);
      ctx.drawImage(video, 0, 0, FRAME_W, FRAME_H);
      const px = ctx.getImageData(0, 0, FRAME_W, FRAME_H).data;
      let sum = 0;
      for (let p = 0; p < px.length; p += 4)
        sum += 0.2126 * px[p] + 0.7152 * px[p + 1] + 0.0722 * px[p + 2];
      values.push(sum / (px.length / 4));
    } catch (e) {
      if (signal?.aborted) throw e;
    }
  }
  return values;
}

type AudioContextClass = new () => AudioContext;

function decode(ctx: AudioContext, data: ArrayBuffer) {
  return new Promise<AudioBuffer>((resolve, reject) => {
    // The callback form also works on older Safari, which has no promise form.
    const pending = ctx.decodeAudioData(data, resolve, reject) as
      Promise<AudioBuffer> | undefined;
    pending?.catch(() => undefined);
  });
}

export function analyseAudio(buffer: AudioBuffer): AudioMetrics {
  const n = Math.min(
    buffer.length,
    Math.floor(AUDIO_SECONDS * buffer.sampleRate),
  );
  let squares = 0,
    peak = 0,
    clipped = 0;
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const data = buffer.getChannelData(c);
    for (let i = 0; i < n; i++) {
      const x = data[i],
        a = Math.abs(x);
      squares += x * x;
      if (a > peak) peak = a;
      if (a >= CLIP) clipped++;
    }
  }
  const count = n * buffer.numberOfChannels;
  const rms = count ? Math.sqrt(squares / count) : 0;
  return {
    rmsDb: rms > 0 ? Math.max(-120, 20 * Math.log10(rms)) : -120,
    peak: Math.min(1, peak),
    clippedRatio: count ? clipped / count : 0,
  };
}

async function measureAudio(
  file: File,
  deadline: number,
  signal?: AbortSignal,
): Promise<AudioMetrics | null> {
  const Ctor: AudioContextClass | undefined =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: AudioContextClass })
      .webkitAudioContext;
  if (!Ctor) return null;
  let ctx: AudioContext | null = null;
  try {
    const bytes = await limit(
      file.slice(0, AUDIO_BYTES).arrayBuffer(),
      Math.min(AUDIO_MS, deadline - Date.now()),
      signal,
    );
    ctx = new Ctor();
    const buffer = await limit(
      decode(ctx, bytes),
      Math.min(AUDIO_MS, deadline - Date.now()),
      signal,
    );
    return buffer.length ? analyseAudio(buffer) : null;
  } catch (e) {
    if (signal?.aborted) throw e;
    // MP4s with the index at the end, or codecs the browser cannot decode,
    // land here. Sound is simply left unchecked.
    return null;
  } finally {
    if (ctx && ctx.state !== "closed") ctx.close().catch(() => undefined);
  }
}

export async function measureRecording(
  file: File,
  signal?: AbortSignal,
): Promise<RecordingMetrics> {
  if (signal?.aborted) throw abortError();
  const deadline = Date.now() + TOTAL_MS;
  const audio = measureAudio(file, deadline, signal);
  audio.catch(() => undefined);
  const video = document.createElement("video"),
    url = URL.createObjectURL(file);
  try {
    video.muted = true;
    video.playsInline = true;
    video.preload = "auto";
    video.src = url;
    const meta = await readMetadata(video, deadline, signal);
    const brightness = await sampleBrightness(
      video,
      meta.duration,
      deadline,
      signal,
    );
    return { ...meta, brightness, audio: await audio };
  } finally {
    video.removeAttribute("src");
    video.load();
    URL.revokeObjectURL(url);
  }
}
