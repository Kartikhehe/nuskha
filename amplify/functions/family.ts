import { randomBytes, randomUUID, createHash } from "node:crypto";
import {
  GetCommand,
  QueryCommand,
  TransactWriteCommand,
  type TransactWriteCommandInput,
} from "@aws-sdk/lib-dynamodb";
import { z } from "zod";
import { db, ledger, type Row } from "./db";
import { roleAllows, roleSchema, type FamilyRole } from "../../src/lib/family";
import {
  EntrySchema,
  KitSchema,
  updateEntry,
  type AndaazEntry,
  type IngredientClass,
  type Kit,
} from "../../src/lib/andaaz";
type Write = NonNullable<TransactWriteCommandInput["TransactItems"]>[number];
type Member = { id: string; label: string; role: FamilyRole };
type Invite = {
  id: string;
  role: FamilyRole;
  expires: number;
  createdBy: string;
};
type Cook = { id: string; name: string; relation: string; languages: string[] };
type Family = {
  id: string;
  key: string;
  name: string;
  revision: number;
  members: Member[];
  invites: Invite[];
  cooks: Cook[];
  kit?: Kit;
};
const hash = (token: string) =>
  createHash("sha256").update(token).digest("hex");
const read = async (id: string) =>
  (
    await db.send(
      new GetCommand({ TableName: ledger, Key: { id }, ConsistentRead: true }),
    )
  ).Item;
export const readFamily = async (id: string) =>
  (await read("family:" + id)) as Family | undefined;
const put = (Item: Record<string, unknown>): Write => ({
  Put: { TableName: ledger, Item },
});
const del = (id: string): Write => ({
  Delete: { TableName: ledger, Key: { id } },
});
const tx = (TransactItems: Write[]) =>
  db.send(new TransactWriteCommand({ TransactItems }));
const edge = (f: string, m: string) => "member:" + f + ":" + m;
const membership = (f: string, m: string) =>
  put({ id: edge(f, m), scopeKey: "member:" + m, rank: f, familyId: f });
const now = () => Math.floor(Date.now() / 1000);
function update(f: Family): Write {
  return {
    Put: {
      TableName: ledger,
      Item: { ...f, revision: f.revision + 1 },
      ConditionExpression: "revision=:expected",
      ExpressionAttributeValues: { ":expected": f.revision },
    },
  };
}
export const familyGuard = (f: Family): Write => ({
  ConditionCheck: {
    TableName: ledger,
    Key: { id: f.id },
    ConditionExpression: "revision=:expected",
    ExpressionAttributeValues: { ":expected": f.revision },
  },
});
export const getRole = (f: Family | undefined, owner: string) =>
  f?.members.find((m) => m.id === owner)?.role;
export function audit(
  scope: string,
  actor: string,
  action: string,
  extra: Record<string, unknown> = {},
): Write {
  const at = new Date().toISOString(),
    id = randomUUID();
  return put({
    id: "audit:" + id,
    scopeKey: "history:" + scope,
    rank: at + "#" + id,
    at,
    actor,
    action,
    ...extra,
  });
}
async function scoped(scopeKey: string) {
  const items = [];
  let cursor: Record<string, unknown> | undefined;
  do {
    const page = await db.send(
      new QueryCommand({
        TableName: ledger,
        IndexName: "byScope",
        KeyConditionExpression: "scopeKey=:s",
        ExpressionAttributeValues: { ":s": scopeKey },
        ScanIndexForward: false,
        ExclusiveStartKey: cursor,
      }),
    );
    items.push(...(page.Items ?? []));
    cursor = page.LastEvaluatedKey;
  } while (cursor);
  return items;
}
export async function myFamilies(user: string) {
  const families = await Promise.all(
    (await scoped("member:" + user)).map((r) => readFamily(r.familyId)),
  );
  return families.flatMap((f) => {
    const role = getRole(f, user);
    return f && role ? [{ id: f.key, name: f.name, role }] : [];
  });
}
export async function recipeAccess(r: Row, user: string) {
  if (!r.familyId)
    return {
      role: r.owner === user ? ("owner" as const) : undefined,
      family: undefined,
    };
  const family = await readFamily(r.familyId);
  return { role: getRole(family, user), family };
}
export async function history(scope: string) {
  return (await scoped("history:" + scope))
    .slice(0, 100)
    .map(({ at, actor, action }) => ({ at, actor, action }));
}
export const familyOperations = [
  "listFamilies",
  "createFamily",
  "getFamily",
  "createInvite",
  "acceptInvite",
  "revokeInvite",
  "changeMember",
  "addCook",
  "saveKit",
  "getDictionary",
];
const entryId = (f: string, cook: string, cls: string, term: string) =>
  "andaaz:" + f + ":" + cook + ":" + cls + ":" + term;

