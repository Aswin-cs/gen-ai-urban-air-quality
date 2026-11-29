import "./testAlias";
import test from "node:test";
import assert from "node:assert/strict";
import { validateAiPlanPayload } from "../lib/aiPlanValidation";
import { buildRuleBasedFallbackPlan, selectSafeOutdoorWindow } from "../lib/fallbackPlan";

test("buildRuleBasedFallbackPlan produces schema-valid AirPlan for every risk level", () => {
  const cases = [
    { aqi: 30, scale: "US_AQI" as const, expectedRisk: "low" },
    { aqi: 85, scale: "US_AQI" as const, expectedRisk: "moderate" },
    { aqi: 180, scale: "US_AQI" as const, expectedRisk: "high" },
    { aqi: 340, scale: "US_AQI" as const, expectedRisk: "severe" },
  ];

  for (const c of cases) {
    const plan = buildRuleBasedFallbackPlan({
      location: "Delhi, India",
      aqi: c.aqi,
      scale: c.scale,
      pollutants: { pm25: c.aqi * 0.5, pm10: c.aqi * 0.8, no2: 30 },
      hourlyForecast: [
        { time: "2026-12-05T08:00", us_aqi: c.aqi, pm25: 90 },
        { time: "2026-12-05T13:00", us_aqi: Math.max(20, c.aqi - 40), pm25: 45 },
        { time: "2026-12-05T14:00", us_aqi: Math.max(20, c.aqi - 50), pm25: 40 },
      ],
      householdProfile: {
        vulnerabilities: ["young_children", "senior_citizens", "asthma"],
        commute: "car",
        indoorSetup: "hepa_purifier",
      },
    });

    assert.equal(plan.source, "rule-based");
    assert.equal(plan.status?.risk_level, c.expectedRisk);
    const check = validateAiPlanPayload(plan);
    assert.equal(check.ok, true, check.ok ? "" : check.error);
  }
});

test("selectSafeOutdoorWindow handles empty, single-hour, cleanest-pair, and severe forecasts", () => {
  const emptyWin = selectSafeOutdoorWindow([], 50, "moderate");
  assert.equal(emptyWin.available, true);
  assert.equal(emptyWin.start, "13:30");

  const singleWin = selectSafeOutdoorWindow(
    [{ time: "2026-12-05T11:00", us_aqi: 90, pm25: 35 }],
    50,
    "moderate"
  );
  assert.equal(singleWin.start, "11:00");
  assert.equal(singleWin.end, "11:00");
  assert.equal(singleWin.expected_pm25, 35);

  const pairWin = selectSafeOutdoorWindow(
    [
      { time: "2026-12-05T08:00", pm25: 110 },
      { time: "2026-12-05T13:00", pm25: 32 },
      { time: "2026-12-05T14:00", pm25: 28 },
      { time: "2026-12-05T19:00", pm25: 95 },
    ],
    80,
    "high"
  );
  assert.equal(pairWin.available, true);
  assert.equal(pairWin.start, "13:00");
  assert.equal(pairWin.end, "14:00");

  const severeWin = selectSafeOutdoorWindow(
    [
      { time: "2026-12-05T13:00", pm25: 180 },
      { time: "2026-12-05T14:00", pm25: 190 },
    ],
    180,
    "severe"
  );
  assert.equal(severeWin.available, false);
});

test("generateAirPlanCore falls back to rule-based plan when GEMINI_API_KEY is missing", async () => {
  const prevKey = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;

  try {
    const { generateAirPlanCore } = await import("../lib/planGeneration");
    const core = await generateAirPlanCore({
      location: "Bengaluru, India",
      coords: { lat: 12.97, lng: 77.59 },
      aqi: 95,
      scale: "US_AQI",
      pollutants: { pm25: 33, pm10: 55, no2: 20 },
      hourlyForecast: [
        { time: "2026-12-05T12:00", us_aqi: 95, pm25: 33 },
        { time: "2026-12-05T13:00", us_aqi: 80, pm25: 25 },
      ],
      householdProfile: { vulnerabilities: ["asthma"], commute: "bus" },
    });

    assert.equal(core.result.modelUsed, "rule-based-fallback");
    assert.equal((core.result.parsedJson as Record<string, unknown> | null)?.source, "rule-based");
    const check = validateAiPlanPayload(core.result.parsedJson);
    assert.equal(check.ok, true);
  } finally {
    if (prevKey !== undefined) process.env.GEMINI_API_KEY = prevKey;
  }
});

test("generateAirPlanCore falls back on all-model 429 and on invalid model JSON", async () => {
  const prevKey = process.env.GEMINI_API_KEY;
  let mode: "429" | "invalid-json" = "429";

  const genaiPath = require.resolve("@google/genai");
  const prevCacheEntry = require.cache[genaiPath];
  require.cache[genaiPath] = {
    id: genaiPath,
    filename: genaiPath,
    loaded: true,
    exports: {
      Type: {
        OBJECT: "OBJECT",
        STRING: "STRING",
        NUMBER: "NUMBER",
        BOOLEAN: "BOOLEAN",
        ARRAY: "ARRAY",
      },
      GoogleGenAI: class MockGoogleGenAI {
        models = {
          generateContent: async () => {
            if (mode === "429") {
              const err = new Error("429 Too Many Requests") as Error & { status: number };
              err.status = 429;
              throw err;
            }
            return { text: '{"broken": true}' };
          },
        };
      },
    },
  } as unknown as NodeModule;

  // Clear cached gemini modules so they bind to MockGoogleGenAI
  delete require.cache[require.resolve("../lib/gemini/client")];
  delete require.cache[require.resolve("../lib/gemini/generate")];
  delete require.cache[require.resolve("../lib/gemini")];
  delete require.cache[require.resolve("../lib/planGeneration")];

  try {
    const { generateAirPlanCore } = await import("../lib/planGeneration");
    const baseReq = {
      location: "Delhi",
      coords: { lat: 28.61, lng: 77.21 },
      aqi: 210,
      scale: "NAQI",
      pollutants: { pm25: 92, pm10: 150, no2: 40 },
      hourlyForecast: [{ time: "2026-12-05T14:00", us_aqi: 210, pm25: 92 }],
    };

    process.env.GEMINI_API_KEY = "mock-key-429";
    mode = "429";
    const res429 = await generateAirPlanCore(baseReq);
    assert.equal(res429.result.modelUsed, "rule-based-fallback");
    assert.equal(
      (res429.result.parsedJson as Record<string, unknown> | null)?.source,
      "rule-based"
    );

    process.env.GEMINI_API_KEY = "mock-key-invalid";
    mode = "invalid-json";
    const resBadJson = await generateAirPlanCore(baseReq);
    assert.equal(resBadJson.result.modelUsed, "rule-based-fallback");
    assert.equal(
      (resBadJson.result.parsedJson as Record<string, unknown> | null)?.source,
      "rule-based"
    );
    assert.equal(validateAiPlanPayload(resBadJson.result.parsedJson).ok, true);
  } finally {
    if (prevCacheEntry) require.cache[genaiPath] = prevCacheEntry;
    else delete require.cache[genaiPath];
    delete require.cache[require.resolve("../lib/gemini/client")];
    delete require.cache[require.resolve("../lib/gemini/generate")];
    delete require.cache[require.resolve("../lib/gemini")];
    delete require.cache[require.resolve("../lib/planGeneration")];
    if (prevKey !== undefined) process.env.GEMINI_API_KEY = prevKey;
    else delete process.env.GEMINI_API_KEY;
  }
});
