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
      hasAnswerLink: !!r.answerDigest,
      failureReason: r.failureReason,
      videoRemoved: !!r.videoRemoved,
      purposes: r.purposes,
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
  // The cook's recorded voice answers are for family members only.
  const audio: Record<string, string> = {};
  const voices = new Map<string, string>();
  const voice = (key?: string) => {
    if (!key) return undefined;
    if (shared) return undefined;
    if (!key.startsWith("frames/" + r.owner + "/" + r.id + "/answers/"))
      throw Error("Invalid answer reference");
    if (!voices.has(key)) voices.set(key, "voice-" + (voices.size + 1));
    return voices.get(key);
  };
  for (const q of doc.puchoDadi) q.answerAudioKey = voice(q.answerAudioKey);
  for (const i of doc.ingredients) {
    if (i.confirmed) i.confirmed.audioKey = voice(i.confirmed.audioKey);
    for (const e of i.evidence ?? [])
      if (e.kind === "dadi-answer") e.audioKey = voice(e.audioKey);
  }
  for (const s of doc.steps) {
    for (const n of s.notes ?? []) n.audioKey = voice(n.audioKey);
    for (const e of s.evidence ?? [])
      if (e.kind === "dadi-answer") e.audioKey = voice(e.audioKey);
  }
  await Promise.all(
    [...voices].map(async ([k, a]) => {
      audio[a] = await signed(k);
    }),
  );
  if (shared) doc.provenance.transcribeJob = "Family recording";
  const playable = !shared && !r.videoRemoved;
  return {
    ...base,
    doc,
    images,
    audio,
    alignmentUrl:
      !shared && doc.v === 2
        ? await signed(frameRoot(r) + "alignment.json")
        : undefined,
    video: playable ? await signed(r.videoKey) : undefined,
    captions: playable
      ? await signed(frameRoot(r) + "captions.vtt")
      : undefined,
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
