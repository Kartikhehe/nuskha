/**
 * Records one clip per scene from the live site with Chrome's screencast:
 * a 1280×720 window rendered at 1.5× (1920×1080 frames, so text stays
 * readable at 720p), and phone clips at 390×844 rendered at 2×. A soft cursor dot
 * and click ripple are drawn into the page.
 *
 *   npx tsx capture.ts            all clips
 *   CLIPS=C4,C5 npx tsx capture.ts
 *
 * Signs in as the demo owner: DEMO_EMAIL and DEMO_PASSWORD (from the
 * environment or .env.local), else .qa/owner.json. Nothing it creates is left
 * behind: the answer link and invitations are turned off at the end.
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { chromium, type BrowserContext, type Locator, type Page } from "playwright";
import { build, family, pub, root, seconds } from "./lib";
import { site_url } from "./script";

const base = process.env.TEST_BASE_URL || site_url;
const only = process.env.CLIPS?.split(",");
const fam = family();
const recipeId =
  fam?.recipeId ?? process.env.DEMO_RECIPE_ID ?? "dcc62e92-e334-40ad-b837-683793637bef";
const familyName = process.env.DEMO_FAMILY ?? "Ghar ki Rasoi";
const desktop = { width: 1280, height: 720 },
  phone = { width: 390, height: 844 };
const clipsDir = join(pub, "clips");
mkdirSync(clipsDir, { recursive: true });

function account() {
  const env = { ...process.env };
  const local = join(root, ".env.local");
  if (existsSync(local))
    for (const row of readFileSync(local, "utf8").split("\n")) {
      const m = /^\s*(DEMO_EMAIL|DEMO_PASSWORD)\s*=\s*"?([^"\n]*)"?\s*$/.exec(row);
      if (m && !env[m[1]]) env[m[1]] = m[2];
    }
  if (env.DEMO_EMAIL && env.DEMO_PASSWORD)
    return { email: env.DEMO_EMAIL, password: env.DEMO_PASSWORD };
  return JSON.parse(readFileSync(join(root, ".qa/owner.json"), "utf8")) as {
    email: string;
    password: string;
  };
}

/* ---------- the page side: cursor, smooth scrolling ---------- */

/** Page-side script, as a string so the TypeScript loader leaves it alone. */
const decorate = `(() => {
  const add = () => {
    if (document.getElementById("__cursor")) return;
    document.documentElement.style.scrollBehavior = "auto";
    const dot = document.createElement("div");
    dot.id = "__cursor";
    dot.style.cssText =
      "position:fixed;left:0;top:0;width:24px;height:24px;margin:-12px 0 0 -12px;border-radius:50%;" +
      "background:rgba(201,74,23,.32);border:2px solid rgba(255,255,255,.95);box-shadow:0 2px 10px rgba(0,0,0,.28);" +
      "z-index:2147483647;pointer-events:none;transform:translate(-200px,-200px);transition:scale .12s";
    document.documentElement.appendChild(dot);
    addEventListener(
      "mousemove",
      (e) => (dot.style.transform = \`translate(\${e.clientX}px,\${e.clientY}px)\`),
      true,
    );
    addEventListener(
      "mousedown",
      (e) => {
        dot.style.scale = "0.8";
        const ring = document.createElement("div");
        ring.style.cssText =
          \`position:fixed;left:\${e.clientX}px;top:\${e.clientY}px;width:18px;height:18px;margin:-9px 0 0 -9px;\` +
          "border-radius:50%;border:2px solid #e9a23b;z-index:2147483647;pointer-events:none;" +
          "transition:transform .55s ease-out,opacity .55s ease-out";
        document.documentElement.appendChild(ring);
        requestAnimationFrame(() => {
          ring.style.transform = "scale(3.4)";
          ring.style.opacity = "0";
        });
        setTimeout(() => ring.remove(), 700);
      },
      true,
    );
    addEventListener("mouseup", () => (dot.style.scale = "1"), true);
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", add);
  else add();
  // The WhatsApp button opens wa.me; the film shows the link instead.
  window.open = () => null;
})();`;

const where = new WeakMap<Page, { x: number; y: number }>();
const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

