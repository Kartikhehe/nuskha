import { type Row, signed, frameRoot } from "./db";
import type { Notebook } from "../../src/lib/view";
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
  let offset = 0;
  const aliases = new Map<string, string>();
  for (const key of requested) {
    if (!key.startsWith(frameRoot(r)))
      throw Error("Invalid evidence reference");
    aliases.set(key, "image-" + ++offset);
  }
  await Promise.all(
    [...aliases].map(async ([k, a]) => {
      images[a] = await signed(k);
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
  if (shared) doc.provenance.transcribeJob = "Family recording";
  return {
    ...base,
    doc,
    images,
    video: shared ? undefined : await signed(r.videoKey),
    captions: shared ? undefined : await signed(frameRoot(r) + "captions.vtt"),
  };
}
