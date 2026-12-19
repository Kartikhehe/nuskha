import React, { useEffect, useState } from "react";
import {
  AbsoluteFill,
  Audio,
  Easing,
  Freeze,
  Img,
  OffthreadVideo,
  Sequence,
  continueRender,
  delayRender,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import type { Plan, PlanScene, PlanShot } from "./plan";

/* Design tokens from the app (src/app/globals.css). */
const dhoop = {
  paper: "#fbf6ee",
  surface: "#fffdf8",
  ink: "#2b1d14",
  muted: "#6e5e50",
  gajar: "#b8441a",
  line: "#e8dccb",
  shadow: "rgba(37,29,20,.16)",
};
const angithi = {
  paper: "#17110d",
  surface: "#221a14",
  ink: "#f4ebe1",
  muted: "#bba897",
  gajar: "#ff7a45",
  line: "#3a2e25",
  shadow: "rgba(0,0,0,.5)",
};
const kesar = "#e9a23b",
  kesarWash = "#f5e5bf",
  kesarInk = "#684719";
const display = "'Fraunces', Georgia, serif",
  ui = "'Manrope', Arial, sans-serif",
  hindi = "'Tiro Devanagari Hindi', serif";

const fonts: [string, string, string?][] = [
  ["Fraunces", "fonts/fraunces-normal.woff2"],
  ["Fraunces", "fonts/fraunces-italic.woff2", "italic"],
  ["Manrope", "fonts/manrope.woff2"],
  ["Tiro Devanagari Hindi", "fonts/tiro.woff2"],
];

function useFonts() {
  const [handle] = useState(() => delayRender("Loading fonts"));
  useEffect(() => {
    Promise.all(
      fonts.map(([family, file, style]) => {
        const f = new FontFace(family, `url(${staticFile(file)})`, {
          style: style ?? "normal",
          weight: "100 900",
        });
        return f.load().then((loaded) => document.fonts.add(loaded));
      }),
    ).then(() => continueRender(handle));
  }, [handle]);
}

const palette = (s: PlanScene) => (s.theme === "angithi" ? angithi : dhoop);

/** "How much is *thoda sa*?" → serif with the starred part in italic gajar. */
function Emph({ text, color }: { text: string; color: string }) {
  const parts = text.split("*");
  return (
    <>
      {parts.map((p, i) =>
        i % 2 ? (
          <em key={i} style={{ color, fontStyle: "italic" }}>
            {p}
          </em>
        ) : (
          <React.Fragment key={i}>{p}</React.Fragment>
        ),
      )}
    </>
  );
}

function Background({ scene }: { scene: PlanScene }) {
  const c = palette(scene);
  const glow =
    scene.theme === "angithi"
      ? "radial-gradient(ellipse at 30% 110%, rgba(255,122,69,.16), transparent 60%)"
      : "radial-gradient(ellipse at 70% -10%, rgba(233,162,59,.14), transparent 55%)";
  return <AbsoluteFill style={{ background: c.paper, backgroundImage: glow }} />;
}

/** The thread motif: a kesar line drawn across as each scene opens. */
function Thread({ scene }: { scene: PlanScene }) {
  const f = useCurrentFrame();
  const draw = interpolate(f, [4, 34], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.inOut(Easing.cubic),
  });
  const fade = interpolate(f, [40, 70], [0.9, 0.25], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const y = scene.kind === "type" || scene.kind === "dadi" ? 900 : 1040;
  const d = `M -20 ${y} C 480 ${y - 40}, 860 ${y + 30}, 1940 ${y - 20}`;
  return (
    <svg width={1920} height={1080} style={{ position: "absolute", inset: 0 }}>
      <path
        d={d}
        fill="none"
        stroke={kesar}
        strokeWidth={3}
        strokeLinecap="round"
        pathLength={1}
        strokeDasharray={1}
        strokeDashoffset={1 - draw}
        opacity={fade}
      />
    </svg>
  );
}

function ShotMedia({ shot }: { shot: PlanShot }) {
  const f = useCurrentFrame();
  const video = (
    <OffthreadVideo
      src={staticFile("clips/" + shot.clip + ".mp4")}
      trimBefore={shot.trim}
      playbackRate={shot.rate}
      muted
      style={{ width: "100%", height: "100%", display: "block" }}
    />
  );
  return f < shot.play ? video : <Freeze frame={shot.play - 1}>{video}</Freeze>;
}

function BrowserFrame({ shot, scene }: { shot: PlanShot; scene: PlanScene }) {
  const f = useCurrentFrame();
  const c = palette(scene);
  const push = interpolate(f, [0, shot.dur], [1, 1.06], { extrapolateRight: "clamp" });
  const w = 1520,
    h = (w * 9) / 16,
    bar = 44;
  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center" }}>
      <div
        style={{
          width: w,
          height: h + bar,
          marginTop: -24,
          borderRadius: 18,
          overflow: "hidden",
          background: c.surface,
          boxShadow: `0 30px 80px ${c.shadow}, 0 4px 14px ${c.shadow}`,
          border: `1px solid ${c.line}`,
          transform: `scale(${push})`,
        }}
      >
        <div
          style={{
            height: bar,
            display: "flex",
            alignItems: "center",
            gap: 9,
            padding: "0 18px",
            borderBottom: `1px solid ${c.line}`,
            background: c.surface,
          }}
        >
          {["#e26d5a", "#e9a23b", "#6f9a55"].map((x) => (
            <span key={x} style={{ width: 12, height: 12, borderRadius: 6, background: x, opacity: 0.8 }} />
          ))}
          <span
            style={{
              marginLeft: 18,
              padding: "6px 18px",
              borderRadius: 999,
              background: scene.theme === "angithi" ? "#2a2019" : "#f5eddf",
              color: c.muted,
              font: `500 16px ${ui}`,
            }}
          >
            {shot.url}
          </span>
        </div>
        <div style={{ width: w, height: h }}>
          <ShotMedia shot={shot} />
        </div>
      </div>
    </AbsoluteFill>
  );
}

