import { z } from "zod";
import { estimate } from "./recipe";

export const basisSchema = z.enum([
  "count",
  "scale",
  "graduation",
  "speech",
  "unknown",
]);
export function supportsQuantity(
  basis: z.infer<typeof basisSchema>,
  measure: z.infer<typeof estimate>,
  quote: string,
  speech: string[],
) {
  if (basis === "unknown" || measure.method === "household-default")
    return false;
  if (
    /\b(typical(?:ly)?|standard serving|average (?:glass|cup|handful)|usual(?:ly)?)\b/i.test(
      measure.reasoning,
    )
  )
    return false;
  if (basis === "speech")
    return (
      measure.method === "spoken" &&
      quote.trim().length > 0 &&
      speech.some((line) => line.includes(quote.trim()))
    );
  if (measure.method !== "visual") return false;
  if (basis === "count")
    return (
      measure.unit === "piece" &&
      Number.isInteger(measure.low) &&
      Number.isInteger(measure.high)
    );
  return (
    (basis === "scale" && measure.unit === "g") ||
    (basis === "graduation" &&
      ["ml", "cup", "tbsp", "tsp"].includes(measure.unit))
  );
}
