"use client";
import { useSyncExternalStore, Suspense } from "react";
import { PrivateRecipe, PublicRecipe } from "./RecipePage";
const subscribe = () => () => {};
export function RouteReader({ shared }: { shared: boolean }) {
  const key = useSyncExternalStore(
    subscribe,
    () => {
      const parts = location.pathname.split("/").filter(Boolean);
      return parts.at(-1) === "timeline"
        ? (parts.at(-2) ?? "")
        : (parts.at(-1) ?? "");
    },
    () => "",
  );
  return !key ? (
    <p role="status">Opening recipe…</p>
  ) : (
    <Suspense fallback={<p>Opening notebook…</p>}>
      {shared ? <PublicRecipe token={key} /> : <PrivateRecipe id={key} />}
    </Suspense>
  );
}
