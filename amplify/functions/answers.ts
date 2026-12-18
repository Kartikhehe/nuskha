import { createHash, randomBytes, randomUUID } from "node:crypto";
import { z } from "zod";
import {
  DeleteCommand,
  GetCommand,
  TransactWriteCommand,
} from "@aws-sdk/lib-dynamodb";
import {
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
} from "@aws-sdk/client-s3";
import { SFNClient, StartExecutionCommand } from "@aws-sdk/client-sfn";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { db, s3, bucket, ledger, table, readRow, clear, type Row } from "./db";
import { erasure } from "./erasure";
import { audit } from "./family";
import { speak } from "./voice";
import { matchesContainer } from "../../src/lib/media";

const states = new SFNClient({});
const hash = (token: string) =>
  createHash("sha256").update(token).digest("hex");
const now = () => Math.floor(Date.now() / 1000);
export const answerTypes = {
  "audio/webm": "webm",
  "audio/ogg": "ogg",
  "audio/opus": "ogg",
  "audio/mp4": "m4a",
  "audio/x-m4a": "m4a",
  "audio/mpeg": "mp3",
} as const;
export const answersRoot = (r: Row) =>
  "frames/" + r.owner + "/" + r.id + "/answers/";
const LINK_DAYS = 7,
  LINK_ANSWERS = 10,
  DAILY_VOICE = 10,
  MAX_BYTES = 8 * 1024 * 1024;

/** Owner or editor: create (or replace) the recipe's voice-answer link. */
export async function createAnswerLink(r: Row, user: string, actor: string) {
  if (r.status !== "READY" || !r.doc)
    throw Error("Recipe is still being prepared.");
  if (!r.doc.puchoDadi.some((q) => !q.answeredAt))
    throw Error("Every question already has an answer.");
  const token = randomBytes(32).toString("base64url"),
    digest = hash(token);
  await db.send(
    new TransactWriteCommand({
      TransactItems: [
        {
          Update: {
            TableName: table,
            Key: { id: r.id },
            UpdateExpression: "SET answerDigest=:d",
            ConditionExpression: "#s=:ready",
            ExpressionAttributeNames: { "#s": "status" },
            ExpressionAttributeValues: { ":d": digest, ":ready": "READY" },
          },
        },
        {
          Put: {
            TableName: ledger,
            Item: {
              id: "answer:" + digest,
              recipeId: r.id,
              createdBy: user,
              remaining: LINK_ANSWERS,
              expiresAt: now() + LINK_DAYS * 86400,
            },
          },
        },
        ...(r.answerDigest
          ? [
              {
                Delete: {
                  TableName: ledger,
                  Key: { id: "answer:" + r.answerDigest },
                },
              },
            ]
          : []),
        audit(r.id, actor, "Created a voice-answer link for the cook"),
      ],
    }),
  );
  return { token, expiresAt: now() + LINK_DAYS * 86400 };
}

export async function revokeAnswerLink(r: Row, actor: string) {
  if (!r.answerDigest) return { saved: true };
  await db.send(
    new TransactWriteCommand({
      TransactItems: [
        {
          Update: {
            TableName: table,
            Key: { id: r.id },
            UpdateExpression: "REMOVE answerDigest",
            ConditionExpression: "answerDigest=:d",
            ExpressionAttributeValues: { ":d": r.answerDigest },
          },
        },
        {
          Delete: {
            TableName: ledger,
            Key: { id: "answer:" + r.answerDigest },
          },
        },
        audit(r.id, actor, "Revoked the voice-answer link"),
      ],
    }),
  );
  return { saved: true };
}

/** Resolve a capability token to its recipe, or refuse without detail. */
async function resolve(token: string) {
  const digest = hash(
    z
      .string()
      .regex(/^[\w-]{43}$/)
      .parse(token),
  );
  const link = (
    await db.send(
      new GetCommand({
        TableName: ledger,
        Key: { id: "answer:" + digest },
        ConsistentRead: true,
      }),
    )
  ).Item;
  const r =
    link && link.expiresAt > now() ? await readRow(link.recipeId) : undefined;
  if (
    !link ||
    !r ||
    r.status !== "READY" ||
    !r.doc ||
    r.answerDigest !== digest ||
    (await erasure(r.owner))
  )
    throw Error("This link has expired or was turned off.");
  return { r, link, digest, doc: r.doc };
}

const tokenInput = z.object({ token: z.string().max(64) });
export const guestAnswerOperations = [
  "getAnswerQuestions",
  "beginAnswer",
  "submitAnswer",
  "answerStatus",
];

