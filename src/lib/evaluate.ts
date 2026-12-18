import { z } from "zod";
import { convertUnits } from "./kitchen";
import { RecipeDocSchema } from "./recipe";

export const truthUnits = [
  "g",
  "ml",
  "tsp",
  "tbsp",
  "cup",
  "piece",
  "pinch",
] as const;

export const TruthSchema = z.object({
  recipe: z.string().trim().min(1),
  recordedOn: z.string().optional(),
  servings: z.number().positive().optional(),
  ingredients: z
    .array(
      z.object({
        name: z.string().trim().min(1),
        aliases: z.array(z.string().trim().min(1)).optional(),
        value: z.number().positive(),
        unit: z.enum(truthUnits),
        spoken: z.string().optional(),
      }),
    )
    .min(1),
  notes: z.string().optional(),
});
export type Truth = z.infer<typeof TruthSchema>;
export type TruthIngredient = Truth["ingredients"][number];

// Deliberately looser than RecipeDocSchema: new estimate methods and units
// must still be scored rather than rejected.
const EvalIngredientSchema = z.looseObject({
  id: z.string(),
  name: z.string(),
  nameHi: z.string().optional(),
  said: z
    .looseObject({
      text: z.string().optional(),
      textRoman: z.string().optional(),
    })
    .optional(),
  estimate: z.looseObject({
    low: z.number(),
    high: z.number(),
    unit: z.string(),
    confidence: z.string().optional(),
    method: z.string(),
    evidenceFrameKey: z.string().optional(),
    reasoning: z.string().optional(),
  }),
  confirmed: z
    .looseObject({ value: z.number().positive(), unit: z.string() })
    .optional(),
  evidence: z.array(z.unknown()).optional(),
});
export const EvalDocSchema = z.looseObject({
  v: z.number(),
  title: z.string(),
  servings: z.number().optional(),
  ingredients: z.array(EvalIngredientSchema),
  steps: z.array(
    z.looseObject({
      cue: z.unknown().optional(),
      evidence: z.array(z.unknown()).optional(),
    }),
  ),
  puchoDadi: z
    .array(z.looseObject({ answer: z.string().optional() }))
    .optional(),
  provenance: z
    .looseObject({
      cost: z
        .looseObject({
          usd: z.number().optional(),
          inr: z.number().optional(),
        })
        .optional(),
    })
    .optional(),
});
export type EvalDoc = z.infer<typeof EvalDocSchema>;
export type EvalIngredient = EvalDoc["ingredients"][number];

const synonymGroups = [
  "carrot carrots gajar gaajar गाजर",
  "milk doodh dudh दूध",
  "ghee ghi clarified butter घी",
  "sugar chini cheeni shakkar चीनी शक्कर",
  "cardamom elaichi elaichee ilaichi इलायची",
  "water pani paani पानी",
  "almond almonds badam baadam बादाम",
  "cashew cashews kaju काजू",
  "salt namak नमक",
  "flour atta aata आटा",
  "butter makkhan मक्खन",
  "rice chawal chaawal चावल",
  "oil tel तेल",
  "khoya khova mawa maawa खोया मावा",
  "raisin raisins kishmish किशमिश",
  "saffron kesar केसर",
  "jaggery gur गुड़",
  "pistachio pistachios pista पिस्ता",
  "ginger adrak अदरक",
  "lemon lime nimbu neembu नींबू",
  "beet beetroot chukandar चुकंदर",
  "apple seb सेब",
  "onion pyaz pyaaz प्याज",
  "tomato tamatar टमाटर",
  "turmeric haldi हल्दी",
  "chilli chili mirch मिर्च",
  "cumin jeera zeera जीरा",
  "coriander dhania dhaniya धनिया",
  "garlic lahsun lehsun लहसुन",
  "curd yogurt yoghurt dahi दही",
].map((g) => g.split(" "));

const stem = (token: string) =>
  /^[a-z]+$/.test(token) && token.length > 3
    ? token
        .replace(/ies$/, "y")
        .replace(/oes$/, "o")
        .replace(/([^s])s$/, "$1")
    : token;

export function normalizeName(name: string) {
  return name
    .normalize("NFD")
    .replace(/[̀-़ͯ]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, " ")
    .trim()
    .split(" ")
    .filter(Boolean)
    .map(stem)
    .join(" ");
}