async function glide(page: Page, x: number, y: number, ms = 700) {
  const vp = page.viewportSize()!;
  const from = where.get(page) ?? { x: vp.width * 0.62, y: vp.height * 0.78 };
  const n = Math.max(8, Math.round(ms / 16));
  for (let i = 1; i <= n; i++) {
    const e = ease(i / n);
    await page.mouse.move(from.x + (x - from.x) * e, from.y + (y - from.y) * e);
    await page.waitForTimeout(16);
  }
  where.set(page, { x, y });
}

async function scrollBy(page: Page, dy: number, ms = 900) {
  await page.evaluate(`new Promise((done) => {
    const s = scrollY, t0 = performance.now();
    function f(now) {
      const t = Math.min(1, (now - t0) / ${ms});
      const e = t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
      window.scrollTo(0, s + ${dy} * e);
      if (t < 1) requestAnimationFrame(f); else done(null);
    }
    requestAnimationFrame(f);
  })`);
}

/** Scroll so the element sits at `at` (0 top … 1 bottom) of the viewport. */
async function bring(page: Page, loc: Locator, at = 0.4, ms = 900) {
  await loc.waitFor();
  const box = await loc.evaluate((el) => {
    const r = el.getBoundingClientRect();
    return { top: r.top, height: r.height };
  });
  const vh = page.viewportSize()!.height;
  const dy = box.top - (vh * at - Math.min(box.height, vh * 0.6) / 2);
  if (Math.abs(dy) > 8) await scrollBy(page, dy, ms);
}

async function point(page: Page, loc: Locator, ms = 700) {
  await loc.waitFor();
  let b = (await loc.boundingBox())!;
  const vh = page.viewportSize()!.height;
  if (b.y < 0 || b.y + b.height > vh) {
    await bring(page, loc, 0.5, 800);
    b = (await loc.boundingBox())!;
  }
  await glide(page, b.x + b.width / 2, b.y + b.height / 2, ms);
}

async function click(page: Page, loc: Locator, ms = 700) {
  await point(page, loc, ms);
  await page.waitForTimeout(140);
  await page.mouse.down();
  await page.waitForTimeout(70);
  await page.mouse.up();
}

async function type(page: Page, loc: Locator, text: string) {
  await click(page, loc, 500);
  await page.keyboard.type(text, { delay: 55 });
}

/* ---------- recording ---------- */

async function record(page: Page, name: string, act: () => Promise<void>) {
  if (only && !only.includes(name)) return;
  const vp = page.viewportSize()!;
  const dpr = await page.evaluate(() => devicePixelRatio);
  const w = vp.width * dpr,
    h = vp.height * dpr;
  const dir = join(build, "frames", name);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const cdp = await page.context().newCDPSession(page);
  const frames: { t: number; file: string }[] = [];
  const writes: Promise<void>[] = [];
  cdp.on("Page.screencastFrame", (f) => {
    const file = join(dir, String(frames.length).padStart(5, "0") + ".jpg");
    frames.push({ t: f.metadata.timestamp ?? Date.now() / 1000, file });
    writes.push(writeFile(file, Buffer.from(f.data, "base64")));
    void cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => {});
  });
  await cdp.send("Page.startScreencast", {
    format: "jpeg",
    quality: 92,
    maxWidth: w,
    maxHeight: h,
  });
  await page.waitForTimeout(400);
  const start = Date.now() / 1000;
  await act();
  await page.waitForTimeout(500);
  const end = Date.now() / 1000;
  await cdp.send("Page.stopScreencast");
  await Promise.all(writes);
  await cdp.detach();
  // The frame showing at `start` opens the clip; each frame lasts until the next.
  let first = frames.findIndex((f) => f.t > start);
  if (first === -1) first = frames.length;
  const kept = frames.slice(Math.max(0, first - 1));
  if (!kept.length) throw Error(name + ": no frames were captured");
  const rows = ["ffconcat version 1.0"];
  kept.forEach((f, i) => {
    const t0 = Math.max(f.t, start),
      t1 = i + 1 < kept.length ? kept[i + 1].t : end;
    rows.push("file '" + f.file + "'", "duration " + Math.max(0.001, t1 - t0).toFixed(4));
  });
  rows.push("file '" + kept.at(-1)!.file + "'");
  const list = join(dir, "list.txt");
  writeFileSync(list, rows.join("\n"));
  const out = join(clipsDir, name + ".mp4");
  execFileSync("ffmpeg", [
    "-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", list,
    "-vf", `fps=30,scale=${w}:${h}:flags=lanczos,format=yuv420p`,
    "-c:v", "libx264", "-preset", "veryfast", "-crf", "16", "-movflags", "+faststart", out,
  ]);
  rmSync(dir, { recursive: true, force: true });
  console.info(name + ": " + seconds(out).toFixed(1) + " s");
}

