import "./testAlias";
import test from "node:test";
import assert from "node:assert/strict";
import { checkRateLimit, clearRateLimitStoreForTests, getClientIp } from "../lib/rateLimit";
import {
  clearModelCircuitBreaker,
  generateWithGeminiFallback,
  resolveCandidateModels,
} from "../lib/gemini/generate";
import { validateAirQualityData, validateOnboardingPayload } from "../lib/onboardingValidation";

const MAX_ONBOARDING_BYTES = 200 * 1024;

test("checkRateLimit prunes expired buckets and evicts oldest active bucket at capacity", () => {
  clearRateLimitStoreForTests();
  try {
    // Fill 5000 expired buckets at t = 1000
    for (let i = 0; i < 5000; i++) {
      checkRateLimit(`expired-${i}`, 5, 10_000, 1000);
    }
    // At t = 100_000 all 5000 are expired and pruned cleanly
    const afterPrune = checkRateLimit("fresh-after-prune", 5, 10_000, 100_000);
    assert.equal(afterPrune.allowed, true);
    assert.equal(afterPrune.remaining, 4);

    // Fill 5000 active buckets at t = 200_000
    clearRateLimitStoreForTests();
    for (let i = 0; i < 5000; i++) {
      checkRateLimit(`active-${i}`, 1, 60_000, 200_000);
    }
    // Adding one more forces oldest active key ("active-0") eviction
    const overflow = checkRateLimit("overflow-key", 1, 60_000, 200_001);
    assert.equal(overflow.allowed, true);
    // "active-0" was evicted so it gets a fresh allowance
    const evictedRetry = checkRateLimit("active-0", 1, 60_000, 200_002);
    assert.equal(evictedRetry.allowed, true);
  } finally {
    clearRateLimitStoreForTests();
  }
});

test("getClientIp prioritizes Vercel, Cloudflare, X-Real-IP, X-Forwarded-For, and unknown", () => {
  const makeReq = (headers: Record<string, string>) =>
    new Request("https://vayupulse.local/api/test", { headers });

  assert.equal(
    getClientIp(
      makeReq({ "x-vercel-forwarded-for": "1.1.1.1, 2.2.2.2", "x-forwarded-for": "9.9.9.9" })
    ),
    "1.1.1.1"
  );
  assert.equal(
    getClientIp(makeReq({ "cf-connecting-ip": "3.3.3.3", "x-forwarded-for": "9.9.9.9" })),
    "3.3.3.3"
  );
  assert.equal(
    getClientIp(makeReq({ "x-real-ip": "4.4.4.4", "x-forwarded-for": "9.9.9.9" })),
    "4.4.4.4"
  );
  assert.equal(getClientIp(makeReq({ "x-forwarded-for": "5.5.5.5, 6.6.6.6" })), "5.5.5.5");
  assert.equal(getClientIp(makeReq({})), "unknown");
});

test("generateWithGeminiFallback handles fenced JSON, Retry-After date/message, and attempt timeout", async (t) => {
  clearModelCircuitBreaker();
  const origTimeout = process.env.GEMINI_ATTEMPT_TIMEOUT_MS;
  process.env.GEMINI_ATTEMPT_TIMEOUT_MS = "10";

  try {
    // 1. Fenced JSON parsing
    const fencedClient = {
      models: {
        generateContent: async () => ({
          text: '```json\n{"ok":true,"count":2}\n```',
        }),
      },
    };
    const fencedRes = await generateWithGeminiFallback<{ ok: boolean; count: number }>({
      prompt: "Return JSON",
      responseMimeType: "application/json",
      models: ["gemini-2.5-flash"],
      client: fencedClient as never,
    });
    assert.deepEqual(fencedRes.parsedJson, { ok: true, count: 2 });

    // 2. HTTP-date Retry-After header + retry-after in error message
    const futureDate = new Date(Date.now() + 20_000).toUTCString();
    let calls = 0;
    const retryClient = {
      models: {
        generateContent: async () => {
          calls++;
          if (calls === 1) {
            throw Object.assign(new Error("429 resource_exhausted"), {
              status: 429,
              headers: { "Retry-After": futureDate },
            });
          }
          if (calls === 2) {
            throw new Error("status: 429 retry-after: 15");
          }
          return { text: "Recovered" };
        },
      },
    };
    const recovered = await generateWithGeminiFallback({
      prompt: "Recover",
      models: ["gemini-2.5-flash", "gemini-2.5-flash-lite", "gemini-2.0-flash"],
      client: retryClient as never,
    });
    assert.equal(recovered.text, "Recovered");
    // All 3 models? First 2 are now in circuit breaker; if all 3 skipped, resolveCandidateModels picks earliest
    const earliest = resolveCandidateModels(["gemini-2.5-flash", "gemini-2.5-flash-lite"]);
    assert.equal(earliest.length, 1);

    // 3. Timeout using node:test mock timers (no real wait)
    clearModelCircuitBreaker();
    t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
    process.env.GEMINI_ATTEMPT_TIMEOUT_MS = "500";
    const hangingClient = {
      models: {
        generateContent: () => new Promise(() => {}),
      },
    };
    const pending = generateWithGeminiFallback({
      prompt: "Timeout test",
      models: ["gemini-2.5-flash"],
      client: hangingClient as never,
    });
    t.mock.timers.tick(500);
    await assert.rejects(pending, /timed out|failed/i);
  } finally {
    clearModelCircuitBreaker();
    if (origTimeout === undefined) delete process.env.GEMINI_ATTEMPT_TIMEOUT_MS;
    else process.env.GEMINI_ATTEMPT_TIMEOUT_MS = origTimeout;
  }
});

test("onboardingValidation covers optional pollutant bounds, category formats, and payload limits", () => {
  assert.equal(validateAirQualityData({ usAqi: 120, pm25: -1 }).ok, false);
  assert.equal(validateAirQualityData({ usAqi: 120, category: "x".repeat(130) }).ok, false);
  assert.equal(validateAirQualityData({ usAqi: 120, category: { label: "Poor" } }).ok, true);
  assert.equal(validateAirQualityData({ usAqi: 120, category: 123 }).ok, false);

  const oversize = validateOnboardingPayload("x".repeat(MAX_ONBOARDING_BYTES + 10));
  assert.equal(oversize.ok, false);
  if (!oversize.ok) assert.equal(oversize.status, 413);

  const nonObj = validateOnboardingPayload(JSON.stringify(["invalid"]));
  assert.equal(nonObj.ok, false);
  if (!nonObj.ok) assert.equal(nonObj.status, 400);

  const badJson = validateOnboardingPayload("{bad-json");
  assert.equal(badJson.ok, false);
  if (!badJson.ok) assert.equal(badJson.status, 400);
});
