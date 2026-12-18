"use client";
import { useState } from "react";
import { z } from "zod";
import { request, message } from "@/lib/client";

const reasons = [
  ["privacy", "It shows me or my family and I did not agree"],
  ["no-consent", "The cook did not agree to this being shared"],
  ["harmful", "Unsafe or harmful cooking advice"],
  ["copyright", "It copies someone else’s work"],
  ["other", "Something else"],
] as const;

/** "Report this page" for public recipe pages. Reporters stay anonymous. */
export function ReportPage({ token }: { token?: string }) {
  const [open, setOpen] = useState(false),
    [reason, setReason] = useState<(typeof reasons)[number][0]>("privacy"),
    [details, setDetails] = useState(""),
    [state, setState] = useState<"idle" | "busy" | "sent">("idle"),
    [error, setError] = useState("");
  if (state === "sent")
    return (
      <p className="report-page" role="status">
        Thank you. A person at Nuskha will look at this page, usually within two
        days.
      </p>
    );
  if (!open)
    return (
      <p className="report-page">
        <button className="text-link" onClick={() => setOpen(true)}>
          Report this page
        </button>
      </p>
    );
  return (
    <form
      className="report-page panel"
      onSubmit={(e) => {
        e.preventDefault();
        setState("busy");
        setError("");
        request(
          "reportPage",
          {
            page: token ? "share" : "sample",
            ...(token && { token }),
            reason,
            details,
          },
          z.object({ received: z.boolean() }),
        )
          .then(() => setState("sent"))
          .catch((err) => {
            setError(message(err));
            setState("idle");
          });
      }}
    >
      <fieldset>
        <legend>What is wrong with this page?</legend>
        {reasons.map(([value, label]) => (
          <label key={value} className="check">
            <input
              type="radio"
              name="reason"
              value={value}
              checked={reason === value}
              onChange={() => setReason(value)}
            />{" "}
            {label}
          </label>
        ))}
      </fieldset>
      <label>
        Anything else we should know? (optional){" "}
        <textarea
          maxLength={500}
          rows={3}
          value={details}
          onChange={(e) => setDetails(e.target.value)}
        />
      </label>
      <p className="hint">
        We do not ask who you are. Please do not include contact details.
      </p>
      {error && <p role="alert">{error}</p>}
      <div className="row">
        <button className="btn" disabled={state === "busy"}>
          Send report
        </button>
        <button
          type="button"
          className="secondary"
          onClick={() => setOpen(false)}
        >
          Cancel
        </button>
      </div>
    </form>
  );
}
