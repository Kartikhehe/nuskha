import { z } from "zod";
import { convertUnits, findVagueQuantities } from "./kitchen";
import { unit } from "./recipe";

export const ingredientClasses = [
  "fat",
  "sugar",
  "spice",
  "liquid",
  "flour",
  "other",
] as const;
export type IngredientClass = (typeof ingredientClasses)[number];

const classWords: Record<Exclude<IngredientClass, "other">, string[]> = {
  fat: ["ghee", "ghi", "oil", "tel", "butter", "makkhan", "घी", "तेल", "मक्खन"],
  sugar: [
    "sugar",
    "chini",
    "cheeni",
    "shakkar",
    "gud",
    "jaggery",
    "honey",
    "चीनी",
    "शक्कर",
    "गुड़",
  ],
  spice: [
    "salt",
    "namak",
    "elaichi",
    "cardamom",
    "haldi",
    "turmeric",
    "mirch",
    "chilli",
    "chili",
    "jeera",
    "cumin",
    "masala",
    "hing",
    "saunf",
    "ginger",
    "adrak",
    "नमक",
    "इलायची",
    "हल्दी",
    "मिर्च",
    "जीरा",
    "मसाला",
    "अदरक",
  ],
  liquid: ["milk", "doodh", "dudh", "water", "pani", "paani", "दूध", "पानी"],
  flour: [
    "flour",
    "atta",
    "maida",
    "besan",
    "rice",
    "chawal",
    "sooji",
    "suji",
    "rava",
    "आटा",
    "मैदा",
    "बेसन",
    "चावल",
    "सूजी",
  ],
};

export function classify(name: string): IngredientClass {
  const words = name.toLowerCase().split(/[^\p{L}\p{M}]+/u);
  for (const [cls, list] of Object.entries(classWords))
    if (list.some((w) => words.includes(w))) return cls as IngredientClass;
  return "other";
}

/** The vague measure in a spoken line, normalised for use as a dictionary key. */
export function termOf(text: string) {
  const hit = findVagueQuantities([{ t: 0, end: 0, text, language: "" }])[0];
  return hit ? hit.text.toLowerCase().normalize("NFC") : undefined;
}

export const EntrySchema = z.object({
  cookId: z.string(),
  term: z.string().min(1).max(40),
  ingredientClass: z.enum(ingredientClasses),
  mean: z.number().positive(),
  unit,
  n: z.number().int().positive(),
  lastAt: z.iso.datetime(),
  examples: z.array(z.string().max(80)).max(5).optional(),
});
export type AndaazEntry = z.infer<typeof EntrySchema>;

/**
 * Fold one confirmed amount into the cook's running mean for a term.
 * Volumes convert between ml/tsp/tbsp/cup; other units must match exactly,
 * otherwise the confirmation is not comparable and the entry is unchanged.
 */
export function updateEntry(
  entry: AndaazEntry | undefined,
  next: {
    cookId: string;
    term: string;
    ingredientClass: IngredientClass;
    value: number;
    unit: z.infer<typeof unit>;
    at: string;
    example: string;
  },
): AndaazEntry | undefined {
  if (!entry)
    return {
      cookId: next.cookId,
      term: next.term,
      ingredientClass: next.ingredientClass,
      mean: next.value,
      unit: next.unit,
      n: 1,
      lastAt: next.at,
      examples: [next.example],
    };
  let value: number;
  try {
    value = convertUnits(next.value, next.unit, entry.unit);
  } catch {
    return undefined;
  }
  const n = entry.n + 1;
  return {
    ...entry,
    mean: Math.round(((entry.mean * entry.n + value) / n) * 1000) / 1000,
    n,
    lastAt: next.at,
    examples: [
      next.example,
      ...(entry.examples ?? []).filter((e) => e !== next.example),
    ].slice(0, 5),
  };
}

/** Two or more confirmations make a learned prior worth showing. */
export function learnedEstimate(
  entry: AndaazEntry,
  ingredient: string,
  cookLabel: string,
) {
  if (entry.n < 2) return undefined;
  const r = (x: number) => Math.round(x * 100) / 100;
  return {
    low: r(entry.mean * 0.85),
    high: r(entry.mean * 1.15),
    unit: entry.unit,
    confidence: entry.n >= 4 ? ("high" as const) : ("medium" as const),
    method: "learned" as const,
    learnedFrom: entry.n,
    reasoning:
      cookLabel +
      "’s usual “" +
      entry.term +
      "” of " +
      ingredient +
      " is about " +
      r(entry.mean) +
      " " +
      entry.unit +
      ", learned from " +
      entry.n +
      " family confirmations.",
  };
}

