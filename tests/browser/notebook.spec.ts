import { test, expect } from "@playwright/test";
test("a phone visitor can find the method and public recipe", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Every thoda sa, measured." }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "See a sample recipe" }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.getByRole("link", { name: "Inside Nuskha" }).click();
  await expect(
    page.getByRole("heading", { name: "Inside the notebook." }),
  ).toBeVisible();
});
test("Cook Mode changes steps with the keyboard on a test fixture", async ({
  page,
}) => {
  const step = {
    id: "grate",
    order: 1,
    title: "Grate the carrots",
    instruction: "Grate the carrots into a bowl.",
    tStart: 0,
    tEnd: 5,
    ingredientIds: [],
  };
  await page.route("**/sample/recipe.json", (r) =>
    r.fulfill({
      json: {
        id: "fixture",
        status: "READY",
        revision: 0,
        title: "Kitchen test recording",
        cookName: "Test cook",
        cookRelation: "Cook",
        images: {},
        doc: {
          v: 1,
          title: "Kitchen test recording",
          servings: 2,
          totalMinutes: 2,
          summary: "A test fixture for keyboard navigation.",
          ingredients: [],
          steps: [
            step,
            {
              ...step,
              id: "heat",
              order: 2,
              title: "Warm the pan",
              tStart: 5,
              tEnd: 10,
            },
          ],
          puchoDadi: [],
          alignment: { matched: 0, saidNotSeen: 0, seenNotSaid: 0 },
          provenance: {
            transcribeJob: "test",
            models: [],
            agentTurns: 0,
            generatedAt: "2026-12-17T04:00:00.000Z",
          },
        },
      },
    }),
  );
  await page.goto("/sample/");
  await page.getByRole("button", { name: "Start Cook Mode" }).click();
  const dialog = page.getByRole("dialog");
  await expect(
    dialog.getByRole("heading", { name: "Grate the carrots" }),
  ).toBeVisible();
  await page.keyboard.press("ArrowRight");
  await expect(
    dialog.getByRole("heading", { name: "Warm the pan" }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
});
test("private uploads require sign-in", async ({ page }) => {
  await page.route("**/aws-config.json", (r) =>
    r.fulfill({
      json: {
        version: "1.4",
        auth: {
          aws_region: "us-east-1",
          user_pool_id: "us-east-1_testonly",
          user_pool_client_id: "fixture123",
          identity_pool_id: "us-east-1:00000000-0000-4000-8000-000000000001",
          username_attributes: ["email"],
        },
        data: {
          aws_region: "us-east-1",
          url: "https://example.appsync-api.us-east-1.amazonaws.com/graphql",
          default_authorization_type: "AMAZON_COGNITO_USER_POOLS",
          authorization_types: [],
        },
      },
    }),
  );
  await page.goto("/upload/");
  await expect(
    page.getByRole("button", { name: /Get a code on email|^Sign in$/ }),
  ).toBeVisible();
  await expect(page.getByLabel("Cooking video", { exact: true })).toHaveCount(
    0,
  );
});

test("the released sample loads its credited recording, real frames and open questions", async ({
  page,
}) => {
  await page.goto("/sample/");
  const credit = page.locator(".sample-credit");
  await expect(
    credit.getByRole("link", { name: "Original video" }),
  ).toBeVisible();
  await expect(page.locator("video")).toHaveAttribute("src", /\/sample\//);
  await page.locator("details.ingredient summary").first().click();
  const image = page.locator("details.ingredient[open] img").first();
  await expect
    .poll(() => image.evaluate((el: HTMLImageElement) => el.naturalWidth))
    .toBeGreaterThan(0);
  await page.getByRole("tab", { name: /^Pucho / }).click();
  await expect(page.getByRole("heading", { name: /^Pucho / })).toBeVisible();
  await page.getByRole("tab", { name: "Recipe" }).click();
  await page.getByRole("button", { name: "Start Cook Mode" }).click();
  await expect(page.getByRole("dialog", { name: "Cook Mode" })).toBeVisible();
  await page.getByRole("button", { name: "Next step" }).click();
  await expect(page.getByRole("dialog")).toContainText(/Step 2 of/i);
});
