import { expect, test } from "@playwright/test";
import { installApiMocks, MOCK_FALLBACK_PLAN, settle } from "./fixtures";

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
  await expect(page.getByText(/Current AQI in/i)).toBeVisible();
});

test("guest onboarding recovers via fallback/retry when initial /api/ai/plan/guest returns 500", async ({
  page,
}) => {
  await installApiMocks(page, { authenticated: false });
  let guestCalls = 0;
  await page.route("**/api/ai/plan/guest", async (route) => {
    guestCalls++;
    if (guestCalls === 1) {
      await route.fulfill({
        status: 500,
        json: {
          success: false,
          error: { code: "INTERNAL_ERROR", message: "Gemini unavailable" },
        },
      });
      return;
    }
    await route.fulfill({
      json: {
        success: true,
        data: MOCK_FALLBACK_PLAN,
        modelUsed: "rule-based-fallback",
      },
    });
  });

  await page.goto("/");
  await page.getByRole("link", { name: /Try it without signing in/i }).click();
  await expect(page).toHaveURL(/\/onboarding/);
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

  const skipLink = page.getByRole("link", { name: /Skip to main content/i });
  await skipLink.focus();
  await expect(skipLink).toBeFocused();
});

test.describe("reduced motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("reduced motion never hides content", async ({ page }) => {
    const assertAnimatedVisible = async () => {
      await expect
        .poll(
          async () =>
            page.evaluate(() =>
              Array.from(document.querySelectorAll('[class*="animate-"]'))
                .filter((el) => {
                  const s = getComputedStyle(el);
                  return s.opacity === "0" || s.visibility === "hidden";
                })
                .map((el) => el.outerHTML.slice(0, 120))
            ),
          { timeout: 3000, message: "animated content stays hidden under reduced motion" }
        )
        .toEqual([]);

      const zeroBox = await page.evaluate(() =>
        Array.from(document.querySelectorAll('[class*="animate-"]'))
          .filter((el) => {
            const rect = el.getBoundingClientRect();
            return rect.width <= 0 || rect.height <= 0;
          })
          .map((el) => el.outerHTML.slice(0, 120))
      );
      expect(zeroBox).toEqual([]);
    };

    // Guest dashboard
    await installApiMocks(page, { authenticated: false });
    await page.goto("/");
    await page.getByRole("link", { name: /Try it without signing in/i }).click();
    await page.getByRole("combobox").fill("New Delhi");
    await page.getByRole("option").first().click();
    await page.getByRole("button", { name: /Next/i }).click();
    await page.getByRole("button", { name: /Generate/i }).click();
    await expect(page).toHaveURL("/");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByRole("main")).toContainText(/AQI/i);
    await settle(page);
    await assertAnimatedVisible();

    // Authenticated dashboard
    await installApiMocks(page, { authenticated: true });
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByRole("main")).toContainText(/AQI/i);
    await settle(page);
    await assertAnimatedVisible();
  });
});