function PhoneFrame({ shot }: { shot: PlanShot }) {
  const f = useCurrentFrame();
  const push = interpolate(f, [0, shot.dur], [1, 1.05], { extrapolateRight: "clamp" });
  const h = 880,
    w = (h * 390) / 844;
  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center" }}>
      <div
        style={{
          padding: 14,
          marginTop: -20,
          borderRadius: 58,
          background: "#1d1612",
          boxShadow: "0 40px 90px rgba(37,29,20,.35), inset 0 0 0 2px #3a2e25",
          transform: `scale(${push})`,
        }}
      >
        <div style={{ width: w, height: h, borderRadius: 44, overflow: "hidden", background: "#fff" }}>
          <ShotMedia shot={shot} />
        </div>
      </div>
    </AbsoluteFill>
  );
}

function Pill({ text, i, scene, big }: { text: string; i: number; scene: PlanScene; big?: boolean }) {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = spring({ frame: f, fps, config: { damping: 18, stiffness: 140 } });
  const dark = scene.theme === "angithi";
  return (
    <div
      style={{
        opacity: s,
        transform: `translateY(${(1 - s) * 18}px)`,
        display: "inline-flex",
        alignItems: "center",
        gap: 12,
        padding: big ? "16px 26px" : "12px 22px",
        borderRadius: 999,
        background: dark ? "#3a2a12" : kesarWash,
        color: dark ? "#f2b652" : kesarInk,
        border: `1.5px solid ${kesar}`,
        boxShadow: "0 8px 22px rgba(37,29,20,.18)",
        font: `700 ${big ? 25 : 23}px ${ui}`,
        letterSpacing: 0.1,
        whiteSpace: "nowrap",
      }}
      key={i}
    >
      <span style={{ width: 10, height: 10, borderRadius: 5, background: kesar }} />
      {text}
    </div>
  );
}

function Callouts({ scene }: { scene: PlanScene }) {
  const f = useCurrentFrame();
  const shown = scene.callouts.filter((c) => c.at <= f);
  if (!shown.length) return null;
  if (scene.kind === "chips")
    return (
      <AbsoluteFill style={{ justifyContent: "flex-end", alignItems: "center", paddingBottom: 26 }}>
        <div style={{ display: "flex", gap: 14, flexWrap: "wrap", justifyContent: "center", maxWidth: 1800 }}>
          {shown.map((c, i) => (
            <Sequence key={c.text} from={c.at} layout="none">
              <Pill text={c.text} i={i} scene={scene} big />
            </Sequence>
          ))}
        </div>
      </AbsoluteFill>
    );
  // Newest at the bottom, at most four, over the lower left of the frame.
  const last = shown.slice(-4);
  return (
    <AbsoluteFill style={{ justifyContent: "flex-end", alignItems: "flex-start", padding: "0 0 70px 150px" }}>
      <div style={{ display: "flex", flexDirection: "column", gap: 12, alignItems: "flex-start" }}>
        {last.map((c, i) => (
          <Sequence key={c.text} from={c.at} layout="none">
            <Pill text={c.text} i={i} scene={scene} />
          </Sequence>
        ))}
      </div>
    </AbsoluteFill>
  );
}

