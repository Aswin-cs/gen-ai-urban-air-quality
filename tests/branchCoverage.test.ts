import "./testAlias";
import test from "node:test";
import assert from "node:assert/strict";
import { fetchLiveTelemetry } from "../lib/liveTelemetry";
import { buildRuleBasedFallbackPlan } from "../lib/fallbackPlan";
import { generateAirPlanCore } from "../lib/planGeneration";
import { GEMINI_FREE_TIER_MODELS, formatImagePart, getGeminiClient } from "../lib/gemini/client";
import { clearModelCircuitBreaker } from "../lib/gemini/generate";

test("fetchLiveTelemetry handles CPCB+OpenMeteo, OpenMeteo-only, and full fallback", async () => {
  const originalFetch = globalThis.fetch;
  const prevCpcb = process.env.CPCB_API_KEY;
  delete process.env.CPCB_API_KEY;

  try {
    // Both unavailable -> latitude-based fallback
    globalThis.fetch = (async () => new Response("err", { status: 500 })) as typeof fetch;
    const northFallback = await fetchLiveTelemetry(28.61, 77.21);
    assert.equal(northFallback.aqi, 168);
    assert.equal(northFallback.scale, "US_AQI");

    const southFallback = await fetchLiveTelemetry(13.08, 80.27);
    assert.equal(southFallback.aqi, 54);

    const midFallback = await fetchLiveTelemetry(20.0, 75.0);
    assert.equal(midFallback.aqi, 112);

    // Open-Meteo succeeds with minimal/missing fields and unmatched hourly time
    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          current: {},
          hourly: { time: ["2026-12-01T09:00"] },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )) as typeof fetch;
    const minimalOm = await fetchLiveTelemetry(28.61, 77.21);
    assert.equal(minimalOm.aqi, 145);
    assert.equal(minimalOm.hourlyForecast?.[0].us_aqi, undefined);

    // Open-Meteo succeeds with hourly forecast
    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          current: {
            time: "2026-12-01T10:00",
            us_aqi: 142,
            pm2_5: 55.4,
            pm10: 98.1,
            nitrogen_dioxide: 21.3,
            ozone: 33.7,
            carbon_monoxide: 410.2,
            sulphur_dioxide: 8.5,
          },
          hourly: {
            time: ["2026-12-01T09:00", "2026-12-01T10:00", "2026-12-01T11:00"],
            us_aqi: [130, 142, 150],
            pm2_5: [50, 55.4, 60],
            ozone: [30, 33.7, 35],
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )) as typeof fetch;

    const om = await fetchLiveTelemetry(28.61, 77.21);
    assert.equal(om.aqi, 142);
    assert.equal(om.pm25, 55.4);
    assert.equal(om.hourlyForecast?.length, 2);
    assert.equal(om.hourlyForecast?.[0].time, "2026-12-01T10:00");
  } finally {
    globalThis.fetch = originalFetch;
    if (prevCpcb === undefined) delete process.env.CPCB_API_KEY;
    else process.env.CPCB_API_KEY = prevCpcb;
  }
});

test("gemini/client formatImagePart and getGeminiClient cover Buffer, Uint8Array, data URLs, and missing key", () => {
  const fromDataUrl = formatImagePart({ data: "data:image/png;base64,QUJD" });
  assert.equal(fromDataUrl.inlineData.mimeType, "image/png");
  assert.equal(fromDataUrl.inlineData.data, "QUJD");

  const fromInvalidDataUrl = formatImagePart({ data: "data:broken", mimeType: "image/webp" });
  assert.equal(fromInvalidDataUrl.inlineData.mimeType, "image/webp");
  assert.equal(fromInvalidDataUrl.inlineData.data, "data:broken");

  const fromBuffer = formatImagePart({ data: Buffer.from("hello"), mimeType: "image/jpeg" });
  assert.equal(fromBuffer.inlineData.data, Buffer.from("hello").toString("base64"));

  const fromUint8 = formatImagePart({ data: new Uint8Array([1, 2, 3]) });
  assert.equal(fromUint8.inlineData.mimeType, "image/jpeg");
  assert.equal(fromUint8.inlineData.data, Buffer.from([1, 2, 3]).toString("base64"));

  const prevGemini = process.env.GEMINI_API_KEY;
  const prevGoogle = process.env.GOOGLE_API_KEY;
  delete process.env.GEMINI_API_KEY;
  delete process.env.GOOGLE_API_KEY;
  try {
    const client = getGeminiClient();
    assert.ok(client);
    assert.ok(GEMINI_FREE_TIER_MODELS.length >= 5);
  } finally {
    if (prevGemini !== undefined) process.env.GEMINI_API_KEY = prevGemini;
    if (prevGoogle !== undefined) process.env.GOOGLE_API_KEY = prevGoogle;
  }
});

