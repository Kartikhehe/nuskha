"use client";
import { useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { z } from "zod";
import QRCode from "qrcode";
import { Printer } from "lucide-react";
import { AuthGate } from "./AuthGate";
import { amount, type Ingredient } from "./reader/parts";
import { bookSchema, cardSchema, message, request } from "@/lib/client";
import { familyInfo } from "@/lib/family";
import type { Notebook } from "@/lib/view";

/** Plain text for the printed page, where chips and colour may not print. */
function measure(i: Ingredient) {
  const c = i.confirmed,
    e = i.estimate;
  if (c) return amount(c.value) + " " + c.unit;
  return (
    "about " +
    amount(e.low) +
    (e.high !== e.low ? "–" + amount(e.high) : "") +
    " " +
    e.unit
  );
}
const clock = (t: number) =>
  Math.floor(t / 60) + ":" + String(Math.floor(t % 60)).padStart(2, "0");

/** A QR code drawn in the browser; the link never leaves the page. */
function Qr({ url, label }: { url: string; label: string }) {
  const [src, setSrc] = useState("");
  useEffect(() => {
    let live = true;
    QRCode.toDataURL(url, {
      margin: 1,
      width: 160,
      errorCorrectionLevel: "M",
      color: { dark: "#2b1d14", light: "#ffffff" },
    }).then((s) => live && setSrc(s));
    return () => {
      live = false;
    };
  }, [url]);
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img className="qr" src={src} width={80} height={80} alt={label} />
  ) : (
    <span className="qr" aria-hidden="true" />
  );
}

function Recipe({
  book,
  link,
}: {
  book: Notebook;
  link: (t: number) => string;
}) {
  const doc = book.doc!;
  const cook = book.cookRelation || book.cookName;
  const byId = new Map(doc.ingredients.map((i) => [i.id, i]));
  const hero = doc.steps
    .map((s) => s.cue?.readyFrameKey)
    .find((k) => k && book.images[k]);
  return (
    <>
      <article className="book-page">
        <p className="eyebrow">{cook}’s recipe</p>
        <h2>
          {doc.title}
          {doc.titleHi && <span lang="hi"> · {doc.titleHi}</span>}
        </h2>
        <p className="book-summary">{doc.summary}</p>
        <p className="book-meta">
          Serves {doc.servings}
          {doc.totalMinutes ? " · about " + doc.totalMinutes + " minutes" : ""}
        </p>
        {hero && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            className="book-hero"
            src={book.images[hero]}
            alt={"How " + doc.title + " looks when it is ready"}
          />
        )}
        <h3>Ingredients</h3>
        <ul className="book-ingredients">
          {doc.ingredients.map((i) => (
            <li key={i.id}>
              <span>{i.name}</span>
              <span className="dots" aria-hidden="true" />
              <span>{measure(i)}</span>
            </li>
          ))}
        </ul>
        <p className="book-legend">
          “about” means the amount was estimated from the video and not yet
          confirmed by the family.
        </p>
      </article>
      <article className="book-page">
        <h3>Method · {doc.title}</h3>
        <ol className="book-steps">
          {doc.steps.map((s) => {
            const cue =
              s.cue?.readyFrameKey && book.images[s.cue.readyFrameKey];
            return (
              <li key={s.id}>
                <div>
                  <p className="step-title">
                    {s.order}. {s.title}
                  </p>
                  <p>{s.instruction}</p>
                  {s.ingredientIds.length > 0 && (
                    <p className="book-uses">
                      Uses:{" "}
                      {s.ingredientIds
                        .map((id) => byId.get(id)?.name)
                        .filter(Boolean)
                        .join(", ")}
                    </p>
                  )}
                  {s.cue && (
                    <p className="book-cue">Ready when: {s.cue.caption}</p>
                  )}
                  {s.notes?.map((n) => (
                    <p key={n.at} className="book-note">
                      {n.by}: “{n.text}”
                    </p>
                  ))}
                </div>
                <figure>
                  {cue && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={cue} alt={"Ready cue for step " + s.order} />
                  )}
                  <Qr
                    url={link(s.tStart)}
                    label={
                      "QR code: watch step " +
                      s.order +
                      " in the video at " +
                      clock(s.tStart)
                    }
                  />
                  <figcaption>Scan to watch · {clock(s.tStart)}</figcaption>
                </figure>
              </li>
            );
          })}
        </ol>
      </article>
    </>
  );
}

function Book({
  title,
  subtitle,
  books,
  link,
  back,
  extra,
}: {
  title: string;
  subtitle: string;
  books: Notebook[];
  link: (b: Notebook, t: number) => string;
  back: React.ReactNode;
  extra?: React.ReactNode;
}) {
  return (
    <section className="page cookbook">
      <div className="book-tools">
        {back}
        <h1>Print the cookbook</h1>
        <p className="lede">
          One recipe on each spread, with the cook’s ready photos and a QR code
          on every step that opens the video at that moment. In the print
          dialog, choose A5 paper or “Save as PDF”.
        </p>
        {extra}
        <button className="btn" onClick={() => window.print()}>
          <Printer size={16} /> Print or save as PDF
        </button>
      </div>
      <div className="book">
        <article className="book-page book-cover">
          <p className="eyebrow">NUSKHA</p>
          <h2>{title}</h2>
          <p>{subtitle}</p>
          <ol className="book-contents">
            {books.map((b) => (
              <li key={b.id}>
                {b.doc!.title}{" "}
                <span className="muted">· {b.cookRelation || b.cookName}</span>
              </li>
            ))}
          </ol>
          <p className="book-colophon">
            Made from family cooking videos. Amounts marked “about” are
            estimates; ask the cook.
          </p>
        </article>
        {books.map((b) => (
          <Recipe key={b.id} book={b} link={(t) => link(b, t)} />
        ))}
      </div>
    </section>
  );
}