function Credit({ scene, text }: { scene: PlanScene; text: string }) {
  return (
    <div
      style={{
        position: "absolute",
        right: 34,
        bottom: 14,
        font: `500 15px ${ui}`,
        color: palette(scene).muted,
        opacity: 0.85,
      }}
    >
      {text}
    </div>
  );
}

function TypeScene({ scene }: { scene: PlanScene }) {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const c = palette(scene);
  return (
    <AbsoluteFill style={{ justifyContent: "center", padding: "0 180px", gap: 30 }}>
      {scene.type.map((t, i) => {
        const at = scene.typeAt[i] ?? 0;
        const s = spring({ frame: f - at, fps, config: { damping: 20, stiffness: 90 } });
        const devanagari = /[ऀ-ॿ]/.test(t);
        const big = scene.kind === "dadi";
        return (
          <div
            key={i}
            style={{
              opacity: s,
              transform: `translateY(${(1 - s) * 26}px)`,
              font: `${devanagari ? 400 : 560} ${big ? (devanagari ? 96 : 118) : 76}px ${devanagari ? hindi : display}`,
              color: devanagari ? c.muted : c.ink,
              lineHeight: 1.12,
              letterSpacing: devanagari ? 0 : -1.2,
              textAlign: big ? "center" : "left",
            }}
          >
            <Emph text={t} color={c.gajar} />
          </div>
        );
      })}
    </AbsoluteFill>
  );
}

function DadiScene({ scene }: { scene: PlanScene }) {
  const f = useCurrentFrame();
  const d = scene.dadi!;
  if (!d) return <TypeScene scene={scene} />;
  const dim = interpolate(f, [d.dur - 6, d.dur + 12], [0, 0.72], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const video = (
    <OffthreadVideo
      src={staticFile(d.file)}
      trimBefore={d.from}
      style={{ width: "100%", height: "100%", objectFit: "cover" }}
    />
  );
  return (
    <AbsoluteFill>
      {f < d.dur ? video : <Freeze frame={d.dur - 1}>{React.cloneElement(video, { muted: true })}</Freeze>}
      <AbsoluteFill style={{ background: `rgba(23,17,13,${dim})` }} />
      {f < d.dur && (
        <AbsoluteFill style={{ justifyContent: "flex-end", alignItems: "center", paddingBottom: 80 }}>
          <div style={{ font: `400 44px ${hindi}`, color: "#fff", textShadow: "0 2px 14px rgba(0,0,0,.6)" }}>
            {d.words}
          </div>
          <div style={{ font: `600 30px ${ui}`, color: "#f4ebe1", marginTop: 8, textShadow: "0 2px 12px rgba(0,0,0,.6)" }}>
            {d.caption}
          </div>
        </AbsoluteFill>
      )}
      <Sequence from={d.dur}>
        <TypeScene scene={{ ...scene, type: scene.type.slice(1), typeAt: [6] }} />
      </Sequence>
    </AbsoluteFill>
  );
}

function Outro({ plan, scene }: { plan: Plan; scene: PlanScene }) {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = spring({ frame: f, fps, config: { damping: 22, stiffness: 80 } });
  const late = spring({ frame: f - 24, fps, config: { damping: 22, stiffness: 80 } });
  const c = palette(scene);
  return (
    <AbsoluteFill style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 130 }}>
      <div style={{ opacity: s, transform: `translateY(${(1 - s) * 20}px)` }}>
        <div style={{ font: `600 150px ${display}`, color: c.ink, letterSpacing: -3, lineHeight: 1 }}>
          Nuskha <span style={{ font: `400 84px ${hindi}`, color: c.muted, letterSpacing: 0 }}>नुस्खा</span>
        </div>
        <div style={{ font: `500 46px ${display}`, color: c.ink, marginTop: 22 }}>
          <Emph text="Every *thoda sa*, measured." color={c.gajar} />
        </div>
        <div style={{ opacity: late, marginTop: 54, font: `600 28px ${ui}`, color: c.ink, lineHeight: 1.7 }}>
          {plan.site.replace("https://", "")}
          <br />
          {plan.repo.replace("https://", "")}
          <div style={{ font: `500 24px ${ui}`, color: c.muted, marginTop: 18 }}>
            Kartik Raj · Winter Hacks 2026 · Andaaz Se
          </div>
        </div>
      </div>
      <div
        style={{
          opacity: late,
          padding: 22,
          borderRadius: 26,
          background: "#fffdf8",
          boxShadow: "0 24px 70px rgba(0,0,0,.4)",
          textAlign: "center",
        }}
      >
        <Img src={staticFile("qr.png")} style={{ width: 300, height: 300, display: "block" }} />
        <div style={{ font: `600 20px ${ui}`, color: "#2b1d14", marginTop: 10 }}>Open the live app</div>
      </div>
    </AbsoluteFill>
  );
}

