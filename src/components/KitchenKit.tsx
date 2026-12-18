"use client";
import { useState } from "react";
import { kitPresets, type Kit } from "@/lib/andaaz";

type Item = keyof typeof kitPresets;
const names: Record<Item, [string, string]> = {
  katori: ["Katori", "कटोरी"],
  glass: ["Glass", "गिलास"],
  spoon: ["Serving spoon", "चम्मच"],
};
const sizes = ["small", "medium", "large"] as const;

/** Simple outline drawings, scaled to the chosen size. */
function Drawing({ item, scale }: { item: Item; scale: number }) {
  const s = 0.7 + scale * 0.18;
  return (
    <svg viewBox="0 0 80 60" aria-hidden="true" className="kit-drawing">
      <g
        transform={`translate(40 40) scale(${s}) translate(-40 -40)`}
        fill="none"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
      >
        {item === "katori" && (
          <>
            <path d="M18 30h44c-2 14-11 20-22 20S20 44 18 30Z" />
            <path d="M18 30c6 4 38 4 44 0" opacity=".5" />
          </>
        )}
        {item === "glass" && (
          <>
            <path d="M28 12h24l-3 40H31Z" />
            <path d="M30 28h20" opacity=".5" />
          </>
        )}
        {item === "spoon" && (
          <>
            <ellipse cx="24" cy="36" rx="12" ry="8" />
            <path d="M35 33 68 18" />
          </>
        )}
      </g>
    </svg>
  );
}

export function KitchenKit({
  kit,
  editable,
  busy,
  save,
}: {
  kit?: Kit;
  editable: boolean;
  busy: boolean;
  save: (kit: Kit) => void;
}) {
  const initial: Kit = kit ?? {
    katori: kitPresets.katori.medium,
    glass: kitPresets.glass.medium,
    spoon: kitPresets.spoon.large,
  };
  const [value, setValue] = useState<Kit>(initial);
  return (
    <section className="panel stack" aria-labelledby="kit-title">
      <div>
        <p className="eyebrow">KITCHEN KIT</p>
        <h2 id="kit-title">Your family’s measures</h2>
        <p className="muted">
          “Ek katori” means your katori. Pick the sizes closest to the ones in
          your kitchen and Nuskha uses them when it reads a measure from the
          video.
          {!kit && " Until you save, typical sizes are assumed."}
        </p>
      </div>
      {(Object.keys(kitPresets) as Item[]).map((item) => (
        <fieldset key={item} className="kit-row" disabled={!editable || busy}>
          <legend>
            {names[item][0]} <span lang="hi">{names[item][1]}</span>
          </legend>
          <div className="kit-options">
            {sizes.map((size, i) => {
              const ml = kitPresets[item][size];
              return (
                <label
                  key={size}
                  className={"kit-option" + (value[item] === ml ? " on" : "")}
                >
                  <input
                    type="radio"
                    name={item}
                    checked={value[item] === ml}
                    onChange={() => setValue({ ...value, [item]: ml })}
                  />
                  <Drawing item={item} scale={i} />
                  <span>
                    {size} · {ml} ml
                  </span>
                </label>
              );
            })}
          </div>
        </fieldset>
      ))}
      {editable && (
        <button
          className="btn"
          disabled={busy}
          onClick={() => save(value)}
          style={{ justifySelf: "start" }}
        >
          Save kitchen kit
        </button>
      )}
    </section>
  );
}
