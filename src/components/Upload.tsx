"use client";
import { useEffect, useRef, useState } from "react";
import { UploadCloud } from "lucide-react";
import { z } from "zod";
import { AuthGate } from "./AuthGate";
import { request, message, transferSchema } from "@/lib/client";
import { UploadSchema, mediaTypes, NOTICE_VERSION } from "@/lib/recipe";
import { familyInfo, familyDetail } from "@/lib/family";
import { RecordingCoach } from "./RecordingCoach";
import { RecordingHealth } from "./RecordingHealth";
import { usePrefs } from "@/lib/prefs";
async function duration(file: File) {
  const v = document.createElement("video"),
    url = URL.createObjectURL(file);
  try {
    return await new Promise<number>((resolve, reject) => {
      const timer = setTimeout(
        () => reject(Error("Could not read this video’s duration.")),
        15000,
      );
      v.onloadedmetadata = () => {
        clearTimeout(timer);
        resolve(v.duration);
      };
      v.onerror = () => {
        clearTimeout(timer);
        reject(Error("This video could not be read on this device."));
      };
      v.preload = "metadata";
      v.src = url;
    });
  } finally {
    v.removeAttribute("src");
    v.load();
    URL.revokeObjectURL(url);
  }
}
function sendPart(
  url: string,
  blob: Blob,
  signal: AbortSignal,
  onProgress: (n: number) => void,
) {
  return new Promise<string>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    const stop = () => xhr.abort();
    signal.addEventListener("abort", stop, { once: true });
    xhr.upload.onprogress = (e) => onProgress(e.loaded);
    xhr.onloadend = () => signal.removeEventListener("abort", stop);
    xhr.onload = () => {
      const etag = xhr.getResponseHeader("ETag");
      if (xhr.status >= 200 && xhr.status < 300 && etag) resolve(etag);
      else reject(Error("Part upload failed. Resume with the same video."));
    };
    xhr.onerror = () =>
      reject(Error("Connection interrupted. Resume with the same video."));
    xhr.onabort = () => reject(Error("Upload paused."));
    if (signal.aborted) {
      reject(Error("Upload paused."));
      return;
    }
    xhr.send(blob);
  });
}
function UploadForm() {
  const [file, setFile] = useState<File | null>(null),
    [progress, setProgress] = useState<number | null>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [drag, setDrag] = useState(false);
  const [families, setFamilies] = useState<z.infer<typeof familyDetail>[]>([]),
    [familyId, setFamilyId] = useState(""),
    [cookId, setCookId] = useState(""),
    [noticeLang, setNoticeLang] = useState<"en" | "hi">();
  const { lang } = usePrefs();
  useEffect(() => {
    let active = true;
    request("listFamilies", {}, z.array(familyInfo))
      .then((list) =>
        Promise.all(
          list
            .filter((f) => f.role !== "viewer")
            .map((f) => request("getFamily", { familyId: f.id }, familyDetail)),
        ),
      )
      .then((list) => active && setFamilies(list))
      .catch(() => active && setFamilies([]));
    return () => {
      active = false;
    };
  }, []);
  const family = families.find((f) => f.id === familyId);
  const chosen = family?.cooks.find((c) => c.id === cookId);
  const control = useRef<AbortController | null>(null),
    fileInput = useRef<HTMLInputElement>(null);
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file || busy) return;
    setBusy(true);
    setError("");
    const form = new FormData(event.currentTarget);
    const abort = new AbortController();
    control.current = abort;
    try {
      const current = await import("aws-amplify/auth").then((a) =>
        a.getCurrentUser(),
      );
      const key = [
        "nuskha-upload",
        current.userId,
        file.name,
        file.size,
        file.lastModified,
      ].join(":");
      const stored = localStorage.getItem(key);
      const mime =
        file.type ||
        { mp4: "video/mp4", mov: "video/quicktime", webm: "video/webm" }[
          file.name.split(".").pop()?.toLowerCase() ?? ""
        ];
      const input = UploadSchema.safeParse({
        title: form.get("title"),
        cookName: chosen?.name ?? form.get("cookName"),
        cookRelation: chosen?.relation ?? form.get("relation"),
        languages: form.getAll("lang"),
        consent: form.get("consent") === "on",
        purposes: {
          recipe: true,
          family: form.get("purposeFamily") === "on",
          keepVideo: form.get("purposeVideo") === "on",
        },
        noticeVersion: NOTICE_VERSION,
        familyId: familyId || undefined,
        cookId: cookId || undefined,
        duration: await duration(file),
        mime,
        bytes: file.size,
      });
      if (!input.success)
        throw Error(
          "Choose at least one language and a readable MP4, MOV or WebM under the size and duration limits. Complete the cook and consent fields.",
        );
      let t;
      if (stored) {
        try {
          t = await request("resumeUpload", { id: stored }, transferSchema);
        } catch (e) {
          if (!/closed|unavailable/i.test(message(e))) throw e;
          localStorage.removeItem(key);
        }
      }
      t ??= await request("beginUpload", input.data, transferSchema);
      localStorage.setItem(key, t.id);
      const parts = t.done;
      let complete = 0;
      for (let i = 0; i < t.urls.length; i++) {
        const blob = file.slice(
          i * t.partSize,
          Math.min(file.size, (i + 1) * t.partSize),
        );
        if (!parts.some((p) => p.PartNumber === i + 1)) {
          const ETag = await sendPart(t.urls[i], blob, abort.signal, (n) =>
            setProgress(Math.round((100 * (complete + n)) / file.size)),
          );
          parts.push({ ETag, PartNumber: i + 1 });
        }
        complete += blob.size;
        setProgress(Math.round((100 * complete) / file.size));
      }
      await request(
        "finishUpload",
        { id: t.id, parts: parts.sort((a, b) => a.PartNumber - b.PartNumber) },
        z.object({ id: z.string() }),
      );
      localStorage.removeItem(key);
      // The static host resolves each private route to the shared recipe document.
      window.location.assign(
        new URL("/recipe/" + t.id, window.location.origin).href,
      );
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="page narrow">
      <p className="eyebrow">
        <i /> A NEW RECIPE
      </p>
      <h1>Bring her kitchen in.</h1>
      <p className="lede">
        Choose a cooking video with a clear view of the pan and the cook’s own
        commentary.
      </p>
      <RecordingCoach />
      <form className="stack" onSubmit={submit}>
        <fieldset disabled={busy} className="stack">
          <div
            className={"drop" + (drag ? " over" : "")}
            onDragOver={(e) => {
              e.preventDefault();
              setDrag(true);
            }}
            onDragLeave={() => setDrag(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDrag(false);
              setFile(e.dataTransfer.files[0] ?? null);
            }}
          >
            <UploadCloud />
            <p>
              {file
                ? file.name
                : "Drop a video here or choose one from your phone."}
            </p>
            <input
              ref={fileInput}
              type="file"
              aria-label="Cooking video"
              accept={mediaTypes.join(",")}
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            />
            <p>
              <small>MP4, MOV or WebM · up to 10 minutes · 500 MB</small>
            </p>
          </div>
          <RecordingHealth file={file} />
          {families.length > 0 && (
            <div className="form-cols">
              <label className="field">
                Family shelf (optional)
                <select
                  value={familyId}
                  onChange={(e) => {
                    setFamilyId(e.target.value);
                    setCookId("");
                  }}
                >
                  <option value="">Only me for now</option>
                  {families.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
              </label>
              {family && family.cooks.length > 0 && (
                <label className="field">
                  Who is cooking?
                  <select
                    value={cookId}
                    onChange={(e) => setCookId(e.target.value)}
                  >
                    <option value="">Someone else</option>
                    {family.cooks.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} · {c.relation}
                      </option>
                    ))}
                  </select>
                  <small>
                    Choosing a family cook uses her measuring dictionary and
                    your kitchen kit.
                  </small>
                </label>
              )}
            </div>
          )}
          <label className="field">
            Dish name (optional)
            <input name="title" maxLength={100} placeholder="Gajar ka halwa" />
          </label>
          {!chosen && (
            <div className="form-cols">
              <label className="field">
                Cook’s name
                <input name="cookName" required maxLength={80} />
              </label>
              <label className="field">
                Relation
                <input
                  name="relation"
                  required
                  maxLength={50}
                  placeholder="Dadi"
                />
              </label>
            </div>
          )}
          <div>
            <b>Spoken languages</b>
            <div className="row">
              {["Hindi", "English"].map((l, i) => (
                <label key={l}>
                  <input
                    type="checkbox"
                    name="lang"
                    defaultChecked
                    value={i ? "en-IN" : "hi-IN"}
                  />{" "}
                  {l}
                </label>
              ))}
            </div>
          </div>
          <fieldset className="panel stack consent">
            <legend>
              <b>The cook’s permission</b>
            </legend>
            <ConsentNotice
              lang={noticeLang ?? lang}
              toggle={() =>
                setNoticeLang((noticeLang ?? lang) === "en" ? "hi" : "en")
              }
            />
            <label>
              <input type="checkbox" required name="consent" /> I have asked the
              cook and the people in this video, and they agreed.
            </label>
            <p className="muted">They agreed that Nuskha may:</p>
            <label>
              <input type="checkbox" checked readOnly disabled /> Make a recipe
              from the video (needed)
            </label>
            <label>
              <input
                type="checkbox"
                name="purposeFamily"
                defaultChecked
                required={!!familyId}
              />{" "}
              Share the recipe with family members and family links
            </label>
            <label>
              <input type="checkbox" name="purposeVideo" defaultChecked /> Keep
              the original video so the family can replay her clips
            </label>
          </fieldset>
        </fieldset>
        {progress !== null && (
          <div role="status">
            <progress max={100} value={progress} /> {progress}% uploaded
          </div>
        )}
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        <div className="row">
          <button className="btn" disabled={!file || busy}>
            {busy
              ? "Uploading…"
              : progress === null
                ? "Upload recording"
                : "Resume upload"}
          </button>
          {busy && (
            <button
              type="button"
              className="secondary"
              onClick={() => control.current?.abort()}
            >
              Pause upload
            </button>
          )}
        </div>
      </form>
    </section>
  );
}
function ConsentNotice({
  lang,
  toggle,
}: {
  lang: "en" | "hi";
  toggle: () => void;
}) {
  return (
    <div className="notice">
      {lang === "hi" ? (
        <ul lang="hi">
          <li>हम वीडियो, उसकी आवाज़ और उससे बनी तस्वीरें व रेसिपी रखते हैं।</li>
          <li>
            मक़सद सिर्फ़ परिवार के लिए रेसिपी बनाना और (अगर आप चुनें) परिवार से साझा करना
            है।
          </li>
          <li>सब कुछ AWS के अमेरिका (us-east-1) क्षेत्र में रखा जाता है।</li>
          <li>
            जब तक आप रेसिपी नहीं मिटाते तब तक रखा जाता है; कच्चा ट्रांसक्रिप्ट 30 दिन में
            मिट जाता है।
          </li>
          <li>
            सहमति वापस लेने के लिए रेसिपी में “सहमति वापस लें” दबाइए। वीडियो, तस्वीरें और
            रेसिपी मिट जाएँगी।
          </li>
        </ul>
      ) : (
        <ul>
          <li>
            We keep the video, its speech and the frames and recipe made from
            it.
          </li>
          <li>
            The only purposes are making a family recipe and, if chosen below,
            sharing it with family.
          </li>
          <li>Everything is stored in AWS us-east-1 (Northern Virginia).</li>
          <li>
            It is kept until you delete the recipe; raw transcripts expire after
            30 days.
          </li>
          <li>
            To withdraw, open the recipe and choose “Withdraw consent”. The
            video, frames and recipe are deleted.
          </li>
        </ul>
      )}
      <button type="button" className="text-link" onClick={toggle}>
        {lang === "hi" ? "Read in English" : "हिंदी में पढ़िए"}
      </button>
      <small> Notice version {NOTICE_VERSION}</small>
    </div>
  );
}
export default function Upload() {
  return (
    <AuthGate>
      <UploadForm />
    </AuthGate>
  );
}
