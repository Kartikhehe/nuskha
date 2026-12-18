/**
 * Answer the first open question on a live /pucho link in Chrome with a fake
 * microphone. Create the link with `npx tsx scripts/check-voice.mts
 * --link-only` (it writes .qa/pucho-link.json) and pass a WAV of a spoken
 * answer in FAKE_WAV. Prints status only, never the token.
 */
import { chromium } from "playwright";
import { readFileSync } from "node:fs";
const base = process.env.TEST_BASE_URL;
if (!base || !process.env.FAKE_WAV)
  throw Error("Set TEST_BASE_URL and FAKE_WAV.");
const { token } = JSON.parse(readFileSync(".qa/pucho-link.json", "utf8"));
const wav = process.env.FAKE_WAV;
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH,
  args: [
    "--use-fake-ui-for-media-stream",
    "--use-fake-device-for-media-stream",
    "--use-file-for-fake-audio-capture=" + wav,
  ],
});
const ctx = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  permissions: ["microphone"],
});
const page = await ctx.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
await page.goto(base + "/pucho/" + token + "/");
await page.locator(".pucho-question").waitFor({ timeout: 30000 });
await page.evaluate(() => document.fonts.ready);
console.log("question:", await page.locator(".pucho-count").textContent());
const audio = await page.locator("audio").getAttribute("src");
console.log("question audio:", (await fetch(audio)).status);
await page.screenshot({ path: "test-results/pucho-question.png" });
await page.getByRole("button", { name: "दबाइए और बोलिए" }).click();
await page.getByRole("button", { name: /बस, भेज दो/ }).waitFor();
await page.waitForTimeout(6000);
await page.getByRole("button", { name: /बस, भेज दो/ }).click();
await page
  .getByText(/धन्यवाद|हम सुन रहे हैं|सुना/)
  .first()
  .waitFor({ timeout: 180000 });
console.log(
  "result:",
  (await page.locator("[role=status]").first().innerText())
    .replace(/\s+/g, " ")
    .slice(0, 200),
);
await page.screenshot({ path: "test-results/pucho-answered.png" });
console.log("errors:", errors.length ? errors : "none");
await browser.close();
