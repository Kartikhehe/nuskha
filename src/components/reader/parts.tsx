"use client";
import { useRef, useState } from "react";
import Image from "next/image";
import { BookOpen, Check, Volume2, Pause } from "lucide-react";
import type { RecipeDoc } from "@/lib/recipe";
import { useT } from "@/lib/i18n";

export type Ingredient = RecipeDoc["ingredients"][number];
export const amount = (n: number) =>
  new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 }).format(n);

export function Frame({ src, alt }: { src?: string; alt: string }) {
  return src ? (
    <Image unoptimized width={640} height={360} src={src} alt={alt} />
  ) : null;
}

/**
 * One audio clip with a single play/pause button. `src` may be a URL or a
 * function that fetches one on first play (for audio synthesised on demand).
 */
export function Voice({
  src,
  label,
  className = "secondary row",
}: {
  src?: string | (() => Promise<string>);
  label: string;
  className?: string;
}) {
  const audio = useRef<HTMLAudioElement | null>(null),
    [playing, setPlaying] = useState(false),
    [failed, setFailed] = useState(false);
  if (!src) return null;
  async function toggle() {
    if (audio.current && !audio.current.paused) {
      audio.current.pause();
      return;
    }
    try {
      if (!audio.current) {
        const url = typeof src === "string" ? src : await src!();
        const a = new Audio(url);
        a.onplay = () => setPlaying(true);
        a.onpause = a.onended = () => setPlaying(false);
        audio.current = a;
      }
      await audio.current.play();
      setFailed(false);
    } catch {
      audio.current = null;
      setFailed(true);
    }
  }
  return (
    <button
      type="button"
      className={className}
      onClick={() => void toggle()}
      aria-pressed={playing}
    >
      {playing ? <Pause size={15} /> : <Volume2 size={15} />} {label}
      {failed && <span className="muted"> · could not play</span>}
    </button>
  );
}

/** Measure chip whose look carries its source: estimate, learned, confirmed, or said by the cook. */
export function MeasureChip({ i, factor }: { i: Ingredient; factor: number }) {
  const t = useT();
  const c = i.confirmed,
    e = i.estimate;
  if (c)
    return (
      <span className="chip confirmed">
        {c.by === "cook" ? <Volume2 size={13} /> : <Check size={13} />}
        {amount(c.value * factor)} {c.unit}
        <span className="sr-only">
          {" "}
          {c.by === "cook" ? t("reader.saidBy") : t("reader.confirmed")}
        </span>
      </span>
    );
  const range =
    amount(e.low * factor) +
    (e.high !== e.low ? "–" + amount(e.high * factor) : "") +
    " " +
    e.unit;
  if (e.method === "learned")
    return (
      <span className="chip learned">
        <BookOpen size={13} />
        {range} <small>({t("reader.learned")})</small>
      </span>
    );
  return (
    <span className="chip estimate">
      {range} <small>({t("reader.estimate")})</small>
    </span>
  );
}

export function sourceLine(i: Ingredient, cook: string) {
  const c = i.confirmed,
    e = i.estimate;
  if (c?.by === "cook") return cook + " said this in a voice answer";
  if (c) return "Confirmed by " + (c.name ?? "family");
  if (e.method === "learned")
    return (
      cook +
      "’s usual measure, learned from " +
      e.learnedFrom +
      " family confirmations"
    );
  if (e.method === "dadi-answer") return cook + " said this in a voice answer";
  return (
    e.confidence +
    " confidence · " +
    {
      spoken: "spoken amount",
      visual: "estimated from the frame",
      "household-default": "household default",
      learned: "learned",
      "dadi-answer": "voice answer",
    }[e.method]
  );
}
