"use client";
import { useSyncExternalStore } from "react";
import { PuchoAnswer } from "./PuchoAnswer";
const subscribe = () => () => {};
/** The static host serves every /pucho/<token> from one page; read the token here. */
export function PuchoRoute() {
  const token = useSyncExternalStore(
    subscribe,
    () => location.pathname.split("/").filter(Boolean)[1] ?? "",
    () => "",
  );
  return token && token !== "view" ? (
    <PuchoAnswer token={token} />
  ) : (
    <section className="pucho-page">
      <p className="pucho-big" role="status">
        …
      </p>
    </section>
  );
}
