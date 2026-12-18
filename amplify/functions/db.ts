import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import {
  DynamoDBDocumentClient,
  GetCommand,
  UpdateCommand,
} from "@aws-sdk/lib-dynamodb";
import {
  S3Client,
  GetObjectCommand,
  ListObjectsV2Command,
  DeleteObjectsCommand,
  PutObjectCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { Logger } from "@aws-lambda-powertools/logger";
import type { RecipeDoc } from "../../src/lib/recipe";
export const db = DynamoDBDocumentClient.from(new DynamoDBClient({}), {
    marshallOptions: { removeUndefinedValues: true },
  }),
  s3 = new S3Client({}),
  bucket = process.env.MEDIA_BUCKET!,
  table = process.env.RECIPE_TABLE!,
  ledger = process.env.LEDGER_TABLE!,
  log = new Logger({ serviceName: "nuskha" });
export type Row = {
  id: string;
  owner: string;
  title: string;
  cookName: string;
  cookRelation: string;
  languages: string[];
  status: string;
  consentAt?: string;
  familyId?: string;
  cookId?: string;
  durationSec: number;
  mime: string;
  bytes: number;
  uploadId?: string;
  videoKey: string;
  root: string;
  revision: number;
  attempt?: string;
  executionArn?: string;
  doc?: RecipeDoc;
  shareDigest?: string;
  // Set for links made with face blurring; absent on older links.
  shareOptions?: {
    clips: boolean;
    expiresAt: number;
    faces: number;
    images: number;
  };
  createdAt: string;
  updatedAt: string;
  failureReason?: string;
  heroFrameKey?: string;
  answerDigest?: string;
  answeredAt?: string;
  purposes?: { recipe: true; family: boolean; keepVideo: boolean };
  videoRemoved?: boolean;
};
export async function readRow(id: string) {
  return (
    await db.send(
      new GetCommand({ TableName: table, Key: { id }, ConsistentRead: true }),
    )
  ).Item as Row | undefined;
}
export async function updateRow(
  id: string,
  values: Record<string, unknown>,
  condition: string,
  condValues: Record<string, unknown> = {},
) {
  const entries = Object.entries({
    ...values,
    updatedAt: new Date().toISOString(),
  });
  return db.send(
    new UpdateCommand({
      TableName: table,
      Key: { id },
      UpdateExpression:
        "SET " + entries.map((_, i) => "#k" + i + "=:v" + i).join(", "),
      ConditionExpression: condition,
      ExpressionAttributeNames: Object.fromEntries(
        entries.map(([k], i) => ["#k" + i, k]),
      ),
      ExpressionAttributeValues: {
        ...Object.fromEntries(entries.map(([, v], i) => [":v" + i, v])),
        ...condValues,
      },
    }),
  );
}
export async function signed(key: string) {
  return getSignedUrl(s3, new GetObjectCommand({ Bucket: bucket, Key: key }), {
    expiresIn: 300,
  });
}
export async function objectText(key: string) {
  const r = await s3.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
  return (await r.Body?.transformToString()) ?? "";
}
export async function put(
  key: string,
  body: string,
  contentType = "application/json",
) {
  await s3.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: body,
      ContentType: contentType,
    }),
  );
}
export async function keys(prefix: string) {
  const result: string[] = [];
  let token: string | undefined;
  do {
    const r = await s3.send(
      new ListObjectsV2Command({
        Bucket: bucket,
        Prefix: prefix,
        ContinuationToken: token,
      }),
    );
    for (const o of r.Contents ?? []) if (o.Key) result.push(o.Key);
    token = r.NextContinuationToken;
  } while (token);
  return result;
}
export async function clear(prefix: string) {
  const list = await keys(prefix);
  for (let i = 0; i < list.length; i += 1000) {
    const res = await s3.send(
      new DeleteObjectsCommand({
        Bucket: bucket,
        Delete: { Objects: list.slice(i, i + 1000).map((Key) => ({ Key })) },
      }),
    );
    if (res.Errors?.length) throw Error("File removal needs a retry");
  }
}
export const frameRoot = (r: Row) =>
  "frames/" + r.owner + "/" + r.id + "/" + r.attempt + "/";
export const rawRoot = (r: Row) =>
  "transcripts/" + r.owner + "/" + r.id + "/" + r.attempt + "/";