const cards = z.array(cardSchema);
const subscribe = () => () => {};

function FamilyBook({ familyId }: { familyId: string }) {
  const [books, setBooks] = useState<Notebook[]>(),
    [name, setName] = useState(""),
    [error, setError] = useState(""),
    [links, setLinks] = useState<Record<string, string>>({}),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    Promise.all([
      request("getFamily", { familyId }, familyInfo),
      request("shelf", {}, cards),
    ])
      .then(async ([family, shelf]) => {
        setName(family.name);
        const ready = shelf.filter(
          (c) => c.familyId === familyId && c.status === "READY",
        );
        const opened = await Promise.all(
          ready.map((c) => request("openRecipe", { id: c.id }, bookSchema)),
        );
        setBooks(opened.filter((b) => b.doc));
      })
      .catch((e) => setError(message(e)));
  }, [familyId]);
  const shareable = (books ?? []).filter(
    (b) => b.role === "owner" && b.purposes?.family !== false,
  );
  async function makePublic() {
    if (
      !window.confirm(
        "Create a family link for each of your recipes in this book? The links do not expire until you revoke them, they include the recording, and anyone holding the printed book can open them. Any existing family link for these recipes is replaced.",
      )
    )
      return;
    setBusy(true);
    setError("");
    try {
      const made: Record<string, string> = {};
      for (const b of shareable) {
        const clips = !b.videoRemoved && b.purposes?.keepVideo !== false;
        const r = await request(
          "createShareLink",
          { id: b.id, days: 0, clips },
          z.object({ token: z.string() }),
        );
        made[b.id] = location.origin + "/r/" + r.token;
      }
      setLinks(made);
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  if (error)
    return (
      <p className="page" role="alert">
        {error}
      </p>
    );
  if (!books)
    return (
      <p className="page" role="status">
        Opening the family’s recipes…
      </p>
    );
  const back = (
    <Link className="text-link" href="/app/family">
      ← {name || "Family"}
    </Link>
  );
  if (!books.length)
    return (
      <section className="page narrow">
        {back}
        <h1>No finished recipes yet.</h1>
        <p>Add a family recording first. Finished recipes appear here.</p>
      </section>
    );
  return (
    <Book
      title={name + " ki Rasoi"}
      subtitle={
        books.length === 1
          ? "1 family recipe"
          : books.length + " family recipes"
      }
      books={books}
      back={back}
      link={(b, t) =>
        (links[b.id] ?? location.origin + "/recipe/" + b.id) +
        "#t=" +
        Math.floor(t)
      }
      extra={
        <div className="panel book-access">
          {Object.keys(links).length ? (
            <p role="status">
              The QR codes for your recipes now open without signing in.
            </p>
          ) : (
            <p>
              The QR codes open the recipe for family members who are signed in.
            </p>
          )}
          {shareable.length > 0 && !Object.keys(links).length && (
            <button
              className="secondary"
              disabled={busy}
              onClick={() => void makePublic()}
            >
              {busy
                ? "Blurring faces and making links…"
                : "Make the QR codes work without signing in"}
            </button>
          )}
        </div>
      }
    />
  );
}

export function FamilyCookbook() {
  const id = useSyncExternalStore(
    subscribe,
    () => location.pathname.split("/").filter(Boolean)[2] ?? "",
    () => "",
  );
  return (
    <AuthGate>
      {/^[0-9a-f-]{36}$/.test(id) ? (
        <FamilyBook familyId={id} />
      ) : (
        <p className="page">Choose a family first.</p>
      )}
    </AuthGate>
  );
}

/** The public sample as a one-recipe cookbook, for anyone to try printing. */
export function SampleCookbook() {
  const [book, setBook] = useState<Notebook>(),
    [error, setError] = useState("");
  useEffect(() => {
    fetch("/sample/recipe.json")
      .then(async (r) => bookSchema.parse(await r.json()))
      .then(setBook)
      .catch((e) => setError(message(e)));
  }, []);
  if (error)
    return (
      <p className="page" role="alert">
        {error}
      </p>
    );
  if (!book)
    return (
      <p className="page" role="status">
        Opening the sample…
      </p>
    );
  return (
    <Book
      title="Sample family cookbook"
      subtitle="One recipe from a public, openly licensed cooking video"
      books={[book]}
      back={
        <Link className="text-link" href="/sample">
          ← Sample recipe
        </Link>
      }
      link={(_, t) => location.origin + "/sample/#t=" + Math.floor(t)}
    />
  );
}
