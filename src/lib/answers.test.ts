import { describe, it, expect } from "vitest";
import { applyAnswer } from "./answers";
import { classify, termOf, updateEntry, learnedEstimate } from "./andaaz";
import { migrateEvidence, fidelity, type AlignmentData } from "./timeline";
import { RecipeDocSchema, type RecipeDoc } from "./recipe";

const at = "2026-12-18T10:00:00.000Z";
const base = (): RecipeDoc =>
  RecipeDocSchema.parse({
    v: 1,
    title: "Gajar ka halwa",
    servings: 4,
    totalMinutes: 50,
    summary: "Slow-cooked carrots in milk and ghee.",
    ingredients: [
      {
        id: "ghee",
        name: "Ghee",
        said: { text: "thoda sa ghee", textRoman: "thoda sa ghee", t: 12 },
        estimate: {
          low: 1,
          high: 2,
          unit: "tbsp",
          confidence: "medium",
          method: "visual",
          evidenceT: 12,
          evidenceFrameKey: "frames/a/b/c/kitchen-frame.0000012.jpg",
          reasoning: "Spoon visible against the kadhai.",
        },
      },
    ],
    steps: [
      {
        id: "s1",
        order: 1,
        title: "Warm the ghee",
        instruction: "Warm the ghee in the kadhai.",
        tStart: 10,
        tEnd: 30,
        ingredientIds: ["ghee"],
      },
      {
        id: "s2",
        order: 2,
        title: "Add milk",
        instruction: "Pour in the milk and stir.",
        tStart: 30,
        tEnd: 60,
        ingredientIds: [],
      },
    ],
    puchoDadi: [
      {
        id: "q-ghee",
        kind: "unmeasurable",
        question: "How much ghee?",
        questionHi: "कितना घी?",
        why: "Spoon partly hidden.",
        t: 12,
      },
      {
        id: "q-milk",
        kind: "unmeasurable",
        question: "How much milk did you add?",
        questionHi: "कितना दूध डाला?",
        why: "Pot hidden.",
        t: 40,
      },
      {
        id: "q-heat",
        kind: "unclear-heat",
        question: "What flame did you keep?",
        questionHi: "आंच कितनी रखी?",
        why: "Burner not visible.",
        t: 45,
      },
    ],
    alignment: { matched: 1, saidNotSeen: 0, seenNotSaid: 0 },
    provenance: {
      transcribeJob: "t",
      models: ["m"],
      agentTurns: 1,
      generatedAt: at,
    },
  });
const meta = (questionId: string) => ({
  questionId,
  answerId: "0f6c6d1e-8c35-4bb2-9d0a-4c39f2d8a111",
  transcript: "दो चम्मच घी",
  audioKey: "frames/a/b/answers/x.webm",
  by: "Dadi",
  at,
});

describe("applyAnswer", () => {
  it("confirms an existing ingredient with her voice as evidence", () => {
    const { doc, ingredientId } = applyAnswer(base(), meta("q-ghee"), {
      outcome: "quantity",
      ingredientId: "ghee",
      low: 2,
      high: 2,
      unit: "tbsp",
      noteEn: "Two spoons of ghee.",
    });
    const ghee = doc.ingredients.find((i) => i.id === ingredientId)!;
    expect(ghee.confirmed).toMatchObject({
      value: 2,
      by: "cook",
      name: "Dadi",
    });
    expect(ghee.evidence?.at(-1)).toMatchObject({ kind: "dadi-answer" });
    const q = doc.puchoDadi.find((x) => x.id === "q-ghee")!;
    expect(q.answerHi).toBe("दो चम्मच घी");
    expect(q.answerAudioKey).toBe("frames/a/b/answers/x.webm");
  });
  it("adds a missing ingredient to the step where the question arose", () => {
    const { doc } = applyAnswer(base(), meta("q-milk"), {
      outcome: "quantity",
      ingredientName: "Full-cream milk",
      low: 1,
      high: 1,
      unit: "cup",
      noteEn: "One cup of milk.",
    });
    const milk = doc.ingredients.find((i) => i.name === "Full-cream milk")!;
    expect(milk.estimate.method).toBe("dadi-answer");
    expect(doc.steps[1].ingredientIds).toContain(milk.id);
  });
  it("keeps other answers as a step note and refuses a second answer", () => {
    const { doc } = applyAnswer(base(), meta("q-heat"), {
      outcome: "note",
      noteEn: "Keep the flame low once the milk goes in.",
    });
    expect(doc.steps[1].notes?.[0].text).toMatch(/flame low/);
    expect(() =>
      applyAnswer(doc, meta("q-heat"), { outcome: "unclear", noteEn: "x" }),
    ).toThrow(/already answered/);
  });
  it("rejects unknown questions", () =>
    expect(() =>
      applyAnswer(base(), meta("nope"), { outcome: "unclear", noteEn: "x" }),
    ).toThrow());
});

