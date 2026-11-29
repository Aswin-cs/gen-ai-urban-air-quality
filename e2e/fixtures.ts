import { expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { buildRuleBasedFallbackPlan } from "../lib/fallbackPlan";

const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"];

export const MOCK_FALLBACK_PLAN = buildRuleBasedFallbackPlan({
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

export async function settle(page: Page) {
  await page.evaluate(() =>
    Promise.race([
      Promise.all(
        document
          .getAnimations()
          .filter((a) => {
            const t = a.effect?.getComputedTiming();
            return t && Number.isFinite(t.iterations);
          })
          .map((a) => a.finished.catch(() => { }))
      ),
      new Promise<void>((r) => setTimeout(r, 2000)),
    ])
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

export async function runAxeInLightAndDark(page: Page, contextName: string) {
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

export async function installApiMocks(page: Page, options: { authenticated: boolean }) {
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
