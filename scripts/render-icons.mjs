// Renders the PNG app icons from src/app/icon.svg. Run after changing the icon:
//   node scripts/render-icons.mjs
import { chromium } from "@playwright/test";
import { readFile } from "node:fs/promises";

const svg = await readFile("src/app/icon.svg", "utf8");
const browser = await chromium.launch(
  process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {},
);
const page = await browser.newPage();
async function render(size, file, maskable) {
  // Maskable icons keep the drawing inside the central 80% safe zone.
  const inner = maskable ? Math.round(size * 0.7) : size;
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(
    `<body style="margin:0;width:${size}px;height:${size}px;display:grid;place-items:center;background:${maskable ? "#f9efe1" : "transparent"}">` +
      svg.replace("<svg ", `<svg width="${inner}" height="${inner}" `) +
      "</body>",
  );
  await page.screenshot({
    path: "public/icons/" + file,
    omitBackground: !maskable,
  });
}
await render(192, "icon-192.png", false);
await render(512, "icon-512.png", false);
await render(512, "maskable-512.png", true);
await render(180, "apple-touch-icon.png", true);
await browser.close();