export async function guestAnswerRequest(op: string, input: unknown) {
  const { token } = tokenInput.parse(input);
  const { r, link, digest, doc } = await resolve(token);
  if (op === "getAnswerQuestions") {
    const { lang } = z
      .object({ lang: z.enum(["hi", "en"]).default("hi") })
      .parse(input);
    const open = doc.puchoDadi.filter((q) => !q.answeredAt).slice(0, 12);
    const relation = r.cookRelation || r.cookName;
    return {
      title: r.title,
      cookName: r.cookName,
      cookRelation: relation,
      remaining: link.remaining,
      expiresAt: link.expiresAt,
      answered:
        doc.puchoDadi.length -
        doc.puchoDadi.filter((q) => !q.answeredAt).length,
      questions: await Promise.all(
        open.map(async (q) => ({
          id: q.id,
          question: q.question,
          questionHi: q.questionHi,
          audio: await speak(
            r,
            lang === "hi"
              ? relation + " जी, " + q.questionHi
              : relation + ", " + q.question,
            lang,
          ),
        })),
      ),
    };
  }
  if (op === "beginAnswer") {
    const v = z
      .object({
        questionId: z.string().max(64),
        mime: z.enum(Object.keys(answerTypes) as [keyof typeof answerTypes]),
        bytes: z.number().int().min(1000).max(MAX_BYTES),
      })
      .parse(input);
    const q = doc.puchoDadi.find((x) => x.id === v.questionId);
    if (!q || q.answeredAt) throw Error("This question is already answered.");
    const answerId = randomUUID(),
      key = answersRoot(r) + answerId + "." + answerTypes[v.mime],
      day = new Date().toISOString().slice(0, 10);
    try {
      await db.send(
        new TransactWriteCommand({
          TransactItems: [
            {
              Update: {
                TableName: ledger,
                Key: { id: "answer:" + digest },
                UpdateExpression: "SET remaining = remaining - :one",
                ConditionExpression: "remaining > :zero AND expiresAt > :now",
                ExpressionAttributeValues: {
                  ":one": 1,
                  ":zero": 0,
                  ":now": now(),
                },
              },
            },
            ...(
              [
                ["voice:" + link.createdBy, DAILY_VOICE],
                ["global", Number(process.env.GLOBAL_DAILY_CAP ?? 60)],
              ] as const
            ).map(([k, limit]) => ({
              Update: {
                TableName: ledger,
                Key: { id: "usage:" + day + ":" + k },
                UpdateExpression: "ADD #n :one SET expiresAt=:ttl",
                ConditionExpression: "attribute_not_exists(#n) OR #n < :limit",
                ExpressionAttributeNames: { "#n": "count" },
                ExpressionAttributeValues: {
                  ":one": 1,
                  ":limit": limit,
                  ":ttl": now() + 3 * 86400,
                },
              },
            })),
            {
              Put: {
                TableName: ledger,
                Item: {
                  id: "voice:" + answerId,
                  recipeId: r.id,
                  digest,
                  questionId: q.id,
                  key,
                  mime: v.mime,
                  bytes: v.bytes,
                  status: "UPLOADING",
                  expiresAt: now() + 3 * 86400,
                },
              },
            },
          ],
        }),
      );
    } catch (e) {
      if (e instanceof Error && e.name === "TransactionCanceledException")
        throw Error(
          "This link has reached today’s answer limit. Please try again tomorrow.",
        );
      throw e;
    }
    const url = await getSignedUrl(
      s3,
      new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        ContentType: v.mime,
        ContentLength: v.bytes,
      }),
      { expiresIn: 600 },
    );
    return { answerId, url };
  }
  const { answerId } = z.object({ answerId: z.uuid() }).parse(input);
  const record = (
    await db.send(
      new GetCommand({
        TableName: ledger,
        Key: { id: "voice:" + answerId },
        ConsistentRead: true,
      }),
    )
  ).Item;
  if (!record || record.digest !== digest || record.recipeId !== r.id)
    throw Error("Answer unavailable.");
  if (op === "answerStatus")
    return {
      status: record.status as string,
      heard: record.heard as string | undefined,
      summary: record.summary as string | undefined,
    };
  if (record.status !== "UPLOADING") return { status: record.status };
  let valid = false;
  try {
    const head = await s3.send(
      new HeadObjectCommand({ Bucket: bucket, Key: record.key }),
    );
    const first = await s3.send(
      new GetObjectCommand({
        Bucket: bucket,
        Key: record.key,
        Range: "bytes=0-63",
      }),
    );
    valid =
      head.ContentLength === record.bytes &&
      head.ContentType === record.mime &&
      matchesContainer(
        await first.Body!.transformToByteArray(),
        record.mime === "audio/webm" ? "video/webm" : record.mime,
      );
  } catch {
    valid = false;
  }
  if (!valid) {
    await clear(record.key);
    await db.send(
      new DeleteCommand({
        TableName: ledger,
        Key: { id: "voice:" + answerId },
      }),
    );
    throw Error("That recording could not be used. Please record again.");
  }
  await db.send(
    new TransactWriteCommand({
      TransactItems: [
        {
          Update: {
            TableName: ledger,
            Key: { id: "voice:" + answerId },
            UpdateExpression: "SET #s=:p",
            ConditionExpression: "#s=:u",
            ExpressionAttributeNames: { "#s": "status" },
            ExpressionAttributeValues: {
              ":p": "PROCESSING",
              ":u": "UPLOADING",
            },
          },
        },
      ],
    }),
  );
  try {
    await states.send(
      new StartExecutionCommand({
        stateMachineArn: process.env.ANSWER_MACHINE_ARN!,
        name: "answer-" + answerId,
        input: JSON.stringify({ op: "answerTranscribe", answerId }),
      }),
    );
  } catch (e) {
    if (!(e instanceof Error && e.name === "ExecutionAlreadyExists")) throw e;
  }
  return { status: "PROCESSING" };
}
