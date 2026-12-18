import {
  ApplyGuardrailCommand,
  BedrockRuntimeClient,
} from "@aws-sdk/client-bedrock-runtime";
import type { Segment } from "../../src/lib/kitchen";
import { meter } from "./nova";
const runtime = new BedrockRuntimeClient({});
export async function allowedText(text: string) {
  meter.guardrailUnits += Math.max(1, Math.ceil(text.length / 1000));
  const result = await runtime.send(
    new ApplyGuardrailCommand({
      guardrailIdentifier: process.env.GUARDRAIL_ID!,
      guardrailVersion: process.env.GUARDRAIL_VERSION!,
      source: "INPUT",
      content: [{ text: { text, qualifiers: ["guard_content"] } }],
    }),
  );
  if (result.action !== "NONE" && result.action !== "GUARDRAIL_INTERVENED")
    throw Error("Content screening unavailable.");
  return result.action === "NONE";
}
export async function screenSpeech(segments: Segment[]) {
  const kept: Segment[] = [],
    batches: Segment[][] = [];
  let pending: Segment[] = [],
    length = 0;
  for (const s of segments) {
    if (length + s.text.length > 1800 && pending.length) {
      batches.push(pending);
      pending = [];
      length = 0;
    }
    pending.push(s);
    length += s.text.length + 1;
  }
  if (pending.length) batches.push(pending);
  for (const group of batches)
    if (await allowedText(group.map((s) => s.text).join("\n")))
      kept.push(...group);
  return { segments: kept, ignored: segments.length - kept.length };
}
