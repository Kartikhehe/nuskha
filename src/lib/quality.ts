export type AudioMetrics = {
  rmsDb: number;
  peak: number;
  clippedRatio: number;
};

export type RecordingMetrics = {
  duration: number;
  width: number;
  height: number;
  brightness: number[];
  audio?: AudioMetrics | null;
};

export type CheckId = "length" | "orientation" | "light" | "sound" | "clipping";
export type CheckStatus = "good" | "fix" | "skipped";
export type Verdict = "good" | "fix" | "ok";

export type Check = { id: CheckId; status: CheckStatus; message: string };
export type Assessment = { overall: Verdict; checks: Check[] };

export const thresholds = {
  minSeconds: 30,
  maxSeconds: 600,
  darkLuma: 60,
  brightLuma: 235,
  quietDb: -40,
  clippedRatio: 0.005,
} as const;

// Problems that usually cost the recipe real detail. Others are worth a
// mention but still leave a perfectly usable recording.
const major: ReadonlySet<CheckId> = new Set(["length", "light", "sound"]);

const finite = (n: unknown): n is number =>
  typeof n === "number" && Number.isFinite(n);

function length(duration: number): Check {
  const id = "length";
  if (!finite(duration) || duration <= 0)
    return {
      id,
      status: "skipped",
      message: "Couldn’t read the length on this device.",
    };
  if (duration < thresholds.minSeconds)
    return {
      id,
      status: "fix",
      message:
        "Under 30 seconds. That’s usually too short to catch the whole dish, so record from tadka to serving.",
    };
  if (duration > thresholds.maxSeconds)
    return {
      id,
      status: "fix",
      message:
        "Over 10 minutes. Nuskha takes up to 10, so trim the waiting parts before uploading.",
    };
  return {
    id,
    status: "good",
    message: "Good length for a full recipe.",
  };
}

function orientation(width: number, height: number): Check {
  const id = "orientation";
  if (!finite(width) || !finite(height) || width <= 0 || height <= 0)
    return {
      id,
      status: "skipped",
      message: "Couldn’t read the picture size on this device.",
    };
  if (width < height)
    return {
      id,
      status: "fix",
      message:
        "Recorded upright. Next time, turn the phone sideways so the whole kadhai and both hands fit.",
    };
  return {
    id,
    status: "good",
    message: "Sideways framing, with room for the kadhai and her hands.",
  };
}

function light(brightness: number[]): Check {
  const id = "light";
  const frames = Array.isArray(brightness) ? brightness.filter(finite) : [];
  if (!frames.length)
    return {
      id,
      status: "skipped",
      message: "Couldn’t look at the picture on this device.",
    };
  const mean =
    frames.reduce((sum, b) => sum + Math.min(255, Math.max(0, b)), 0) /
    frames.length;
  if (mean < thresholds.darkLuma)
    return {
      id,
      status: "fix",
      message:
        "Quite dark. Switch on the kitchen tube light or open a window so the colour of the masala shows.",
    };
  if (mean > thresholds.brightLuma)
    return {
      id,
      status: "fix",
      message:
        "Very bright and washed out. Keep the window behind the phone, not behind the stove.",
    };
  return {
    id,
    status: "good",
    message: "Bright enough to see the colour of the food.",
  };
}

function sound(audio: AudioMetrics | null | undefined): Check {
  const id = "sound";
  if (!audio)
    return {
      id,
      status: "skipped",
      message:
        "Couldn’t check the sound on this device. We’ll still listen carefully.",
    };
  if (!finite(audio.rmsDb) || audio.peak <= 0)
    return {
      id,
      status: "fix",
      message:
        "We couldn’t hear anything at the start. Check the mic isn’t covered and that she talks while cooking.",
    };
  if (audio.rmsDb < thresholds.quietDb)
    return {
      id,
      status: "fix",
      message:
        "Her voice is very soft. Keep the phone within an arm’s length of Dadi.",
    };
  return {
    id,
    status: "good",
    message: "Her voice comes through clearly.",
  };
}

function clipping(audio: AudioMetrics | null | undefined): Check {
  const id = "clipping";
  if (!audio || !finite(audio.clippedRatio))
    return {
      id,
      status: "skipped",
      message: "Couldn’t check for loud distortion on this device.",
    };
  if (audio.clippedRatio > thresholds.clippedRatio)
    return {
      id,
      status: "fix",
      message:
        "Some parts are too loud and crackle. Keep the cooker whistle and the mixie away from the phone.",
    };
  return {
    id,
    status: "good",
    message: "No crackle from loud sounds.",
  };
}

export function assessRecording(m: RecordingMetrics): Assessment {
  const checks = [
    length(m.duration),
    orientation(m.width, m.height),
    light(m.brightness),
    sound(m.audio),
    clipping(m.audio),
  ];
  const fixes = checks.filter((c) => c.status === "fix");
  const overall: Verdict = fixes.some((c) => major.has(c.id))
    ? "fix"
    : fixes.length || !checks.some((c) => c.status === "good")
      ? "ok"
      : "good";
  return { overall, checks };
}
