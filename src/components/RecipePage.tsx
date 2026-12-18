"use client";
import { useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { z } from "zod";
import { FamilyRecipe } from "./FamilyRecipe";
import { features } from "@/config/features";
import { AuthGate } from "./AuthGate";
import { Reader, type ReaderActions } from "./Reader";
import { askResultSchema } from "./reader/AskRecipe";
import { bookSchema, request, message } from "@/lib/client";
import type { Notebook, Stage } from "@/lib/view";
const stageSchema = z.object({
  status: z.string(),
  reason: z.string().optional(),
  stages: z.array(
    z.object({
      name: z.string(),
      start: z.number(),
      end: z.number().optional(),
    }),
  ),
});
function Timeline({ id, replay }: { id: string; replay: boolean }) {
  const [stages, setStages] = useState<Stage[]>([]),
    [elapsed, setElapsed] = useState(0),
    [now, setNow] = useState(0),
    [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    const load = () =>
      request("pipelineStatus", { id }, stageSchema)
        .then((r) => {
          if (active) {
            setStages(r.stages);
            setError("");
          }
        })
        .catch((e) => active && setError(message(e)));
    void load();
    const handle = replay ? undefined : setInterval(load, 3000);
    const start = Date.now(),
      clock = setInterval(() => {
        const now = Date.now();
        setElapsed((now - start) * 6);
        setNow(now);
      }, 300);
    return () => {
      active = false;
      clearInterval(handle);
      clearInterval(clock);
    };
  }, [id, replay]);
  const cutoff = replay ? (stages[0]?.start ?? 0) + elapsed : now;
  return (
    <section className="panel">
      <p className="eyebrow">
        {replay ? "REPLAY OF A REAL RUN" : "AWS STEP FUNCTIONS"}
      </p>
      <h2>In the kitchen.</h2>
      {error && <p role="alert">{error}</p>}
      {!stages.length && <p>Waiting for execution history…</p>}
      <ol className="timeline">
        {stages
          .filter(
            (s) =>
              s.start <= cutoff &&
              !/Wait for speech|Transcript available|Check transcription/.test(
                s.name,
              ),
          )
          .map((s, i) => (
            <li key={i}>
              <strong>{s.name}</strong>{" "}
              <small>
                {/transcri/i.test(s.name)
                  ? "Transcribe"
                  : /frames/.test(s.name)
                    ? "MediaConvert"
                    : /hands|andaaz|recording/i.test(s.name)
                      ? "Bedrock · Lambda"
                      : "Step Functions"}
              </small>{" "}
              ·{" "}
              {Math.floor((Math.min(s.end ?? cutoff, cutoff) - s.start) / 1000)}{" "}
              s
            </li>
          ))}
      </ol>
    </section>
  );
}
function Owned({ id }: { id: string }) {
  const [book, setBook] = useState<Notebook>(),
    [error, setError] = useState(""),
    [share, setShare] = useState(""),
    [busy, setBusy] = useState(false);
  const router = useRouter(),
    query = useSearchParams();
  const load = useCallback(async () => {
    const b = await request("openRecipe", { id }, bookSchema);
    setBook(b);
    setError("");
  }, [id]);
  useEffect(() => {
    void Promise.resolve()
      .then(load)
      .catch((e) => setError(message(e)));
  }, [load]);
  useEffect(() => {
    if (!book || !["PROCESSING", "CHECKING"].includes(book.status)) return;
    const t = setInterval(
      () => void load().catch((e) => setError(message(e))),
      2500,
    );
    return () => clearInterval(t);
  }, [book, load]);
  const saved = z.object({ saved: z.boolean() });
  function actions(b: Notebook): ReaderActions {
    const editor = b.role !== "viewer";
    return {
      save: editor
        ? async (correction) => {
            await request(
              "editRecipe",
              { id, revision: b.revision, correction },
              saved,
            );
            await load();
          }
        : undefined,
      ask: (question, mode) =>
        request("askRecipe", { id, question, mode }, askResultSchema),
      addQuestion: editor
        ? async (question, questionHi) => {
            await request(
              "addQuestion",
              { id, revision: b.revision, question, questionHi },
              saved,
            );
            await load();
          }
        : undefined,
      speak: async (stepId, lang) =>
        (
          await request(
            "speak",
            { id, stepId, lang },
            z.object({ url: z.url() }),
          )
        ).url,
      createAnswerLink: editor
        ? async () => {
            const r = await request(
              "createAnswerLink",
              { id },
              z.object({ token: z.string() }),
            );
            void load();
            return location.origin + "/pucho/" + r.token;
          }
        : undefined,
      revokeAnswerLink: editor
        ? async () => {
            await request("revokeAnswerLink", { id }, saved);
            await load();
          }
        : undefined,
    };
  }
  async function run(fn: () => Promise<unknown>) {
    setBusy(true);
    setError("");
    try {
      await fn();
      await load();
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="page">
      <Link className="text-link" href="/library">
        ← Rasoi shelf
      </Link>
      {error && (
        <p role="alert" className="error">
          {error} <button onClick={() => void run(load)}>Retry</button>
        </p>
      )}
      {!book ? (
        <p>Opening recipe…</p>
      ) : (
        <>
          {book.doc && book.status === "READY" ? (
            <Reader
              book={book}
              actions={actions(book)}
              history={
                features.family ? (
                  <FamilyRecipe book={book} reload={load} />
                ) : undefined
              }
            />
          ) : (
            <>
              <h1>{book.title}</h1>
              <p>
                {book.failureReason ??
                  {
                    UPLOADED: "The upload is ready for processing.",
                    UPLOADING:
                      "Return to upload and choose the same file to resume.",
                    REJECTED: "This recording could not be used.",
                  }[book.status] ??
                  "Preparing your family recipe…"}
              </p>
              {book.status === "UPLOADING" && (
                <Link href="/upload">Resume upload</Link>
              )}
              {["UPLOADED", "FAILED", "CHECKING"].includes(book.status) && (
                <button
                  disabled={busy}
                  className="btn"
                  onClick={() =>
                    void run(() =>
                      request(
                        "startProcessing",
                        { id },
                        z.object({ status: z.string() }),
                      ),
                    )
                  }
                >
                  {book.status === "UPLOADED"
                    ? "Process recording"
                    : "Retry processing"}
                </button>
              )}
            </>
          )}
          {(query.get("replay") === "1" ||
            ["CHECKING", "PROCESSING", "FAILED"].includes(book.status)) && (
            <Timeline id={id} replay={query.get("replay") === "1"} />
          )}
          {features.family && book.status !== "READY" && (
            <FamilyRecipe book={book} reload={load} />
          )}
          {book.role !== "viewer" && (
            <div className="panel stack">
              <h3>Family notebook settings</h3>
              {book.status === "READY" && (
                <>
                  <form
                    className="row"
                    onSubmit={(e) => {
                      e.preventDefault();
                      const title = new FormData(e.currentTarget).get("title");
                      void run(() =>
                        request(
                          "editRecipe",
                          { id, revision: book.revision, title },
                          z.object({ saved: z.boolean() }),
                        ),
                      );
                    }}
                  >
                    <label>
                      Recipe title{" "}
                      <input
                        name="title"
                        required
                        maxLength={100}
                        defaultValue={book.title}
                      />
                    </label>
                    <button disabled={busy} className="secondary">
                      Save title
                    </button>
                  </form>
                  {book.role !== "editor" &&
                    book.purposes?.family !== false && (
                      <div className="row">
                        <button
                          className="secondary"
                          disabled={busy}
                          onClick={() =>
                            void run(async () => {
                              const r = await request(
                                "createShareLink",
                                { id },
                                z.object({ token: z.string() }),
                              );
                              setShare(location.origin + "/r/" + r.token);
                            })
                          }
                        >
                          {book.hasShare
                            ? "Replace share link"
                            : "Create family share link"}
                        </button>
                        {book.hasShare && (
                          <button
                            className="secondary"
                            disabled={busy}
                            onClick={() =>
                              void run(async () => {
                                await request(
                                  "revokeShareLink",
                                  { id },
                                  z.unknown(),
                                );
                                setShare("");
                              })
                            }
                          >
                            Revoke link
                          </button>
                        )}
                      </div>
                    )}
                  {share && (
                    <label>
                      Read-only family link{" "}
                      <input
                        readOnly
                        value={share}
                        onFocus={(e) => e.target.select()}
                      />
                    </label>
                  )}
                  <Link href={"?replay=1"}>Replay processing history</Link>
                </>
              )}
              {book.role !== "editor" && (
                <div className="row">
                  <button
                    className="secondary"
                    disabled={busy}
                    onClick={async () => {
                      if (
                        !window.confirm(
                          "Withdraw the cook’s consent? This permanently deletes the recipe, the recording, its frames, captions and voice answers.",
                        )
                      )
                        return;
                      setBusy(true);
                      try {
                        await request(
                          "removeRecipe",
                          { id },
                          z.object({ deleted: z.boolean() }),
                        );
                        router.replace("/library");
                      } catch (e) {
                        setError(message(e));
                        setBusy(false);
                      }
                    }}
                  >
                    Withdraw consent and delete
                  </button>
                  {!book.videoRemoved &&
                    ["READY", "FAILED", "REJECTED"].includes(book.status) && (
                      <button
                        className="secondary"
                        disabled={busy}
                        onClick={() => {
                          if (
                            window.confirm(
                              "Delete the original video? The recipe, frames and voice answers stay. Clips will no longer play.",
                            )
                          )
                            void run(() => request("dropVideo", { id }, saved));
                        }}
                      >
                        Delete original video, keep the recipe
                      </button>
                    )}
                  {book.purposes && (
                    <p className="muted">
                      The cook agreed to: making a recipe
                      {book.purposes.family ? ", sharing with family" : ""}
                      {book.purposes.keepVideo
                        ? ", keeping the original video"
                        : ""}
                      .
                    </p>
                  )}
                </div>
              )}
            </div>
          )}
        </>
      )}
    </section>
  );
}
export function PrivateRecipe({ id }: { id: string }) {
  return (
    <AuthGate>
      <Owned id={id} />
    </AuthGate>
  );
}
export function PublicRecipe({ token }: { token?: string }) {
  const [book, setBook] = useState<Notebook>(),
    [error, setError] = useState("");
  const load = useCallback(() => {
    const task = token
      ? request("getSharedRecipe", { token }, bookSchema)
      : fetch("/sample/recipe.json").then(async (r) => {
          if (!r.ok)
            throw Error(
              "The public sample is awaiting its first approved family recording.",
            );
          return bookSchema.parse(await r.json());
        });
    task
      .then((b) => {
        setError("");
        setBook(b);
      })
      .catch((e) => setError(message(e)));
  }, [token]);
  useEffect(() => {
    load();
  }, [load]);
  return (
    <section className="page">
      {book ? (
        <Reader book={book} />
      ) : (
        <>
          <p className="eyebrow">FAMILY NOTEBOOK</p>
          <h1>{token ? "A shared recipe." : "The sample recipe."}</h1>
          {error ? (
            <>
              <p role="status">{error}</p>
              <button className="secondary" onClick={load}>
                Try again
              </button>
            </>
          ) : (
            <p>Opening recipe…</p>
          )}
        </>
      )}
    </section>
  );
}
