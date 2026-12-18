"use client";
import { useSyncExternalStore } from "react";

export type Prefs = {
  lang: "en" | "hi";
  theme: "system" | "dhoop" | "angithi";
  dadi: boolean;
};
const KEY = "nuskha-prefs";
const fallback: Prefs = { lang: "en", theme: "system", dadi: false };
let cache: { raw: string | null; value: Prefs } | undefined;

function read(): Prefs {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(KEY);
  } catch {
    return fallback;
  }
  if (cache?.raw === raw) return cache.value;
  let value = fallback;
  try {
    const p = JSON.parse(raw ?? "{}");
    value = {
      lang: p.lang === "hi" ? "hi" : "en",
      theme: ["dhoop", "angithi"].includes(p.theme) ? p.theme : "system",
      dadi: p.dadi === true,
    };
  } catch {}
  cache = { raw, value };
  return value;
}
export function apply(p: Prefs) {
  const html = document.documentElement;
  html.lang = p.lang;
  if (p.theme === "system") html.removeAttribute("data-theme");
  else html.dataset.theme = p.theme;
  html.dataset.dadi = p.dadi ? "on" : "off";
}
const listeners = new Set<() => void>();
export function setPrefs(change: Partial<Prefs>) {
  const next = { ...read(), ...change };
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {}
  apply(next);
  listeners.forEach((l) => l());
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  const storage = (e: StorageEvent) => e.key === KEY && listener();
  window.addEventListener("storage", storage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", storage);
  };
}
export function usePrefs() {
  return useSyncExternalStore(subscribe, read, () => fallback);
}
