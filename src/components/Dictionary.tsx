"use client";
import { useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { z } from "zod";
import { BookOpen } from "lucide-react";
import { AuthGate } from "./AuthGate";
import { request, message } from "@/lib/client";
import { EntrySchema } from "@/lib/andaaz";
import { familyDetail } from "@/lib/family";
import { amount } from "./reader/parts";

const entries = z.array(
  EntrySchema.extend({ cook: z.string(), relation: z.string() }),
);
const classNames: Record<string, string> = {
  fat: "ghee, oil and butter",
  sugar: "sugar and jaggery",
  spice: "salt and spices",
  liquid: "milk and water",
  flour: "flour, rice and grains",
  other: "everything else",
};
const subscribe = () => () => {};

function Glossary({ familyId }: { familyId: string }) {
  const [data, setData] = useState<z.infer<typeof entries>>(),
    [family, setFamily] = useState<z.infer<typeof familyDetail>>(),
    [error, setError] = useState("");
  useEffect(() => {
    Promise.all([
      request("getDictionary", { familyId }, entries),
      request("getFamily", { familyId }, familyDetail),
    ])
      .then(([d, f]) => {
        setData(d);
        setFamily(f);
      })
      .catch((e) => setError(message(e)));
  }, [familyId]);
  const cooks = [...new Set((data ?? []).map((e) => e.cookId))];
  return (
    <section className="page narrow dictionary">
      <Link className="text-link" href="/app/family">
        ← {family?.name ?? "Family"}
      </Link>
      <p className="eyebrow">
        <i /> THE FAMILY’S OWN MEASURES
      </p>
      <h1>
        Measuring dictionary<span lang="hi"> · अंदाज़ की किताब</span>
      </h1>
      <p className="lede">
        Every time someone in the family confirms an amount, or the cook answers
        by voice, her “thoda sa” gets a little more exact. After two
        confirmations Nuskha uses it for her next recording.
      </p>
      {error && <p role="alert">{error}</p>}
      {!data && !error && <p role="status">Opening the dictionary…</p>}
      {data && !data.length && (
        <div className="panel empty">
          <BookOpen size={36} />
          <h2>No measures learned yet.</h2>
          <p>
            Confirm a “thoda sa” or “ek mutthi” in a family recipe, or send the
            cook a Pucho link. Her answers start this book.
          </p>
        </div>
      )}
      {cooks.map((cookId) => {
        const mine = data!.filter((e) => e.cookId === cookId);
        return (
          <article key={cookId} className="dict-cook">
            <h2>
              {mine[0].relation || mine[0].cook}’s measures
              {mine[0].relation && mine[0].cook !== mine[0].relation && (
                <small> · {mine[0].cook}</small>
              )}
            </h2>
            <dl>
              {mine
                .sort((a, b) => b.n - a.n)
                .map((e) => (
                  <div
                    key={e.term + e.ingredientClass}
                    className={"dict-entry" + (e.n >= 2 ? " learned" : "")}
                  >
                    <dt>
                      <span className="term">{e.term}</span>{" "}
                      <span className="cls">
                        of {classNames[e.ingredientClass]}
                      </span>
                    </dt>
                    <dd>
                      <span className="measure">
                        ≈ {amount(e.mean)} {e.unit}
                      </span>
                      <span className="muted">
                        {" "}
                        · from {e.n} confirmation{e.n === 1 ? "" : "s"}
                        {e.examples?.length
                          ? " (" + e.examples.join(", ") + ")"
                          : ""}
                        {e.n < 2 &&
                          " · one more confirmation to start using it"}
                      </span>
                    </dd>
                  </div>
                ))}
            </dl>
          </article>
        );
      })}
    </section>
  );
}
export function Dictionary() {
  const id = useSyncExternalStore(
    subscribe,
    () => location.pathname.split("/").filter(Boolean)[2] ?? "",
    () => "",
  );
  return (
    <AuthGate>
      {/^[0-9a-f-]{36}$/.test(id) ? (
        <Glossary familyId={id} />
      ) : (
        <p className="page">Choose a family first.</p>
      )}
    </AuthGate>
  );
}