const groupTerms = synonymGroups.map((g) => g.map(normalizeName));

export function conceptsOf(name: string) {
  const padded = " " + normalizeName(name) + " ";
  const found = new Set<string>();
  groupTerms.forEach((terms) => {
    if (terms.some((t) => padded.includes(" " + t + " "))) found.add(terms[0]);
  });
  return found;
}

/** 3 = same name, 2 = same ingredient via synonyms, 1 = one name's words sit inside the other's, 0 = no match. */
export function nameScore(a: string, b: string) {
  const x = normalizeName(a),
    y = normalizeName(b);
  if (!x || !y) return 0;
  if (x === y) return 3;
  const cx = conceptsOf(a),
    cy = conceptsOf(b);
  if ([...cx].some((c) => cy.has(c))) return 2;
  const tx = x.split(" "),
    ty = new Set(y.split(" "));
  const sx = new Set(tx);
  if (tx.every((t) => ty.has(t)) || [...ty].every((t) => sx.has(t))) return 1;
  return 0;
}

const truthNames = (t: TruthIngredient) => [t.name, ...(t.aliases ?? [])];
const predictedNames = (p: EvalIngredient) =>
  [p.name, p.nameHi].filter((n): n is string => !!n);

export function matchIngredients(
  truth: TruthIngredient[],
  predicted: EvalIngredient[],
) {
  const candidates: { t: number; p: number; score: number }[] = [];
  truth.forEach((ti, t) =>
    predicted.forEach((pi, p) => {
      const score = Math.max(
        ...truthNames(ti).flatMap((a) =>
          predictedNames(pi).map((b) => nameScore(a, b)),
        ),
      );
      if (score > 0) candidates.push({ t, p, score });
    }),
  );
  candidates.sort((a, b) => b.score - a.score || a.t - b.t || a.p - b.p);
  const byTruth = new Map<number, number>(),
    usedPredicted = new Set<number>();
  for (const c of candidates) {
    if (byTruth.has(c.t) || usedPredicted.has(c.p)) continue;
    byTruth.set(c.t, c.p);
    usedPredicted.add(c.p);
  }
  return truth.map((_, t) => byTruth.get(t));
}

const volumeUnits = new Set(["ml", "tsp", "tbsp", "cup"]);

/** Converts into the truth unit, or returns null when the units cannot be compared without a density or a per-piece weight. */
export function toTruthUnit(value: number, from: string, to: string) {
  if (from === to) return value;
  if (volumeUnits.has(from) && volumeUnits.has(to))
    return convertUnits(value, from, to);
  return null;
}

export type Row = {
  name: string;
  spoken?: string;
  truth?: { value: number; unit: string };
  predicted?: {
    id: string;
    name: string;
    low: number;
    high: number;
    unit: string;
    method: string;
    confidence?: string;
    confirmed?: { value: number; unit: string };
  };
  /** Bucket used in the method split: the estimate method, or "confirmed". */
  basis?: string;
  comparable: boolean;
  /** Range (or confirmed value) in the truth unit. */
  inTruthUnit?: { low: number; high: number };
  hit: boolean | null;
  relError: number | null;
  note: string;
};

export type MethodStats = {
  matched: number;
  comparable: number;
  hits: number;
  containment: number | null;
  meanRelError: number | null;
};

export type Metrics = {
  truthMeasured: boolean;
  docVersion: number;
  schemaValid: boolean;
  ingredients: { predicted: number; truth: number | null };
  matchedTruth: number | null;
  matchedPredicted: number | null;
  recall: number | null;
  precision: number | null;
  comparable: number | null;
  hits: number | null;
  containment: number | null;
  meanRelError: number | null;
  byMethod: Record<string, MethodStats>;
  methodCounts: Record<string, number>;
  confirmedCount: number;
  steps: number;
  cueCount: number;
  evidenceCoverage: { covered: number; lines: number; ratio: number };
  questions: { total: number; answered: number };
  latencySec: number | null;
  cost: { usd?: number; inr?: number } | null;
};

export type EvalResult = {
  title: string;
  truthRecipe?: string;
  rows: Row[];
  metrics: Metrics;
  notes: string[];
};

