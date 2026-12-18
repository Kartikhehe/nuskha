"use client";
import { useCallback, useEffect, useState } from "react";
import { z } from "zod";
import { AuthGate } from "@/components/AuthGate";
import { familyDetail, familyInfo, roleSchema } from "@/lib/family";
import { request, message } from "@/lib/client";
import { features } from "@/config/features";
import { KitchenKit } from "@/components/KitchenKit";
import Link from "next/link";
type Family = z.infer<typeof familyDetail>;
function FamilySpace() {
  const [list, setList] = useState<z.infer<typeof familyInfo>[]>([]),
    [selected, setSelected] = useState(""),
    [family, setFamily] = useState<Family>(),
    [token, setToken] = useState(() =>
      typeof window === "undefined"
        ? ""
        : (new URLSearchParams(window.location.hash.slice(1)).get("invite") ??
          ""),
    ),
    [invite, setInvite] = useState(""),
    [busy, setBusy] = useState(false),
    [notice, setNotice] = useState("");
  const reload = useCallback(async (id?: string) => {
    const families = await request("listFamilies", {}, z.array(familyInfo));
    setList(families);
    const key = id || families[0]?.id || "";
    setSelected(key);
    setFamily(
      key
        ? await request("getFamily", { familyId: key }, familyDetail)
        : undefined,
    );
  }, []);
  useEffect(() => {
    void Promise.resolve()
      .then(() => reload())
      .catch((e) => setNotice(message(e)));
  }, [reload]);
  async function run(fn: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setNotice("");
    try {
      await fn();
    } catch (e) {
      setNotice(message(e));
    } finally {
      setBusy(false);
    }
  }
  const create =
    (joining: boolean) => (e: React.FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      const v = Object.fromEntries(new FormData(e.currentTarget));
      void run(async () => {
        const r = await request(
          joining ? "acceptInvite" : "createFamily",
          { ...v, ...(joining && { token }) },
          z.object({ id: z.uuid() }),
        );
        if (joining) {
          setToken("");
          history.replaceState(null, "", location.pathname);
        }
        setInvite("");
        await reload(r.id);
        setNotice(joining ? "You joined the family." : "Family space created.");
      });
    };
  const change = async (
    op: "changeMember" | "addCook" | "revokeInvite",
    args: object,
  ) => {
    await request(
      op,
      { familyId: selected, ...args },
      z.object({ saved: z.boolean() }),
    );
    await reload(selected);
    setNotice("Family space updated.");
  };
  return (
    <section className="page narrow stack">
      <p className="eyebrow">PARIVAAR</p>
      <h1>Family spaces.</h1>
      <p>
        Keep a shared shelf, learn from your cooks and choose who can change a
        recipe.
      </p>
      {token && (
        <form className="panel stack" onSubmit={create(true)}>
          <h2>Join this family</h2>
          <label>
            Your name in this family
            <input name="displayName" maxLength={80} required />
          </label>
          <button className="btn" disabled={busy}>
            Accept invitation
          </button>
        </form>
      )}
      <details className="panel" open={!list.length && !token}>
        <summary>Create a family space</summary>
        <form className="stack" onSubmit={create(false)}>
          <label>
            Family name
            <input required name="name" maxLength={80} />
          </label>
          <label>
            Your name in this family
            <input required name="displayName" maxLength={80} />
          </label>
          <button className="btn" disabled={busy}>
            Create space
          </button>
        </form>
      </details>
      {list.length > 0 && (
        <label>
          Family space
          <select
            value={selected}
            disabled={busy}
            onChange={(e) => {
              const id = e.target.value;
              setInvite("");
              void run(() => reload(id));
            }}
          >
            {list.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>
        </label>
      )}
      {family && (
        <>
          <section className="panel stack">
            <h2>{family.name}</h2>
            <p>Your role · {family.role}</p>
            <h3>Family members</h3>
            {family.members.map((m) => (
              <div className="row" key={m.id}>
                <strong>{m.label}</strong>
                {family.role === "owner" ? (
                  <>
                    <select
                      aria-label={"Role for " + m.label}
                      value={m.role}
                      disabled={busy}
                      onChange={(e) =>
                        void run(() =>
                          change("changeMember", {
                            memberId: m.id,
                            role: e.target.value,
                          }),
                        )
                      }
                    >
                      {roleSchema.options.map((r) => (
                        <option key={r}>{r}</option>
                      ))}
                    </select>
                    <button
                      className="secondary"
                      disabled={busy}
                      onClick={() => {
                        if (confirm("Remove " + m.label + " from this family?"))
                          void run(() =>
                            change("changeMember", {
                              memberId: m.id,
                              role: null,
                            }),
                          );
                      }}
                    >
                      Remove
                    </button>
                  </>
                ) : (
                  <span>{m.role}</span>
                )}
              </div>
            ))}
          </section>
          {family.role === "owner" && (
            <section className="panel stack">
              <h2>Invite someone</h2>
              <p>
                Viewers can cook. Editors can also correct measures and text.
                Owners manage membership, sharing and deletion.
              </p>
              <form
                className="row"
                onSubmit={(e) => {
                  e.preventDefault();
                  const role = new FormData(e.currentTarget).get("role");
                  void run(async () => {
                    const r = await request(
                      "createInvite",
                      { familyId: selected, role },
                      z.object({ token: z.string() }),
                    );
                    setInvite(
                      location.origin + "/app/family/#invite=" + r.token,
                    );
                    await reload(selected);
                  });
                }}
              >
                <label>
                  Invitation role
                  <select name="role" defaultValue="viewer">
                    {roleSchema.options.map((r) => (
                      <option key={r}>{r}</option>
                    ))}
                  </select>
                </label>
                <button disabled={busy} className="btn">
                  Create invitation
                </button>
              </form>
              {invite && (
                <label>
                  Single-use link · valid for seven days
                  <input
                    readOnly
                    value={invite}
                    onFocus={(e) => e.target.select()}
                  />
                </label>
              )}
              {family.invites.map((i) => (
                <div className="row" key={i.id}>
                  <span>
                    {i.role} · expires{" "}
                    {new Date(i.expires * 1000).toLocaleDateString()}
                  </span>
                  <button
                    className="secondary"
                    disabled={busy}
                    onClick={() =>
                      void run(async () => {
                        await change("revokeInvite", { id: i.id });
                        setInvite("");
                      })
                    }
                  >
                    Revoke
                  </button>
                </div>
              ))}
            </section>
          )}
          <section className="panel stack">
            <h2>Family cooks</h2>
            {family.cooks.length ? (
              family.cooks.map((c) => (
                <p key={c.id}>
                  {c.name} · {c.relation}
                </p>
              ))
            ) : (
              <p>Add the people whose cooking you want to preserve.</p>
            )}
            {family.role === "owner" && (
              <form
                className="stack"
                onSubmit={(e) => {
                  e.preventDefault();
                  const form = e.currentTarget,
                    data = new FormData(form);
                  void run(async () => {
                    await change("addCook", {
                      name: data.get("name"),
                      relation: data.get("relation"),
                      languages: data.getAll("languages"),
                    });
                    form.reset();
                  });
                }}
              >
                <label>
                  Cook’s name
                  <input name="name" maxLength={80} required />
                </label>
                <label>
                  Relation
                  <input name="relation" maxLength={50} required />
                </label>
                <label>
                  <input
                    type="checkbox"
                    name="languages"
                    value="hi-IN"
                    defaultChecked
                  />{" "}
                  Hindi
                </label>
                <label>
                  <input
                    type="checkbox"
                    name="languages"
                    value="en-IN"
                    defaultChecked
                  />{" "}
                  English
                </label>
                <button className="secondary" disabled={busy}>
                  Add cook
                </button>
              </form>
            )}
            {features.andaaz && family.cooks.length > 0 && (
              <Link
                className="text-link"
                href={"/app/family/" + family.id + "/dictionary"}
              >
                Open the family measuring dictionary
              </Link>
            )}
            {features.cookbook && (
              <Link
                className="text-link"
                href={"/app/family/" + family.id + "/book"}
              >
                Print the family cookbook
              </Link>
            )}
          </section>
          {features.andaaz && (
            <KitchenKit
              key={family.id}
              kit={family.kit}
              editable={family.role !== "viewer"}
              busy={busy}
              save={(kit) =>
                run(async () => {
                  await request(
                    "saveKit",
                    { familyId: selected, kit },
                    z.object({ saved: z.boolean() }),
                  );
                  await reload(selected);
                  setNotice("Kitchen kit saved. New recordings will use it.");
                })
              }
            />
          )}
        </>
      )}
      <p role="status">{notice}</p>
    </section>
  );
}
export default function Page() {
  return (
    <AuthGate>
      {features.family ? (
        <FamilySpace />
      ) : (
        <p>Family spaces are unavailable.</p>
      )}
    </AuthGate>
  );
}
