"use client";
import { useEffect, useState } from "react";
import { WifiOff } from "lucide-react";
import {
  canSave,
  removeSaved,
  saveForKitchen,
  savedRecipe,
} from "@/lib/kitchen-cache";
import { message } from "@/lib/client";
import type { Notebook } from "@/lib/view";

const day = (iso: string) =>
  new Date(iso).toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  });

/** Keep a copy of the recipe on this device for a kitchen with no signal. */
export function SaveForKitchen({ book }: { book: Notebook }) {
  const [savedAt, setSavedAt] = useState<string>(),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [supported, setSupported] = useState(false);
  useEffect(() => {
    if (!canSave()) return;
    savedRecipe(book.id)
      .then((s) => {
        setSupported(true);
        setSavedAt(s?.savedAt);
      })
      .catch(() => setSupported(false));
  }, [book.id]);
  if (!supported) return null;
  async function save() {
    setBusy(true);
    setError("");
    try {
      setSavedAt((await saveForKitchen(book)).savedAt);
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="kitchen-save panel">
      <p>
        <WifiOff size={16} aria-hidden="true" />{" "}
        {savedAt
          ? "Saved on this device on " +
            day(savedAt) +
            ". It opens without signal, without the video."
          : "Save this recipe on this device to cook without signal. The photos are saved; the video is not."}
      </p>
      <div className="row">
        <button
          className="secondary"
          disabled={busy}
          onClick={() => void save()}
        >
          {busy
            ? "Saving…"
            : savedAt
              ? "Update the saved copy"
              : "Save for the kitchen"}
        </button>
        {savedAt && (
          <button
            className="secondary"
            disabled={busy}
            onClick={() =>
              void removeSaved(book.id).then(() => setSavedAt(undefined))
            }
          >
            Remove from this device
          </button>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
