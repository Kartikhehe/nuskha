"use client";
import { useCallback, useEffect, useState } from "react";
import { z } from "zod";
import { AuthGate } from "@/components/AuthGate";
import { message, request } from "@/lib/client";
import { features } from "@/config/features";

const reportsSchema = z.array(
  z.object({
    id: z.string(),
    at: z.string(),
    page: z.enum(["sample", "share"]),
    reason: z.string(),
    details: z.string(),
    status: z.enum(["open", "resolved"]),
    action: z.string().optional(),
    resolvedAt: z.string().optional(),
    recipeTitle: z.string().optional(),
    linkLive: z.boolean(),
  }),
);
type Report = z.infer<typeof reportsSchema>[number];
const reasonText: Record<string, string> = {
  privacy: "Shows someone who did not agree",
  "no-consent": "Cook did not agree to sharing",
  harmful: "Unsafe or harmful advice",
  copyright: "Copies someone else’s work",
  other: "Something else",
};
const when = (iso: string) =>
  new Date(iso).toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  });

function Reports() {
  const [reports, setReports] = useState<Report[]>(),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const load = useCallback(
    () =>
      request("listReports", {}, reportsSchema)
        .then((r) => {
          setReports(r);
          setError("");
        })
        .catch((e) => setError(message(e))),
    [],
  );
  useEffect(() => {
    void load();
  }, [load]);
  async function act(id: string, action: "resolve" | "revoke-link") {
    if (
      action === "revoke-link" &&
      !window.confirm(
        "Revoke this family link? Everyone who has it loses access straight away.",
      )
    )
      return;
    setBusy(true);
    try {
      await request(
        "resolveReport",
        { id, action },
        z.object({ saved: z.boolean() }),
      );
      await load();
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  const open = reports?.filter((r) => r.status === "open") ?? [];
  const done = reports?.filter((r) => r.status === "resolved") ?? [];
  return (
    <section className="page admin">
      <p className="eyebrow">REVIEW</p>
      <h1>Reported pages</h1>
      <p className="hint">
        Reports come from “Report this page” on public recipe pages. Reporters
        are anonymous. Only members of the admins group can open this page.
      </p>
      {error && <p role="alert">{error}</p>}
      {!reports && !error && <p>Loading reports…</p>}
      {reports && (
        <>
          <h2>Open ({open.length})</h2>
          {open.length === 0 && <p>Nothing to review.</p>}
          <ul className="report-list">
            {open.map((r) => (
              <li key={r.id} className="panel">
                <p>
                  <strong>{reasonText[r.reason] ?? r.reason}</strong>{" "}
                  <span className="hint">· {when(r.at)}</span>
                </p>
                <p>
                  {r.page === "sample"
                    ? "Public sample page"
                    : r.recipeTitle
                      ? "Family link for “" + r.recipeTitle + "”"
                      : "A family link that no longer exists"}
                </p>
                {r.details && <blockquote>{r.details}</blockquote>}
                <div className="row">
                  {r.linkLive && (
                    <button
                      className="btn"
                      disabled={busy}
                      onClick={() => void act(r.id, "revoke-link")}
                    >
                      Revoke the link
                    </button>
                  )}
                  <button
                    className="secondary"
                    disabled={busy}
                    onClick={() => void act(r.id, "resolve")}
                  >
                    Mark resolved
                  </button>
                </div>
              </li>
            ))}
          </ul>
          {done.length > 0 && (
            <>
              <h2>Resolved ({done.length})</h2>
              <ul className="report-list">
                {done.map((r) => (
                  <li key={r.id}>
                    {reasonText[r.reason] ?? r.reason} · {when(r.at)} ·{" "}
                    {r.action ?? "Resolved"}
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      )}
    </section>
  );
}
export default function AdminPage() {
  if (!features.reports)
    return (
      <section className="page">
        <h1>Reports are switched off.</h1>
      </section>
    );
  return (
    <AuthGate>
      <Reports />
    </AuthGate>
  );
}
