import { expect, test } from "@playwright/test";
import { installApiMocks } from "./fixtures";

test("mobile viewport renders sign-in gate cleanly without horizontal overflow", async ({
  page,
}) => {
  await installApiMocks(page, { authenticated: false });
  await page.goto("/");
  await expect(page.getByRole("link", { name: /Try it without signing in/i })).toBeVisible();
  const hasOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth + 4
  );
  expect(hasOverflow).toBe(false);
});

test("mobile viewport renders authenticated dashboard cleanly", async ({ page }) => {
  await installApiMocks(page, { authenticated: true });
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByRole("button", { name: /Ask VayuPulse AI chat/i })).toBeVisible();
});
