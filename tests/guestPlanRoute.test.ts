import "./testAlias";
import test from "node:test";
import assert from "node:assert/strict";
import { authStubState } from "./testAlias";
import { clearRateLimitStoreForTests } from "../lib/rateLimit";
import { MAX_GUEST_PLAN_BODY_BYTES, RATE_LIMITS } from "../lib/constants";
import { POST as postGuestPlan } from "../app/api/ai/plan/guest/route";
import { POST as postPlan } from "../app/api/ai/plan/route";

test("POST /api/ai/plan/guest rejects oversized Content-Length and oversized raw body with 413", async () => {
  clearRateLimitStoreForTests();

  const headerTooBig = new Request("https://vayupulse.local/api/ai/plan/guest", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Content-Length": String(MAX_GUEST_PLAN_BODY_BYTES + 1),
      "x-forwarded-for": "198.51.100.51",
    },
    body: JSON.stringify({ location: "Delhi" }),
  });
  const res1 = await postGuestPlan(headerTooBig);
  assert.equal(res1.status, 413);
  const json1 = await res1.json();
  assert.equal(json1.success, false);
  assert.equal(json1.error.code, "PAYLOAD_TOO_LARGE");

  const hugeString = "x".repeat(MAX_GUEST_PLAN_BODY_BYTES + 100);
  const bodyTooBig = new Request("https://vayupulse.local/api/ai/plan/guest", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-forwarded-for": "198.51.100.52",
    },
    body: JSON.stringify({ location: hugeString }),
  });
  const res2 = await postGuestPlan(bodyTooBig);
  assert.equal(res2.status, 413);
  const json2 = await res2.json();
  assert.equal(json2.success, false);
  assert.equal(json2.error.code, "PAYLOAD_TOO_LARGE");
});

test("POST /api/ai/plan/guest validates JSON and required location with 400", async () => {
  clearRateLimitStoreForTests();

  const badJsonReq = new Request("https://vayupulse.local/api/ai/plan/guest", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-forwarded-for": "198.51.100.53" },
    body: "{not-json",
  });
  const res1 = await postGuestPlan(badJsonReq);
  assert.equal(res1.status, 400);
  const j1 = await res1.json();
  assert.equal(j1.error.code, "BAD_REQUEST");

  const missingLocReq = new Request("https://vayupulse.local/api/ai/plan/guest", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-forwarded-for": "198.51.100.54" },
    body: JSON.stringify({ coords: { lat: 28.61, lng: 77.21 } }),
  });
  const res2 = await postGuestPlan(missingLocReq);
  assert.equal(res2.status, 400);
  const j2 = await res2.json();
  assert.equal(j2.error.code, "BAD_REQUEST");

  const nonObjectReq = new Request("https://vayupulse.local/api/ai/plan/guest", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-forwarded-for": "198.51.100.56" },
    body: JSON.stringify(["Delhi"]),
  });
  const res3 = await postGuestPlan(nonObjectReq);
  assert.equal(res3.status, 400);
  const j3 = await res3.json();
  assert.equal(j3.error.code, "BAD_REQUEST");
});

test("POST /api/ai/plan/guest enforces 5 req/hour per-IP rate limit", async () => {
  clearRateLimitStoreForTests();
  const ip = "198.51.100.55";

  for (let i = 0; i < RATE_LIMITS.guestPlan.limit; i++) {
    const req = new Request("https://vayupulse.local/api/ai/plan/guest", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-forwarded-for": ip },
      body: JSON.stringify({}), // hits 400 after rate-limit check
    });
    const res = await postGuestPlan(req);
    assert.notEqual(res.status, 429);
  }

  const limitedReq = new Request("https://vayupulse.local/api/ai/plan/guest", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-forwarded-for": ip },
    body: JSON.stringify({ location: "Delhi" }),
  });
  const limitedRes = await postGuestPlan(limitedReq);
  assert.equal(limitedRes.status, 429);
  assert.ok(limitedRes.headers.get("Retry-After"));
  const limitedJson = await limitedRes.json();
  assert.equal(limitedJson.success, false);
  assert.equal(limitedJson.error.code, "RATE_LIMITED");
});

test("POST /api/ai/plan/guest and POST /api/ai/plan omit rawText from JSON responses", async () => {
  clearRateLimitStoreForTests();
  const prevKey = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;
  const origFetch = globalThis.fetch;
  globalThis.fetch = (async () =>
    new Response(
      JSON.stringify({
        current: { us_aqi: 145, pm2_5: 58, pm10: 102, nitrogen_dioxide: 24, ozone: 31 },
        hourly: { time: ["2026-12-01T14:00"], us_aqi: [145], pm2_5: [58] },
      }),
      { status: 200 }
    )) as typeof fetch;

  try {
    const guestReq = new Request("https://vayupulse.local/api/ai/plan/guest", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-forwarded-for": "198.51.100.77" },
      body: JSON.stringify({ location: "Delhi", coords: { lat: 28.61, lng: 77.21 } }),
    });
    const guestRes = await postGuestPlan(guestReq);
    assert.equal(guestRes.status, 200);
    const guestJson = await guestRes.json();
    assert.equal(guestJson.success, true);
    assert.equal("rawText" in guestJson, false);
    assert.ok(guestJson.data);

    authStubState.session = { user: { email: "tester@vayupulse.local" } };
    const authReq = new Request("https://vayupulse.local/api/ai/plan", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ location: "Delhi", coords: { lat: 28.61, lng: 77.21 } }),
    });
    const authRes = await postPlan(authReq);
    assert.equal(authRes.status, 200);
    const authJson = await authRes.json();
    assert.equal(authJson.success, true);
    assert.equal("rawText" in authJson, false);
    assert.ok(authJson.data);
  } finally {
    authStubState.session = null;
    globalThis.fetch = origFetch;
    if (prevKey !== undefined) process.env.GEMINI_API_KEY = prevKey;
  }
});
