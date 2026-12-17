import { it, expect } from "vitest";
import { UploadSchema, RecipeDocSchema, estimate } from "./recipe";
const upload = {
  title: "",
  cookName: "Dadi",
  cookRelation: "Dadi",
  consent: true,
  languages: ["hi-IN"],
  duration: 600,
  bytes: 500000000,
  mime: "video/mp4",
};
it("accepts the exact upload limits and requires consent", () => {
  expect(UploadSchema.safeParse(upload).success).toBe(true);
  for (const fields of [
    { bytes: 500000001 },
    { duration: 600.1 },
    { consent: false },
    { mime: "text/html" },
    { languages: [] },
  ])
    expect(UploadSchema.safeParse({ ...upload, ...fields }).success).toBe(
      false,
    );
});
it("rejects reversed evidence ranges", () =>
  expect(
    estimate.safeParse({
      low: 2,
      high: 1,
      unit: "tsp",
      confidence: "low",
      method: "visual",
      reasoning: "Small spoon",
    }).success,
  ).toBe(false));
it("checks published step references and times", () => {
  const doc = {
    v: 1,
    title: "Recorded dish",
    servings: 2,
    totalMinutes: 1,
    summary: "One observed step.",
    ingredients: [],
    steps: [
      {
        id: "s",
        order: 1,
        title: "Stir",
        instruction: "Stir the pan",
        tStart: 0,
        tEnd: 3,
        ingredientIds: [],
      },
    ],
    puchoDadi: [],
    alignment: { matched: 1, saidNotSeen: 0, seenNotSaid: 0 },
    provenance: {
      transcribeJob: "test",
      models: ["test"],
      agentTurns: 1,
      generatedAt: new Date().toISOString(),
    },
  };
  expect(RecipeDocSchema.safeParse(doc).success).toBe(true);
  expect(
    RecipeDocSchema.safeParse({
      ...doc,
      steps: [{ ...doc.steps[0], ingredientIds: ["missing"] }],
    }).success,
  ).toBe(false);
});
