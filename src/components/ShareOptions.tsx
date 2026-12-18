"use client";
import { useState } from "react";
import { z } from "zod";
import { request } from "@/lib/client";
import type { Notebook } from "@/lib/view";

const created = z.object({
  token: z.string(),
  faces: z.number().optional(),
  images: z.number().optional(),
});
const whenText = (seconds: number) =>
  seconds - Date.now() / 1000 > 50 * 365 * 86400
    ? "until you revoke it"
    : "until " +
      new Date(seconds * 1000).toLocaleDateString("en-IN", {
        day: "numeric",
        month: "long",
        year: "numeric",
      });

/**
 * Family share link with choices: how long it lasts and whether the
 * recording goes with it. Faces in the shared photos are always blurred.
 */
export function ShareOptions({
  book,
  busy,
  run,
}: {
  book: Notebook;
  busy: boolean;
  /** Runs the work, shows any error and reloads the recipe. */
  run: (work: () => Promise<unknown>) => Promise<void>;
}) {
  const [link, setLink] = useState(""),
    [result, setResult] = useState(""),
    [days, setDays] = useState<7 | 30 | 0>(7),
    [clips, setClips] = useState(false);
  const canClip = !book.videoRemoved && book.purposes?.keepVideo !== false;
  const current = book.share;
  return (
    <fieldset className="share-options">
      <legend>Family share link</legend>
      <p className="hint">
        Anyone with the link can read this recipe without signing in. Faces in
        the photos are blurred automatically before the link works.
      </p>
      {book.hasShare && current && (
        <p className="share-state" role="status">
          A link is live {whenText(current.expiresAt)}.{" "}
          {current.clips ? "It includes the recording." : "Photos only."}{" "}
          {current.faces
            ? current.faces === 1
              ? "1 face was blurred."
              : current.faces + " faces were blurred."
            : "No faces were found in the photos."}
        </p>
      )}
      {book.hasShare && !current && (
        <p className="share-state" role="status">
          A link made before face blurring is live. Replace it to blur faces.
        </p>
      )}
      <div className="row share-choices">
        <label>
          Link lasts{" "}
          <select
            value={days}
            onChange={(e) => setDays(Number(e.target.value) as 7 | 30 | 0)}
          >
            <option value={7}>7 days</option>
            <option value={30}>30 days</option>
            <option value={0}>Until I revoke it</option>
          </select>
        </label>
        {canClip && (
          <label className="check">
            <input
              type="checkbox"
              checked={clips}
              onChange={(e) => setClips(e.target.checked)}
            />{" "}
            Include the recording (faces in the video are not blurred)
          </label>
        )}
      </div>
      <div className="row">
        <button
          className="secondary"
          disabled={busy}
          onClick={() =>
            void run(async () => {
              setResult("");
              const r = await request(
                "createShareLink",
                { id: book.id, days, clips: canClip && clips },
                created,
              );
              setLink(location.origin + "/r/" + r.token);
              setResult(
                r.faces
                  ? `Blurred ${r.faces === 1 ? "1 face" : r.faces + " faces"} in ${r.images} photos.`
                  : `Checked ${r.images ?? 0} photos. No faces found.`,
              );
            })
          }
        >
          {book.hasShare ? "Replace share link" : "Create family share link"}
        </button>
        {book.hasShare && (
          <button
            className="secondary"
            disabled={busy}
            onClick={() =>
              void run(async () => {
                await request("revokeShareLink", { id: book.id }, z.unknown());
                setLink("");
                setResult("");
              })
            }
          >
            Revoke link
          </button>
        )}
      </div>
      {busy && <p className="hint">Checking photos for faces…</p>}
      {result && <p role="status">{result}</p>}
      {link && (
        <label>
          Read-only family link{" "}
          <input readOnly value={link} onFocus={(e) => e.target.select()} />
        </label>
      )}
    </fieldset>
  );
}