describe("family andaaz dictionary", () => {
  it("classifies ingredients and finds the vague term", () => {
    expect(classify("Desi ghee")).toBe("fat");
    expect(classify("चीनी")).toBe("sugar");
    expect(classify("Grated carrots")).toBe("other");
    expect(termOf("bas thoda sa ghee daalo")).toBe("thoda sa");
    expect(termOf("two tablespoons")).toBeUndefined();
  });
  it("keeps a running mean across convertible units", () => {
    const first = updateEntry(undefined, {
      cookId: "c",
      term: "thoda sa",
      ingredientClass: "fat",
      value: 2,
      unit: "tbsp",
      at,
      example: "Ghee",
    })!;
    const second = updateEntry(first, {
      cookId: "c",
      term: "thoda sa",
      ingredientClass: "fat",
      value: 15,
      unit: "ml",
      at,
      example: "Ghee",
    })!;
    expect(second.n).toBe(2);
    expect(second.mean).toBe(1.5);
    expect(
      updateEntry(second, {
        cookId: "c",
        term: "thoda sa",
        ingredientClass: "fat",
        value: 10,
        unit: "g",
        at,
        example: "Ghee",
      }),
    ).toBeUndefined();
    const learned = learnedEstimate(second, "ghee", "Dadi")!;
    expect(learned).toMatchObject({ method: "learned", learnedFrom: 2 });
    expect(learned.low).toBeLessThan(1.5);
    expect(learnedEstimate(first, "ghee", "Dadi")).toBeUndefined();
  });
});

describe("evidence migration", () => {
  const timeline: AlignmentData = {
    segments: [{ id: "speech-0", t: 11, end: 14, text: "thoda sa ghee" }],
    actions: [
      { id: "action-0", t: 12, text: "adds ghee", segmentId: "speech-0" },
    ],
  };
  it("reaches v2 with frame and speech evidence for every line", () => {
    const doc = migrateEvidence(base(), timeline, (t) => "frame-" + t);
    expect(doc.v).toBe(2);
    expect(doc.ingredients[0].evidence?.map((e) => e.kind)).toEqual([
      "frame",
      "speech",
    ]);
    expect(doc.steps[1].evidence?.[0]).toMatchObject({ kind: "frame", t: 30 });
    expect(fidelity(doc)).toMatchObject({ lines: 3, backed: 3 });
  });
  it("turns an unsupported ingredient into a question instead of failing", () => {
    const d = base();
    d.ingredients.push({
      id: "sugar",
      name: "Sugar",
      estimate: {
        low: 1,
        high: 2,
        unit: "tbsp",
        confidence: "low",
        method: "visual",
        reasoning: "Not shown.",
      },
    });
    d.steps[1].ingredientIds.push("sugar");
    const doc = migrateEvidence(d, timeline, (t) => "frame-" + t);
    expect(doc.v).toBe(2);
    expect(doc.ingredients.some((i) => i.id === "sugar")).toBe(false);
    expect(doc.puchoDadi.some((q) => q.question.includes("Sugar"))).toBe(true);
  });
  const unseen = (id: string, name: string) => ({
    id,
    name,
    estimate: {
      low: 1,
      high: 2,
      unit: "piece" as const,
      confidence: "low" as const,
      method: "visual" as const,
      reasoning: "Amount not visible.",
    },
  });
  it("keeps an ingredient the video showed, citing the moment it was added", () => {
    const d = base();
    d.ingredients.push(unseen("beets", "Beets"), unseen("beet", "beet"));
    d.steps[1].ingredientIds.push("beets", "beet");
    const doc = migrateEvidence(
      d,
      {
        ...timeline,
        actions: [
          ...timeline.actions,
          {
            id: "action-1",
            t: 35,
            text: "Pours in beets and carrots",
            ingredients: ["beet", "carrots"],
          },
        ],
      },
      (t) => "frame-" + t,
    );
    expect(doc.v).toBe(2);
    const beets = doc.ingredients.filter((i) => /beet/i.test(i.name));
    expect(beets).toHaveLength(1);
    expect(beets[0].evidence?.[0]).toMatchObject({
      kind: "frame",
      t: 35,
      frameKey: "frame-35",
    });
    expect(doc.steps[1].ingredientIds).toEqual(["beets"]);
  });
  it("matches an older alignment record by the action's words", () => {
    const d = base();
    d.ingredients.push(unseen("ginger", "Ginger"), unseen("salt", "Salt"));
    d.steps[1].ingredientIds.push("ginger", "salt");
    const doc = migrateEvidence(
      d,
      {
        ...timeline,
        actions: [{ id: "a", t: 40, text: "Adds grated ginger to the pan" }],
      },
      (t) => "frame-" + t,
    );
    expect(doc.ingredients.map((i) => i.id)).toContain("ginger");
    expect(doc.ingredients.map((i) => i.id)).not.toContain("salt");
    expect(doc.puchoDadi.filter((q) => /salt/i.test(q.question))).toHaveLength(
      1,
    );
  });
});

describe("learned priors", () => {
  it("turns a spoken thoda sa into a learned estimate after two confirmations", async () => {
    const { applyLearned, mentionedIngredient } = await import("./andaaz");
    expect(mentionedIngredient("ab thoda sa ghee daalo")).toBe("Ghee");
    expect(mentionedIngredient("ghee aur chini")).toBeUndefined();
    const d = base();
    d.ingredients = [];
    d.steps[0].ingredientIds = [];
    const entry = {
      cookId: "c",
      term: "thoda sa",
      ingredientClass: "fat" as const,
      mean: 2,
      unit: "tbsp" as const,
      n: 3,
      lastAt: at,
    };
    const doc = applyLearned(
      d,
      [{ id: "speech-0", t: 12, end: 14, text: "ab thoda sa ghee daalo" }],
      [entry],
      "Dadi",
    );
    const ghee = doc.ingredients.find((i) => i.name === "Ghee")!;
    expect(ghee.estimate).toMatchObject({ method: "learned", learnedFrom: 3 });
    expect(doc.steps[0].ingredientIds).toContain(ghee.id);
    expect(doc.puchoDadi.some((q) => q.id === "q-ghee")).toBe(false);
    expect(RecipeDocSchema.safeParse(doc).success).toBe(true);
  });
});