export type EvalExtras = {
  latencySec?: number;
  cost?: { usd?: number; inr?: number };
};

const CONFIRMED_TOLERANCE = 0.1;
const mean = (xs: number[]) =>
  xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;
const ratio = (a: number, b: number) => (b ? a / b : null);

export function fmt(n: number) {
  return String(Math.round(n * 100) / 100);
}
export function fmtRange(low: number, high: number) {
  return fmt(low) === fmt(high) ? fmt(low) : fmt(low) + "–" + fmt(high);
}

const predictedOf = (p: EvalIngredient): NonNullable<Row["predicted"]> => ({
  id: p.id,
  name: p.name,
  low: Math.min(p.estimate.low, p.estimate.high),
  high: Math.max(p.estimate.low, p.estimate.high),
  unit: p.estimate.unit,
  method: p.estimate.method,
  confidence: p.estimate.confidence,
  confirmed: p.confirmed
    ? { value: p.confirmed.value, unit: p.confirmed.unit }
    : undefined,
});
const basisOf = (p: EvalIngredient) =>
  p.confirmed ? "confirmed" : p.estimate.method;

function unmatchedRow(p: EvalIngredient, note: string): Row {
  return {
    name: p.name,
    spoken: p.said?.textRoman ?? p.said?.text,
    predicted: predictedOf(p),
    basis: basisOf(p),
    comparable: false,
    hit: null,
    relError: null,
    note,
  };
}

function scoreRow(t: TruthIngredient, p: EvalIngredient | undefined): Row {
  const base = {
    name: t.name,
    spoken: t.spoken ?? p?.said?.textRoman ?? p?.said?.text,
    truth: { value: t.value, unit: t.unit },
  };
  if (!p)
    return {
      ...base,
      comparable: false,
      hit: null,
      relError: null,
      note: "Not found in the document",
    };
  const predicted = predictedOf(p);
  const basis = basisOf(p);
  const fromUnit = p.confirmed ? p.confirmed.unit : predicted.unit;
  const low = toTruthUnit(
    p.confirmed ? p.confirmed.value : predicted.low,
    fromUnit,
    t.unit,
  );
  const high = toTruthUnit(
    p.confirmed ? p.confirmed.value : predicted.high,
    fromUnit,
    t.unit,
  );
  if (low === null || high === null)
    return {
      ...base,
      predicted,
      basis,
      comparable: false,
      hit: null,
      relError: null,
      note:
        "Not comparable: " +
        fromUnit +
        " vs " +
        t.unit +
        (t.unit === "g" || fromUnit === "g"
          ? " needs a density or per-piece weight"
          : " are different kinds of measure"),
    };
  const mid = (low + high) / 2;
  const relError = Math.abs(mid - t.value) / t.value;
  const eps = 1e-9 * Math.max(1, t.value);
  const hit = p.confirmed
    ? relError <= CONFIRMED_TOLERANCE + eps
    : low - eps <= t.value && t.value <= high + eps;
  const converted =
    fromUnit !== t.unit ? " (converted from " + fromUnit + ")" : "";
  const note = p.confirmed
    ? (hit
        ? "Confirmed value within 10%"
        : "Confirmed value off by " + Math.round(relError * 100) + "%") +
      converted
    : (hit
        ? "Inside range"
        : high < t.value
          ? "Range too low"
          : "Range too high") + converted;
  return {
    ...base,
    predicted,
    basis,
    comparable: true,
    inTruthUnit: { low, high },
    hit,
    relError,
    note,
  };
}

