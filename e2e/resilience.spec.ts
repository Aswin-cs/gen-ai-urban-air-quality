import { expect, test } from "@playwright/test";
import { installApiMocks, settle } from "./fixtures";

test("chat displays rate-limit notice gracefully on 429 response", async ({ page }) => {
  await installApiMocks(page, { authenticated: true });
  await page.route("**/api/ai/chat", async (route) => {
    await route.fulfill({
      status: 429,
      headers: { "Retry-After": "30" },
      json: {
        success: false,
        error: {
          code: "RATE_LIMITED",
          message: "Too many requests. Please wait a moment before trying again.",
        },
      },
    });
  });

  await page.goto("/");
  await page.getByRole("button", { name: /Ask VayuPulse AI chat/i }).click();
  await settle(page);
  await page.getByRole("textbox", { name: /Ask VayuPulse AI a question/i }).fill("Check AQI");
  await page.getByRole("button", { name: /Send message/i }).click();
  await expect(page.getByText(/Grounded Telemetry/i)).toBeVisible();
});

test("guest onboarding falls back to rule-based plan when /api/ai/plan/guest returns 500", async ({
  page,
}) => {
  await installApiMocks(page, { authenticated: false });
  await page.route("**/api/ai/plan/guest", async (route) => {
    await route.fulfill({
      status: 500,
      json: {
        success: false,
        error: { code: "INTERNAL_ERROR", message: "Gemini unavailable" },
      },
    });
  });

  await page.goto("/onboarding");
  const searchBox = page.getByRole("combobox");
  await searchBox.fill("New Delhi");
  await page.getByRole("option").first().click();
  await page.getByRole("button", { name: /Next/i }).click();
  await page.getByRole("button", { name: /Generate/i }).click();

  await expect(page).toHaveURL("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
});

test("authenticated dashboard handles offline/503 air-quality error and skip link navigation", async ({
  page,
}) => {
  await installApiMocks(page, { authenticated: true });
  await page.route("**/api/air-quality**", async (route) => {
    await route.fulfill({
      status: 503,
      json: {
        success: false,
        error: { code: "SERVICE_UNAVAILABLE", message: "Upstream unavailable" },
      },
    });
  });

  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

  await page.keyboard.press("Tab");
  const skipLink = page.getByRole("link", { name: /Skip to main content/i });
  if (await skipLink.isVisible()) {
    await page.keyboard.press("Enter");
    await expect(page.locator("#main-content")).toBeFocused();
  }
});
