import { createHash } from "node:crypto";
import { PollyClient, SynthesizeSpeechCommand } from "@aws-sdk/client-polly";
import { HeadObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import { s3, bucket, signed, type Row } from "./db";

const polly = new PollyClient({});
export const voiceRoot = (r: Row) =>
  "frames/" + r.owner + "/" + r.id + "/voice/";

/**
 * Read a line aloud with Amazon Polly's bilingual Indian voice (Kajal,
 * neural) and cache the MP3 beside the recipe, so each sentence is
 * synthesised once. Returns a five-minute signed URL.
 */
export async function speak(r: Row, text: string, lang: "hi" | "en") {
  const clean = text.replace(/\s+/g, " ").trim().slice(0, 1500);
  if (!clean) throw Error("Nothing to read aloud.");
  const key =
    voiceRoot(r) +
    createHash("sha256")
      .update(lang + ":" + clean)
      .digest("hex")
      .slice(0, 32) +
    ".mp3";
  try {
    await s3.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
  } catch (e) {
    if (!(e instanceof Error && ["NotFound", "NoSuchKey"].includes(e.name)))
      throw e;
    const audio = await polly.send(
      new SynthesizeSpeechCommand({
        Engine: "neural",
        VoiceId: "Kajal",
        LanguageCode: lang === "hi" ? "hi-IN" : "en-IN",
        OutputFormat: "mp3",
        Text: clean,
      }),
    );
    await s3.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        Body: await audio.AudioStream!.transformToByteArray(),
        ContentType: "audio/mpeg",
      }),
    );
  }
  return signed(key);
}
