"use client";
import { useEffect, useId, useState } from "react";
import {
  CircleAlert,
  CircleCheck,
  CircleMinus,
  Clock,
  LoaderCircle,
  RectangleHorizontal,
  Sun,
  Volume2,
  AudioWaveform,
  type LucideIcon,
} from "lucide-react";
import {
  assessRecording,
  type Assessment,
  type CheckId,
  type CheckStatus,
  type Verdict,
} from "@/lib/quality";
import { measureRecording } from "@/lib/measureRecording";
import "@/styles/recording.css";

const labels: Record<CheckId, { title: string; icon: LucideIcon }> = {
  length: { title: "Length", icon: Clock },
  orientation: { title: "Framing", icon: RectangleHorizontal },
  light: { title: "Light", icon: Sun },
  sound: { title: "Her voice", icon: Volume2 },
  clipping: { title: "Loud noises", icon: AudioWaveform },
};

const statuses: Record<CheckStatus, { label: string; icon: LucideIcon }> = {
  good: { label: "Good", icon: CircleCheck },
  fix: { label: "Fix", icon: CircleAlert },
  skipped: { label: "Not checked", icon: CircleMinus },
};

const verdicts: Record<
  Verdict,
  { label: string; note: string; icon: LucideIcon }
> = {
  good: {
    label: "Good",
    note: "This looks like a lovely recording. Go ahead and upload.",
    icon: CircleCheck,
  },
  fix: {
    label: "Fix this",
    note: "You can still upload it, but the tips below will give a better recipe next time.",
    icon: CircleAlert,
  },
  ok: {
    label: "Still OK to upload",
    note: "A small thing to improve next time. This one will work.",
    icon: CircleMinus,
  },
};

type Result = { file: File; report: Assessment | null };

export function RecordingHealth({ file }: { file: File | null }) {
  const [result, setResult] = useState<Result | null>(null);
  const heading = useId();

  useEffect(() => {
    if (!file) return;
    const control = new AbortController();
    measureRecording(file, control.signal).then(
      (metrics) => {
        if (!control.signal.aborted)
          setResult({ file, report: assessRecording(metrics) });
      },
      () => {
        if (!control.signal.aborted) setResult({ file, report: null });
      },
    );
    return () => control.abort();
  }, [file]);

  if (!file) return null;
  const current = result?.file === file ? result : null;
  const report = current?.report ?? null;
  const verdict = report ? verdicts[report.overall] : null;
  const VerdictIcon = verdict?.icon;

  return (
    <section
      className={
        "panel rec-health" + (report ? " rec-verdict-" + report.overall : "")
      }
      aria-labelledby={heading}
    >
      <h2 id={heading}>Recording health</h2>
      <div role="status" className="rec-health-status">
        {!current ? (
          <p className="row">
            <LoaderCircle className="rec-spin" aria-hidden="true" />
            Checking the recording…
          </p>
        ) : verdict && VerdictIcon ? (
          <>
            <p className="rec-verdict">
              <span className="rec-badge">
                <VerdictIcon aria-hidden="true" />
                {verdict.label}
              </span>
            </p>
            <p className="muted">{verdict.note}</p>
          </>
        ) : (
          <p className="muted">
            We couldn’t check this recording on this device. That’s fine, you
            can still upload it.
          </p>
        )}
      </div>
      {report && (
        <ul className="rec-checks">
          {report.checks.map((check) => {
            const { title, icon: Topic } = labels[check.id];
            const { label, icon: Mark } = statuses[check.status];
            return (
              <li key={check.id} className={"rec-check rec-" + check.status}>
                <Topic className="rec-topic" aria-hidden="true" />
                <div>
                  <p className="rec-check-head">
                    <b>{title}</b>
                    <span className="rec-pill">
                      <Mark aria-hidden="true" />
                      {label}
                    </span>
                  </p>
                  <p className="rec-advice">{check.message}</p>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <p className="rec-private">
        <small>
          Checked right here on this device. Nothing is sent until you upload.
        </small>
      </p>
    </section>
  );
}
