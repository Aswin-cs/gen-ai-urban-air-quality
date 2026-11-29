import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { buildRuleBasedFallbackPlan } from "../lib/fallbackPlan";

const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"];

const MOCK_FALLBACK_PLAN = buildRuleBasedFallbackPlan({
  location: "New Delhi, India",
  aqi: 165,
  scale: "NAQI",
  pollutants: { pm25: 78, pm10: 145, no2: 38 },
  hourlyForecast: [
    { time: "2026-12-05T08:00", us_aqi: 185, pm25: 90 },
    { time: "2026-12-05T13:00", us_aqi: 115, pm25: 42 },
    { time: "2026-12-05T14:00", us_aqi: 110, pm25: 38 },
  ],
  householdProfile: {
    vulnerabilities: ["young_children", "asthma"],
    commute: "car",
    indoorSetup: "hepa_purifier",
  },
});

const settledStylePages = new WeakSet<Page>();

async function settle(page: Page) {
  await page.evaluate(() =>
    Promise.all(document.getAnimations().map((a) => a.finished.catch(() => {})))
  );
  await page.evaluate(
    () => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())))
  );
}

function formatAxeViolations(violations: Awaited<ReturnType<AxeBuilder["analyze"]>>["violations"]) {
  return violations
    .map(
      (v) =>
        `${v.id}: ${v.nodes.map((n) => `${n.target.join(" ")} -> ${n.any[0]?.message}`).join(" | ")}`
    )
    .join("\n");
}

async function runAxeInLightAndDark(page: Page, contextName: string) {
  if (!settledStylePages.has(page)) {
    await page.addStyleTag({
      content: "*,*::before,*::after{transition:none!important;animation:none!important}",
    });
    settledStylePages.add(page);
  }

  await page.evaluate(() => document.documentElement.classList.remove("dark"));
  await settle(page);
  const lightResults = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  expect(
    lightResults.violations,
    `${contextName} light axe violations:\n${formatAxeViolations(lightResults.violations)}`
  ).toEqual([]);

  await page.evaluate(() => document.documentElement.classList.add("dark"));
  await settle(page);
  const darkResults = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  expect(
    darkResults.violations,
    `${contextName} dark axe violations:\n${formatAxeViolations(darkResults.violations)}`
  ).toEqual([]);

  await page.evaluate(() => document.documentElement.classList.remove("dark"));
  await settle(page);
}

async function installApiMocks(page: Page, options: { authenticated: boolean }) {
  const sessionPayload = options.authenticated
    ? { user: { name: "Asha Rao", email: "asha@vayupulse.local" }, expires: "2099-01-01" }
    : null;

  await page.route("**/api/auth/session", async (route) => {
    await route.fulfill({ json: sessionPayload });
  });

  await page.route("**/api/user/status", async (route) => {
    if (!options.authenticated) {
      await route.fulfill({ status: 401, json: { success: false } });
      return;
    }
    await route.fulfill({
      json: {
        authenticated: true,
        inDb: true,
        onboardingCompleted: true,
        hasAiEvaluation: true,
        user: {
          id: "u1",
          name: "Asha Rao",
          email: "asha@vayupulse.local",
          defaultLocation: { name: "New Delhi, India", lat: 28.6139, lng: 77.209 },
          householdProfile: {
            vulnerabilities: ["young_children", "asthma"],
            commute: "car",
            indoorSetup: "hepa_purifier",
          },
          latestAiEvaluation: {
            modelUsed: "rule-based-fallback",
            updatedAt: "2026-12-05T10:00:00Z",
            evaluationType: "onboarding_air_plan",
            aiPlan: MOCK_FALLBACK_PLAN,
            telemetry: { aqi: 165, scale: "NAQI", pm25: 78, pm10: 145, no2: 38 },
          },
        },
      },
    });
  });

  await page.route("**/api/air-quality**", async (route) => {
    await route.fulfill({
      json: {
        success: true,
        source: "CPCB",
        current: { usAqi: 165, scale: "NAQI", pm25: 78, pm10: 145, no2: 38 },
        hourly: {
          time: ["2026-12-05T08:00", "2026-12-05T13:00", "2026-12-05T14:00"],
          us_aqi: [185, 115, 110],
          pm2_5: [90, 42, 38],
          pm10: [160, 80, 75],
        },
      },
    });
  });

  await page.route("**/api/ai/plan/guest", async (route) => {
    await route.fulfill({
      json: {
        success: true,
        data: MOCK_FALLBACK_PLAN,
        modelUsed: "rule-based-fallback",
      },
    });
  });

  await page.route("**/api/ai/plan", async (route) => {
    await route.fulfill({
      json: {
        success: true,
        data: MOCK_FALLBACK_PLAN,
        modelUsed: "rule-based-fallback",
      },
    });
  });

  await page.route("**/api/ai/trip-plan**", async (route) => {
    await route.fulfill({ json: { success: true, tripPlans: [] } });
  });

  await page.route("**/api/ai/chat", async (route) => {
    await route.fulfill({
      json: {
        success: true,
        reply: "Use the 13:00-14:00 window and keep N95 masks ready.",
        tag: "New Delhi • AQI 165",
      },
    });
  });

  await page.route("**/api/user/account", async (route) => {
    await route.fulfill({ json: { success: true, deleted: true } });
  });

  await page.route("https://nominatim.openstreetmap.org/**", async (route) => {
    await route.fulfill({
      json: [
        {
          place_id: 1,
          display_name: "New Delhi, Delhi, India",
          lat: "28.6139",
          lon: "77.2090",
        },
      ],
    });
  });

  await page.route("https://air-quality-api.open-meteo.com/**", async (route) => {
    await route.fulfill({
      json: {
        current: { us_aqi: 165, pm2_5: 78, pm10: 145, nitrogen_dioxide: 38 },
        hourly: {
          time: ["2026-12-05T08:00", "2026-12-05T13:00", "2026-12-05T14:00"],
          us_aqi: [185, 115, 110],
          pm2_5: [90, 42, 38],
          pm10: [160, 80, 75],
        },
      },
    });
  });
}