export function evaluate(
  input: unknown,
  truth?: Truth,
  extras: EvalExtras = {},
): EvalResult {
  const doc = EvalDocSchema.parse(input);
  const notes: string[] = [];
  const strict = RecipeDocSchema.safeParse(input);
  if (!strict.success)
    notes.push(
      "The document does not pass the current RecipeDocSchema (" +
        (strict.error.issues[0]?.message ?? "unknown issue") +
        "); it was scored with a looser reader.",
    );

  const methodCounts: Record<string, number> = {};
  for (const i of doc.ingredients)
    methodCounts[i.estimate.method] =
      (methodCounts[i.estimate.method] ?? 0) + 1;

  const lines = [...doc.ingredients, ...doc.steps];
  const covered = lines.filter((l) => (l.evidence?.length ?? 0) > 0).length;
  if (doc.v < 2)
    notes.push(
      "Version " +
        doc.v +
        " documents carry no per-line evidence, so evidence coverage is 0 by definition.",
    );
  const evidenceCoverage =
    doc.v < 2
      ? { covered: 0, lines: lines.length, ratio: 0 }
      : {
          covered,
          lines: lines.length,
          ratio: ratio(covered, lines.length) ?? 0,
        };

  const questions = {
    total: doc.puchoDadi?.length ?? 0,
    answered: doc.puchoDadi?.filter((q) => !!q.answer).length ?? 0,
  };
  const structural = {
    docVersion: doc.v,
    schemaValid: strict.success,
    methodCounts,
    confirmedCount: doc.ingredients.filter((i) => i.confirmed).length,
    steps: doc.steps.length,
    cueCount: doc.steps.filter((s) => s.cue).length,
    evidenceCoverage,
    questions,
    latencySec: extras.latencySec ?? null,
    cost: extras.cost ?? null,
  };

  if (!truth) {
    notes.push(
      "No ground truth was supplied: accuracy was not measured. Only structural metrics are reported.",
    );
    return {
      title: doc.title,
      rows: doc.ingredients.map((p) => unmatchedRow(p, "No truth recorded")),
      metrics: {
        ...structural,
        truthMeasured: false,
        ingredients: { predicted: doc.ingredients.length, truth: null },
        matchedTruth: null,
        matchedPredicted: null,
        recall: null,
        precision: null,
        comparable: null,
        hits: null,
        containment: null,
        meanRelError: null,
        byMethod: {},
      },
      notes,
    };
  }

  const matches = matchIngredients(truth.ingredients, doc.ingredients);
  const rows = truth.ingredients.map((t, i) =>
    scoreRow(
      t,
      matches[i] === undefined ? undefined : doc.ingredients[matches[i]],
    ),
  );
  const matchedSet = new Set(matches.filter((m) => m !== undefined));
  doc.ingredients.forEach((p, i) => {
    if (!matchedSet.has(i)) rows.push(unmatchedRow(p, "Not on the truth list"));
  });

  const comparable = rows.filter((r) => r.comparable);
  const hits = comparable.filter((r) => r.hit).length;
  const byMethod: Record<string, MethodStats> = {};
  for (const r of rows) {
    if (!r.truth || !r.predicted || !r.basis) continue;
    const s = (byMethod[r.basis] ??= {
      matched: 0,
      comparable: 0,
      hits: 0,
      containment: null,
      meanRelError: null,
    });
    s.matched++;
    if (r.comparable) s.comparable++;
    if (r.hit) s.hits++;
  }
  for (const [basis, s] of Object.entries(byMethod)) {
    s.containment = ratio(s.hits, s.comparable);
    s.meanRelError = mean(
      comparable
        .filter((r) => r.basis === basis)
        .map((r) => r.relError as number),
    );
  }

  return {
    title: doc.title,
    truthRecipe: truth.recipe,
    rows,
    metrics: {
      ...structural,
      truthMeasured: true,
      ingredients: {
        predicted: doc.ingredients.length,
        truth: truth.ingredients.length,
      },
      matchedTruth: matchedSet.size,
      matchedPredicted: matchedSet.size,
      recall: ratio(matchedSet.size, truth.ingredients.length),
      precision: ratio(matchedSet.size, doc.ingredients.length),
      comparable: comparable.length,
      hits,
      containment: ratio(hits, comparable.length),
      meanRelError: mean(comparable.map((r) => r.relError as number)),
      byMethod,
    },
    notes,
  };
}

const pct = (x: number | null) =>
  x === null ? "n/a" : Math.round(x * 100) + "%";
const list = (xs: string[]) =>
  xs.length <= 1
    ? xs.join("")
    : xs.slice(0, -1).join(", ") + " and " + xs[xs.length - 1];
const count = (n: number, one: string, many = one + "s") =>
  n + " " + (n === 1 ? one : many);

