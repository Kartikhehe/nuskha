import { describe, it, expect } from "vitest";
import {
  evaluate,
  honestReading,
  matchIngredients,
  nameScore,
  normalizeName,
  toTruthUnit,
  TruthSchema,
  type Truth,
} from "./evaluate";

type Est = {
  low: number;
  high: number;
  unit: string;
  method: string;
};
const ing = (
  id: string,
  name: string,
  estimate: Est,
  extra: Record<string, unknown> = {},
) => ({
  id,
  name,
  estimate: { confidence: "medium", reasoning: "Seen in the pan", ...estimate },
  ...extra,
});
const at = "2026-12-01T10:00:00.000Z";
const frame = [{ kind: "frame", t: 1, frameKey: "f-1" }];
function doc(
  ingredients: ReturnType<typeof ing>[],
  v: 1 | 2 = 1,
  withEvidence = false,
) {
  const ev = withEvidence ? { evidence: frame } : {};
  return {
    v,
    title: "Gajar ka halwa",
    servings: 4,
    totalMinutes: 40,
    summary: "Carrots cooked in milk.",
    ingredients: ingredients.map((i) => ({ ...i, ...ev })),
    steps: [
      {
        id: "s1",
        order: 1,
        title: "Cook",
        instruction: "Cook everything",
        tStart: 0,
        tEnd: 10,
        ingredientIds: ingredients.map((i) => i.id),
        cue: { caption: "Thick", readyFrameKey: "f-1", t: 9 },
        ...ev,
      },
      {
        id: "s2",
        order: 2,
        title: "Serve",
        instruction: "Serve warm",
        tStart: 10,
        tEnd: 12,
        ingredientIds: [],
      },
    ],
    puchoDadi: [
      {
        id: "q1",
        question: "How much ghee?",
        questionHi: "कितना घी?",
        why: "Out of frame",
        kind: "unmeasurable",
        answer: "3 tbsp",
      },
      {
        id: "q2",
        question: "How long?",
        questionHi: "कितनी देर?",
        why: "Cut",
        kind: "unclear-time",
      },
    ],
    alignment: { matched: 1, saidNotSeen: 0, seenNotSaid: 0 },
    provenance: {
      transcribeJob: "t",
      models: ["m"],
      agentTurns: 1,
      generatedAt: at,
    },
  };
}
const truth = (ingredients: Truth["ingredients"]): Truth =>
  TruthSchema.parse({ recipe: "Gajar ka halwa", ingredients });

describe("name matching", () => {
  it("ignores case and diacritics and simple plurals", () => {
    expect(normalizeName("Crème  Fraîche")).toBe("creme fraiche");
    expect(nameScore("Carrots", "carrot")).toBe(3);
  });
  it("uses Hindi and English synonyms in either script", () => {
    expect(nameScore("ghee", "Ghi")).toBe(2);
    expect(nameScore("sugar", "चीनी")).toBe(2);
    expect(nameScore("cardamom", "Crushed elaichi pods")).toBe(2);
    expect(nameScore("ghee", "milk")).toBe(0);
  });
  it("uses aliases and assigns each line at most once", () => {
    const t = truth([
      { name: "Full-fat milk", value: 1, unit: "cup" },
      { name: "Mawa", aliases: ["Khoya"], value: 100, unit: "g" },
      { name: "Milk powder", value: 2, unit: "tbsp" },
    ]).ingredients;
    const p = [
      ing("a", "Khoya", { low: 1, high: 2, unit: "g", method: "visual" }),
      ing("b", "doodh", { low: 1, high: 2, unit: "cup", method: "spoken" }),
    ];
    expect(matchIngredients(t, p as never)).toEqual([1, 0, undefined]);
  });
});

describe("unit handling", () => {
  it("converts between volume units into the truth unit", () => {
    expect(toTruthUnit(1, "tbsp", "tsp")).toBe(3);
    expect(toTruthUnit(1, "cup", "ml")).toBe(240);
    expect(toTruthUnit(2, "g", "g")).toBe(2);
  });
  it("refuses weight, piece and pinch across units", () => {
    expect(toTruthUnit(1, "g", "ml")).toBeNull();
    expect(toTruthUnit(1, "piece", "g")).toBeNull();
    expect(toTruthUnit(1, "pinch", "tsp")).toBeNull();
  });
});

