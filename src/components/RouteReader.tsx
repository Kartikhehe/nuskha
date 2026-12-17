"use client";
import { useSyncExternalStore, Suspense } from "react";
import { PrivateRecipe, PublicRecipe } from "./RecipePage";
const subscribe = () => () => {};
export function RouteReader({ shared }: { shared: boolean }) {
  const key = useSyncExternalStore(
    subscribe,
    () => location.pathname.split("/").filter(Boolean).at(-1) ?? "",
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
