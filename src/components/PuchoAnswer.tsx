"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { z } from "zod";
import { Mic, Square, Upload, SkipForward, Volume2, Check } from "lucide-react";
import { request, message } from "@/lib/client";
import "@/styles/pucho.css";

const questionsSchema = z.object({
  title: z.string(),
  cookName: z.string(),
  cookRelation: z.string(),
  remaining: z.number(),
  answered: z.number(),
  questions: z.array(
    z.object({
      id: z.string(),
      question: z.string(),
      questionHi: z.string(),
      audio: z.url(),
    }),
  ),
});
type Data = z.infer<typeof questionsSchema>;
const statusSchema = z.object({
  status: z.string(),
  heard: z.string().optional(),
  summary: z.string().optional(),
});
const LIMIT = 60;
const copy = {
  hi: {
    hello: (n: string) => n + " जी, नमस्ते",
    intro: (title: string) =>
      "परिवार " +
      title +
      " ठीक वैसे बनाना सीख रहा है जैसे आप बनाती हैं। बस बोलकर जवाब दीजिए।",
    of: (a: number, b: number) => "सवाल " + a + " / " + b,
    listen: "सवाल सुनिए",
    record: "दबाइए और बोलिए",
    stop: "बस, भेज दो",
    upload: "वॉइस नोट भेजिए",
    skip: "छोड़िए",
    sending: "आपका जवाब भेज रहे हैं…",
    listening: "हम सुन रहे हैं…",
    heard: "हमने सुना",
    thanks: "धन्यवाद! जवाब सहेज लिया गया।",
    next: "अगला सवाल",
    again: "फिर से बोलिए",
    done: "सारे सवाल हो गए। सिखाने के लिए धन्यवाद! 🙏",
    noMic: "माइक नहीं मिला। नीचे से वॉइस नोट भेजिए।",
    toggle: "Read in English",
    seconds: "सेकंड",
  },
  en: {
    hello: (n: string) => "Namaste, " + n,
    intro: (title: string) =>
      "Your family is learning to make " +
      title +
      " exactly your way. Just answer out loud.",
    of: (a: number, b: number) => "Question " + a + " of " + b,
    listen: "Hear the question",
    record: "Tap and answer",
    stop: "Done, send it",
    upload: "Send a voice note",
    skip: "Skip",
    sending: "Sending your answer…",
    listening: "Listening to your answer…",
    heard: "We heard",
    thanks: "Thank you! Your answer is saved.",
    next: "Next question",
    again: "Record again",
    done: "That’s every question. Thank you for teaching us! 🙏",
    noMic: "No microphone found. Send a voice note below.",
    toggle: "हिंदी में पढ़िए",
    seconds: "seconds",
  },
};
const extensions: Record<string, string> = {
  ogg: "audio/ogg",
  opus: "audio/ogg",
  oga: "audio/ogg",
  m4a: "audio/mp4",
  mp4: "audio/mp4",
  mp3: "audio/mpeg",
  webm: "audio/webm",
};
const allowed = [
  "audio/webm",
  "audio/ogg",
  "audio/opus",
  "audio/mp4",
  "audio/x-m4a",
  "audio/mpeg",
];
function mimeOf(blob: Blob, name = "") {
  const base = blob.type.split(";")[0].trim().toLowerCase();
  if (allowed.includes(base)) return base;
  return extensions[name.split(".").pop()?.toLowerCase() ?? ""];
}

