"use client";
import { useEffect } from "react";
import { Sun, Moon, SunMoon, Accessibility } from "lucide-react";
import { apply, setPrefs, usePrefs } from "@/lib/prefs";
import { useT, T, type Key } from "@/lib/i18n";

/** Language, theme and Dadi mode, kept on this device. */
export function Preferences() {
  const prefs = usePrefs(),
    t = useT();
  useEffect(() => apply(prefs), [prefs]);
  const next = {
    system: "dhoop",
    dhoop: "angithi",
    angithi: "system",
  } as const;
  const Icon = { system: SunMoon, dhoop: Sun, angithi: Moon }[prefs.theme];
  return (
    <div
      className="prefs"
      role="group"
      aria-label={t("pref.lang") + " · " + t("pref.theme")}
    >
      <button
        className="pref-lang"
        onClick={() => setPrefs({ lang: prefs.lang === "en" ? "hi" : "en" })}
        aria-label={
          t("pref.lang") + ": " + (prefs.lang === "en" ? "English" : "हिंदी")
        }
      >
        <span aria-hidden="true" className={prefs.lang === "en" ? "on" : ""}>
          EN
        </span>
        <span
          aria-hidden="true"
          lang="hi"
          className={prefs.lang === "hi" ? "on" : ""}
        >
          हिं
        </span>
      </button>
      <button
        onClick={() => setPrefs({ theme: next[prefs.theme] })}
        aria-label={t("pref.theme") + ": " + t(("pref." + prefs.theme) as Key)}
        title={t(("pref." + prefs.theme) as Key)}
      >
        <Icon size={17} aria-hidden="true" />
      </button>
      <button
        aria-pressed={prefs.dadi}
        onClick={() => setPrefs({ dadi: !prefs.dadi })}
        title={t("pref.dadiHint")}
      >
        <Accessibility size={17} aria-hidden="true" />
        <span className="pref-label">
          <T k="pref.dadi" />
        </span>
      </button>
    </div>
  );
}
