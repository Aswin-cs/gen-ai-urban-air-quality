import "./testAlias";
import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { MAX_UPLOAD_BASE64_LENGTH } from "../lib/constants";
import {
  buildChatSystemInstruction,
  classifyAqiCategory,
  sanitizeChatReply,
} from "../lib/chatService";
import {
  buildChatExecutionContext,
  detectLongPlanIntent,
  validateChatRequestBody,
} from "../lib/chatPromptService";
import { MAX_CHAT_MESSAGE_LENGTH } from "../lib/validation";

const distRoot = path.resolve(__dirname, "..");

test("classifyAqiCategory maps all six CPCB AQI bands accurately", () => {
  assert.equal(classifyAqiCategory(35), "Good");
  assert.equal(classifyAqiCategory(80), "Satisfactory");
  assert.equal(classifyAqiCategory(150), "Moderate");
  assert.equal(classifyAqiCategory(250), "Poor");
  assert.equal(classifyAqiCategory(350), "Very Poor");
  assert.equal(classifyAqiCategory(450), "Severe");
});

test("buildChatSystemInstruction embeds each AQI band, purifier status, and planning mode", () => {
  for (const [aqi, category] of [
    [40, "Good"],
    [85, "Satisfactory"],
    [160, "Moderate"],
    [240, "Poor"],
    [340, "Very Poor"],
    [420, "Severe"],
  ] as const) {
    const sys = buildChatSystemInstruction({
      location: "Delhi",
      currentAqi: aqi,
      aqiCategory: category,
      pm25: 90,
      pm10: 140,
      no2: 35,
      windowInfo: "1:30 PM to 4:00 PM",
      forecastSummary: "14:00: AQI 140",
      vulnerabilities: "children, asthma",
      commute: "metro",
      hasPurifier: aqi > 200,
      isPlanningAssist: aqi > 300,
    });
    assert.ok(sys.includes(`Current AQI: ${aqi} (${category})`));
    assert.ok(sys.includes(`Air Purifier present: ${aqi > 200 ? "Yes" : "No"}`));
    assert.ok(sys.includes(aqi > 300 ? "currently ACTIVE" : "currently OFF"));
  }
});

test("validateChatRequestBody checks empty, overlong, bad history, bad MIME, oversize image, and valid modes", () => {
  assert.equal(validateChatRequestBody({}).ok, false);

  const overlong = validateChatRequestBody({ message: "a".repeat(MAX_CHAT_MESSAGE_LENGTH + 1) });
  assert.equal(overlong.ok, false);

  const badHistory = validateChatRequestBody({ message: "hi", history: "not-array" });
  assert.equal(badHistory.ok, false);

  const oversizeImg = validateChatRequestBody({
    image: { data: "x".repeat(MAX_UPLOAD_BASE64_LENGTH + 1), mimeType: "image/jpeg" },
  });
  assert.equal(oversizeImg.ok, false);

  const badMime = validateChatRequestBody({
    image: { data: "abc", mimeType: "application/pdf" },
  });
  assert.equal(badMime.ok, false);

  const imgOnly = validateChatRequestBody({
    image: { data: "abc", mimeType: "image/png" },
  });
  assert.equal(imgOnly.ok, true);
  if (imgOnly.ok) {
    assert.equal(imgOnly.hasImage, true);
    assert.match(imgOnly.queryText, /Analyze this image/i);
  }

  const tripOnly = validateChatRequestBody({
    tripPlan: { destinations: [{ name: "Jaipur", lat: 26.91, lng: 75.78 }] },
  });
  assert.equal(tripOnly.ok, true);
  if (tripOnly.ok) assert.match(tripOnly.queryText, /trip air-quality protection plan/i);

  const assistWithImg = validateChatRequestBody({
    image: { data: "abc", mimeType: "image/png" },
    mode: "planning_assist",
  });
  assert.equal(assistWithImg.ok, true);
  if (assistWithImg.ok) assert.match(assistWithImg.queryText, /outdoor activities/i);
});

