import { expect, it } from "vitest";
import { supportsQuantity } from "./grounding";
const quantity = {
  low: 1,
  high: 2,
  unit: "piece",
  method: "visual",
  confidence: "low",
  reasoning: "Two apple chunks are visible.",
} as const;
it("requires direct support for a quantity", () => {
  expect(supportsQuantity("count", quantity, "", [])).toBe(true);
  expect(supportsQuantity("unknown", quantity, "", [])).toBe(false);
  expect(supportsQuantity("count", { ...quantity, unit: "g" }, "", [])).toBe(
    false,
  );
  expect(
    supportsQuantity(
      "graduation",
      { ...quantity, unit: "ml", reasoning: "A typical serving of juice." },
      "",
      [],
    ),
  ).toBe(false);
  expect(
    supportsQuantity("speech", { ...quantity, method: "spoken" }, "one cup", [
      "Add one cup of water.",
    ]),
  ).toBe(true);
  expect(
    supportsQuantity(
      "speech",
      { ...quantity, method: "spoken" },
      "one cup",
      [],
    ),
  ).toBe(false);
});