export function PuchoAnswer({ token }: { token: string }) {
  const [lang, setLang] = useState<"hi" | "en">("hi"),
    [data, setData] = useState<Data>(),
    [error, setError] = useState(""),
    [stage, setStage] = useState<"ask" | "recording" | "sending" | "heard">(
      "ask",
    ),
    [seconds, setSeconds] = useState(0),
    [heard, setHeard] = useState<z.infer<typeof statusSchema>>(),
    [skipped, setSkipped] = useState<string[]>([]);
  const c = copy[lang];
  const recorder = useRef<MediaRecorder | null>(null),
    chunks = useRef<Blob[]>([]),
    timer = useRef<ReturnType<typeof setInterval> | undefined>(undefined),
    fileInput = useRef<HTMLInputElement>(null),
    player = useRef<HTMLAudioElement>(null);
  const load = useCallback(() => {
    request("getAnswerQuestions", { token, lang }, questionsSchema)
      .then((d) => {
        setData(d);
        setError("");
      })
      .catch((e) => setError(message(e)));
  }, [token, lang]);
  useEffect(() => {
    load();
  }, [load]);
  useEffect(() => () => clearInterval(timer.current), []);
  const open = (data?.questions ?? []).filter((q) => !skipped.includes(q.id));
  const q = open[0];

  async function send(blob: Blob, name?: string) {
    if (!q) return;
    const mime = mimeOf(blob, name);
    if (!mime) {
      setError(
        lang === "hi" ? "यह फ़ाइल नहीं चलेगी।" : "That file type can’t be used.",
      );
      return;
    }
    setStage("sending");
    setError("");
    try {
      const begun = await request(
        "beginAnswer",
        { token, questionId: q.id, mime, bytes: blob.size },
        z.object({ answerId: z.uuid(), url: z.url() }),
      );
      const put = await fetch(begun.url, {
        method: "PUT",
        headers: { "Content-Type": mime },
        body: blob,
      });
      if (!put.ok)
        throw Error(
          lang === "hi"
            ? "भेजा नहीं जा सका। फिर कोशिश कीजिए।"
            : "Upload failed. Please try again.",
        );
      await request(
        "submitAnswer",
        { token, answerId: begun.answerId },
        statusSchema,
      );
      for (let i = 0; i < 40; i++) {
        await new Promise((r) => setTimeout(r, 3000));
        const s = await request(
          "answerStatus",
          { token, answerId: begun.answerId },
          statusSchema,
        );
        if (s.status !== "PROCESSING") {
          setHeard(s);
          setStage("heard");
          return;
        }
      }
      setHeard({ status: "PROCESSING" });
      setStage("heard");
    } catch (e) {
      setError(message(e));
      setStage("ask");
    }
  }
  async function start() {
    setError("");
    player.current?.pause();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const type = [
        "audio/webm;codecs=opus",
        "audio/mp4",
        "audio/ogg;codecs=opus",
      ].find((t) => MediaRecorder.isTypeSupported(t));
      const r = new MediaRecorder(
        stream,
        type ? { mimeType: type } : undefined,
      );
      chunks.current = [];
      r.ondataavailable = (e) => e.data.size && chunks.current.push(e.data);
      r.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        clearInterval(timer.current);
        const blob = new Blob(chunks.current, {
          type: r.mimeType || type || "audio/webm",
        });
        if (blob.size > 1000) void send(blob);
        else setStage("ask");
      };
      recorder.current = r;
      r.start(1000);
      setSeconds(0);
      setStage("recording");
      const began = Date.now();
      timer.current = setInterval(() => {
        const s = Math.floor((Date.now() - began) / 1000);
        setSeconds(s);
        if (s >= LIMIT && r.state === "recording") r.stop();
      }, 250);
    } catch {
      setError(c.noMic);
    }
  }
  const next = () => {
    setHeard(undefined);
    setStage("ask");
    void load();
  };

  if (error && !data)
    return (
      <section className="pucho-page">
        <p className="pucho-big" role="alert">
          {error}
        </p>
      </section>
    );
  if (!data)
    return (
      <section className="pucho-page">
        <p className="pucho-big" role="status">
          …
        </p>
      </section>
    );
  return (
    <section className="pucho-page" lang={lang}>
      <div className="pucho-top">
        <button
          className="pucho-toggle"
          onClick={() => setLang(lang === "hi" ? "en" : "hi")}
        >
          {c.toggle}
        </button>
      </div>
      <h1>{c.hello(data.cookRelation)}</h1>
      <p className="pucho-intro">{c.intro(data.title)}</p>
      {!q ? (
        <div className="pucho-card done" role="status">
          <Check size={56} aria-hidden="true" />
          <p className="pucho-big">{c.done}</p>
        </div>
      ) : (
        <div className="pucho-card">
          <p className="pucho-count">
            {c.of(
              data.answered + skipped.length + 1,
              data.answered + data.questions.length,
            )}
          </p>
          <p className="pucho-question">
            {lang === "hi" ? q.questionHi : q.question}
          </p>
          <audio ref={player} src={q.audio} preload="auto" />
          {stage === "ask" && (
            <>
              <button
                className="pucho-listen"
                onClick={() => void player.current?.play()}
              >
                <Volume2 size={30} aria-hidden="true" /> {c.listen}
              </button>
              <button className="pucho-mic" onClick={() => void start()}>
                <Mic size={56} aria-hidden="true" />
                <span>{c.record}</span>
              </button>
              <div className="pucho-row">
                <button
                  className="pucho-small"
                  onClick={() => fileInput.current?.click()}
                >
                  <Upload size={22} aria-hidden="true" /> {c.upload}
                </button>
                <button
                  className="pucho-small"
                  onClick={() => {
                    setSkipped((s) => [...s, q.id]);
                  }}
                >
                  <SkipForward size={22} aria-hidden="true" /> {c.skip}
                </button>
              </div>
              <input
                ref={fileInput}
                type="file"
                hidden
                accept="audio/*,.ogg,.opus,.m4a,.mp3,.webm"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (f) void send(f, f.name);
                }}
              />
            </>
          )}
          {stage === "recording" && (
            <button
              className="pucho-mic live"
              onClick={() => recorder.current?.stop()}
            >
              <Square size={48} aria-hidden="true" />
              <span>{c.stop}</span>
              <small>
                {LIMIT - seconds} {c.seconds}
              </small>
            </button>
          )}
          {stage === "sending" && (
            <p className="pucho-big" role="status">
              {c.sending}
            </p>
          )}
          {stage === "heard" && (
            <div role="status" className="stack">
              {heard?.heard ? (
                <>
                  <p className="pucho-big">{c.thanks}</p>
                  <p>
                    {c.heard}: <q lang="hi">{heard.heard}</q>
                  </p>
                </>
              ) : heard?.status === "PROCESSING" ? (
                <p className="pucho-big">{c.listening}</p>
              ) : (
                <p className="pucho-big">{heard?.summary}</p>
              )}
              <div className="pucho-row">
                {heard?.status === "UNHEARD" ? (
                  <button
                    className="pucho-small"
                    onClick={() => setStage("ask")}
                  >
                    <Mic size={22} /> {c.again}
                  </button>
                ) : (
                  <button className="pucho-next" onClick={next}>
                    {c.next}
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}
      {error && (
        <p className="pucho-error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
