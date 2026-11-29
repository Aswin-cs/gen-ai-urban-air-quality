import "./testAlias";
import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { createRequire } from "node:module";
import { enforceDoNoHarmOnPlan, evaluateDoNoHarm } from "../lib/doNoHarm";
import { detectLongPlanIntent } from "../lib/chatPromptService";

type EnforcePlanArg = Parameters<typeof enforceDoNoHarmOnPlan>[0];

const distRoot = path.resolve(__dirname, "..");
const loadDistModule = createRequire(__filename);

function stubModule(relPath: string, exportsObj: Record<string, unknown>) {
  const id = require.resolve(path.join(distRoot, relPath));
  const prev = require.cache[id];
  require.cache[id] = {
    id,
    filename: id,
    loaded: true,
    exports: { __esModule: true, ...exportsObj },
  } as unknown as NodeModule;
  return () => {
    if (prev) require.cache[id] = prev;
    else delete require.cache[id];
  };
}

test("evaluateDoNoHarm and enforceDoNoHarmOnPlan cover baseline fallback, sensitive ceilings, and plan adjustment", () => {
  const emptyVuln = evaluateDoNoHarm({ baselinePm25: 50, recommendedPm25: 40 });
  assert.equal(emptyVuln.safe, true);

  const missingBaseline = evaluateDoNoHarm({
    vulnerabilities: ["children"],
    recommendedPm25: 40,
    hourlyForecast: [],
  });
  assert.equal(missingBaseline.safe, true);

  // Uses hourlyForecast average (90) as baseline; recommended (80) is >= 55 and <= 90,
  // wait: 80 < 90 so recommended >= baseline is false; set baseline via hourlyForecast = [70, 80] => avg 75
  const sensitiveFail = evaluateDoNoHarm({
    vulnerabilities: ["asthma", "elderly", "general"],
    hourlyForecast: [{ pm25: 70 }, { pm25: 80 }],
    recommendedPm25: 75,
  });
  assert.equal(sensitiveFail.safe, false);
  assert.equal(sensitiveFail.adjusted, true);
  assert.ok(sensitiveFail.reason?.includes("safe threshold"));

  const basePlan = {
    safe_outdoor_window: {
      available: true,
      window: "06:00-07:00",
      expected_pm25: 120,
      reason: "Morning",
    },
    safety_note: "Existing note.",
  } as unknown as EnforcePlanArg;

  const adjusted = enforceDoNoHarmOnPlan(basePlan, {
    baselinePm25: 60,
    vulnerabilities: ["children"],
  });
  assert.equal(adjusted.guard.adjusted, true);
  assert.equal(adjusted.plan.safe_outdoor_window?.available, false);
  assert.ok(adjusted.plan.safety_note?.includes("Existing note."));

  const unavailableRes = enforceDoNoHarmOnPlan(
    { safe_outdoor_window: { available: false } } as unknown as EnforcePlanArg,
    { baselinePm25: 60, vulnerabilities: ["children"] }
  );
  assert.equal(unavailableRes.guard.adjusted, false);
});

