import { GetObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import {
  RekognitionClient,
  DetectFacesCommand,
} from "@aws-sdk/client-rekognition";
import { createHash } from "node:crypto";
import { type Row, frameRoot, s3, bucket } from "./db";
import { mapEvidenceKeys } from "../../src/lib/timeline";
import { pixelateFaces, type FaceBox } from "../../src/lib/blur";

const faces = new RekognitionClient({});
const hashOf = (key: string) => createHash("sha256").update(key).digest("hex");

/** Where a share link's blurred copies live; removed with the recipe. */
export const shareRoot = (r: Row, digest: string) =>
  "frames/" + r.owner + "/" + r.id + "/public/" + digest + "/";

/** The public copy of a private frame for the recipe's current link. */
export function publicKey(r: Row, key: string) {
  return r.shareOptions
    ? shareRoot(r, r.shareDigest!) + hashOf(key) + ".jpg"
    : // Links made before face blurring used an expiring shared/ prefix.
      "shared/" + r.shareDigest + "/" + hashOf(key) + ".jpg";
}

/** Every frame the shared view can show. */
export function sharedFrames(r: Row) {
  const keys = new Set<string>();
  for (const i of r.doc?.ingredients ?? [])
    if (i.estimate.evidenceFrameKey) keys.add(i.estimate.evidenceFrameKey);
  for (const s of r.doc?.steps ?? [])
    if (s.cue) {
      keys.add(s.cue.readyFrameKey);
      if (s.cue.notYetFrameKey) keys.add(s.cue.notYetFrameKey);
    }
  if (r.doc)
    mapEvidenceKeys(structuredClone(r.doc), (k) => {
      keys.add(k);
      return k;
    });
  for (const key of keys)
    if (!key.startsWith(frameRoot(r)))
      throw Error("Invalid evidence reference");
  return [...keys];
}

/**
 * Write a face-blurred copy of every shared frame. Rekognition finds faces;
 * each is pixelated before the copy is stored, so the public link never
 * serves an unblurred face. Returns counts for the owner.
 */
export async function prepareShare(r: Row, digest: string) {
  const keys = sharedFrames(r);
  let found = 0;
  const work = async (key: string) => {
    const bytes = await (
      await s3.send(new GetObjectCommand({ Bucket: bucket, Key: key }))
    ).Body!.transformToByteArray();
    const detected = await faces.send(
      new DetectFacesCommand({ Image: { Bytes: bytes } }),
    );
    const boxes: FaceBox[] = (detected.FaceDetails ?? []).flatMap((f) =>
      f.BoundingBox &&
      f.BoundingBox.Width !== undefined &&
      f.BoundingBox.Height !== undefined
        ? [
            {
              left: f.BoundingBox.Left ?? 0,
              top: f.BoundingBox.Top ?? 0,
              width: f.BoundingBox.Width,
              height: f.BoundingBox.Height,
            },
          ]
        : [],
    );
    found += boxes.length;
    await s3.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: shareRoot(r, digest) + hashOf(key) + ".jpg",
        Body: pixelateFaces(bytes, boxes),
        ContentType: "image/jpeg",
      }),
    );
  };
  // A few at a time keeps the request well inside AppSync's time limit.
  const queue = [...keys];
  await Promise.all(
    Array.from({ length: Math.min(4, queue.length) }, async () => {
      while (queue.length) await work(queue.shift()!);
    }),
  );
  return { images: keys.length, faces: found };
}
