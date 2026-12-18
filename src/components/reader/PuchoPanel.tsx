"use client";
import { useState } from "react";
import { ArrowRight, Send, Link2Off } from "lucide-react";
import type { RecipeDoc } from "@/lib/recipe";
import { formatTime } from "@/lib/kitchen";
import { Voice } from "./parts";

export function PuchoPanel({
  doc,
  cook,
  audio,
  seek,
  hasLink,
  createLink,
  revokeLink,
}: {
  doc: RecipeDoc;
  cook: string;
  audio: Record<string, string>;
  seek: (t: number) => void;
  hasLink?: boolean;
  createLink?: () => Promise<string>;
  revokeLink?: () => Promise<void>;
}) {
  const [link, setLink] = useState(""),
    [busy, setBusy] = useState(false),
    [notice, setNotice] = useState("");
  const open = doc.puchoDadi.filter((q) => !q.answeredAt),
    answered = doc.puchoDadi.filter((q) => q.answeredAt);
  if (!doc.puchoDadi.length) return null;
  const whatsapp = (url: string) =>
    "https://wa.me/?text=" +
    encodeURIComponent(
      cook +
        " जी, " +
        doc.title +
        " के बारे में " +
        open.length +
        " छोटे सवाल हैं। इस लिंक को खोलकर बस बोलकर जवाब दीजिए, कुछ लिखना नहीं है: " +
        url,
    );
  async function send() {
    if (!createLink) return;
    setBusy(true);
    setNotice("");
    try {
      const url = await createLink();
      setLink(url);
      window.open(whatsapp(url), "_blank", "noopener,noreferrer");
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "Please try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section
      className="panel stack pucho"
      id="pucho"
      aria-labelledby="pucho-title"
    >
      <div className="section-heading">
        <div>
          <p className="eyebrow">
            QUESTIONS ONLY {cook.toUpperCase()} CAN ANSWER
          </p>
          <h2 id="pucho-title">Pucho {cook}</h2>
        </div>
        <span className="muted">
          {answered.length} of {doc.puchoDadi.length} answered
        </span>
      </div>
      {answered.map((q) => (
        <article key={q.id} className="answered">
          <p className="q">
            {q.question} <span lang="hi">{q.questionHi}</span>
          </p>
          <blockquote className="her-words">
            {q.answerHi && <q lang="hi">{q.answerHi}</q>}
            {q.answer && <p>{q.answer}</p>}
            <footer>
              — {q.answeredBy ?? cook}
              {q.answeredAt &&
                ", " +
                  new Date(q.answeredAt).toLocaleDateString("en-IN", {
                    day: "numeric",
                    month: "short",
                  })}
            </footer>
          </blockquote>
          <Voice
            src={q.answerAudioKey ? audio[q.answerAudioKey] : undefined}
            label={"Hear " + cook + "’s answer"}
            className="btn voice-btn"
          />
        </article>
      ))}
      {open.map((q) => (
        <article key={q.id} className="open-q">
          <strong>{q.question}</strong>
          <p lang="hi">{q.questionHi}</p>
          <small>
            {q.why}
            {q.t !== undefined && (
              <>
                {" "}
                <button className="text-link" onClick={() => seek(q.t!)}>
                  See {formatTime(q.t)}
                </button>
              </>
            )}
          </small>
        </article>
      ))}
      {open.length > 0 &&
        (createLink ? (
          <div className="stack">
            <p className="muted">
              {cook} can answer by voice from her own phone: no app, no
              password. The link works for 7 days and up to 10 answers.
            </p>
            <div className="row">
              <button
                className="btn"
                disabled={busy}
                onClick={() => void send()}
              >
                <Send size={16} /> Send to {cook} on WhatsApp
              </button>
              {(hasLink || link) && revokeLink && (
                <button
                  className="secondary row"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    try {
                      await revokeLink();
                      setLink("");
                      setNotice("The answer link is turned off.");
                    } catch (e) {
                      setNotice(
                        e instanceof Error ? e.message : "Please try again.",
                      );
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  <Link2Off size={15} /> Turn off answer link
                </button>
              )}
            </div>
            {link && (
              <label>
                Or open it with her:{" "}
                <input
                  readOnly
                  value={link}
                  onFocus={(e) => e.target.select()}
                />
              </label>
            )}
          </div>
        ) : (
          <a
            className="text-link"
            href={
              "https://wa.me/?text=" +
              encodeURIComponent(
                open.map((q) => q.question + "\n" + q.questionHi).join("\n\n"),
              )
            }
            target="_blank"
            rel="noreferrer"
          >
            Copy the questions to WhatsApp <ArrowRight size={14} />
          </a>
        ))}
      <p role="status">{notice}</p>
    </section>
  );
}