/* ---------- helpers for the app ---------- */

async function theme(page: Page, t: "dhoop" | "angithi") {
  await page.evaluate(
    (t) => localStorage.setItem("nuskha-prefs", JSON.stringify({ lang: "en", theme: t, dadi: false })),
    t,
  );
}

async function go(page: Page, path: string, ready: Locator) {
  await page.goto(new URL(path, base).href);
  await ready.waitFor({ timeout: 60000 });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForLoadState("networkidle").catch(() => {});
  await page.waitForTimeout(600);
}

async function signIn(page: Page) {
  const me = account();
  await page.goto(new URL("/upload/", base).href);
  const email = page.getByRole("textbox", { name: "Email", exact: true });
  await email.waitFor({ timeout: 45000 });
  const pw = page.getByRole("button", { name: "Use a password" });
  if (await pw.count()) await pw.click();
  await email.fill(me.email);
  await page.getByLabel("Password", { exact: true }).fill(me.password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.getByLabel("Cooking video", { exact: true }).waitFor({ timeout: 45000 });
  return me.email;
}

/** Keep account addresses out of the film. */
async function mask(page: Page, email: string) {
  await page.evaluate((email) => {
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode())
      if (n.textContent?.includes(email))
        n.textContent = n.textContent.replaceAll(email, "family.cook@example.com");
    for (const i of document.querySelectorAll("input"))
      if (i.value.includes(email)) i.value = "family.cook@example.com";
  }, email);
}

async function ensureFamily(page: Page) {
  await go(page, "/app/family/", page.getByRole("heading", { name: "Family spaces." }));
  await page.waitForTimeout(2500);
  const select = page.getByRole("combobox", { name: "Family space" });
  if (await select.count()) {
    const names = await select.locator("option").allTextContents();
    if (names.includes(familyName)) {
      await select.selectOption({ label: familyName });
      await page.getByRole("heading", { name: familyName, level: 2 }).waitFor();
      return;
    }
  }
  const create = page.locator("details").filter({ hasText: "Create a family space" });
  if (!(await create.getAttribute("open"))) await create.locator("summary").click();
  await create.getByLabel("Family name").fill(familyName);
  await create.getByLabel("Your name in this family").fill(process.env.DEMO_NAME ?? "Kartik");
  await create.getByRole("button", { name: "Create space" }).click();
  await page.getByRole("heading", { name: familyName, level: 2 }).waitFor({ timeout: 30000 });
}

/* ---------- the clips ---------- */

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH });
const contexts: BrowserContext[] = [];
async function context(size: typeof desktop, scale: number) {
  const c = await browser.newContext({ viewport: size, deviceScaleFactor: scale, locale: "en-IN" });
  await c.addInitScript({ content: decorate });
  contexts.push(c);
  return c;
}

