import { decode, encode } from "jpeg-js";

/** A face box as Rekognition reports it: ratios of the image size. */
export type FaceBox = {
  left: number;
  top: number;
  width: number;
  height: number;
};

const clamp = (v: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, v));

/**
 * Pixelate each face (plus a margin) with blocks a fifth of the face wide, so
 * features cannot be recovered. Returns the input untouched when there are no
 * faces, so images without people are not re-encoded.
 */
export function pixelateFaces(
  jpeg: Uint8Array,
  faces: FaceBox[],
  quality = 85,
) {
  if (!faces.length) return jpeg;
  const image = decode(jpeg, {
    useTArray: true,
    formatAsRGBA: true,
    maxResolutionInMP: 40,
    maxMemoryUsageInMB: 512,
  });
  const { width: w, height: h, data } = image;
  for (const f of faces) {
    const margin = 0.25;
    const x0 = clamp(Math.floor((f.left - f.width * margin) * w), 0, w);
    const y0 = clamp(Math.floor((f.top - f.height * margin) * h), 0, h);
    const x1 = clamp(Math.ceil((f.left + f.width * (1 + margin)) * w), 0, w);
    const y1 = clamp(Math.ceil((f.top + f.height * (1 + margin)) * h), 0, h);
    const block = Math.max(8, Math.ceil((x1 - x0) / 5));
    for (let by = y0; by < y1; by += block)
      for (let bx = x0; bx < x1; bx += block) {
        const ex = Math.min(bx + block, x1),
          ey = Math.min(by + block, y1);
        const sum = [0, 0, 0];
        for (let y = by; y < ey; y++)
          for (let x = bx; x < ex; x++) {
            const i = (y * w + x) * 4;
            sum[0] += data[i];
            sum[1] += data[i + 1];
            sum[2] += data[i + 2];
          }
        const n = (ex - bx) * (ey - by) || 1;
        for (let y = by; y < ey; y++)
          for (let x = bx; x < ex; x++) {
            const i = (y * w + x) * 4;
            data[i] = sum[0] / n;
            data[i + 1] = sum[1] / n;
            data[i + 2] = sum[2] / n;
          }
      }
  }
  return new Uint8Array(encode({ width: w, height: h, data }, quality).data);
}
