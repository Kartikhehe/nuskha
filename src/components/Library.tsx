"use client";
import Link from "next/link";
import Image from "next/image";
import { useCallback, useEffect, useState } from "react";
import { z } from "zod";
import { Plus, Notebook, ArrowRight } from "lucide-react";
import { AuthGate } from "./AuthGate";
import { request, cardSchema, message } from "@/lib/client";
import type { Card } from "@/lib/view";
import { features } from "@/config/features";
import { savedRecipes, type Saved } from "@/lib/kitchen-cache";
function Shelf() {
  const [cards, setCards] = useState<Card[]>(),
    [error, setError] = useState(""),
    [since] = useState(() => Date.now()),
    [saved, setSaved] = useState<Saved[]>([]);
  const load = useCallback(() => {
    request("shelf", {}, z.array(cardSchema))
      .then((cards) => {
        setCards(cards);
        setError("");
      })
      .catch((e) => {
        setError(message(e));
        // Without signal, offer the recipes saved on this device.
        if (features.offline) void savedRecipes().then(setSaved);
      });
  }, []);
  useEffect(() => {
    load();
  }, [load]);
  return (
    <section className="page">
      <p className="eyebrow">
        <i /> FAMILY COLLECTION
      </p>
      <div className="section-heading">
        <h1>Rasoi shelf.</h1>
        <Link className="btn" href="/upload">
          <Plus size={16} /> Add a video
        </Link>
      </div>
      {error ? (
        <>
          <div role="alert">
            {error} <button onClick={load}>Try again</button>
          </div>
          {saved.length > 0 && (
            <>
              <h2>Saved on this device</h2>
              <p className="hint">These open without signal.</p>
              <div className="grid">
                {saved.map(({ book }) => (
                  <a
                    className="panel shelf-card"
                    key={book.id}
                    href={"/recipe/" + book.id}
                  >
                    <h3>{book.title}</h3>
                    <p>
                      {book.cookName} · {book.cookRelation}
                    </p>
                  </a>
                ))}
              </div>
            </>
          )}
        </>
      ) : !cards ? (
        <p role="status">Opening your shelf…</p>
      ) : !cards.length ? (
        <div className="panel empty">
          <Notebook size={36} />
          <h2>Your first recipe starts here.</h2>
          <p>
            Record the cook, upload the video, then check the words and measures
            together.
          </p>
          <Link className="text-link" href="/sample">
            See a sample recipe <ArrowRight size={15} />
          </Link>
        </div>
      ) : (
        <div className="grid">
          {cards.map((c) => (
            <a className="panel shelf-card" key={c.id} href={"/recipe/" + c.id}>
              {c.hero && (
                <Image
                  src={c.hero}
                  alt=""
                  width={320}
                  height={180}
                  unoptimized
                />
              )}
              <span className="chip">{c.status.toLowerCase()}</span>
              {c.answeredAt &&
                since - Date.parse(c.answeredAt) < 7 * 86400_000 && (
                  <span className="chip confirmed voice-badge">
                    New voice answer
                  </span>
                )}
              <h3>{c.title}</h3>
              <p>
                {c.cookName} · {c.cookRelation}
              </p>
            </a>
          ))}
        </div>
      )}
    </section>
  );
}
export default function Library() {
  return (
    <AuthGate>
      <Shelf />
    </AuthGate>
  );
}