test("guest try-it, onboarding validation, dashboard flows, and light/dark axe scans", async ({
  page,
}) => {
  const cspViolations: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error" && /content security policy/i.test(msg.text())) {
      cspViolations.push(msg.text());
    }
  });

  await installApiMocks(page, { authenticated: false });

  // 1. Sign-in gate + axe light/dark
  await page.goto("/");
  await expect(page.getByRole("link", { name: /Try it without signing in/i })).toBeVisible();
  await runAxeInLightAndDark(page, "sign-in gate");

  // 2. Guest try-it -> Onboarding location search + validation error
  await page.getByRole("link", { name: /Try it without signing in/i }).click();
  await expect(page).toHaveURL(/\/onboarding/);
  await runAxeInLightAndDark(page, "onboarding step 1");

  const searchBox = page.getByRole("combobox");
  await searchBox.fill("New Delhi");
  await page.getByRole("option").first().click();
  await page.getByRole("button", { name: /Next/i }).click();
  await page.getByRole("button", { name: /Generate/i }).click();

  // 3. Guest dashboard: GuestModeBanner, rule-based label, tabs, what-if, share bulletin, theme, language
  await expect(page).toHaveURL("/");
  await expect(page.getByRole("region", { name: /Guest mode notice/i })).toBeVisible();
  await expect(page.getByText("Rule-based guidance: AI is unavailable")).toBeVisible();
  await runAxeInLightAndDark(page, "guest dashboard");

  await page.getByRole("button", { name: /Swaps & Impact/i }).click();
  await expect(page.getByRole("heading", { name: /Sustainable Lifestyle Swaps/i })).toBeFocused();
  await page.getByRole("switch", { name: /run purifier at night/i }).click();
  await page.getByRole("button", { name: /Copy Community Note/i }).click();

  await page.getByRole("button", { name: /Switch to Night mode/i }).click();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await page.getByLabel("Select preferred language").selectOption("hi");
  await expect(page.locator("html")).toHaveAttribute("lang", "hi");

  expect(cspViolations).toEqual([]);
});

test("authenticated chat send, delete-my-data dialog, keyboard navigation, and axe scans", async ({
  page,
}) => {
  const cspViolations: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error" && /content security policy/i.test(msg.text())) {
      cspViolations.push(msg.text());
    }
  });

  await installApiMocks(page, { authenticated: true });
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await runAxeInLightAndDark(page, "authenticated dashboard");

  // Keyboard-only tab switch to Action Roadmap
  await page.getByRole("button", { name: /Action Roadmap/i }).focus();
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("heading", { name: /Your Personalized Air Protection Roadmap/i })
  ).toBeFocused();

  // Chat send
  await page.getByRole("button", { name: /Ask VayuPulse AI chat/i }).click();
  await settle(page);
  await runAxeInLightAndDark(page, "open chat");
  await page.getByRole("textbox", { name: /Ask VayuPulse AI a question/i }).fill("Safe to walk?");
  await page.getByRole("button", { name: /Send message/i }).click();
  await expect(page.getByText(/Use the 13:00-14:00 window/i)).toBeVisible();
  await settle(page);

  // Close chat before opening the account menu
  await page.getByRole("button", { name: /Close VayuPulse AI chat/i }).click();
  await settle(page);
  await expect(page.locator("#vayu-chat-dialog")).not.toBeVisible();

  // Delete-my-data dialog
  const accountMenuBtn = page.getByRole("button", { name: /Account menu/i });
  await accountMenuBtn.click();
  await page.getByRole("menuitem", { name: /Delete my data/i }).click();
  const deleteDialog = page.getByRole("dialog", { name: /Delete your account/i });
  await expect(deleteDialog).toBeVisible();
  await settle(page);
  await runAxeInLightAndDark(page, "delete account dialog");
  await expect(page.getByRole("button", { name: /^Cancel$/ })).toBeFocused();
  await page.keyboard.press("Escape");
  if (await deleteDialog.isVisible()) {
    const debugState = await page.evaluate(() => ({
      active: document.activeElement?.outerHTML.slice(0, 200),
      dialogs: document.querySelectorAll('[role="dialog"]').length,
    }));
    console.log("Delete dialog still visible after Escape:", debugState);
  }
  await expect(deleteDialog).not.toBeVisible();
  await expect(accountMenuBtn).toBeFocused();

  expect(cspViolations).toEqual([]);
});
