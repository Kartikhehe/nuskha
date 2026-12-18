import { CopyObjectCommand } from "@aws-sdk/client-s3";
import { createHash } from "node:crypto";
import { type Row, signed, frameRoot, s3, bucket } from "./db";
import type { Notebook } from "../../src/lib/view";
import { mapEvidenceKeys } from "../../src/lib/timeline";
export async function present(r: Row, shared: boolean): Promise<Notebook> {
  const base = {
    id: shared ? "shared" : r.id,
    title: r.title,
    cookName: r.cookName,
    cookRelation: r.cookRelation,
    status: r.status,
    revision: shared ? 0 : r.revision,
    images: {},
    ...(!shared && {
      hasShare: !!r.shareDigest,
      failureReason: r.failureReason,
    }),
  };
  if (!r.doc || r.status !== "READY") return base;
  const doc = structuredClone(r.doc);
  const images: Record<string, string> = {};
  const requested = new Set<string>();
  for (const i of doc.ingredients)
    if (i.estimate.evidenceFrameKey) requested.add(i.estimate.evidenceFrameKey);
  for (const s of doc.steps)
    if (s.cue) {
      requested.add(s.cue.readyFrameKey);
      if (s.cue.notYetFrameKey) requested.add(s.cue.notYetFrameKey);
    }
  mapEvidenceKeys(doc, (k) => {
    requested.add(k);
    return k;
  });
  let offset = 0;
  const aliases = new Map<string, string>();
  for (const key of requested) {
    if (!key.startsWith(frameRoot(r)))
      throw Error("Invalid evidence reference");
    aliases.set(key, "image-" + ++offset);
  }
  await Promise.all(
    [...aliases].map(async ([k, a]) => {
      images[a] = await signed(shared ? publicKey(r.shareDigest!, k) : k);
    }),
  );
  for (const i of doc.ingredients)
    if (i.estimate.evidenceFrameKey)
      i.estimate.evidenceFrameKey = aliases.get(i.estimate.evidenceFrameKey);
  for (const s of doc.steps)
    if (s.cue) {
      s.cue.readyFrameKey = aliases.get(s.cue.readyFrameKey)!;
      if (s.cue.notYetFrameKey)
        s.cue.notYetFrameKey = aliases.get(s.cue.notYetFrameKey);
    }
  mapEvidenceKeys(doc, (k) => aliases.get(k)!);
  if (shared) doc.provenance.transcribeJob = "Family recording";
  return {
    ...base,
    doc,
    images,
    alignmentUrl:
      !shared && doc.v === 2
        ? await signed(frameRoot(r) + "alignment.json")
        : undefined,
    video: shared ? undefined : await signed(r.videoKey),
    captions: shared ? undefined : await signed(frameRoot(r) + "captions.vtt"),
  };
}

const publicKey = (hash: string, key: string) =>
  "shared/" +
  hash +
  "/" +
  createHash("sha256").update(key).digest("hex") +
  ".jpg";
export async function prepareShare(r: Row, hash: string) {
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
  for (const key of keys) {
    if (!key.startsWith(frameRoot(r)))
      throw Error("Invalid evidence reference");
    await s3.send(
      new CopyObjectCommand({
        Bucket: bucket,
        CopySource:
          bucket + "/" + key.split("/").map(encodeURIComponent).join("/"),
        Key: publicKey(hash, key),
      }),
    );
  }
}
