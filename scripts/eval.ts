import { parseArgs } from "node:util";
import { readFile, writeFile, appendFile, mkdir } from "node:fs/promises";
import { basename, dirname } from "node:path";
import { DynamoDBClient, ListTablesCommand } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, GetCommand } from "@aws-sdk/lib-dynamodb";
import { SFNClient, DescribeExecutionCommand } from "@aws-sdk/client-sfn";
import { ZodError } from "zod";
import {
  evaluate,
  fmt,
  fmtRange,
  honestReading,
  normalizeName,
  TruthSchema,
  type EvalExtras,
  type EvalResult,
  type Row,
  type Truth,
} from "../src/lib/evaluate";

const region = "us-east-1";
const usage =
  "Usage: npm run eval -- (--recipe <id> | --doc <file>) (--truth <file> | --no-truth) [--out eval/REPORT.md]";

type Loaded = {
  doc: unknown;
  recipeId: string;
  source: string;
  extras: EvalExtras;
  notes: string[];
};

class UsageError extends Error {}

async function findTable(dynamo: DynamoDBClient) {
  if (process.env.RECIPE_TABLE) return process.env.RECIPE_TABLE;
  const names: string[] = [];
  let start: string | undefined;
  do {
    const page = await dynamo.send(
      new ListTablesCommand({ ExclusiveStartTableName: start }),
    );
    names.push(...(page.TableNames ?? []));
    start = page.LastEvaluatedTableName;
  } while (start);
  const recipes = names.filter((n) => n.startsWith("Recipe-"));
  if (recipes.length === 1) return recipes[0];
  if (!recipes.length)
    throw new UsageError(
      "No DynamoDB table starting with Recipe- was found in " + region + ".",
    );
  throw new UsageError(
    "Found " +
      recipes.length +
      " Recipe tables (" +
      recipes.join(", ") +
      "). Set RECIPE_TABLE to the one to read.",
  );
}

async function latencyOf(executionArn: string, notes: string[]) {
  try {
    const run = await new SFNClient({ region }).send(
      new DescribeExecutionCommand({ executionArn }),
    );
    if (!run.startDate) return undefined;
    if (!run.stopDate) {
      notes.push("The pipeline execution has not stopped; latency omitted.");
      return undefined;
    }
    notes.push(
      "Latency is the most recent pipeline execution (status " +
        run.status +
        "), from start to stop.",
    );
    return (run.stopDate.getTime() - run.startDate.getTime()) / 1000;
  } catch (e) {
    notes.push(
      "Latency unavailable: DescribeExecution failed (" +
        (e as Error).name +
        ").",
    );
    return undefined;
  }
}

function costOf(doc: unknown): EvalExtras["cost"] {
  const cost = (doc as { provenance?: { cost?: Record<string, unknown> } })
    ?.provenance?.cost;
  if (!cost || typeof cost !== "object") return undefined;
  const pick = (v: unknown) => (typeof v === "number" ? v : undefined);
  const out = { usd: pick(cost.usd), inr: pick(cost.inr) };
  return out.usd === undefined && out.inr === undefined ? undefined : out;
}

async function loadRecipe(id: string): Promise<Loaded> {
  const dynamo = new DynamoDBClient({ region });
  const table = await findTable(dynamo);
  const { Item } = await DynamoDBDocumentClient.from(dynamo).send(
    new GetCommand({
      TableName: table,
      Key: { id },
      // Only the fields the evaluation needs; owner and media keys stay unread.
      ProjectionExpression: "#d, #e, #s",
      ExpressionAttributeNames: {
        "#d": "doc",
        "#e": "executionArn",
        "#s": "status",
      },
    }),
  );
  if (!Item) throw new UsageError("No recipe with that id in " + table + ".");
  if (Item.doc === undefined || Item.doc === null)
    throw new UsageError(
      "That recipe has no document yet (status " + Item.status + ").",
    );
  const doc = typeof Item.doc === "string" ? JSON.parse(Item.doc) : Item.doc;
  const notes: string[] = [];
  const latencySec =
    typeof Item.executionArn === "string"
      ? await latencyOf(Item.executionArn, notes)
      : undefined;
  if (typeof Item.executionArn !== "string")
    notes.push("The recipe row has no pipeline execution; latency omitted.");
  return {
    doc,
    recipeId: id,
    source: "DynamoDB recipe " + id,
    extras: { latencySec, cost: costOf(doc) },
    notes,
  };
}

async function loadFile(path: string): Promise<Loaded> {
  const raw = JSON.parse(await readFile(path, "utf8"));
  // Accept either a bare RecipeDoc or an exported recipe that wraps one.
  const wrapped =
    raw &&
    typeof raw === "object" &&
    raw.doc &&
    !Array.isArray(raw.ingredients);
  const doc = wrapped ? raw.doc : raw;
  return {
    doc,
    recipeId:
      wrapped && typeof raw.id === "string" ? raw.id : "file:" + basename(path),
    source: "file " + basename(path),
    extras: { cost: costOf(doc) },
    notes: [],
  };
}

