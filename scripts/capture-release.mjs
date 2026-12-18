import { chromium } from "playwright";
import { mkdir, readFile } from "node:fs/promises";
import { join } from "node:path";
const base = process.env.TEST_BASE_URL || "http://127.0.0.1:3100";
const desktop = { width: 1440, height: 960 },
  phone = { width: 390, height: 844 };
const dir = "submission/screenshots";
await mkdir(dir, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH,
});
try {
  const page = await browser.newPage({ viewport: desktop });
  const go = async (path) => {
    const r = await page.goto(new URL(path, base).href);
    if (!r?.ok()) throw Error("Page is unavailable");
    await page.evaluate(() => document.fonts.ready);
  };
  const shot = async (name) =>
    page.screenshot({ path: join(dir, name + ".png"), animations: "disabled" });
  await go("/");
  await shot("01-landing-desktop");
  await page.setViewportSize(phone);
  await shot("02-landing-mobile");
  await page.setViewportSize(desktop);
  await go("/how-it-works/");
  await shot("11-how-it-works-desktop");
  await go("/sample/");
  await page.getByRole("button", { name: "Start Cook Mode" }).waitFor();
  await shot("05-recipe-desktop");
  const ingredient = page.locator(".ingredient").first();
  await ingredient.locator("summary").click();
  await ingredient.scrollIntoViewIfNeeded();
  await ingredient.screenshot({
    path: join(dir, "06-andaaz-popover-desktop.png"),
  });
  const cue = page.locator("aside.cue").last();
  await cue.scrollIntoViewIfNeeded();
  await cue.screenshot({ path: join(dir, "07-cue-cards-desktop.png") });
  await page.getByRole("tab", { name: /^Pucho / }).click();
  const questions = page
    .locator("section.panel")
    .filter({ has: page.getByRole("heading", { name: /^Pucho / }) });
  await questions.screenshot({ path: join(dir, "08-pucho-dadi-desktop.png") });
  await page.getByRole("tab", { name: "Timeline" }).click();
  await page.getByText("Said", { exact: true }).first().waitFor();
  await page
    .getByRole("heading", { name: "Evidence timeline" })
    .evaluate((el) => el.scrollIntoView({ block: "start" }));
  await page.waitForTimeout(400);
  await shot("12-timeline-desktop");
  await page.getByRole("tab", { name: "Recipe" }).click();
  await page.setViewportSize(phone);
  await page.getByRole("button", { name: "Start Cook Mode" }).click();
  await page.getByRole("dialog").waitFor();
  await shot("09-cook-mode-mobile");
  await page.keyboard.press("Escape");
  await page.setViewportSize(desktop);
  await go("/sample/book/");
  await page.locator("img.qr").last().waitFor();
  await page.waitForTimeout(300);
  // The method page: ready photos and a QR code into the video on each step.
  await page
    .locator(".book-page")
    .nth(2)
    .screenshot({ path: join(dir, "18-cookbook-print.png") });
  const night = await browser.newPage({ viewport: desktop });
  await night.addInitScript(() =>
    localStorage.setItem(
      "nuskha-prefs",
      JSON.stringify({ lang: "en", theme: "angithi", dadi: false }),
    ),
  );
  await night.goto(new URL("/sample/", base).href);
  await night.getByRole("button", { name: "Start Cook Mode" }).waitFor();
  await night.evaluate(() => document.fonts.ready);
  await night.screenshot({
    path: join(dir, "16-dark-angithi-desktop.png"),
    animations: "disabled",
  });
  await night.close();
  if (process.env.QA_ACCOUNT_FILE) {
    const qa = JSON.parse(await readFile(process.env.QA_ACCOUNT_FILE, "utf8"));
    await page.setViewportSize(desktop);
    await go("/upload/");
    const passwordMode = page.getByRole("button", { name: "Use a password" });
    await page.getByRole("textbox", { name: "Email", exact: true }).waitFor();
    if (await passwordMode.count()) await passwordMode.click();
    await page
      .getByRole("textbox", { name: "Email", exact: true })
      .fill(qa.email);
    await page.getByLabel("Password", { exact: true }).fill(qa.password);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await page
      .getByLabel("Cooking video", { exact: true })
      .waitFor({ timeout: 45000 });
    await shot("03-upload-desktop");
    await go("/app/account/");
    await page.getByRole("heading", { level: 1 }).waitFor({ timeout: 45000 });
    // Keep the test account's address out of the image.
    await page.getByText(qa.email, { exact: true }).evaluate((el) => {
      el.textContent = "family.cook@example.com";
    });
    await shot("17-account-security-desktop");
  }
  if (process.env.QA_ACCOUNT_FILE && process.env.QA_REPLAY_ID) {
    await go("/recipe/" + process.env.QA_REPLAY_ID + "/?replay=1");
    const timeline = page
      .locator("section.panel")
      .filter({ has: page.getByText("REPLAY OF A REAL RUN", { exact: true }) });
    await timeline.locator("li").nth(3).waitFor({ timeout: 45000 });
    await timeline.scrollIntoViewIfNeeded();
    await shot("04-processing-desktop");
    if (process.env.QA_SHARE_FILE) {
      const link = JSON.parse(
        await readFile(process.env.QA_SHARE_FILE, "utf8"),
      );
      const guest = await browser.newPage({ viewport: phone });
      await guest.goto(new URL("/r/" + link.token, base).href);
      await guest
        .getByRole("button", { name: "Start Cook Mode" })
        .waitFor({ timeout: 45000 });
      await guest.screenshot({ path: join(dir, "10-share-mobile.png") });
    }
  }
  console.info("Release views captured.");
} finally {
  await browser.close();
}