function describeMiss(r: Row) {
  const unit = r.truth!.unit;
  const range = r.inTruthUnit!;
  const said =
    r.basis === "confirmed"
      ? "confirmed " + fmt(range.low) + " " + unit
      : "estimated " + fmtRange(range.low, range.high) + " " + unit;
  const direction = range.high < r.truth!.value ? "too low" : "too high";
  return (
    r.name +
    " (" +
    said +
    ", true " +
    fmt(r.truth!.value) +
    " " +
    unit +
    ", " +
    direction +
    ")"
  );
}

/** A plain-language paragraph derived only from the computed numbers. */
export function honestReading(result: EvalResult) {
  const m = result.metrics;
  const out: string[] = [];
  if (!m.truthMeasured) {
    out.push(
      "Accuracy was not measured: no ground-truth quantities were supplied, so nothing here says whether the estimated amounts are right.",
    );
    const methods = Object.entries(m.methodCounts)
      .map(([k, v]) => v + " " + k)
      .join(", ");
    out.push(
      "The document lists " +
        count(m.ingredients.predicted, "ingredient") +
        (methods ? " (" + methods + ")" : "") +
        ", " +
        count(m.steps, "step") +
        " of which " +
        m.cueCount +
        " carry a cue frame, and " +
        count(m.questions.total, "open question") +
        " for the cook.",
    );
  } else {
    const truthTotal = m.ingredients.truth ?? 0;
    out.push(
      "The document found " +
        m.matchedTruth +
        " of " +
        count(truthTotal, "true ingredient") +
        " (recall " +
        pct(m.recall) +
        "), and " +
        m.matchedPredicted +
        " of its " +
        count(m.ingredients.predicted, "ingredient line") +
        " matched the truth list (precision " +
        pct(m.precision) +
        ").",
    );
    const missing = result.rows.filter((r) => r.truth && !r.predicted);
    if (missing.length)
      out.push(
        "Missing from the document: " + list(missing.map((r) => r.name)) + ".",
      );
    const extra = result.rows.filter((r) => !r.truth);
    if (extra.length)
      out.push(
        "Listed but not on the truth list: " +
          list(extra.map((r) => r.name)) +
          ".",
      );
    const comparable = result.rows.filter((r) => r.comparable);
    if (!comparable.length)
      out.push(
        "None of the matched estimates could be compared with the true amount, so range accuracy was not measured.",
      );
    else {
      const misses = comparable.filter((r) => !r.hit);
      out.push(
        m.hits +
          " of " +
          count(comparable.length, "comparable estimate") +
          " contained the true amount" +
          (misses.length
            ? "; the " +
              (misses.length === 1
                ? "miss was "
                : misses.length + " misses were ") +
              list(misses.map(describeMiss)) +
              "."
            : "."),
      );
      out.push(
        "Range midpoints were off by " +
          pct(m.meanRelError) +
          " of the true amount on average.",
      );
    }
    const blocked = result.rows.filter(
      (r) => r.truth && r.predicted && !r.comparable,
    );
    if (blocked.length)
      out.push(
        count(blocked.length, "matched ingredient") +
          " could not be compared because the units differ without a density or per-piece weight: " +
          list(
            blocked.map(
              (r) =>
                r.name +
                " (" +
                (r.predicted!.confirmed?.unit ?? r.predicted!.unit) +
                " vs " +
                r.truth!.unit +
                ")",
            ),
          ) +
          ".",
      );
    const methods = Object.entries(m.byMethod).filter(
      ([, s]) => s.comparable > 0,
    );
    if (methods.length > 1)
      out.push(
        "By method: " +
          methods
            .map(
              ([k, s]) =>
                k +
                " " +
                s.hits +
                "/" +
                s.comparable +
                " (" +
                pct(s.containment) +
                ")",
            )
            .join(", ") +
          ".",
      );
    if (comparable.length && comparable.length < 10)
      out.push(
        "With only " +
          count(comparable.length, "comparable estimate") +
          " from one recording, treat these numbers as an anecdote, not a benchmark.",
      );
  }
  if (m.docVersion < 2)
    out.push(
      "This is a version " +
        m.docVersion +
        " document, which has no per-line evidence, so evidence coverage is 0 by definition.",
    );
  else
    out.push(
      m.evidenceCoverage.covered +
        " of " +
        m.evidenceCoverage.lines +
        " lines cite evidence (" +
        pct(m.evidenceCoverage.ratio) +
        ").",
    );
  return out.join(" ");
}
