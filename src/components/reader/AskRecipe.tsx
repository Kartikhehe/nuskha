"use client";
import { useState } from "react";
import { z } from "zod";
import { MessageCircleQuestion, Plus, Lightbulb } from "lucide-react";
import { formatTime } from "@/lib/kitchen";

export const askResultSchema = z.object({
  status: z.enum(["answered", "not_in_video", "general"]),
  answer: z.string(),
  questionHi: z.string().optional(),
  citations: z.array(z.object({ t: z.number(), quote: z.string() })),
});
export type AskResult = z.infer<typeof askResultSchema>;

export function AskRecipe({
  cook,
  ask,
  addQuestion,
  seek,
}: {
  cook: string;
  ask: (question: string, mode: "grounded" | "general") => Promise<AskResult>;
  addQuestion?: (question: string, questionHi?: string) => Promise<void>;
  seek: (t: number) => void;
}) {
  const [question, setQuestion] = useState(""),
    [asked, setAsked] = useState(""),
    [result, setResult] = useState<AskResult>(),
    [general, setGeneral] = useState<AskResult>(),
    [busy, setBusy] = useState(false),
    [notice, setNotice] = useState("");
  async function run(mode: "grounded" | "general") {
    setBusy(true);
    setNotice("");
    try {
      const r = await ask(asked || question, mode);
      if (mode === "general") setGeneral(r);
      else {
        setAsked(question);
        setResult(r);
        setGeneral(undefined);
      }
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "Please try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="panel stack ask" aria-labelledby="ask-title">
      <div>
        <p className="eyebrow">ASK THE RECIPE</p>
        <h2 id="ask-title">What did {cook} say about…</h2>
        <p className="muted">
          Answers come only from this recording and the family’s answers, with
          the moment you can check.
        </p>
      </div>
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault();
          setAsked("");
          void run("grounded");
        }}
      >
        <label className="grow">
          <span className="sr-only">Your question</span>
          <input
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            minLength={3}
            maxLength={300}
            required
            placeholder="When does the milk go in?"
          />
        </label>
        <button className="btn" disabled={busy}>
          <MessageCircleQuestion size={16} /> {busy ? "Checking…" : "Ask"}
        </button>
      </form>
      {result && (
        <div className="ask-answer" aria-live="polite">
          {result.status === "answered" ? (
            <>
              <p>{result.answer}</p>
              <div className="row">
                {result.citations.map((c, i) => (
                  <button
                    key={i}
                    className="chip cite"
                    onClick={() => seek(c.t)}
                    aria-label={"Play the recording at " + formatTime(c.t)}
                  >
                    {formatTime(c.t)} · “{c.quote}”
                  </button>
                ))}
              </div>
            </>
          ) : (
            <>
              <p>
                <strong>{cook} didn’t say this in the video.</strong>{" "}
                {result.answer !== cook + " didn’t say this in the video." &&
                  result.answer}
              </p>
              <div className="row">
                {addQuestion && (
                  <button
                    className="secondary row"
                    disabled={busy}
                    onClick={async () => {
                      setBusy(true);
                      try {
                        await addQuestion(asked, result.questionHi);
                        setNotice("Added to Pucho " + cook + ".");
                        setResult(undefined);
                      } catch (e) {
                        setNotice(
                          e instanceof Error ? e.message : "Please try again.",
                        );
                      } finally {
                        setBusy(false);
                      }
                    }}
                  >
                    <Plus size={15} /> Add to Pucho {cook}
                  </button>
                )}
                <button
                  className="secondary row"
                  disabled={busy}
                  onClick={() => void run("general")}
                >
                  <Lightbulb size={15} /> General tip (not {cook}’s)
                </button>
              </div>
            </>
          )}
        </div>
      )}
      {general && (
        <div className="ask-general">
          <p className="eyebrow">GENERAL TIP · NOT {cook.toUpperCase()}’S</p>
          <p>{general.answer}</p>
        </div>
      )}
      <p role="status">{notice}</p>
    </section>
  );
}
