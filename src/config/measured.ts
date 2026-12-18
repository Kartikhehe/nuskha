import { averageCost, roundInr } from "../lib/cost";
import { usdToInr } from "./pricing";

/**
 * Costs recorded in `provenance.cost` by live sandbox runs, copied here by
 * hand so static pages can quote them. Each was the 4 min 29 s licensed
 * sample clip processed end to end. Add a run only from a real result.
 */
export const measuredRuns = [
  { date: "2026-12-18", seconds: 269, usd: 0.1472 },
  { date: "2026-12-18", seconds: 269, usd: 0.1239 },
  { date: "2026-12-18", seconds: 269, usd: 0.1115 },
  { date: "2026-12-18", seconds: 269, usd: 0.1226 },
] as const;

export function measuredAverage() {
  const usd = averageCost([...measuredRuns]);
  return usd === null
    ? undefined
    : {
        usd,
        inr: roundInr(usd * usdToInr.rate),
        runs: measuredRuns.length,
        // Nearest half minute: 269 s reads as 4.5.
        minutes: Math.round(measuredRuns[0].seconds / 30) / 2,
      };
}
