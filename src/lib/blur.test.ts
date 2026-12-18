import { describe, it, expect } from "vitest";
import { decode, encode } from "jpeg-js";
import { pixelateFaces } from "./blur";

const W = 160,
  H = 120;
function noisy() {
  const data = new Uint8Array(W * H * 4);
  let seed = 7;
  for (let i = 0; i < data.length; i += 4) {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    data[i] = seed % 256;
    data[i + 1] = (seed >> 8) % 256;
    data[i + 2] = (seed >> 16) % 256;
    data[i + 3] = 255;
  }
  return new Uint8Array(encode({ width: W, height: H, data }, 95).data);
}
const spread = (
  img: { data: Uint8Array },
  x0: number,
  y0: number,
  size: number,
) => {
  const values: number[] = [];
  for (let y = y0; y < y0 + size; y++)
    for (let x = x0; x < x0 + size; x++) values.push(img.data[(y * W + x) * 4]);
  return Math.max(...values) - Math.min(...values);
};

describe("pixelateFaces", () => {
  it("leaves an image without faces byte for byte", () => {
    const jpeg = noisy();
    expect(pixelateFaces(jpeg, [])).toBe(jpeg);
  });
  it("flattens the face into blocks and keeps the rest of the frame", () => {
    const jpeg = noisy();
    const out = decode(
      pixelateFaces(jpeg, [{ left: 0.4, top: 0.4, width: 0.2, height: 0.2 }]),
      { useTArray: true },
    );
    expect(out.width).toBe(W);
    // Inside one mosaic block the detail is gone (JPEG adds a little noise).
    expect(spread(out, 80, 60, 4)).toBeLessThan(40);
    // Away from the face the original noise survives.
    expect(spread(out, 4, 4, 8)).toBeGreaterThan(120);
  });
});
