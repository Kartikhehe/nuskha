import { describe, expect, it } from "vitest";
import { averageCost, estimateRunCost, type RunUsage } from "./cost";

const none: RunUsage = {
  inputTokens: 0,
  outputTokens: 0,
  transcribeSeconds: 0,
  mediaConvertMinutes: 0,
  pollyCharacters: 0,
  guardrailTextUnits: 0,
  stateTransitions: 0,
};

describe("estimateRunCost", () => {
  it("costs nothing when nothing is used", () => {
    const cost = estimateRunCost(none);
    expect(cost.usd).toBe(0);
    expect(cost.inr).toBe(0);
    expect(cost.lines).toHaveLength(7);
    expect(cost.lines.every((line) => line.usd === 0)).toBe(true);
  });

  it("prices an eight minute kitchen recording", () => {
    const cost = estimateRunCost({
      inputTokens: 150_000,
      outputTokens: 6_000,
      transcribeSeconds: 480,
      mediaConvertMinutes: 8,
      pollyCharacters: 2_000,
      guardrailTextUnits: 20,
      stateTransitions: 40,
    });
    expect(cost.lines).toEqual([
      { label: "Nova 2 Lite input", usd: 0.045 },
      { label: "Nova 2 Lite output", usd: 0.015 },
      { label: "Transcribe", usd: 0.048 },
      { label: "MediaConvert", usd: 0.06 },
      { label: "Polly neural voice", usd: 0.032 },
      { label: "Bedrock Guardrails", usd: 0.003 },
      { label: "Step Functions", usd: 0.001 },
    ]);
    expect(cost.usd).toBe(0.204);
    expect(cost.inr).toBe(18.84);
  });

  it("rounds dollars to six places and rupees to paise", () => {
    const cost = estimateRunCost({
      ...none,
      inputTokens: 7,
      stateTransitions: 3,
    });
    expect(cost.lines[0]).toEqual({
      label: "Nova 2 Lite input",
      usd: 0.000002,
    });
    expect(cost.lines[6]).toEqual({ label: "Step Functions", usd: 0.000075 });
    expect(cost.usd).toBe(0.000077);
    expect(cost.inr).toBe(0.01);
  });

  it("rejects negative, missing, infinite and unknown usage", () => {
    expect(() => estimateRunCost({ ...none, inputTokens: -1 })).toThrow();
    expect(() => estimateRunCost({ ...none, outputTokens: NaN })).toThrow();
    expect(() =>
      estimateRunCost({ ...none, transcribeSeconds: Infinity }),
    ).toThrow();
    const missing: Partial<RunUsage> = { ...none };
    delete missing.pollyCharacters;
    expect(() => estimateRunCost(missing as RunUsage)).toThrow();
    expect(() =>
      estimateRunCost({ ...none, extra: 1 } as unknown as RunUsage),
    ).toThrow();
  });
});

describe("averageCost", () => {
  it("averages measured runs", () => {
    expect(averageCost([{ usd: 0.2 }, { usd: 0.3 }, { usd: 0.25 }])).toBe(0.25);
  });

  it("returns null when there are no runs yet", () => {
    expect(averageCost([])).toBeNull();
  });

  it("rejects invalid run costs", () => {
    expect(() => averageCost([{ usd: -0.1 }])).toThrow();
    expect(() => averageCost([{ usd: Infinity }])).toThrow();
  });
});