const cell = (s: string | undefined) =>
  s ? s.replace(/\|/g, "\\|").replace(/\s+/g, " ").trim() : "—";
const pct = (x: number | null) =>
  x === null ? "n/a" : Math.round(x * 100) + "%";

function rangeText(r: Row) {
  const p = r.predicted;
  if (!p) return "—";
  const est = fmtRange(p.low, p.high) + " " + p.unit;
  if (p.confirmed)
    return (
      "confirmed " +
      fmt(p.confirmed.value) +
      " " +
      p.confirmed.unit +
      " (estimate " +
      est +
      ")"
    );
  if (r.inTruthUnit && r.truth && r.truth.unit !== p.unit)
    return (
      est +
      " (= " +
      fmtRange(r.inTruthUnit.low, r.inTruthUnit.high) +
      " " +
      r.truth.unit +
      ")"
    );
  return est;
}

function rowCells(r: Row) {
  const name =
    r.truth &&
    r.predicted &&
    normalizeName(r.predicted.name) !== normalizeName(r.name)
      ? r.name + " (doc: " + r.predicted.name + ")"
      : r.name;
  return [
    name,
    r.spoken,
    rangeText(r),
    r.predicted?.method,
    r.truth ? fmt(r.truth.value) + " " + r.truth.unit : undefined,
    r.hit === null ? "n/a" : r.hit ? "yes" : "no",
    r.note,
  ];
}

const headers = [
  "Ingredient",
  "Spoken words",
  "Estimate range",
  "Method",
  "True value",
  "Inside range?",
  "Note",
];

function markdownTable(head: string[], rows: (string | undefined)[][]) {
  return [
    "| " + head.join(" | ") + " |",
    "| " + head.map(() => "---").join(" | ") + " |",
    ...rows.map((r) => "| " + r.map(cell).join(" | ") + " |"),
  ].join("\n");
}

function summaryRows(result: EvalResult) {
  const m = result.metrics;
  const rows: [string, string][] = [];
  if (m.truthMeasured) {
    rows.push(
      [
        "Ingredient recall",
        pct(m.recall) + " (" + m.matchedTruth + "/" + m.ingredients.truth + ")",
      ],
      [
        "Ingredient precision",
        pct(m.precision) +
          " (" +
          m.matchedPredicted +
          "/" +
          m.ingredients.predicted +
          ")",
      ],
      [
        "True amount inside range",
        pct(m.containment) +
          " (" +
          m.hits +
          "/" +
          m.comparable +
          " comparable)",
      ],
      ["Mean relative error of range midpoint", pct(m.meanRelError)],
    );
  } else rows.push(["Accuracy", "not measured (no ground truth)"]);
  rows.push(
    ["Ingredients in document", String(m.ingredients.predicted)],
    [
      "Estimates by method",
      Object.entries(m.methodCounts)
        .map(([k, v]) => k + " " + v)
        .join(", ") || "none",
    ],
    ["Family-confirmed amounts", String(m.confirmedCount)],
    ["Steps / with cue frame", m.steps + " / " + m.cueCount],
    [
      "Evidence coverage",
      pct(m.evidenceCoverage.ratio) +
        " (" +
        m.evidenceCoverage.covered +
        "/" +
        m.evidenceCoverage.lines +
        " lines, document v" +
        m.docVersion +
        ")",
    ],
    [
      "Questions for the cook",
      m.questions.total + " (" + m.questions.answered + " answered)",
    ],
    [
      "Pipeline latency",
      m.latencySec === null ? "not recorded" : fmt(m.latencySec) + " s",
    ],
    [
      "Cost",
      m.cost
        ? [
            m.cost.usd === undefined ? "" : "$" + m.cost.usd.toFixed(4),
            m.cost.inr === undefined ? "" : "₹" + m.cost.inr.toFixed(2),
          ]
            .filter(Boolean)
            .join(" / ")
        : "not recorded",
    ],
    ["Matches current schema", m.schemaValid ? "yes" : "no"],
  );
  return rows;
}

