import { AbortMultipartUploadCommand } from "@aws-sdk/client-s3";
import {
  DescribeExecutionCommand,
  SFNClient,
  StartExecutionCommand,
} from "@aws-sdk/client-sfn";
import {
  DeleteCommand,
  GetCommand,
  PutCommand,
  QueryCommand,
  ScanCommand,
} from "@aws-sdk/lib-dynamodb";
import { removeMemberships } from "./family";
import { randomUUID } from "node:crypto";
import {
  db,
  s3,
  ledger,
  table,
  bucket,
  clear,
  type Row,
  updateRow,
  readRow,
} from "./db";

const states = new SFNClient({});
export const erasureKey = (owner: string) => ({ id: "erase:" + owner });
export const admissionCheck = (owner: string) => ({
  ConditionCheck: {
    TableName: ledger,
    Key: erasureKey(owner),
    ConditionExpression: "attribute_not_exists(id)",
  },
});
export async function erasure(owner: string) {
  return (
    await db.send(
      new GetCommand({
        TableName: ledger,
        Key: erasureKey(owner),
        ConsistentRead: true,
      }),
    )
  ).Item;
}
export async function requestErasure(owner: string, username: string) {
  const machine = process.env.ERASURE_ARN!;
  let marker = await erasure(owner);
  if (marker) {
    try {
      const previous = await states.send(
        new DescribeExecutionCommand({
          executionArn:
            machine.replace(":stateMachine:", ":execution:") + ":" + marker.run,
        }),
      );
      if (previous.status === "RUNNING" || previous.status === "SUCCEEDED")
        return { accepted: true };
      const next = randomUUID();
      await db.send(
        new PutCommand({
          TableName: ledger,
          Item: { ...marker, run: next },
          ConditionExpression: "run=:prior",
          ExpressionAttributeValues: { ":prior": marker.run },
        }),
      );
      marker = { ...marker, run: next };
    } catch (e) {
      if (!(e instanceof Error && e.name === "ExecutionDoesNotExist")) throw e;
    }
  } else {
    marker = {
      ...erasureKey(owner),
      run: randomUUID(),
      requestedAt: new Date().toISOString(),
    };
    await db.send(
      new PutCommand({
        TableName: ledger,
        Item: marker,
        ConditionExpression: "attribute_not_exists(id)",
      }),
    );
  }
  try {
    await states.send(
      new StartExecutionCommand({
        stateMachineArn: machine,
        name: marker.run,
        input: JSON.stringify({ owner, username }),
      }),
    );
  } catch (e) {
    if (!(e instanceof Error && e.name === "ExecutionAlreadyExists")) throw e;
  }
  return { accepted: true };
}

export async function purgeRecipe(r: Row) {
  if (r.status !== "DELETING")
    await updateRow(r.id, { status: "DELETING" }, "#k0=:previous", {
      ":previous": r.status,
    });
  if (r.uploadId) {
    try {
      await s3.send(
        new AbortMultipartUploadCommand({
          Bucket: bucket,
          Key: r.videoKey,
          UploadId: r.uploadId,
        }),
      );
    } catch (e) {
      if (!(e instanceof Error && e.name === "NoSuchUpload")) throw e;
    }
  }
  for (const prefix of [
    r.root,
    "frames/" + r.owner + "/" + r.id + "/",
    "transcripts/" + r.owner + "/" + r.id + "/",
  ])
    await clear(prefix);
  if (r.shareDigest) await clear("shared/" + r.shareDigest + "/");
  if (r.shareDigest)
    await db.send(
      new DeleteCommand({
        TableName: ledger,
        Key: { id: "share:" + r.shareDigest },
      }),
    );
  for (const id of [
    "consent:" + r.id,
    ...(r.answerDigest ? ["answer:" + r.answerDigest] : []),
  ])
    await db.send(new DeleteCommand({ TableName: ledger, Key: { id } }));
  await db.send(
    new DeleteCommand({
      TableName: table,
      Key: { id: r.id },
      ConditionExpression: "#s=:deleting",
      ExpressionAttributeNames: { "#s": "status" },
      ExpressionAttributeValues: { ":deleting": "DELETING" },
    }),
  );
}

// Called only by the erasure state machine, never from an AppSync field.
export async function eraseBatch(
  owner: string,
  cursor?: Record<string, unknown>,
) {
  if (!(await erasure(owner))) throw Error("Erasure has not been requested");
  const rows = await db.send(
    new QueryCommand({
      TableName: table,
      IndexName: "byOwner",
      KeyConditionExpression: "#o=:owner",
      ExpressionAttributeNames: { "#o": "owner" },
      ExpressionAttributeValues: { ":owner": owner },
      Limit: 8,
    }),
  );
  if (rows.Items?.length) {
    for (const indexed of rows.Items as Row[]) {
      const item = await readRow(indexed.id);
      if (!item || item.owner !== owner) continue;
      if (item.executionArn) {
        try {
          const run = await states.send(
            new DescribeExecutionCommand({ executionArn: item.executionArn }),
          );
          if (run.status === "RUNNING") continue;
        } catch (e) {
          if (!(e instanceof Error && e.name === "ExecutionDoesNotExist"))
            throw e;
        }
      }
      await purgeRecipe(item);
    }
    return { done: false, cursor: null };
  }
  // A strongly consistent pass catches a very recent write ahead of the owner index.
  const remaining = await db.send(
    new ScanCommand({
      TableName: table,
      ConsistentRead: true,
      ExclusiveStartKey: cursor,
      Limit: 100,
      ProjectionExpression: "id",
      FilterExpression: "#o=:owner",
      ExpressionAttributeNames: { "#o": "owner" },
      ExpressionAttributeValues: { ":owner": owner },
    }),
  );
  if (remaining.Count) return { done: false, cursor: null };
  if (remaining.LastEvaluatedKey)
    return { done: false, cursor: remaining.LastEvaluatedKey };
  await removeMemberships(owner);
  for (const prefix of ["videos/", "frames/", "transcripts/"])
    await clear(prefix + owner + "/");
  await db.send(
    new DeleteCommand({ TableName: ledger, Key: { id: "profile:" + owner } }),
  );
  return { done: true, cursor: null };
}