/** Read every learned measure for a family, optionally for one cook. */
export async function dictionary(familyId: string, cookId?: string) {
  return (await scoped("dict:" + familyId))
    .map((item) => EntrySchema.safeParse(item))
    .flatMap((r) => (r.success ? [r.data] : []))
    .filter((e) => !cookId || e.cookId === cookId);
}

/**
 * Fold a confirmed amount into the cook's dictionary. Conflicting writes are
 * retried from a fresh read; an incomparable unit leaves the entry alone.
 */
export async function recordAndaaz(
  familyId: string,
  next: Parameters<typeof updateEntry>[1],
) {
  const id = entryId(familyId, next.cookId, next.ingredientClass, next.term);
  for (let attempt = 0; attempt < 3; attempt++) {
    const current = await read(id);
    const parsed = current ? EntrySchema.safeParse(current) : undefined;
    const entry = updateEntry(parsed?.success ? parsed.data : undefined, next);
    if (!entry) return undefined;
    try {
      await db.send(
        new TransactWriteCommand({
          TransactItems: [
            {
              Put: {
                TableName: ledger,
                Item: {
                  ...entry,
                  id,
                  familyId,
                  scopeKey: "dict:" + familyId,
                  rank: next.cookId + "#" + next.term,
                },
                ConditionExpression: current
                  ? "n=:n"
                  : "attribute_not_exists(id)",
                ...(current && {
                  ExpressionAttributeValues: { ":n": current.n },
                }),
              },
            },
          ],
        }),
      );
      return entry;
    } catch (e) {
      if (!(e instanceof Error && e.name === "TransactionCanceledException"))
        throw e;
    }
  }
  return undefined;
}
export type { AndaazEntry, IngredientClass };
export async function familyRequest(op: string, input: unknown, user: string) {
  if (op === "listFamilies") return myFamilies(user);
  if (op === "createFamily") {
    const v = z
      .object({
        name: z.string().trim().min(1).max(80),
        displayName: z.string().trim().min(1).max(80),
      })
      .parse(input);
    const key = randomUUID(),
      f: Family = {
        id: "family:" + key,
        key,
        name: v.name,
        revision: 0,
        members: [{ id: user, label: v.displayName, role: "owner" }],
        invites: [],
        cooks: [],
      };
    await tx([
      put(f),
      membership(key, user),
      audit(key, v.displayName, "Created family space"),
    ]);
    return { id: key };
  }
  if (op === "acceptInvite") {
    const v = z
      .object({
        token: z.string().regex(/^[\w-]{43}$/),
        displayName: z.string().trim().min(1).max(80),
      })
      .parse(input);
    const id = hash(v.token),
      mapping = await read("invite:" + id);
    const f = mapping ? await readFamily(mapping.familyId) : undefined,
      invite = f?.invites.find((i) => i.id === id && i.expires > now());
    if (!f || !invite) throw Error("This invitation is unavailable.");
    if (getRole(f, user)) throw Error("You already belong to this family.");
    if (f.members.length >= 50) throw Error("This family space is full.");
    f.invites = f.invites.filter((i) => i.id !== id);
    f.members.push({ id: user, label: v.displayName, role: invite.role });
    await tx([
      update(f),
      del("invite:" + id),
      membership(f.key, user),
      audit(f.key, v.displayName, "Joined as " + invite.role),
    ]);
    return { id: f.key };
  }
  const { familyId } = z.object({ familyId: z.uuid() }).parse(input),
    f = await readFamily(familyId),
    role = getRole(f, user);
  if (!f || !role) throw Error("Family space unavailable.");
  const actor = f.members.find((m) => m.id === user)!.label;
  if (op === "getFamily")
    return {
      id: f.key,
      name: f.name,
      role,
      members: f.members,
      invites:
        role === "owner"
          ? f.invites
              .filter((i) => i.expires > now())
              .map(({ id, role, expires }) => ({ id, role, expires }))
          : [],
      cooks: f.cooks,
      kit: f.kit,
    };
  if (op === "getDictionary")
    return (await dictionary(f.key)).map((e) => ({
      ...e,
      cook: f.cooks.find((c) => c.id === e.cookId)?.name ?? "Family cook",
      relation: f.cooks.find((c) => c.id === e.cookId)?.relation ?? "",
    }));
  if (op === "saveKit") {
    if (!roleAllows(role, "edit"))
      throw Error("Only an owner or editor can change the kitchen kit.");
    f.kit = KitSchema.parse((input as { kit?: unknown }).kit);
    await tx([update(f), audit(f.key, actor, "Updated the kitchen kit")]);
    return { saved: true };
  }
  if (!roleAllows(role, "manage"))
    throw Error("Only a family owner can do that.");
  if (op === "createInvite") {
    const { role } = z.object({ role: roleSchema }).parse(input);
    f.invites = f.invites.filter((i) => i.expires > now());
    if (f.invites.length >= 20)
      throw Error("Revoke an open invitation before creating another.");
    const token = randomBytes(32).toString("base64url"),
      id = hash(token),
      expires = now() + 7 * 86400;
    f.invites.push({ id, role, expires, createdBy: user });
    await tx([
      update(f),
      put({ id: "invite:" + id, familyId, expiresAt: expires }),
      audit(f.key, actor, "Invited a " + role),
    ]);
    return { token };
  }
  if (op === "revokeInvite") {
    const { id } = z
      .object({ id: z.string().regex(/^[a-f0-9]{64}$/) })
      .parse(input);
    if (!f.invites.some((i) => i.id === id))
      throw Error("Invitation unavailable.");
    f.invites = f.invites.filter((i) => i.id !== id);
    await tx([
      update(f),
      del("invite:" + id),
      audit(f.key, actor, "Revoked an invitation"),
    ]);
    return { saved: true };
  }
  if (op === "addCook") {
    const v = z
      .object({
        name: z.string().trim().min(1).max(80),
        relation: z.string().trim().min(1).max(50),
        languages: z
          .array(z.enum(["hi-IN", "en-IN"]))
          .min(1)
          .max(2),
      })
      .parse(input);
    if (f.cooks.length >= 100)
      throw Error("This family has reached its cook limit.");
    f.cooks.push({ id: randomUUID(), ...v });
    await tx([update(f), audit(f.key, actor, "Added cook " + v.name)]);
    return { saved: true };
  }
  const v = z
    .object({ memberId: z.string().max(128), role: roleSchema.nullable() })
    .parse(input);
  const m = f.members.find((m) => m.id === v.memberId);
  if (!m) throw Error("Member unavailable.");
  if (
    m.role === "owner" &&
    v.role !== "owner" &&
    f.members.filter((m) => m.role === "owner").length === 1
  )
    throw Error("Leave at least one family owner.");
  const old = m.label;
  if (v.role) m.role = v.role;
  else f.members = f.members.filter((m) => m.id !== v.memberId);
  await tx([
    update(f),
    ...(!v.role ? [del(edge(f.key, v.memberId))] : []),
    audit(
      f.key,
      actor,
      v.role ? "Changed " + old + " to " + v.role : "Removed " + old,
    ),
  ]);
  return { saved: true };
}
export async function removeMemberships(user: string) {
  for (const ref of await myFamilies(user)) {
    const f = await readFamily(ref.id);
    if (!f || !getRole(f, user)) continue;
    f.members = f.members.filter((m) => m.id !== user);
    const revoke = f.invites.filter(
      (i) => i.createdBy === user || !f.members.length,
    );
    f.invites = f.invites.filter((i) => !revoke.includes(i));
    if (f.members.length && !f.members.some((m) => m.role === "owner"))
      f.members[0].role = "owner";
    await tx([
      f.members.length
        ? update(f)
        : {
            Delete: {
              TableName: ledger,
              Key: { id: f.id },
              ConditionExpression: "revision=:r",
              ExpressionAttributeValues: { ":r": f.revision },
            },
          },
      del(edge(f.key, user)),
      ...revoke.map((i) => del("invite:" + i.id)),
    ]);
    if (!f.members.length)
      for (const e of await dictionary(f.key))
        await tx([del(entryId(f.key, e.cookId, e.ingredientClass, e.term))]);
  }
}
