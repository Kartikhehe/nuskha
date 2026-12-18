"use client";
import { useEffect, useState } from "react";
import { z } from "zod";
import { familyInfo, familyDetail } from "@/lib/family";
import { request, message } from "@/lib/client";
import type { Notebook } from "@/lib/view";
export function FamilyRecipe({
  book,
  reload,
}: {
  book: Notebook;
  reload: () => Promise<void>;
}) {
  const [families, setFamilies] = useState<z.infer<typeof familyInfo>[]>([]),
    [family, setFamily] = useState<z.infer<typeof familyDetail>>(),
    [cook, setCook] = useState(""),
    [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false);
  const [events, setEvents] =
    useState<{ at: string; actor: string; action: string }[]>();
  useEffect(() => {
    if (!book.familyId && book.role === "owner")
      request("listFamilies", {}, z.array(familyInfo))
        .then((f) => setFamilies(f.filter((x) => x.role === "owner")))
        .catch((e) => setNotice(message(e)));
  }, [book.familyId, book.role]);
  async function select(id: string) {
    setBusy(true);
    setCook("");
    try {
      setFamily(
        id
          ? await request("getFamily", { familyId: id }, familyDetail)
          : undefined,
      );
    } catch (e) {
      setNotice(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="panel stack">
      {book.role === "owner" && !book.familyId && families.length > 0 && (
        <form
          className="stack"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!family) return;
            setBusy(true);
            try {
              await request(
                "assignFamily",
                { id: book.id, familyId: family.id, cookId: cook || undefined },
                z.object({ saved: z.boolean() }),
              );
              await reload();
            } catch (e) {
              setNotice(message(e));
            } finally {
              setBusy(false);
            }
          }}
        >
          <label>
            Add recipe to a family
            <select
              disabled={busy}
              value={family?.id ?? ""}
              onChange={(e) => void select(e.target.value)}
            >
              <option value="">Choose a family</option>
              {families.map((f) => (
                <option value={f.id} key={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          </label>
          {family && (
            <label>
              Cook
              <select value={cook} onChange={(e) => setCook(e.target.value)}>
                <option value="">Keep {book.cookName}</option>
                {family.cooks.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <button className="secondary" disabled={busy || !family}>
            Add to family shelf
          </button>
        </form>
      )}
      <details
        onToggle={(e) => {
          if (e.currentTarget.open)
            void request(
              "recipeHistory",
              { id: book.id },
              z.array(
                z.object({
                  at: z.string(),
                  actor: z.string(),
                  action: z.string(),
                }),
              ),
            )
              .then(setEvents)
              .catch((e) => setNotice(message(e)));
        }}
      >
        <summary>Recipe history</summary>
        {events?.length ? (
          events.map((ev, i) => (
            <p key={i}>
              {ev.action} · {ev.actor} · {new Date(ev.at).toLocaleDateString()}
            </p>
          ))
        ) : (
          <p>{events ? "No changes recorded yet." : "Opening history…"}</p>
        )}
      </details>
      <p role="status">{notice}</p>
    </div>
  );
}
