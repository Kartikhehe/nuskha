import { z } from "zod";
import { prices, usdToInr, type Price } from "../config/pricing";

const amount = z.number().nonnegative();

export const runUsageSchema = z.strictObject({
  inputTokens: amount,
  outputTokens: amount,
  transcribeSeconds: amount,
  mediaConvertMinutes: amount,
  pollyCharacters: amount,
  guardrailTextUnits: amount,
  stateTransitions: amount,
});

export type RunUsage = z.infer<typeof runUsageSchema>;
export type CostLine = { label: string; usd: number };
export type RunCost = { usd: number; inr: number; lines: CostLine[] };

const round = (value: number, places: number) => {
  const factor = 10 ** places;
  return Math.round(value * factor) / factor;
};
export const roundUsd = (value: number) => round(value, 6);
export const roundInr = (value: number) => round(value, 2);

const charge = (quantity: number, price: Price) =>
  (quantity / price.unit) * price.usd;

export function estimateRunCost(usage: RunUsage): RunCost {
  const run = runUsageSchema.parse(usage);
  const raw: CostLine[] = [
    {
      label: "Nova 2 Lite input",
      usd: charge(run.inputTokens, prices.novaLiteInput),
    },
    {
      label: "Nova 2 Lite output",
      usd: charge(run.outputTokens, prices.novaLiteOutput),
    },
    {
      label: "Transcribe",
      usd: charge(run.transcribeSeconds, prices.transcribeBatch),
    },
    {
      label: "MediaConvert",
      usd: charge(run.mediaConvertMinutes, prices.mediaConvertSd),
    },
    {
      label: "Polly neural voice",
      usd: charge(run.pollyCharacters, prices.pollyNeural),
    },
    {
      label: "Bedrock Guardrails",
      usd: charge(run.guardrailTextUnits, prices.guardrailContentFilter),
    },
    {
      label: "Step Functions",
      usd: charge(run.stateTransitions, prices.stepFunctionsStandard),
    },
  ];
  const total = raw.reduce((sum, line) => sum + line.usd, 0);
  return {
    usd: roundUsd(total),
    inr: roundInr(total * usdToInr.rate),
    lines: raw.map((line) => ({ label: line.label, usd: roundUsd(line.usd) })),
  };
}

const runsSchema = z.array(z.object({ usd: amount }));

export function averageCost(runs: { usd: number }[]): number | null {
  const valid = runsSchema.parse(runs);
  if (valid.length === 0) return null;
  const total = valid.reduce((sum, run) => sum + run.usd, 0);
  return roundUsd(total / valid.length);
}
