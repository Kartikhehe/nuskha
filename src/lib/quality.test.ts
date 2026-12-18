import { describe, expect, it } from "vitest";
import { assessRecording, thresholds, type RecordingMetrics } from "./quality";

const clean: RecordingMetrics = {
  duration: 240,
  width: 1920,
  height: 1080,
  brightness: Array(12).fill(130),
  audio: { rmsDb: -24, peak: 0.8, clippedRatio: 0 },
};
const run = (patch: Partial<RecordingMetrics> = {}) =>
  assessRecording({ ...clean, ...patch });
const status = (patch: Partial<RecordingMetrics>, id: string) =>
  run(patch).checks.find((c) => c.id === id)?.status;

describe("assessRecording", () => {
  it("rates a clean landscape recording as good, with every check in order", () => {
    const r = run();
    expect(r.overall).toBe("good");
    expect(r.checks.map((c) => c.id)).toEqual([
      "length",
      "orientation",
      "light",
      "sound",
      "clipping",
    ]);
    expect(r.checks.every((c) => c.status === "good")).toBe(true);
    expect(r.checks.every((c) => c.message.length > 0)).toBe(true);
  });

  describe("length", () => {
    it("flags recordings under 30 seconds", () => {
      expect(status({ duration: 12 }, "length")).toBe("fix");
      expect(status({ duration: 29.9 }, "length")).toBe("fix");
      expect(run({ duration: 12 }).overall).toBe("fix");
    });
    it("accepts the 30 second and 10 minute boundaries", () => {
      expect(status({ duration: thresholds.minSeconds }, "length")).toBe(
        "good",
      );
      expect(status({ duration: thresholds.maxSeconds }, "length")).toBe(
        "good",
      );
    });
    it("flags recordings over 10 minutes", () => {
      const r = run({ duration: 601 });
      expect(r.checks[0]).toMatchObject({ status: "fix" });
      expect(r.checks[0].message).toMatch(/10 minutes/);
      expect(r.overall).toBe("fix");
    });
    it("skips unreadable durations", () => {
      for (const duration of [NaN, Infinity, 0, -5])
        expect(status({ duration }, "length")).toBe("skipped");
    });
  });

  describe("orientation", () => {
    it("prefers landscape and accepts square", () => {
      expect(status({ width: 1280, height: 720 }, "orientation")).toBe("good");
      expect(status({ width: 720, height: 720 }, "orientation")).toBe("good");
    });
    it("flags portrait as a minor fix that is still OK to upload", () => {
      const r = run({ width: 1080, height: 1920 });
      expect(r.checks[1]).toMatchObject({ id: "orientation", status: "fix" });
      expect(r.checks[1].message).toMatch(/sideways/);
      expect(r.overall).toBe("ok");
    });
    it("skips missing dimensions", () => {
      expect(status({ width: 0, height: 0 }, "orientation")).toBe("skipped");
      expect(status({ width: NaN, height: 720 }, "orientation")).toBe(
        "skipped",
      );
    });
  });

  describe("light", () => {
    it("flags a dark kitchen by mean brightness", () => {
      expect(status({ brightness: [40, 50, 55, 45] }, "light")).toBe("fix");
      expect(run({ brightness: [40, 50, 55, 45] }).overall).toBe("fix");
    });
    it("uses the mean, so a few dark frames do not fail a bright video", () => {
      expect(status({ brightness: [10, 120, 140, 150, 130] }, "light")).toBe(
        "good",
      );
    });
    it("treats the dark threshold as the lowest acceptable mean", () => {
      expect(status({ brightness: [thresholds.darkLuma] }, "light")).toBe(
        "good",
      );
      expect(status({ brightness: [thresholds.darkLuma - 0.1] }, "light")).toBe(
        "fix",
      );
    });
    it("flags washed-out footage", () => {
      const r = run({ brightness: [250, 252, 249] });
      expect(r.checks[2].status).toBe("fix");
      expect(r.checks[2].message).toMatch(/bright/i);
    });
    it("clamps out-of-range samples and ignores non-numbers", () => {
      expect(status({ brightness: [-500, 900, NaN] }, "light")).toBe("good");
      expect(status({ brightness: [NaN, Infinity] }, "light")).toBe("skipped");
    });
    it("skips when no frames could be sampled", () => {
      expect(status({ brightness: [] }, "light")).toBe("skipped");
    });
  });

  describe("sound", () => {
    it("flags quiet audio below -40 dBFS", () => {
      const r = run({ audio: { rmsDb: -47, peak: 0.1, clippedRatio: 0 } });
      expect(r.checks[3]).toMatchObject({ id: "sound", status: "fix" });
      expect(r.overall).toBe("fix");
    });
    it("accepts exactly -40 dBFS", () => {
      expect(
        status(
          { audio: { rmsDb: thresholds.quietDb, peak: 0.2, clippedRatio: 0 } },
          "sound",
        ),
      ).toBe("good");
    });
    it("flags silence", () => {
      expect(
        status(
          { audio: { rmsDb: -Infinity, peak: 0, clippedRatio: 0 } },
          "sound",
        ),
      ).toBe("fix");
      expect(
        status({ audio: { rmsDb: -120, peak: 0, clippedRatio: 0 } }, "sound"),
      ).toBe("fix");
    });
    it("skips sound and clipping when audio could not be decoded, without downgrading", () => {
      for (const audio of [null, undefined]) {
        const r = run({ audio });
        expect(r.checks[3].status).toBe("skipped");
        expect(r.checks[4].status).toBe("skipped");
        expect(r.overall).toBe("good");
      }
    });
  });

  describe("clipping", () => {
    it("flags more than 0.5% clipped samples as a minor fix", () => {
      const r = run({ audio: { rmsDb: -12, peak: 1, clippedRatio: 0.02 } });
      expect(r.checks[4]).toMatchObject({ id: "clipping", status: "fix" });
      expect(r.overall).toBe("ok");
    });
    it("accepts occasional clipping at the threshold", () => {
      expect(
        status(
          {
            audio: {
              rmsDb: -12,
              peak: 1,
              clippedRatio: thresholds.clippedRatio,
            },
          },
          "clipping",
        ),
      ).toBe("good");
    });
    it("skips a non-numeric ratio", () => {
      expect(
        status(
          { audio: { rmsDb: -20, peak: 0.5, clippedRatio: NaN } },
          "clipping",
        ),
      ).toBe("skipped");
    });
  });

  describe("overall verdict", () => {
    it("lets a major problem outrank minor ones", () => {
      const r = run({
        width: 720,
        height: 1280,
        brightness: [20],
        audio: { rmsDb: -10, peak: 1, clippedRatio: 0.1 },
      });
      expect(r.overall).toBe("fix");
      expect(r.checks.filter((c) => c.status === "fix")).toHaveLength(3);
    });
    it("is still OK, not good, when nothing could be verified", () => {
      const r = assessRecording({
        duration: NaN,
        width: 0,
        height: 0,
        brightness: [],
        audio: null,
      });
      expect(r.checks.every((c) => c.status === "skipped")).toBe(true);
      expect(r.overall).toBe("ok");
    });
    it("never produces a status outside the documented set", () => {
      const samples: Partial<RecordingMetrics>[] = [
        {},
        { duration: 5 },
        { width: 1, height: 2 },
        { brightness: [0] },
        { audio: null },
        { audio: { rmsDb: -90, peak: 0.01, clippedRatio: 1 } },
      ];
      for (const s of samples) {
        const r = run(s);
        expect(["good", "fix", "ok"]).toContain(r.overall);
        for (const c of r.checks)
          expect(["good", "fix", "skipped"]).toContain(c.status);
      }
    });
  });
});