test("detectLongPlanIntent and buildChatExecutionContext cover saved trip and planning modes", async () => {
  assert.equal(
    detectLongPlanIntent({
      isPlanningAssist: true,
      hasTripPlan: false,
      queryText: "Plan a 3 day trip to Jaipur",
      reply: "Here is your plan",
    }),
    false
  );
  assert.equal(
    detectLongPlanIntent({
      isPlanningAssist: false,
      hasTripPlan: false,
      queryText: "Plan a 3 day trip to Jaipur",
      reply: "Sure",
    }),
    true
  );

  const r1 = stubModule("lib/mongodb", { default: async () => ({}) });
  const r2 = stubModule("models/User", {
    default: {
      findOne: () => ({
        populate: async () => ({
          _id: "u1",
          email: "chat-ctx@example.com",
          defaultLocation: { name: "Delhi", lat: 28.61, lng: 77.2 },
          householdProfile: { vulnerabilities: ["children"], commute: "metro", hasPurifier: true },
        }),
      }),
    },
  });
  const r3 = stubModule("models/TripPlan", {
    default: {
      findOne: () => ({
        lean: async () => ({
          _id: "507f1f77bcf86cd799439011",
          startDate: "2026-12-10",
          startTime: "09:00",
          endDate: "2026-12-12",
          destinations: [{ name: "Jaipur", lat: 26.91, lng: 75.78 }],
          plan: {
            trip_summary: { title: "Jaipur Trip", overall_risk: "moderate", headline: "Good" },
            days: [{ date: "2026-12-10", place: "Jaipur", risk_level: "low", headline: "Clear" }],
          },
        }),
      }),
    },
  });
  const r4 = stubModule("lib/airQualityService", {
    fetchCombinedAirQuality: async () => ({
      aqi: 145,
      scale: "NAQI",
      pm25: 55,
      pm10: 95,
      no2: 20,
      ozone: 30,
      hourlyForecast: [{ time: "10:00", us_aqi: 145 }],
    }),
  });

  const chatSvcId = require.resolve(path.join(distRoot, "lib/chatService"));
  const prevChatSvc = require.cache[chatSvcId];
  delete require.cache[chatSvcId];

  const svcId = require.resolve(path.join(distRoot, "lib/chatPromptService"));
  const prevSvc = require.cache[svcId];
  delete require.cache[svcId];
  const chatPrompt = loadDistModule(svcId) as typeof import("../lib/chatPromptService");

  const origMongo = process.env.MONGODB_URI;
  process.env.MONGODB_URI = "mongodb://127.0.0.1:27017/test";
  try {
    const ctx = await chatPrompt.buildChatExecutionContext({
      body: {
        message: "How is Jaipur air?",
        selectedTripPlanId: "507f1f77bcf86cd799439011",
      },
      email: "chat-ctx@example.com",
      hasImage: false,
      queryText: "How is Jaipur air?",
    });
    assert.ok(ctx.savedTripTag?.includes("Jaipur Trip"));
    assert.ok(ctx.prompt.includes("Jaipur"));
  } finally {
    if (origMongo === undefined) delete process.env.MONGODB_URI;
    else process.env.MONGODB_URI = origMongo;
    if (prevSvc) require.cache[svcId] = prevSvc;
    else delete require.cache[svcId];
    if (prevChatSvc) require.cache[chatSvcId] = prevChatSvc;
    else delete require.cache[chatSvcId];
    r4();
    r3();
    r2();
    r1();
  }
});

test("checkAndUpdateStalePlan skips fresh plans when force=false", async () => {
  const r1 = stubModule("lib/mongodb", { default: async () => ({}) });
  const freshDate = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const r2 = stubModule("models/AiEvaluation", {
    default: {
      findOne: () => ({
        sort: () => ({
          lean: async () => ({
            _id: "e1",
            updatedAt: freshDate,
            createdAt: freshDate,
            location: { name: "Delhi", lat: 28.61, lng: 77.2 },
            aiPlan: { summary: "Fresh" },
          }),
        }),
      }),
    },
  });
  const autoId = require.resolve(path.join(distRoot, "lib/autoUpdatePlan"));
  const prevAuto = require.cache[autoId];
  delete require.cache[autoId];
  const autoMod = loadDistModule(autoId) as typeof import("../lib/autoUpdatePlan");

  try {
    const res = await autoMod.checkAndUpdateStalePlan(
      { _id: "u1" as never, email: "fresh@example.com" },
      false
    );
    assert.equal(res.updated, false);
    assert.ok(res.reason?.includes("Plan is still fresh"));
  } finally {
    if (prevAuto) require.cache[autoId] = prevAuto;
    else delete require.cache[autoId];
    r2();
    r1();
  }
});
