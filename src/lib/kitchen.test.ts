import { describe, it, expect } from "vitest";
import {
  align,
  findVagueQuantities,
  convertUnits,
  normalizeTranscript,
  captions,
} from "./kitchen";
const seg = (text: string, t: number) => ({
  text,
  t,
  end: t + 1,
  language: "hi-IN",
});
describe("kitchen evidence", () => {
  it("recognizes both scripts and keeps the longest household phrase", () => {
    const hits = findVagueQuantities([
      seg("थोड़ा सा घी, फिर ek mutthi chini", 3),
    ]);
    expect(hits.map((h) => h.text)).toEqual(["थोड़ा सा", "ek mutthi"]);
    expect(hits[0].t).toBe(3);
  });
  it("keeps unrelated words out", () =>
    expect(findVagueQuantities([seg("cupboard", 1)])).toEqual([]));
  it("pairs a later pour with the right ingredient", () => {
    const a = align(
      [seg("अब दूध डालेंगे", 12), seg("ghee daalo", 15), seg("elaichi", 40)],
      [
        { t: 16, action: "pour milk", ingredients: ["milk"] },
        { t: 60, action: "add sugar", ingredients: ["sugar"] },
      ],
    );
    expect(a.pairs[0].speech?.t).toBe(12);
    expect(a.saidNotSeen).toHaveLength(2);
    expect(a.seenNotSaid).toHaveLength(1);
  });
  it("converts volumes but refuses unknown density", () => {
    expect(convertUnits(2, "tbsp", "ml")).toBe(30);
    expect(() => convertUnits(1, "g", "ml")).toThrow();
  });
  it("keeps punctuation and real word times in captions", () => {
    const segments = normalizeTranscript({
      results: {
        items: [
          {
            type: "pronunciation",
            start_time: "3.2",
            end_time: "4.1",
            alternatives: [{ content: "दूध" }],
          },
          { type: "punctuation", alternatives: [{ content: "।" }] },
        ],
      },
    });
    expect(segments[0].text).toBe("दूध।");
    expect(captions(segments)).toContain("00:00:03.200 --> 00:00:04.100");
  });
});