function renderReport(
  result: EvalResult,
  loaded: Loaded,
  truth: Truth | undefined,
  truthPath: string | undefined,
  date: string,
) {
  const m = result.metrics;
  const parts = [
    "# Nuskha evaluation: " + result.title,
    "",
    "- Date: " + date,
    "- Recipe: " + result.title + " (" + loaded.source + ")",
    "- Ground truth: " +
      (truth && truthPath
        ? basename(truthPath) +
          " (" +
          truth.recipe +
          (truth.recordedOn ? ", recorded " + truth.recordedOn : "") +
          ")"
        : "none. Accuracy was not measured."),
    "",
    "## Ingredients",
    "",
    markdownTable(headers, result.rows.map(rowCells)),
    "",
    "## Summary",
    "",
    markdownTable(["Metric", "Value"], summaryRows(result)),
  ];
  const methods = Object.entries(m.byMethod);
  if (methods.length)
    parts.push(
      "",
      "### By method",
      "",
      "Confirmed family amounts are grouped as `confirmed` and count as inside when within 10% of the true value.",
      "",
      markdownTable(
        [
          "Method",
          "Matched",
          "Comparable",
          "Inside range",
          "Rate",
          "Mean midpoint error",
        ],
        methods.map(([k, s]) => [
          k,
          String(s.matched),
          String(s.comparable),
          String(s.hits),
          pct(s.containment),
          pct(s.meanRelError),
        ]),
      ),
    );
  parts.push("", "## Honest reading", "", honestReading(result));
  const notes = [...result.notes, ...loaded.notes];
  if (truth?.notes) notes.push("Truth file notes: " + truth.notes);
  if (notes.length)
    parts.push("", "## Notes", "", ...notes.map((n) => "- " + n));
  return parts.join("\n") + "\n";
}

function printTable(rows: (string | undefined)[][]) {
  const text = [headers, ...rows].map((r) => r.map((c) => c ?? "—"));
  const widths = headers.map((_, i) =>
    Math.min(36, Math.max(...text.map((r) => r[i].length))),
  );
  const line = (r: string[]) =>
    r
      .map((c, i) =>
        (c.length > widths[i] ? c.slice(0, widths[i] - 1) + "…" : c).padEnd(
          widths[i],
        ),
      )
      .join("  ")
      .trimEnd();
  console.info(line(text[0]));
  console.info(widths.map((w) => "-".repeat(w)).join("  "));
  text.slice(1).forEach((r) => console.info(line(r)));
}

async function main() {
  const { values } = parseArgs({
    options: {
      recipe: { type: "string" },
      doc: { type: "string" },
      truth: { type: "string" },
      "no-truth": { type: "boolean", default: false },
      out: { type: "string", default: "eval/REPORT.md" },
    },
  });
  if (!!values.recipe === !!values.doc)
    throw new UsageError("Give exactly one of --recipe or --doc.\n" + usage);
  if (!values.truth && !values["no-truth"])
    throw new UsageError(
      "Give --truth <file>, or --no-truth for structural metrics only.\n" +
        usage,
    );
  if (values.truth && values["no-truth"])
    throw new UsageError("Use either --truth or --no-truth, not both.");

  const truth = values.truth
    ? TruthSchema.parse(JSON.parse(await readFile(values.truth, "utf8")))
    : undefined;
  const loaded = values.recipe
    ? await loadRecipe(values.recipe)
    : await loadFile(values.doc!);
  const result = evaluate(loaded.doc, truth, loaded.extras);
  if (truth) {
    const a = new Set(normalizeName(truth.recipe).split(" "));
    if (
      !normalizeName(result.title)
        .split(" ")
        .some((w) => a.has(w))
    )
      loaded.notes.push(
        'The truth file describes "' +
          truth.recipe +
          '" but the document is titled "' +
          result.title +
          '". Check that they belong together.',
      );
  }

  const date = new Date().toISOString();
  const report = renderReport(
    result,
    loaded,
    truth,
    values.truth,
    date.slice(0, 10),
  );
  await mkdir(dirname(values.out), { recursive: true });
  await writeFile(values.out, report);
  await mkdir("eval", { recursive: true });
  await appendFile(
    "eval/runs.jsonl",
    JSON.stringify({
      recipe: loaded.recipeId,
      date,
      metrics: result.metrics,
    }) + "\n",
  );

  console.info(result.title + " (" + loaded.source + ")\n");
  printTable(result.rows.map(rowCells));
  console.info("");
  for (const [k, v] of summaryRows(result)) console.info(k + ": " + v);
  console.info("\n" + honestReading(result));
  console.info("\nReport written to " + values.out);
}

main().catch((e: unknown) => {
  if (e instanceof UsageError) console.error(e.message);
  else if (e instanceof ZodError)
    console.error(
      "Input did not match the expected shape: " +
        e.issues
          .slice(0, 5)
          .map((i) => (i.path.join(".") || "(root)") + ": " + i.message)
          .join("; "),
    );
  else if (e instanceof Error && "$metadata" in e)
    console.error(
      "AWS request failed (" +
        e.name +
        "). Check that read-only credentials for " +
        region +
        " are available.",
    );
  else console.error((e as Error)?.message ?? String(e));
  process.exitCode = 1;
});
