/** The edit, worked out by render.ts and handed to the composition. */
export type PlanShot = {
  clip: string;
  /** Frames from the scene's start. */
  start: number;
  dur: number;
  /** Source frames skipped at the start of the clip. */
  trim: number;
  rate: number;
  /** Frames of playback before the last frame is held. */
  play: number;
  frame: "browser" | "phone";
  url?: string;
};

export type PlanScene = {
  id: string;
  kind: "clip" | "type" | "dadi" | "chips" | "outro";
  theme: "dhoop" | "angithi";
  start: number;
  dur: number;
  audio?: { file: string; at: number };
  type: string[];
  /** Frame (from the scene's start) at which each type line appears. */
  typeAt: number[];
  shots: PlanShot[];
  callouts: { text: string; at: number }[];
  sampleCredit: boolean;
  dadi?: { file: string; from: number; dur: number; caption: string; words: string };
};

export type Plan = {
  fps: number;
  total: number;
  fade: number;
  scenes: PlanScene[];
  site: string;
  repo: string;
  credit: string;
  /** Thumbnail photo and the part of it to show (CSS object-position). */
  thumb: { image: string; position: string };
};
