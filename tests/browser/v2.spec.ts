import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const pages = ["/", "/sample/", "/how-it-works/", "/privacy/", "/about/"];

for (const path of pages)
  test(`${path} has no WCAG A/AA violations`, async ({ page }) => {
    await page.goto(path);
    const { violations } = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa"])
      .analyze();
    expect(
      violations.map((v) => v.id + ": " + v.nodes[0]?.target.join(" ")),
    ).toEqual([]);
  });

test("the thoda sa chip walks from estimate to confirmed", async ({ page }) => {
  await page.goto("/");
  const chip = page.locator(".thoda-demo .measure-chip");
  await expect(chip).toHaveText("≈ 1 tsp");
  await chip.click();
  await expect(chip).toHaveClass(/learned/);
  await chip.click();
  await expect(page.locator("#thoda-text")).toContainText("answered by voice");
});

test("language, theme and Dadi mode persist across pages", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /^Language/ }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "hi");
  await page.getByRole("button", { name: /दादी मोड|Dadi mode/ }).click();
  await expect(page.locator("html")).toHaveAttribute("data-dadi", "on");
  await page.goto("/privacy/");
  await expect(page.locator("html")).toHaveAttribute("lang", "hi");
  await expect(page.locator("html")).toHaveAttribute("data-dadi", "on");
});

test("the sample timeline shows three evidence lanes", async ({ page }) => {
  await page.goto("/sample/");
  await page.getByRole("tab", { name: "Timeline" }).click();
  for (const lane of ["Said", "Done", "Seen"])
    await expect(page.getByText(lane, { exact: true }).first()).toBeVisible();
});

test("a Pucho link without a token does not call the API", async ({ page }) => {
  let called = false;
  page.on("request", (r) => {
    if (r.url().includes("appsync")) called = true;
  });
  await page.goto("/pucho/view/");
  await expect(page.locator(".pucho-page")).toBeVisible();
  expect(called).toBe(false);
});

for (const path of ["/", "/sample/", "/privacy/"])
  test(`${path} passes contrast in Angithi with Dadi mode`, async ({
    page,
  }) => {
    await page.addInitScript(() =>
      localStorage.setItem(
        "nuskha-prefs",
        JSON.stringify({ lang: "en", theme: "angithi", dadi: true }),
      ),
    );
    await page.goto(path);
    await expect(page.locator("html")).toHaveAttribute("data-theme", "angithi");
    const { violations } = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa"])
      .analyze();
    expect(
      violations.map((v) => v.id + ": " + v.nodes[0]?.target.join(" ")),
    ).toEqual([]);
  });
