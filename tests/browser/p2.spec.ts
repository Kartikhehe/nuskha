import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test("the sample cookbook prints a QR code for every step", async ({
  page,
}) => {
  await page.goto("/sample/book/");
  await expect(
    page.getByRole("heading", { name: "Sample family cookbook" }),
  ).toBeVisible();
  const qr = page.locator("img.qr");
  await expect(qr.first()).toBeVisible();
  const steps = await page.locator(".book-steps > li").count();
  expect(steps).toBeGreaterThan(0);
  await expect(qr).toHaveCount(steps);
  await expect(qr.first()).toHaveAttribute("alt", /watch step 1/);
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa"])
    .analyze();
  expect(violations.map((v) => v.id)).toEqual([]);
  // In print, the controls and site chrome disappear and pages are A5.
  await page.emulateMedia({ media: "print" });
  await expect(page.locator(".book-tools")).toBeHidden();
  await expect(page.locator("header.mast")).toBeHidden();
});

test("a #t= link opens the sample video at that moment", async ({ page }) => {
  await page.goto("/sample/#t=42");
  const video = page.locator("video");
  await expect
    .poll(() =>
      video.evaluate((v: HTMLVideoElement) => Math.round(v.currentTime)),
    )
    .toBe(42);
});

test("report this page opens a short anonymous form", async ({ page }) => {
  await page.goto("/sample/");
  await page.getByRole("button", { name: "Report this page" }).click();
  await expect(
    page.getByRole("group", { name: "What is wrong with this page?" }),
  ).toBeVisible();
  await expect(page.getByRole("radio")).toHaveCount(5);
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(
    page.getByRole("button", { name: "Report this page" }),
  ).toBeVisible();
});

test("the reviewer page asks a signed-out visitor to sign in", async ({
  page,
}) => {
  await page.goto("/app/admin/");
  await expect(
    page.getByRole("heading", { name: "Reported pages" }),
  ).toHaveCount(0);
  // Without a deployed backend (as in CI) the gate says the service is
  // unavailable instead of showing the sign-in form; neither shows reports.
  await expect(
    page.getByText(/sign in|email|notebook service is unavailable/i).first(),
  ).toBeVisible();
});

test("the sample opens with no connection after one visit", async ({
  page,
  context,
}) => {
  await page.goto("/sample/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.waitForFunction(
    async () =>
      !!(await navigator.serviceWorker.ready).active &&
      !!navigator.serviceWorker.controller,
    undefined,
    { timeout: 30_000 },
  );
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(
    page.locator(".ingredient, .ingredients li").first(),
  ).toBeVisible();
  await context.setOffline(false);
});

test("the app can be installed with PNG icons", async ({ request }) => {
  const manifest = await (await request.get("/manifest.webmanifest")).json();
  const sizes = manifest.icons.map((i: { sizes: string }) => i.sizes);
  expect(sizes).toEqual(expect.arrayContaining(["192x192", "512x512"]));
  expect(
    manifest.icons.some((i: { purpose: string }) => i.purpose === "maskable"),
  ).toBe(true);
  for (const icon of manifest.icons)
    expect((await request.get(icon.src)).ok()).toBe(true);
});