test("generateAirPlanCore uses rule-based fallback when GEMINI_API_KEY is missing and enforces do-no-harm", async () => {
  clearModelCircuitBreaker();
  const prevKey = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;

  try {
    const res = await generateAirPlanCore({
      location: "Delhi",
      coords: { lat: 28.61, lng: 77.21 },
      aqi: 220,
      scale: "NAQI",
      pollutants: { pm25: 110, pm10: 190 },
      hourlyForecast: [
        { time: "2026-12-01T08:00", us_aqi: 260, pm25: 140 },
        { time: "2026-12-01T14:00", us_aqi: 150, pm25: 75 },
      ],
      householdProfile: {
        vulnerabilities: ["children", "asthma"],
        commute: "two_wheeler",
        indoorSetup: "hepa_purifier",
      },
      language: "hi",
    });
    assert.equal(res.result.modelUsed, "rule-based-fallback");
    assert.equal(res.result.attempts, 0);
    assert.equal(res.result.parsedJson?.source, "rule-based");
  } finally {
    if (prevKey !== undefined) process.env.GEMINI_API_KEY = prevKey;
  }

  // Also test generateAirPlanCore when GEMINI_API_KEY is set and Gemini returns invalid JSON -> fallback, then valid AI JSON
  const path = await import("node:path");
  const distRoot = path.resolve(__dirname, "..");
  const geminiId = require.resolve(path.join(distRoot, "lib", "gemini"));
  const genId = require.resolve(path.join(distRoot, "lib", "planGeneration"));
  const prevGemini = require.cache[geminiId];
  const prevGen = require.cache[genId];
  process.env.GEMINI_API_KEY = "test-key";

  try {
    let returnValid = false;
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const realGemini = require(geminiId) as typeof import("../lib/gemini");
    const validPlan = resForHelper();
    require.cache[geminiId] = {
      id: geminiId,
      filename: geminiId,
      loaded: true,
      exports: {
        ...realGemini,
        generateWithGeminiFallback: async () => ({
          text: JSON.stringify(returnValid ? validPlan : { bad: true }),
          parsedJson: returnValid ? validPlan : { bad: true },
          modelUsed: "gemini-2.5-flash",
          attempts: 1,
        }),
      },
    } as unknown as NodeModule;
    delete require.cache[genId];
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const reloaded = require(genId) as typeof import("../lib/planGeneration");

    const invalidFallback = await reloaded.generateAirPlanCore({
      location: "Delhi",
      coords: { lat: 28.61, lng: 77.21 },
      aqi: 150,
    });
    assert.equal(invalidFallback.result.modelUsed, "rule-based-fallback");

    returnValid = true;
    const validRes = await reloaded.generateAirPlanCore({
      location: "Delhi",
      coords: { lat: 28.61, lng: 77.21 },
      customPrompt: "Give indoor tips",
      image: { data: "abc" },
      scale: "US_AQI",
    });
    assert.equal(validRes.result.modelUsed, "gemini-2.5-flash");
  } finally {
    if (prevGemini) require.cache[geminiId] = prevGemini;
    else delete require.cache[geminiId];
    if (prevGen) require.cache[genId] = prevGen;
    else delete require.cache[genId];
    if (prevKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = prevKey;
  }
});

function resForHelper() {
  return buildRuleBasedFallbackPlan({
    location: "Delhi",
    aqi: 150,
    scale: "NAQI",
    pollutants: { pm25: 70, pm10: 120 },
  });
}