export const kitPresets = {
  katori: { small: 100, medium: 150, large: 200 },
  glass: { small: 200, medium: 250, large: 300 },
  spoon: { small: 5, medium: 10, large: 15 },
} as const;
export const KitSchema = z.object({
  katori: z.number().int().min(50).max(400),
  glass: z.number().int().min(100).max(500),
  spoon: z.number().int().min(2).max(30),
});
export type Kit = z.infer<typeof KitSchema>;
export const kitPrompt = (kit?: Kit) =>
  kit
    ? "This family's own utensils: katori ≈ " +
      kit.katori +
      " ml, drinking glass ≈ " +
      kit.glass +
      " ml, everyday serving spoon ≈ " +
      kit.spoon +
      " ml. Use these sizes instead of generic ones."
    : "A katori may be around 150 ml but sizes vary.";

const canonical: [string, string[]][] = [
  ["Ghee", ["ghee", "ghi", "घी"]],
  ["Oil", ["oil", "tel", "तेल"]],
  ["Butter", ["butter", "makkhan", "मक्खन"]],
  ["Sugar", ["sugar", "chini", "cheeni", "shakkar", "चीनी", "शक्कर"]],
  ["Jaggery", ["gud", "jaggery", "गुड़"]],
  ["Salt", ["salt", "namak", "नमक"]],
  ["Cardamom", ["elaichi", "cardamom", "इलायची"]],
  ["Turmeric", ["haldi", "turmeric", "हल्दी"]],
  ["Chilli", ["mirch", "chilli", "chili", "मिर्च"]],
  ["Cumin", ["jeera", "cumin", "जीरा"]],
  ["Ginger", ["adrak", "ginger", "अदरक"]],
  ["Milk", ["milk", "doodh", "dudh", "दूध"]],
  ["Water", ["water", "pani", "paani", "पानी"]],
  ["Wheat flour", ["atta", "आटा"]],
  ["Gram flour", ["besan", "बेसन"]],
  ["Semolina", ["sooji", "suji", "rava", "सूजी"]],
  ["Rice", ["rice", "chawal", "चावल"]],
  ["Almonds", ["badam", "almonds", "बादाम"]],
  ["Cashews", ["kaju", "cashews", "काजू"]],
  ["Raisins", ["kishmish", "raisins", "किशमिश"]],
  ["Khoya", ["khoya", "mawa", "खोया", "मावा"]],
];
/** The one ingredient a spoken line names, if it names exactly one. */
export function mentionedIngredient(text: string) {
  const words = new Set(text.toLowerCase().split(/[^\p{L}\p{M}]+/u));
  const found = canonical.filter(([, forms]) =>
    forms.some((f) => words.has(f)),
  );
  return found.length === 1 ? found[0][0] : undefined;
}

type Doc = import("./recipe").RecipeDoc;
/**
 * Use the family's learned measures for vague amounts the cook said aloud.
 * A spoken "thoda sa ghee" with two or more family confirmations for this
 * cook becomes a learned estimate on the step where she said it, citing the
 * speech and the dictionary, and its open question is dropped.
 */
export function applyLearned(
  source: Doc,
  segments: { id: string; t: number; end: number; text: string }[],
  entries: AndaazEntry[],
  cookLabel: string,
): Doc {
  const doc = structuredClone(source);
  for (const seg of segments) {
    const term = termOf(seg.text),
      name = mentionedIngredient(seg.text);
    if (!term || !name) continue;
    const entry = entries.find(
      (e) => e.term === term && e.ingredientClass === classify(name),
    );
    const learned =
      entry && learnedEstimate(entry, name.toLowerCase(), cookLabel);
    if (!entry || !learned) continue;
    const existing = doc.ingredients.find(
      (i) => i.name.toLowerCase() === name.toLowerCase(),
    );
    if (existing?.confirmed || existing?.estimate.method === "spoken") continue;
    const step =
      doc.steps.find((s) => s.tStart <= seg.t && s.tEnd >= seg.t) ??
      [...doc.steps].sort(
        (a, b) => Math.abs(a.tStart - seg.t) - Math.abs(b.tStart - seg.t),
      )[0];
    const evidence = [
      { kind: "speech" as const, t: seg.t, segmentId: seg.id },
      { kind: "family" as const, by: "Family dictionary", at: entry.lastAt },
    ];
    const said = {
      text: seg.text.slice(0, 600),
      textRoman: seg.text.slice(0, 600),
      t: seg.t,
    };
    if (existing) {
      existing.estimate = { ...learned, evidenceT: seg.t };
      existing.said ??= said;
      existing.evidence = [...(existing.evidence ?? []), ...evidence];
    } else {
      const id = "learned-" + doc.ingredients.length;
      doc.ingredients.push({
        id,
        name,
        said,
        estimate: { ...learned, evidenceT: seg.t },
        evidence,
      });
      step.ingredientIds.push(id);
    }
    doc.puchoDadi = doc.puchoDadi.filter(
      (q) =>
        q.t === undefined ||
        Math.abs(q.t - seg.t) > 1 ||
        q.kind !== "unmeasurable",
    );
  }
  return doc;
}