test("buildChatExecutionContext handles image, forecast, tripPlan, history trimming, and savedTripPlanId", async () => {
  const ctx1 = await buildChatExecutionContext({
    body: {
      location: "Bengaluru",
      aqi: 95,
      mode: "planning_assist",
      hourlyForecast: [{ label: "10 AM", aqi: 95, pm25: 32 }],
      safeOutdoorWindow: {
        startTime: "14:00",
        endTime: "16:00",
        lowestEstimatedPm25: 25,
        reasoning: "Mixing",
      },
      tripPlan: {
        destinations: [{ name: "Mysuru", lat: 12.29, lng: 76.63, usAqi: 70, pm25: 20 }],
        startDate: "2026-12-10",
        startTime: "08:00",
        endDate: "2026-12-11",
      },
      history: [
        { sender: "user", text: "m1" },
        { sender: "bot", text: "m2" },
        { sender: "user", text: "m3" },
        { sender: "bot", text: "m4" },
        { sender: "user", text: "m5" },
      ],
    },
    email: "u@example.com",
    hasImage: true,
    queryText: "Is Mysuru safe?",
  });
  assert.ok(ctx1.prompt.includes("image has been attached"));
  assert.ok(ctx1.prompt.includes("TRIP & OUTDOOR PLANNING ASSIST MODE ACTIVE"));
  assert.ok(!ctx1.prompt.includes("m1"));
  assert.ok(ctx1.prompt.includes("m5"));

  // Also cover savedTripPlanId loading from DB + Open-Meteo fallback
  const mongoId = require.resolve(path.join(distRoot, "lib", "mongodb"));
  const tripId = require.resolve(path.join(distRoot, "models", "TripPlan"));
  const aqId = require.resolve(path.join(distRoot, "lib", "airQuality"));
  const prev = new Map<string, NodeModule | undefined>();
  for (const id of [mongoId, tripId, aqId]) {
    prev.set(id, require.cache[id]);
  }
  const prevUri = process.env.MONGODB_URI;
  process.env.MONGODB_URI = "mongodb://localhost:27017/test";

  try {
    require.cache[mongoId] = {
      id: mongoId,
      filename: mongoId,
      loaded: true,
      exports: { __esModule: true, default: async () => ({}) },
    } as unknown as NodeModule;
    require.cache[tripId] = {
      id: tripId,
      filename: tripId,
      loaded: true,
      exports: {
        __esModule: true,
        default: {
          findOne: () => ({
            lean: async () => ({
              startDate: "2026-12-10",
              startTime: "09:00",
              endDate: "2026-12-11",
              destinations: [{ name: "Agra", lat: 27.17, lng: 78.0, usAqi: 180 }],
              plan: {
                trip_summary: { title: "Agra Trip", overall_risk: "high", headline: "Smog" },
                days: [{ date: "2026-12-10", place: "Agra", risk_level: "high", headline: "Haze" }],
              },
            }),
          }),
        },
      },
    } as unknown as NodeModule;
    require.cache[aqId] = {
      id: aqId,
      filename: aqId,
      loaded: true,
      exports: {
        __esModule: true,
        fetchCurrentOpenMeteoAq: async () => ({ usAqi: 195, pm25: 92 }),
      },
    } as unknown as NodeModule;

    // Reload chatService + chatPromptService cleanly with stubs
    const chatSvcId = require.resolve(path.join(distRoot, "lib", "chatService"));
    const chatPromptId = require.resolve(path.join(distRoot, "lib", "chatPromptService"));
    delete require.cache[chatSvcId];
    delete require.cache[chatPromptId];
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const reloaded = require(chatPromptId) as typeof import("../lib/chatPromptService");

    const ctxSaved = await reloaded.buildChatExecutionContext({
      body: { selectedTripPlanId: "507f1f77bcf86cd799439011", mode: "planning_assist" },
      email: "u@example.com",
      hasImage: false,
      queryText: "How is Agra?",
    });
    assert.equal(ctxSaved.savedTripTag, "Trip: Agra Trip • Live AQI");
    assert.ok(ctxSaved.prompt.includes("SAVED TRIP PLAN FROM DATABASE"));
    assert.ok(ctxSaved.prompt.includes("LIVE NOW"));

    const emptyInvalid = await reloaded.buildChatExecutionContext({
      body: { selectedTripPlanId: "not-an-object-id" },
      email: "u@example.com",
      hasImage: false,
      queryText: "Hi",
    });
    assert.equal(emptyInvalid.savedTripTag, "");
  } finally {
    for (const [id, entry] of prev.entries()) {
      if (entry) require.cache[id] = entry;
      else delete require.cache[id];
    }
    if (prevUri === undefined) delete process.env.MONGODB_URI;
    else process.env.MONGODB_URI = prevUri;
  }
});

test("sanitizeChatReply and detectLongPlanIntent cover edge cases", () => {
  assert.equal(sanitizeChatReply(""), "");
  assert.equal(
    sanitizeChatReply("PM2.5 <50 is good, >100 is poor"),
    "PM2.5 <50 is good, >100 is poor"
  );
  assert.equal(sanitizeChatReply("<b>Safe</b> [link](https://bad.test)"), "Safe link");
  assert.equal(sanitizeChatReply("a".repeat(4500)).length, 4000);

  assert.equal(
    detectLongPlanIntent({
      isPlanningAssist: false,
      hasTripPlan: false,
      queryText: "Plan a 3 day trip to Shimla",
      reply: "Sure",
    }),
    true
  );
  assert.equal(
    detectLongPlanIntent({
      isPlanningAssist: true,
      hasTripPlan: false,
      queryText: "Plan a 3 day trip",
      reply: "Sure",
    }),
    false
  );
});
