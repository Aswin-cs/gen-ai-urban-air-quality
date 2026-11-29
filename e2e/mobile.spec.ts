import { expect, test } from "@playwright/test";
import { installApiMocks, runAxeInLightAndDark } from "./fixtures";

test("mobile viewport renders sign-in gate cleanly without axe violations", async ({ page }) => {
  await installApiMocks(page, { authenticated: false });
  await page.goto("/");
  await expect(page.getByRole("link", { name: /Try it without signing in/i })).toBeVisible();
  await runAxeInLightAndDark(page, "mobile sign-in gate");
});

test("mobile viewport renders authenticated dashboard cleanly without axe violations", async ({
  page,
}) => {
  await installApiMocks(page, { authenticated: true });
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await runAxeInLightAndDark(page, "mobile authenticated dashboard");
});
