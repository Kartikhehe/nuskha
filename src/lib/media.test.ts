import { expect, it } from "vitest";
import { matchesContainer } from "./media";
it("identifies allowed containers and rejects a mismatched or truncated upload", () => {
  const mp4 = new Uint8Array([
    0, 0, 0, 24, 102, 116, 121, 112, 105, 115, 111, 109,
  ]);
  expect(matchesContainer(mp4, "video/mp4")).toBe(true);
  expect(matchesContainer(mp4, "video/webm")).toBe(false);
  expect(matchesContainer(mp4.subarray(0, 7), "video/mp4")).toBe(false);
  expect(
    matchesContainer(new TextEncoder().encode("OggS...."), "audio/ogg"),
  ).toBe(true);
});