function Scene({ plan, scene }: { plan: Plan; scene: PlanScene }) {
  const f = useCurrentFrame();
  const fadeIn = interpolate(f, [0, plan.fade], [0, 1], { extrapolateRight: "clamp" });
  return (
    <AbsoluteFill style={{ opacity: scene.start === 0 ? 1 : fadeIn }}>
      <Background scene={scene} />
      {scene.kind === "type" && <TypeScene scene={scene} />}
      {scene.kind === "dadi" && <DadiScene scene={scene} />}
      {scene.kind === "outro" && <Outro plan={plan} scene={scene} />}
      {scene.shots.map((shot) => (
        <Sequence key={shot.clip + shot.start} from={shot.start} durationInFrames={shot.dur + plan.fade}>
          <ShotFade fade={plan.fade} first={shot.start === 0}>
            {shot.frame === "phone" ? <PhoneFrame shot={shot} /> : <BrowserFrame shot={shot} scene={scene} />}
          </ShotFade>
        </Sequence>
      ))}
      <Thread scene={scene} />
      <Callouts scene={scene} />
      {scene.sampleCredit && <Credit scene={scene} text={plan.credit} />}
      {scene.audio && (
        <Sequence from={scene.audio.at} layout="none">
          <Audio src={staticFile(scene.audio.file)} />
        </Sequence>
      )}
    </AbsoluteFill>
  );
}

function ShotFade({ fade, first, children }: { fade: number; first: boolean; children: React.ReactNode }) {
  const f = useCurrentFrame();
  const o = first ? 1 : interpolate(f, [0, fade], [0, 1], { extrapolateRight: "clamp" });
  return <AbsoluteFill style={{ opacity: o }}>{children}</AbsoluteFill>;
}

export function Film({ plan }: { plan: Plan }) {
  useFonts();
  return (
    <AbsoluteFill style={{ background: "#17110d" }}>
      {plan.scenes.map((scene) => (
        <Sequence key={scene.id} from={scene.start} durationInFrames={scene.dur + plan.fade}>
          <Scene plan={plan} scene={scene} />
        </Sequence>
      ))}
    </AbsoluteFill>
  );
}

export function Thumb({ plan }: { plan: Plan }) {
  useFonts();
  return (
    <AbsoluteFill style={{ background: angithi.paper, flexDirection: "row" }}>
      <Img
        src={staticFile(plan.thumb.image)}
        style={{ width: 640, height: 720, objectFit: "cover", objectPosition: plan.thumb.position, filter: "saturate(1.08)" }}
      />
      <div
        style={{
          flex: 1,
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          padding: "0 56px",
          backgroundImage: "radial-gradient(ellipse at 20% 110%, rgba(255,122,69,.22), transparent 60%)",
        }}
      >
        <div style={{ font: `400 46px ${hindi}`, color: angithi.muted }}>थोड़ा सा घी…</div>
        <div style={{ font: `600 92px ${display}`, color: angithi.ink, lineHeight: 1.04, letterSpacing: -2, marginTop: 10 }}>
          <Emph text="How much is *thoda sa*?" color={angithi.gajar} />
        </div>
        <div style={{ font: `700 28px ${ui}`, color: kesar, marginTop: 30 }}>Nuskha · built on AWS</div>
      </div>
    </AbsoluteFill>
  );
}
