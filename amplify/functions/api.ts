import { createHash, randomBytes, randomUUID } from "node:crypto";
import { z } from "zod";
import {
  GetCommand,
  QueryCommand,
  TransactWriteCommand,
} from "@aws-sdk/lib-dynamodb";
import {
  CreateMultipartUploadCommand,
  UploadPartCommand,
  ListPartsCommand,
  CompleteMultipartUploadCommand,
  HeadObjectCommand,
  GetObjectCommand,
  ListObjectsV2Command,
  AbortMultipartUploadCommand,
} from "@aws-sdk/client-s3";
import {
  SFNClient,
  StartExecutionCommand,
  GetExecutionHistoryCommand,
  StopExecutionCommand,
} from "@aws-sdk/client-sfn";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { RecipeDocSchema, UploadSchema, unit } from "../../src/lib/recipe";
import {
  db,
  s3,
  bucket,
  ledger,
  table,
  log,
  signed,
  clear,
  readRow,
  updateRow,
  frameRoot,
  type Row,
} from "./db";
import {
  erasure,
  requestErasure,
  admissionCheck,
  eraseBatch,
  purgeRecipe,
} from "./erasure";
import {
  familyOperations,
  familyRequest,
  myFamilies,
  readFamily,
  getRole,
  recipeAccess,
  familyGuard,
  audit,
  history,
} from "./family";
import { isPaused } from "./admission";
import {
  createAnswerLink,
  revokeAnswerLink,
  guestAnswerOperations,
  guestAnswerRequest,
} from "./answers";
import { askRecipe } from "./ask";
import { speak } from "./voice";
import { recordAndaaz } from "./family";
import { classify, termOf } from "../../src/lib/andaaz";
import { NOTICE_VERSION } from "../../src/lib/recipe";
import { matchesContainer } from "../../src/lib/media";
import { roleAllows } from "../../src/lib/family";
import { present } from "./presentation";
import { prepareShare, shareRoot } from "./share";
import { reportPage, adminRequest, isAdmin } from "./reports";
import type { Stage } from "../../src/lib/view";
const states = new SFNClient({}),
  machine = process.env.MACHINE_ARN!,
  partSize = 8 * 1024 * 1024;
const idInput = z.object({ id: z.uuid() });
const digest = (token: string) =>
  createHash("sha256").update(token).digest("hex");
