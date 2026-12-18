import {
  GetCommand,
  PutCommand,
  QueryCommand,
  TransactWriteCommand,
  UpdateCommand,
} from "@aws-sdk/lib-dynamodb";
import { createHash, randomUUID } from "node:crypto";
import { z } from "zod";
import { db, ledger, table, readRow, clear, log } from "./db";
import { audit } from "./family";
import { shareRoot } from "./share";

export const reportReasons = [
  "privacy",
  "no-consent",
  "harmful",
  "copyright",
  "other",
] as const;
const DAILY_REPORTS = 200;
const digest = (token: string) =>
  createHash("sha256").update(token).digest("hex");

/**
 * "Report this page" from a public page. The share token is hashed straight
 * away and only the hash is kept; visitors are not identified.
 */
export async function reportPage(input: unknown) {
  const v = z
    .object({
      page: z.enum(["sample", "share"]),
      token: z
        .string()
        .regex(/^[\w-]{32}$/)
        .optional(),
      reason: z.enum(reportReasons),
      details: z.string().trim().max(500).default(""),
    })
    .parse(input);
  if (v.page === "share" && !v.token) throw Error("Missing page link.");
  const shareDigest = v.token ? digest(v.token) : undefined;
  const mapping = shareDigest
    ? (
        await db.send(
          new GetCommand({
            TableName: ledger,
            Key: { id: "share:" + shareDigest },
          }),
        )
      ).Item
    : undefined;
  const day = new Date().toISOString().slice(0, 10);
  try {
    await db.send(
      new UpdateCommand({
        TableName: ledger,
        Key: { id: "usage:" + day + ":reports" },
        UpdateExpression: "ADD #n :one SET expiresAt=:ttl",
        ConditionExpression: "attribute_not_exists(#n) OR #n < :limit",
        ExpressionAttributeNames: { "#n": "count" },
        ExpressionAttributeValues: {
          ":one": 1,
          ":limit": DAILY_REPORTS,
          ":ttl": Math.floor(Date.now() / 1000) + 3 * 86400,
        },
      }),
    );
  } catch (e) {
    if (e instanceof Error && e.name === "ConditionalCheckFailedException")
      throw Error("Too many reports today. Please try again tomorrow.");
    throw e;
  }
  const at = new Date().toISOString(),
    id = randomUUID();
  await db.send(
    new PutCommand({
      TableName: ledger,
      Item: {
        id: "report:" + id,
        scopeKey: "reports",
        rank: at + "#" + id,
        at,
        page: v.page,
        recipeId: mapping?.recipeId,
        shareDigest,
        reason: v.reason,
        details: v.details,
        status: "open",
      },
    }),
  );
  log.info("Page reported", { page: v.page, reason: v.reason });
  return { received: true };
}

/** Cognito puts group names in the ID token; AppSync passes them through. */
export function isAdmin(identity: unknown) {
  const i = (identity ?? {}) as {
    groups?: unknown;
    claims?: Record<string, unknown>;
  };
  const groups = i.groups ?? i.claims?.["cognito:groups"];
  return (
    (Array.isArray(groups) && groups.includes("admins")) ||
    (typeof groups === "string" && groups.split(",").includes("admins"))
  );
}

const reportSchema = z.object({
  id: z.string(),
  at: z.string(),
  page: z.enum(["sample", "share"]),
  recipeId: z.string().optional(),
  shareDigest: z.string().optional(),
  reason: z.enum(reportReasons),
  details: z.string(),
  status: z.enum(["open", "resolved"]),
  action: z.string().optional(),
  resolvedAt: z.string().optional(),
});

export async function adminRequest(op: string, input: unknown) {
  if (op === "listReports") {
    const items =
      (
        await db.send(
          new QueryCommand({
            TableName: ledger,
            IndexName: "byScope",
            KeyConditionExpression: "scopeKey=:s",
            ExpressionAttributeValues: { ":s": "reports" },
            ScanIndexForward: false,
            Limit: 200,
          }),
        )
      ).Items ?? [];
    return Promise.all(
      items
        .map((item) => reportSchema.safeParse(item))
        .flatMap((r) => (r.success ? [r.data] : []))
        .map(async (r) => {
          const recipe = r.recipeId ? await readRow(r.recipeId) : null;
          return {
            id: r.id.replace(/^report:/, ""),
            at: r.at,
            page: r.page,
            reason: r.reason,
            details: r.details,
            status: r.status,
            action: r.action,
            resolvedAt: r.resolvedAt,
            recipeTitle: recipe?.title,
            // Only a link that is still the recipe's live link can be revoked.
            linkLive: !!(
              recipe &&
              r.shareDigest &&
              recipe.shareDigest === r.shareDigest
            ),
          };
        }),
    );
  }
  if (op === "resolveReport") {
    const v = z
      .object({
        id: z.uuid(),
        action: z.enum(["resolve", "revoke-link"]),
      })
      .parse(input);
    const report = reportSchema.parse(
      (
        await db.send(
          new GetCommand({
            TableName: ledger,
            Key: { id: "report:" + v.id },
            ConsistentRead: true,
          }),
        )
      ).Item,
    );
    let action = "Marked resolved";
    if (v.action === "revoke-link") {
      const r = report.recipeId ? await readRow(report.recipeId) : null;
      if (!r || !report.shareDigest || r.shareDigest !== report.shareDigest)
        throw Error("That link is no longer active.");
      await db.send(
        new TransactWriteCommand({
          TransactItems: [
            {
              Update: {
                TableName: table,
                Key: { id: r.id },
                UpdateExpression:
                  "SET shareDigest=:empty, revision=revision + :one REMOVE shareOptions",
                ConditionExpression: "shareDigest=:digest",
                ExpressionAttributeValues: {
                  ":empty": "",
                  ":one": 1,
                  ":digest": report.shareDigest,
                },
              },
            },
            {
              Delete: {
                TableName: ledger,
                Key: { id: "share:" + report.shareDigest },
              },
            },
            audit(
              r.id,
              "Nuskha review",
              "Revoked the family share link after a report",
            ),
          ],
        }),
      );
      await clear("shared/" + report.shareDigest + "/");
      await clear(shareRoot(r, report.shareDigest));
      action = "Revoked the share link";
    }
    await db.send(
      new UpdateCommand({
        TableName: ledger,
        Key: { id: "report:" + v.id },
        UpdateExpression: "SET #s=:resolved, resolvedAt=:at, #a=:action",
        ExpressionAttributeNames: { "#s": "status", "#a": "action" },
        ExpressionAttributeValues: {
          ":resolved": "resolved",
          ":at": new Date().toISOString(),
          ":action": action,
        },
      }),
    );
    return { saved: true, action };
  }
  throw Error("Unknown operation.");
}