let puchoLink = "";
const cleanup: (() => Promise<void>)[] = [];
try {
  const pub_ = await (await context(desktop, 1.5)).newPage();
  const ph = await (await context(phone, 2)).newPage();
  const me = await (await context(desktop, 1.5)).newPage();

  // C1: landing hero; hover "thoda sa", then the sample.
  await pub_.goto(base);
  await theme(pub_, "dhoop");
  await go(pub_, "/", pub_.getByRole("heading", { level: 1 }));
  await record(pub_, "C1", async () => {
    await pub_.waitForTimeout(1200);
    await point(pub_, pub_.locator("h1 em").first(), 1100);
    await pub_.waitForTimeout(2600);
    await point(pub_, pub_.locator("figure").first(), 900);
    await pub_.waitForTimeout(1800);
    await point(pub_, pub_.getByRole("link", { name: "See a sample recipe" }), 800);
    await pub_.waitForTimeout(1500);
  });

  // C4: the evidence timeline on the public sample, in Angithi.
  await theme(pub_, "angithi");
  await go(pub_, "/sample/", pub_.getByRole("button", { name: "Start Cook Mode" }));
  await record(pub_, "C4", async () => {
    await pub_.waitForTimeout(700);
    const chip = pub_.locator(".ingredient summary").first();
    await click(pub_, chip, 900);
    await pub_.waitForTimeout(2200);
    const why = pub_.getByRole("button", { name: "Why?" }).nth(2);
    await bring(pub_, why, 0.45);
    await click(pub_, why);
    await pub_.waitForTimeout(2000);
    await scrollBy(pub_, -(await pub_.evaluate(() => scrollY)), 800);
    await click(pub_, pub_.getByRole("tab", { name: "Timeline" }));
    const lanes = pub_.getByRole("region", { name: "Evidence timeline" });
    await bring(pub_, lanes, 0.5, 1000);
    await pub_.waitForTimeout(2200);
    await click(pub_, lanes.getByRole("button", { name: /^0:16, Done/ }));
    await pub_.waitForTimeout(2200);
    await click(pub_, lanes.getByRole("button", { name: "2×", exact: true }), 600);
    await pub_.waitForTimeout(1200);
    const seen = lanes.getByRole("button", { name: /^0:18, Seen: Visible apple/ });
    await point(pub_, seen, 800);
    await pub_.waitForTimeout(1500);
    await click(pub_, seen, 300);
    await pub_.waitForTimeout(2200);
  });

  // C5: cue polaroids and the step's own clip.
  await go(pub_, "/sample/", pub_.getByRole("button", { name: "Start Cook Mode" }));
  await record(pub_, "C5", async () => {
    const cue = pub_.locator("article").filter({ hasText: "Add the apple" });
    await bring(pub_, cue, 0.5, 1100);
    await point(pub_, cue.getByRole("figure", { name: "Not yet" }), 800);
    await pub_.waitForTimeout(1300);
    await point(pub_, cue.getByRole("figure", { name: "Ready" }), 700);
    await pub_.waitForTimeout(1300);
    await click(pub_, cue.getByRole("button", { name: /^Play the clip/ }));
    await pub_.waitForTimeout(4500);
  });

  // C12a and C12b: how it works (diagram, cost, AWS table) and about.
  await theme(pub_, "dhoop");
  await go(pub_, "/how-it-works/", pub_.getByRole("heading", { level: 1 }));
  await record(pub_, "C12a", async () => {
    await pub_.waitForTimeout(2500);
    await bring(pub_, pub_.getByRole("heading", { name: "What a recipe costs to make" }), 0.3, 1200);
    await point(pub_, pub_.locator("strong").filter({ hasText: "₹" }), 900);
    await pub_.waitForTimeout(3200);
    await bring(pub_, pub_.getByRole("heading", { name: "Where AWS fits" }), 0.12, 1300);
    for (const row of ["Cognito and S3", "Amazon Transcribe", "Amazon Nova on Bedrock", "MediaConvert", "Step Functions and Lambda", "Strands Agents"]) {
      await point(pub_, pub_.getByRole("rowheader", { name: row }), 450);
      await pub_.waitForTimeout(600);
    }
    await pub_.waitForTimeout(1200);
  });
  await go(pub_, "/about/", pub_.getByRole("heading", { level: 1 }));
  await record(pub_, "C12b", async () => {
    await pub_.waitForTimeout(800);
    await bring(pub_, pub_.getByRole("heading", { name: "People already pay to keep family voices" }), 0.15, 1500);
    await pub_.waitForTimeout(2500);
    await scrollBy(pub_, 380, 2200);
    await pub_.waitForTimeout(1800);
  });

  // C9: Cook Mode on a phone.
  await ph.goto(base);
  await theme(ph, "dhoop");
  await go(ph, "/sample/", ph.getByRole("button", { name: "Start Cook Mode" }));
  await record(ph, "C9", async () => {
    await ph.waitForTimeout(600);
    await click(ph, ph.getByRole("button", { name: "Start Cook Mode" }));
    const dialog = ph.getByRole("dialog");
    await dialog.waitFor();
    await ph.waitForTimeout(1500);
    const read = dialog.getByRole("button", { name: /read|सुन|aloud/i }).first();
    if (await read.count()) {
      await click(ph, read);
      await ph.waitForTimeout(1600);
    }
    const timer = dialog.getByRole("button", { name: /timer/i }).first();
    if (await timer.count()) {
      await click(ph, timer);
      await ph.waitForTimeout(1800);
    }
    await click(ph, dialog.getByRole("button", { name: /next|agla|अगला/i }).first());
    await ph.waitForTimeout(2200);
  });

  // Signed in from here.
  const email = await signIn(me);
  await theme(me, "dhoop");

  // C2: the upload page: coach, file, recording health, consent.
  await go(me, "/upload/", me.getByLabel("Cooking video", { exact: true }));
  await record(me, "C2", async () => {
    await me.waitForTimeout(1500);
    const pick = me.getByRole("button", { name: "Cooking video" });
    await bring(me, pick, 0.35, 1000);
    const chooser = me.waitForEvent("filechooser");
    await click(me, pick);
    await (await chooser).setFiles(fam ? join(root, "demo-assets", fam.video) : join(root, "public/sample/recording.mp4"));
    const health = me.getByRole("region", { name: "Recording health" });
    await health.getByRole("status").waitFor({ timeout: 30000 });
    await bring(me, health, 0.45, 1000);
    await me.waitForTimeout(2600);
    await type(me, me.getByRole("textbox", { name: "Cook’s name" }), fam?.cook ?? "Sample cook");
    await type(me, me.getByRole("textbox", { name: "Relation" }), fam?.relation ?? "Guest cook");
    const consent = me.getByRole("checkbox", { name: /I have asked the cook/ });
    await bring(me, consent, 0.5, 900);
    await click(me, consent);
    await me.waitForTimeout(900);
    await point(me, me.getByRole("button", { name: "Upload recording" }), 800);
    await me.waitForTimeout(1500);
  });

  // C3: the real run, replayed with its AWS stages.
  await go(me, "/recipe/" + recipeId + "/", me.getByRole("button", { name: "Start Cook Mode" }));
  await record(me, "C3", async () => {
    const replay = me.getByRole("link", { name: "Replay processing history" });
    await bring(me, replay, 0.6, 900);
    await click(me, replay);
    const panel = me.locator("section.panel").filter({ hasText: "REPLAY OF A REAL RUN" });
    await panel.waitFor({ timeout: 30000 });
    await bring(me, panel, 0.42, 700);
    await me.waitForTimeout(16000);
  });

  // C6a: Pucho tab and the WhatsApp link.
  await go(me, "/recipe/" + recipeId + "/", me.getByRole("button", { name: "Start Cook Mode" }));
  await record(me, "C6a", async () => {
    await me.waitForTimeout(600);
    await click(me, me.getByRole("tab", { name: /^Pucho / }));
    const send = me.getByRole("button", { name: /on WhatsApp$/ });
    await bring(me, send, 0.55, 1000);
    await me.waitForTimeout(1000);
    await click(me, send);
    const field = me.locator("#pucho input[readonly]");
    await field.waitFor({ timeout: 30000 });
    puchoLink = await field.inputValue();
    await me.waitForTimeout(2500);
  });
  if (puchoLink)
    cleanup.push(async () => {
      await go(me, "/recipe/" + recipeId + "/", me.getByRole("button", { name: "Start Cook Mode" }));
      await me.getByRole("tab", { name: /^Pucho / }).click();
      const off = me.getByRole("button", { name: "Turn off answer link" });
      if (await off.count()) {
        await off.click();
        await me.getByText("The answer link is turned off.").waitFor();
      }
    });

  // C6b: what the cook sees on her phone.
  if (puchoLink) {
    await go(ph, puchoLink, ph.getByRole("heading", { level: 1 }));
    await record(ph, "C6b", async () => {
      await ph.waitForTimeout(1800);
      const listen = ph.getByRole("button").filter({ hasText: /सुन|Listen|play/i }).first();
      if (await listen.count()) {
        await click(ph, listen);
        await ph.waitForTimeout(2500);
      }
      const mic = ph.locator(".pucho-mic").first();
      if (await mic.count()) await bring(ph, mic, 0.55, 900), await point(ph, mic, 700);
      await ph.waitForTimeout(3000);
    });
  }

  // C7 (family cut only): her real answer, back in the recipe.
  if (fam) {
    await go(me, "/recipe/" + recipeId + "/", me.getByRole("button", { name: "Start Cook Mode" }));
    await record(me, "C7", async () => {
      await me.waitForTimeout(600);
      await click(me, me.getByRole("tab", { name: /^Pucho / }));
      const answered = me.locator("#pucho article").filter({ hasText: /Answered by/i }).first();
      await bring(me, answered, 0.45, 1000);
      const play = answered.getByRole("button").first();
      if (await play.count()) await click(me, play);
      await me.waitForTimeout(5000);
      await click(me, me.getByRole("tab", { name: "Recipe" }));
      await me.waitForTimeout(2500);
    });
  }

  // C8 and C10: the family space, its measures and roles.
  await ensureFamily(me);
  await record(me, "C8", async () => {
    const kit = me.locator('section[aria-labelledby="kit-title"]');
    await bring(me, kit, 0.45, 1400);
    await me.waitForTimeout(1200);
    const katori = kit.locator("fieldset").first().locator("label.kit-option");
    await click(me, katori.last(), 900);
    await me.waitForTimeout(1300);
    const spoon = kit.locator("fieldset").last().locator("label.kit-option");
    await point(me, spoon.first(), 900);
    await me.waitForTimeout(2200);
  });
  await scrollBy(me, -(await me.evaluate(() => scrollY)), 10);
  await record(me, "C10", async () => {
    await me.waitForTimeout(800);
    const role = me.getByRole("combobox", { name: "Invitation role" });
    await bring(me, role, 0.45, 1000);
    await click(me, role);
    await role.selectOption("editor");
    await me.waitForTimeout(700);
    await click(me, me.getByRole("button", { name: "Create invitation" }));
    await me.getByText("Single-use link · valid for seven days").waitFor({ timeout: 30000 });
    await mask(me, email);
    await me.waitForTimeout(2800);
  });
  cleanup.push(async () => {
    await ensureFamily(me);
    const panel = me.locator("section").filter({ has: me.getByRole("heading", { name: "Invite someone" }) });
    const revoke = panel.getByRole("button", { name: "Revoke" });
    for (let i = 0; i < 20 && (await revoke.count()); i++) {
      const left = await revoke.count();
      await revoke.first().click({ timeout: 15000 }).catch(() => {});
      for (let w = 0; w < 30 && (await revoke.count()) >= left; w++) await me.waitForTimeout(500);
    }
    if (await revoke.count()) throw Error("Some invitations are still open");
  });

  // C11: account security and the user's data.
  await go(me, "/app/account/", me.getByRole("heading", { name: "Account." }));
  await mask(me, email);
  await record(me, "C11", async () => {
    await me.waitForTimeout(700);
    await bring(me, me.getByRole("heading", { name: "Security" }), 0.25, 1000);
    await point(me, me.getByRole("button", { name: "Sign out of all devices" }), 800);
    await me.waitForTimeout(1200);
    await point(me, me.getByRole("button", { name: "Export my data" }), 700);
    await me.waitForTimeout(1000);
    await bring(me, me.getByRole("heading", { name: "Delete account" }), 0.4, 900);
    await point(me, me.getByRole("button", { name: "Delete my account" }), 700);
    await me.waitForTimeout(1600);
  });
} finally {
  for (const undo of cleanup)
    await undo().catch((e) => console.warn("Clean-up step failed: " + (e as Error).message));
  for (const c of contexts) await c.close().catch(() => {});
  await browser.close();
}