describe("scoring", () => {
  const t = truth([
    { name: "ghee", value: 3, unit: "tbsp", spoken: "thoda sa ghee" },
    { name: "sugar", value: 150, unit: "g" },
    { name: "milk", value: 1000, unit: "ml" },
    { name: "cardamom", value: 5, unit: "piece" },
    { name: "almonds", value: 12, unit: "piece" },
  ]);
  const d = doc([
    // 6–12 tsp = 2–4 tbsp: contains 3
    ing("ghee", "Ghee", { low: 6, high: 12, unit: "tsp", method: "learned" }),
    ing("sugar", "Chini", { low: 80, high: 120, unit: "g", method: "visual" }),
    ing("milk", "Doodh", { low: 3, high: 5, unit: "cup", method: "spoken" }),
    ing("card", "Elaichi", { low: 1, high: 2, unit: "tsp", method: "visual" }),
    ing("salt", "Salt", { low: 1, high: 1, unit: "pinch", method: "visual" }),
  ]);
  const r = evaluate(d, t, { latencySec: 95, cost: { usd: 0.4, inr: 34 } });

  it("computes recall, precision and containment", () => {
    const m = r.metrics;
    expect(m.recall).toBe(4 / 5);
    expect(m.precision).toBe(4 / 5);
    expect(m.comparable).toBe(3);
    expect(m.hits).toBe(2);
    expect(m.containment).toBeCloseTo(2 / 3);
    expect(m.latencySec).toBe(95);
    expect(m.cost).toEqual({ usd: 0.4, inr: 34 });
    const ghee = r.rows.find((x) => x.name === "ghee")!;
    expect(ghee.hit).toBe(true);
    expect(ghee.inTruthUnit).toEqual({ low: 2, high: 4 });
    expect(ghee.spoken).toBe("thoda sa ghee");
    const sugar = r.rows.find((x) => x.name === "sugar")!;
    expect(sugar.hit).toBe(false);
    expect(sugar.note).toBe("Range too low");
    expect(sugar.relError).toBeCloseTo(50 / 150);
    expect(r.rows.find((x) => x.name === "cardamom")!.comparable).toBe(false);
    expect(r.rows.find((x) => x.name === "almonds")!.note).toMatch(/Not found/);
    expect(r.rows.find((x) => x.name === "Salt")!.note).toMatch(/truth list/);
  });

  it("splits containment by estimate method", () => {
    const b = r.metrics.byMethod;
    expect(b.learned).toMatchObject({ comparable: 1, hits: 1, containment: 1 });
    expect(b.visual).toMatchObject({ matched: 2, comparable: 1, hits: 0 });
    expect(b.spoken).toMatchObject({ comparable: 1, hits: 1 });
    expect(r.metrics.methodCounts).toEqual({
      learned: 1,
      visual: 3,
      spoken: 1,
    });
  });

  it("treats a confirmed value as exact within 10%", () => {
    const confirmed = (value: number) =>
      evaluate(
        doc([
          ing(
            "ghee",
            "Ghee",
            { low: 1, high: 1, unit: "tsp", method: "visual" },
            { confirmed: { value, unit: "tbsp", by: "family", at } },
          ),
        ]),
        truth([{ name: "ghee", value: 3, unit: "tbsp" }]),
      );
    const near = confirmed(3.2);
    expect(near.rows[0].hit).toBe(true);
    expect(near.rows[0].basis).toBe("confirmed");
    expect(near.metrics.byMethod.confirmed.hits).toBe(1);
    expect(confirmed(3.5).rows[0].hit).toBe(false);
  });

  it("writes an honest reading from the numbers", () => {
    const text = honestReading(r);
    expect(text).toMatch(/2 of 3 comparable estimates contained/);
    expect(text).toMatch(/miss was sugar \(estimated 80–120 g, true 150 g/);
    expect(text).toMatch(/Missing from the document: almonds/);
    expect(text).toMatch(/anecdote/);
  });
});

describe("structure", () => {
  const items = [
    ing("ghee", "Ghee", {
      low: 1,
      high: 2,
      unit: "tbsp",
      method: "neighbour-guess",
    }),
  ];
  it("reports zero evidence coverage for v1 documents with a note", () => {
    const r = evaluate(doc(items, 1));
    expect(r.metrics.evidenceCoverage).toEqual({
      covered: 0,
      lines: 3,
      ratio: 0,
    });
    expect(r.notes.join(" ")).toMatch(/no per-line evidence/);
  });
  it("counts evidence lines, cues and questions for v2 documents", () => {
    const r = evaluate(doc(items, 2, true));
    expect(r.metrics.evidenceCoverage).toEqual({
      covered: 2,
      lines: 3,
      ratio: 2 / 3,
    });
    expect(r.metrics.cueCount).toBe(1);
    expect(r.metrics.questions).toEqual({ total: 2, answered: 1 });
  });
  it("accepts unknown estimate methods and says accuracy was not measured", () => {
    const r = evaluate(doc(items, 1));
    expect(r.metrics.truthMeasured).toBe(false);
    expect(r.metrics.recall).toBeNull();
    expect(r.metrics.schemaValid).toBe(false);
    expect(honestReading(r)).toMatch(/^Accuracy was not measured/);
  });
});