async function transfer(r: Row) {
  if (r.status !== "UPLOADING" || !r.uploadId)
    throw Error("This upload is already closed.");
  const before = await s3.send(
    new ListPartsCommand({
      Bucket: bucket,
      Key: r.videoKey,
      UploadId: r.uploadId,
    }),
  );
  const urls = await Promise.all(
    Array.from({ length: Math.ceil(r.bytes / partSize) }, (_, i) =>
      getSignedUrl(
        s3,
        new UploadPartCommand({
          Bucket: bucket,
          Key: r.videoKey,
          UploadId: r.uploadId,
          PartNumber: i + 1,
          ContentLength: Math.min(partSize, r.bytes - i * partSize),
        }),
        { expiresIn: 1800 },
      ),
    ),
  );
  return {
    id: r.id,
    partSize,
    urls,
    done: (before.Parts ?? []).map((p) => ({
      PartNumber: p.PartNumber,
      ETag: p.ETag,
    })),
  };
}
async function launch(r: Row) {
  if (!r.attempt || !r.executionArn) throw Error("Attempt missing");
  try {
    await states.send(
      new StartExecutionCommand({
        stateMachineArn: machine,
        name: r.attempt,
        input: JSON.stringify({ id: r.id, attempt: r.attempt }),
      }),
    );
  } catch (e) {
    if (!(e instanceof Error && e.name === "ExecutionAlreadyExists")) throw e;
  }
  return { id: r.id, status: "CHECKING" };
}
const eventSchema = z.object({
  fieldName: z.string(),
  arguments: z.object({ input: z.unknown() }),
  identity: z
    .object({
      sub: z.string().optional(),
      claims: z
        .object({
          email_verified: z.union([z.boolean(), z.string()]).optional(),
        })
        .optional(),
    })
    .passthrough()
    .nullish(),
});
async function handleRequest(event: unknown) {
  const ev = eventSchema.parse(event);
  const op = ev.fieldName;
  const input =
    typeof ev.arguments.input === "string"
      ? JSON.parse(ev.arguments.input)
      : ev.arguments.input;
  if (op === "getSharedRecipe") {
    const { token } = z
      .object({ token: z.string().regex(/^[\w-]{32}$/) })
      .parse(input);
    const hash = digest(token);
    const mapping = (
      await db.send(
        new GetCommand({
          TableName: ledger,
          Key: { id: "share:" + hash },
          ConsistentRead: true,
        }),
      )
    ).Item;
    const r =
      mapping && mapping.expiresAt > Date.now() / 1000
        ? await readRow(mapping.recipeId)
        : null;
    if (
      !r ||
      r.status !== "READY" ||
      r.shareDigest !== hash ||
      (await erasure(r.owner))
    )
      throw Error("This family link is unavailable.");
    return present(r, true);
  }
  if (guestAnswerOperations.includes(op)) return guestAnswerRequest(op, input);
  if (op === "reportPage") return reportPage(input);
  const owner = z
    .string()
    .regex(/^[a-zA-Z0-9-]{1,128}$/)
    .parse(ev.identity?.sub);
  if (op === "eraseAccount") {
    z.object({ confirmation: z.literal("DELETE") }).parse(input);
    const username = z.string().min(1).max(128).parse(ev.identity?.username);
    return requestErasure(owner, username);
  }
  if (await erasure(owner)) throw Error("Account deletion is in progress.");
  if (op === "listReports" || op === "resolveReport") {
    if (!isAdmin(ev.identity))
      throw Error("Only Nuskha reviewers can do this.");
    return adminRequest(op, input);
  }
  if (familyOperations.includes(op)) return familyRequest(op, input, owner);
  if (op === "getProfile" || op === "saveProfile") {
    const key = { id: "profile:" + owner };
    if (op === "saveProfile") {
      const profile = z
        .object({
          name: z.string().trim().max(80),
          language: z.enum(["en", "hi"]),
        })
        .parse(input);
      await db.send(
        new TransactWriteCommand({
          TransactItems: [
            admissionCheck(owner),
            { Put: { TableName: ledger, Item: { ...key, ...profile } } },
          ],
        }),
      );
      return profile;
    }
    const saved = (
      await db.send(
        new GetCommand({ TableName: ledger, Key: key, ConsistentRead: true }),
      )
    ).Item;
    return { name: saved?.name ?? "", language: saved?.language ?? "en" };
  }
  if (op === "shelf") {
    const families = await myFamilies(owner);
    const sources = [
      { index: "byOwner", field: "owner", value: owner },
      ...families.map((f) => ({
        index: "byFamily",
        field: "familyId",
        value: f.id,
      })),
    ];
    const rows = new Map<string, Row>();
    for (const source of sources) {
      let cursor: Record<string, unknown> | undefined;
      do {
        const page = await db.send(
          new QueryCommand({
            TableName: table,
            IndexName: source.index,
            KeyConditionExpression: "#f=:v",
            ExpressionAttributeNames: { "#f": source.field },
            ExpressionAttributeValues: { ":v": source.value },
            ScanIndexForward: false,
            ExclusiveStartKey: cursor,
            ProjectionExpression: "id",
          }),
        );
        for (const item of page.Items ?? []) {
          if (rows.has(item.id)) continue;
          const current = await readRow(item.id);
          if (
            current &&
            current.status !== "DELETING" &&
            (await recipeAccess(current, owner)).role
          )
            rows.set(current.id, current);
        }
        cursor = page.LastEvaluatedKey;
      } while (cursor);
    }
    return Promise.all(
      [...rows.values()]
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map(async (r) => ({
          id: r.id,
          owned: r.owner === owner,
          title: r.title,
          cookName: r.cookName,
          cookRelation: r.cookRelation,
          status: r.status,
          createdAt: r.createdAt,
          answeredAt: r.answeredAt,
          familyId: r.familyId,
          hero: r.heroFrameKey ? await signed(r.heroFrameKey) : undefined,
        })),
    );
  }
  if (
    ["beginUpload", "resumeUpload", "finishUpload", "startProcessing"].includes(
      op,
    ) &&
    ![true, "true"].includes(ev.identity?.claims?.email_verified ?? false)
  ) {
    throw Error("Verify your email and sign in again before uploading.");
  }
  if (op === "beginUpload") {
    const v = UploadSchema.parse(input),
      id = randomUUID(),
      purposes = v.purposes ?? { recipe: true, family: true, keepVideo: true };
    const target = v.familyId ? await readFamily(v.familyId) : undefined;
    if (v.familyId && !roleAllows(getRole(target, owner), "edit"))
      throw Error("Family space unavailable.");
    if (v.familyId && !purposes.family)
      throw Error("Sharing with family needs the cook’s agreement.");
    const cook = target?.cooks.find((c) => c.id === v.cookId);
    if (v.cookId && !cook) throw Error("Cook unavailable.");
    const now = new Date().toISOString(),
      root = "videos/" + owner + "/" + id + "/",
      videoKey =
        root +
        "original." +
        (
          {
            "video/mp4": "mp4",
            "video/quicktime": "mov",
            "video/webm": "webm",
          } as const
        )[v.mime];
    const upload = await s3.send(
      new CreateMultipartUploadCommand({
        Bucket: bucket,
        Key: videoKey,
        ContentType: v.mime,
      }),
    );
    const r: Row = {
      id,
      owner,
      root,
      videoKey,
      uploadId: upload.UploadId,
      title: v.title || "Family recipe",
      cookName: cook?.name ?? v.cookName,
      cookRelation: cook?.relation ?? v.cookRelation,
      ...(target && { familyId: target.key }),
      ...(cook && { cookId: cook.id }),
      purposes,
      languages: v.languages,
      bytes: v.bytes,
      mime: v.mime,
      durationSec: v.duration,
      status: "UPLOADING",
      revision: 0,
      createdAt: now,
      updatedAt: now,
    };
    try {
      await db.send(
        new TransactWriteCommand({
          TransactItems: [
            admissionCheck(owner),
            {
              Put: {
                TableName: table,
                Item: { ...r, consentAt: now },
                ConditionExpression: "attribute_not_exists(id)",
              },
            },
            {
              Put: {
                TableName: ledger,
                Item: {
                  id: "consent:" + id,
                  recipeId: id,
                  cookId: cook?.id,
                  cookName: r.cookName,
                  givenBy: owner,
                  purposes,
                  noticeVersion: v.purposes
                    ? (v.noticeVersion ?? NOTICE_VERSION)
                    : "2026-12-17",
                  at: now,
                },
              },
            },
          ],
        }),
      );
    } catch (error) {
      await s3.send(
        new AbortMultipartUploadCommand({
          Bucket: bucket,
          Key: videoKey,
          UploadId: r.uploadId,
        }),
      );
      throw error;
    }
    return transfer(r);
  }
  const { id } = idInput.parse(input);
  const r = await readRow(id);
  if (!r) throw Error("Recipe unavailable.");
  const { role, family } = await recipeAccess(r, owner);
  const canRead = [
    "openRecipe",
    "pipelineStatus",
    "recipeHistory",
    "getMediaUrls",
    "askRecipe",
    "speak",
  ].includes(op);
  const canEdit = [
    "editRecipe",
    "createAnswerLink",
    "revokeAnswerLink",
    "addQuestion",
  ].includes(op);
  if (!roleAllows(role, canRead ? "read" : canEdit ? "edit" : "manage"))
    throw Error("Recipe unavailable.");
  const actor =
    family?.members.find((m) => m.id === owner)?.label ?? "Recipe owner";
  if (op === "recipeHistory") return history(id);
  if (op === "askRecipe") {
    if (r.status !== "READY") throw Error("Recipe is still being prepared.");
    return askRecipe(r, owner, input);
  }
  if (op === "speak") {
    const v = z
      .object({ stepId: z.string().max(64), lang: z.enum(["hi", "en"]) })
      .parse(input);
    const step = r.doc?.steps.find((s) => s.id === v.stepId);
    if (r.status !== "READY" || !step) throw Error("Step unavailable.");
    const text =
      v.lang === "hi" && step.quote?.hi
        ? step.quote.hi
        : step.title + ". " + step.instruction;
    return { url: await speak(r, text, v.lang) };
  }
  if (op === "createAnswerLink") return createAnswerLink(r, owner, actor);
  if (op === "revokeAnswerLink") return revokeAnswerLink(r, actor);
  if (op === "getConsent") {
    const saved = (
      await db.send(
        new GetCommand({
          TableName: ledger,
          Key: { id: "consent:" + id },
          ConsistentRead: true,
        }),
      )
    ).Item;
    return {
      purposes: r.purposes ?? { recipe: true, family: true, keepVideo: true },
      noticeVersion: saved?.noticeVersion ?? "2026-12-17",
      at: saved?.at ?? r.consentAt,
      cookName: r.cookName,
      videoRemoved: !!r.videoRemoved,
    };
  }
  if (op === "dropVideo") {
    if (r.videoRemoved) return { saved: true };
    if (!["READY", "FAILED", "REJECTED"].includes(r.status))
      throw Error("Wait until processing finishes.");
    await clear(r.root);
    if (r.attempt) await clear(frameRoot(r) + "kitchen-preview");
    await db.send(
      new TransactWriteCommand({
        TransactItems: [
          {
            Update: {
              TableName: table,
              Key: { id },
              UpdateExpression: "SET videoRemoved=:t, revision=revision + :one",
              ConditionExpression: "attribute_exists(id)",
              ExpressionAttributeValues: { ":t": true, ":one": 1 },
            },
          },
          audit(id, actor, "Deleted the original video and kept the recipe"),
        ],
      }),
    );
    return { saved: true };
  }
  if (op === "getMediaUrls") {
    const { keys } = z
      .object({ keys: z.array(z.string().min(1).max(100)).max(40) })
      .parse(input);
    const p = await present(r, false);
    const allowed: Record<string, string | undefined> = {
      ...p.images,
      video: p.video,
      captions: p.captions,
      alignment: p.alignmentUrl,
    };
    if (keys.some((k) => !Object.hasOwn(allowed, k) || !allowed[k]))
      throw Error("Media unavailable.");
    return Object.fromEntries(keys.map((k) => [k, allowed[k]]));
  }
  if (op === "assignFamily") {
    if (r.familyId || r.owner !== owner)
      throw Error("Recipe already belongs to a family.");
    if (r.purposes && !r.purposes.family)
      throw Error("The cook agreed to this recipe being private only.");
    const { familyId, cookId } = z
      .object({ familyId: z.uuid(), cookId: z.uuid().optional() })
      .parse(input);
    const target = await readFamily(familyId);
    if (!target || getRole(target, owner) !== "owner")
      throw Error("Family space unavailable.");
    const cook = target.cooks.find((c) => c.id === cookId);
    if (cookId && !cook) throw Error("Cook unavailable.");
    await db.send(
      new TransactWriteCommand({
        TransactItems: [
          familyGuard(target),
          {
            Update: {
              TableName: table,
              Key: { id },
              UpdateExpression:
                "SET familyId=:f" +
                (cook ? ", cookId=:c, cookName=:n, cookRelation=:r" : ""),
              ConditionExpression:
                "attribute_exists(id) AND attribute_not_exists(familyId)",
              ExpressionAttributeValues: {
                ":f": familyId,
                ...(cook && {
                  ":c": cook.id,
                  ":n": cook.name,
                  ":r": cook.relation,
                }),
              },
            },
          },
          audit(id, actor, "Added recipe to " + target.name),
        ],
      }),
    );
    return { saved: true };
  }
  if (op === "exportRecipe") {
    const { cursor } = z
      .object({ cursor: z.string().max(4000).nullish() })
      .parse(input);
    const decoded = cursor
      ? z
          .object({
            index: z.number().int().min(0).max(2),
            token: z.string().optional(),
          })
          .parse(JSON.parse(Buffer.from(cursor, "base64url").toString()))
      : { index: 0, token: undefined };
    const prefixes = [
      r.root,
      "frames/" + owner + "/" + id + "/",
      "transcripts/" + owner + "/" + id + "/",
    ];
    const page = await s3.send(
      new ListObjectsV2Command({
        Bucket: bucket,
        Prefix: prefixes[decoded.index],
        MaxKeys: 100,
        ContinuationToken: decoded.token,
      }),
    );
    const files = await Promise.all(
      (page.Contents ?? [])
        .filter((o) => o.Key?.startsWith(prefixes[decoded.index]))
        .map(async (o) => ({
          name:
            ["original", "frames", "transcripts"][decoded.index] +
            "/" +
            o.Key!.slice(prefixes[decoded.index].length),
          url: await signed(o.Key!),
        })),
    );
    const next = page.NextContinuationToken
      ? { index: decoded.index, token: page.NextContinuationToken }
      : decoded.index < 2
        ? { index: decoded.index + 1 }
        : null;
    return {
      ...(!cursor && {
        recipe: {
          id,
          title: r.title,
          cook: r.cookName,
          relation: r.cookRelation,
          languages: r.languages,
          status: r.status,
          createdAt: r.createdAt,
          document: r.doc,
          consentAt: r.consentAt,
        },
      }),
      files,
      cursor: next
        ? Buffer.from(JSON.stringify(next)).toString("base64url")
        : null,
    };
  }
  log.info("Notebook request", { recipeId: id, operation: op });
  if (op === "resumeUpload") return transfer(r);
  if (op === "finishUpload") {
    if (r.status === "UPLOADED") return { id };
    if (r.status !== "UPLOADING") throw Error("Upload is closed.");
    const parts = z
      .object({
        parts: z
          .array(
            z.object({
              PartNumber: z.number().int().positive(),
              ETag: z.string().max(100),
            }),
          )
          .min(1)
          .max(60),
      })
      .parse(input).parts;
    if (
      parts.length !== Math.ceil(r.bytes / partSize) ||
      parts.some((p, i) => p.PartNumber !== i + 1)
    )
      throw Error("Incomplete upload.");
    try {
      await s3.send(
        new CompleteMultipartUploadCommand({
          Bucket: bucket,
          Key: r.videoKey,
          UploadId: r.uploadId,
          MultipartUpload: { Parts: parts },
        }),
      );
    } catch (e) {
      if (!(e instanceof Error && e.name === "NoSuchUpload")) throw e;
    }
    const head = await s3.send(
      new HeadObjectCommand({ Bucket: bucket, Key: r.videoKey }),
    );
    const header = await s3.send(
      new GetObjectCommand({
        Bucket: bucket,
        Key: r.videoKey,
        Range: "bytes=0-63",
      }),
    );
    if (
      head.ContentLength !== r.bytes ||
      head.ContentType !== r.mime ||
      !matchesContainer(await header.Body!.transformToByteArray(), r.mime)
    ) {
      await clear(r.root);
      await updateRow(
        id,
        {
          status: "REJECTED",
          failureReason:
            "The uploaded file does not match its declared size or type.",
        },
        "attribute_exists(id)",
      );
      throw Error("File did not pass validation.");
    }
    await updateRow(id, { status: "UPLOADED" }, "#k0=:old", {
      ":old": "UPLOADING",
    });
    return { id };
  }
  if (op === "startProcessing") {
    if (await isPaused())
      throw Error(
        "Nuskha’s kitchen is resting tonight. You can still open your saved recipes.",
      );
    if (r.status === "CHECKING") return launch(r);
    if (r.status === "READY" || r.status === "PROCESSING")
      return { id, status: r.status };
    if (!["UPLOADED", "FAILED"].includes(r.status))
      throw Error("Finish uploading before starting.");
    const attempt = "recipe-" + randomUUID(),
      arn = machine.replace(":stateMachine:", ":execution:") + ":" + attempt;
    const day = new Date().toISOString().slice(0, 10);
    try {
      await db.send(
        new TransactWriteCommand({
          TransactItems: [
            {
              Update: {
                TableName: table,
                Key: { id },
                UpdateExpression: "SET #s=:new,attempt=:a,executionArn=:e",
                ConditionExpression: "#s=:old",
                ExpressionAttributeNames: { "#s": "status" },
                ExpressionAttributeValues: {
                  ":new": "CHECKING",
                  ":old": r.status,
                  ":a": attempt,
                  ":e": arn,
                },
              },
            },
            ...[
              [owner, 3],
              ["global", Number(process.env.GLOBAL_DAILY_CAP ?? 60)],
            ].map(([key, limit]) => ({
              Update: {
                TableName: ledger,
                Key: { id: "usage:" + day + ":" + key },
                UpdateExpression: "ADD #n :one",
                ConditionExpression: "attribute_not_exists(#n) OR #n < :limit",
                ExpressionAttributeNames: { "#n": "count" },
                ExpressionAttributeValues: { ":one": 1, ":limit": limit },
              },
            })),
          ],
        }),
      );
    } catch (e) {
      const latest = await readRow(id);
      if (latest?.status === "CHECKING") return launch(latest);
      if (e instanceof Error && e.name === "TransactionCanceledException")
        throw Error(
          "Daily processing limit reached. Try again after midnight UTC.",
        );
      throw e;
    }
    return launch({ ...r, attempt, executionArn: arn });
  }
  if (op === "openRecipe")
    return { ...(await present(r, false)), role, familyId: r.familyId };
  if (op === "pipelineStatus") {
    const stages: Stage[] = [];
    if (r.executionArn) {
      let token: string | undefined;
      const entered = new Map<number, Stage>();
      do {
        const res = await states.send(
          new GetExecutionHistoryCommand({
            executionArn: r.executionArn,
            includeExecutionData: false,
            nextToken: token,
          }),
        );
        for (const e of res.events ?? []) {
          if (e.stateEnteredEventDetails?.name && e.id) {
            const stage = {
              name: e.stateEnteredEventDetails.name,
              start: e.timestamp!.getTime(),
            };
            entered.set(e.id, stage);
            stages.push(stage);
          }
          if (e.stateExitedEventDetails?.name) {
            const s = stages.findLast(
              (x) => x.name === e.stateExitedEventDetails?.name && !x.end,
            );
            if (s) s.end = e.timestamp!.getTime();
          }
        }
        token = res.nextToken;
      } while (token);
    }
    return { status: r.status, reason: r.failureReason, stages };
  }
  if (op === "removeRecipe") {
    if (r.status !== "DELETING")
      await updateRow(id, { status: "DELETING" }, "#k0=:previous", {
        ":previous": r.status,
      });
    if (r.executionArn)
      await states
        .send(new StopExecutionCommand({ executionArn: r.executionArn }))
        .catch((e) => {
          if (
            e.name !== "ExecutionDoesNotExist" &&
            e.name !== "ExecutionNotRunning"
          )
            throw e;
        });
    await purgeRecipe({ ...r, status: "DELETING" });
    return { deleted: true };
  }
  if (r.status !== "READY" || !r.doc)
    throw Error("Recipe is still being prepared.");
  if (op === "createShareLink" && r.purposes && !r.purposes.family)
    throw Error("The cook agreed to this recipe being private only.");
  if (op === "addQuestion") {
    const v = z
      .object({
        revision: z.number().int(),
        question: z.string().trim().min(3).max(300),
        questionHi: z.string().trim().min(1).max(300).optional(),
      })
      .parse(input);
    if (v.revision !== r.revision)
      throw Error("Recipe changed. Reload before saving.");
    if (r.doc.puchoDadi.length >= 80)
      throw Error("This recipe already has many open questions.");
    r.doc.puchoDadi.push({
      id: "ask-" + randomUUID().slice(0, 8),
      kind: "other",
      question: v.question,
      questionHi: v.questionHi ?? v.question,
      why: "Asked by " + actor + " in the notebook.",
    });
    await db.send(
      new TransactWriteCommand({
        TransactItems: [
          ...(family ? [familyGuard(family)] : []),
          {
            Update: {
              TableName: table,
              Key: { id },
              UpdateExpression: "SET doc=:doc,revision=:next,updatedAt=:at",
              ConditionExpression: "revision=:prev AND #s=:ready",
              ExpressionAttributeNames: { "#s": "status" },
              ExpressionAttributeValues: {
                ":doc": RecipeDocSchema.parse(r.doc),
                ":next": r.revision + 1,
                ":prev": r.revision,
                ":ready": "READY",
                ":at": new Date().toISOString(),
              },
            },
          },
          audit(
            id,
            actor,
            "Added a question for " + (r.cookRelation || r.cookName),
          ),
        ],
      }),
    );
    return { saved: true };
  }
  if (op === "createShareLink" || op === "revokeShareLink") {
    const token = randomBytes(24).toString("base64url"),
      hash = op === "createShareLink" ? digest(token) : "";
    const options = z
      .object({
        // 0 keeps the link until it is revoked.
        days: z.union([z.literal(7), z.literal(30), z.literal(0)]).default(7),
        clips: z.boolean().default(false),
      })
      .parse(input);
    if (options.clips && (r.videoRemoved || r.purposes?.keepVideo === false))
      throw Error("The original video is no longer kept for this recipe.");
    const expiresAt =
      Math.floor(Date.now() / 1000) +
      (options.days ? options.days : 100 * 365) * 86400;
    const stats = hash ? await prepareShare(r, hash) : undefined;
    await db.send(
      new TransactWriteCommand({
        TransactItems: [
          ...(family ? [familyGuard(family)] : []),
          audit(
            id,
            actor,
            hash
              ? "Created a family share link"
              : "Revoked a family share link",
          ),
          {
            Update: {
              TableName: table,
              Key: { id },
              UpdateExpression: stats
                ? "SET shareDigest=:hash,revision=:next,shareOptions=:options"
                : "SET shareDigest=:hash,revision=:next REMOVE shareOptions",
              ConditionExpression: "revision=:prev AND #s=:ready",
              ExpressionAttributeNames: { "#s": "status" },
              ExpressionAttributeValues: {
                ":hash": hash,
                ":next": r.revision + 1,
                ":prev": r.revision,
                ":ready": "READY",
                ...(stats && {
                  ":options": { clips: options.clips, expiresAt, ...stats },
                }),
              },
            },
          },
          ...(hash
            ? [
                {
                  Put: {
                    TableName: ledger,
                    Item: {
                      id: "share:" + hash,
                      recipeId: id,
                      expiresAt,
                    },
                  },
                },
              ]
            : []),
          ...(r.shareDigest
            ? [
                {
                  Delete: {
                    TableName: ledger,
                    Key: { id: "share:" + r.shareDigest },
                  },
                },
              ]
            : []),
        ],
      }),
    );
    if (r.shareDigest) {
      await clear("shared/" + r.shareDigest + "/");
      await clear(shareRoot(r, r.shareDigest));
    }
    return { token: hash ? token : null, ...stats };
  }
  if (op === "editRecipe") {
    const v = z
      .object({
        revision: z.number().int(),
        title: z.string().trim().min(1).max(100).optional(),
        correction: z
          .object({
            id: z.string(),
            value: z.number().positive().max(1e6),
            unit,
          })
          .optional(),
      })
      .parse(input);
    if (v.revision !== r.revision)
      throw Error("Recipe changed. Reload before saving.");
    let confirmedLine: string | undefined,
      before: string | undefined,
      confirmedValue: string | undefined;
    if (v.title) r.doc.title = v.title;
    if (v.correction) {
      const i = r.doc.ingredients.find((i) => i.id === v.correction?.id);
      if (!i) throw Error("Ingredient unavailable");
      before = i.confirmed
        ? i.confirmed.value + " " + i.confirmed.unit
        : i.estimate.low + "–" + i.estimate.high + " " + i.estimate.unit;
      confirmedValue = v.correction.value + " " + v.correction.unit;
      confirmedLine = i.name + " confirmed as " + confirmedValue;
      i.confirmed = {
        value: v.correction.value,
        unit: v.correction.unit,
        by: "family",
        name: actor,
        at: new Date().toISOString(),
      };
      const evidence = (i.evidence ?? []).filter((e) => e.kind !== "family");
      i.evidence = [
        ...evidence,
        { kind: "family", by: actor, at: i.confirmed.at },
      ];
    }
    await db.send(
      new TransactWriteCommand({
        TransactItems: [
          ...(family ? [familyGuard(family)] : []),
          {
            Update: {
              TableName: table,
              Key: { id },
              UpdateExpression:
                "SET doc=:doc,title=:t,revision=:next,updatedAt=:at",
              ConditionExpression: "revision=:prev AND #s=:ready",
              ExpressionAttributeNames: { "#s": "status" },
              ExpressionAttributeValues: {
                ":doc": RecipeDocSchema.parse(r.doc),
                ":t": r.doc.title,
                ":next": r.revision + 1,
                ":prev": r.revision,
                ":ready": "READY",
                ":at": new Date().toISOString(),
              },
            },
          },
          audit(
            id,
            actor,
            confirmedLine ?? "Renamed the recipe to " + r.doc.title,
            confirmedLine ? { before, after: confirmedValue } : {},
          ),
        ],
      }),
    );
    const confirmed = r.doc.ingredients.find((i) => i.id === v.correction?.id);
    const term = confirmed?.said ? termOf(confirmed.said.text) : undefined;
    if (confirmed?.confirmed && term && r.familyId && r.cookId)
      await recordAndaaz(r.familyId, {
        cookId: r.cookId,
        term,
        ingredientClass: classify(confirmed.name),
        value: confirmed.confirmed.value,
        unit: confirmed.confirmed.unit,
        at: confirmed.confirmed.at,
        example: confirmed.name,
      }).catch((e) =>
        log.warn("Dictionary update skipped", {
          recipeId: id,
          error: String(e),
        }),
      );
    return { saved: true };
  }
  throw Error("Unsupported operation");
}

export async function handler(event: unknown) {
  try {
    if (
      event &&
      typeof event === "object" &&
      "task" in event &&
      event.task === "eraseBatch" &&
      !("fieldName" in event)
    ) {
      const input = z
        .object({
          owner: z.string().regex(/^[a-zA-Z0-9-]{1,128}$/),
          cursor: z.record(z.string(), z.unknown()).nullish(),
        })
        .parse(event);
      return eraseBatch(input.owner, input.cursor ?? undefined);
    }
    return await handleRequest(event);
  } catch (error) {
    if (error instanceof z.ZodError)
      throw Error(
        "Some notebook details were invalid. Check the fields and try again.",
      );
    if (error instanceof Error && "$metadata" in error) {
      log.error("AWS request failed", { serviceError: error.name });
      if (error.name === "ConditionalCheckFailedException")
        throw Error("This recipe changed. Reload and try again.");
      throw Error(
        "The notebook service could not finish this request. Please retry.",
      );
    }
    throw error;
  }
}
