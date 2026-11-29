import "./testAlias";
import test from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { computeCpcbNaqi, computePm25SubIndex } from "../lib/naqi";
import { cigarettesEquivalent, pm25InhaledUg, reductionPct } from "../lib/impactMath";
import { sanitizeModelOutput, sanitizeUntrustedText } from "../lib/promptSecurity";
import { validateTripPlanRequest } from "../lib/validation";
import { buildRuleBasedFallbackPlan } from "../lib/fallbackPlan";
import { validateAiPlanPayload } from "../lib/aiPlanValidation";
import { AIR_PLAN_RESPONSE_SCHEMA } from "../lib/gemini/schemas";

test("Property: NAQI sub-index and aggregate NAQI are bounded, finite, and monotonic in PM2.5", () => {
  fc.assert(
    fc.property(
      fc.double({ min: 0, max: 1000, noNaN: true }),
      fc.double({ min: 0, max: 1000, noNaN: true }),
      (a, b) => {
        const low = Math.min(a, b);
        const high = Math.max(a, b);
        const subLow = computePm25SubIndex(low);
        const subHigh = computePm25SubIndex(high);
        assert.ok(subLow !== null && subHigh !== null);
        assert.ok(subLow >= 0 && subLow <= 500);
        assert.ok(subHigh >= 0 && subHigh <= 500);
        assert.ok(subHigh >= subLow);

        const agg = computeCpcbNaqi({ pm25: low, pm10: low, no2: 0 });
        assert.ok(agg !== null && Number.isFinite(agg) && agg >= 0 && agg <= 500);
      }
    ),
    { numRuns: 100 }
  );
});

test("Property: impactMath inhaled dose, cigarettes, and reductionPct preserve invariants", () => {
  fc.assert(
    fc.property(
      fc.double({ min: 0, max: 500, noNaN: true }),
      fc.double({ min: 0, max: 24, noNaN: true }),
      fc.constantFrom("child" as const, "adult" as const, "senior" as const),
      (pm25, hours, member) => {
        const dose = pm25InhaledUg(pm25, hours, member);
        assert.ok(Number.isFinite(dose) && dose >= 0);
        assert.ok(cigarettesEquivalent(pm25) >= 0);

        const pct = reductionPct(dose + 10, dose);
        assert.ok(pct >= 0 && pct <= 100);
      }
    ),
    { numRuns: 100 }
  );
});

test("Property: promptSecurity strips HTML tags, enforces maxLength, and removes untrusted links", () => {
  fc.assert(
    fc.property(fc.string({ maxLength: 300 }), fc.integer({ min: 10, max: 200 }), (raw, maxLen) => {
      const cleaned = sanitizeUntrustedText(raw, maxLen);
      assert.ok(cleaned.length <= maxLen);
      assert.equal(/<script/i.test(cleaned), false);

      const out = sanitizeModelOutput(
        `[click](https://evil.example) <script>alert(1)</script>${raw}`
      );
      assert.equal(/<script/i.test(out), false);
      assert.equal(out.includes("https://evil.example"), false);
    }),
    { numRuns: 80 }
  );
});

test("Property: validateTripPlanRequest accepts valid lat/lng pairs and rejects out-of-range coordinates", () => {
  fc.assert(
    fc.property(
      fc.double({ min: -90, max: 90, noNaN: true }),
      fc.double({ min: -180, max: 180, noNaN: true }),
      (lat, lng) => {
        const res = validateTripPlanRequest(
          [{ name: "Jaipur", lat, lng }],
          "2026-12-10",
          "2026-12-12"
        );
        assert.equal(res.ok, true);
      }
    ),
    { numRuns: 80 }
  );
  assert.equal(
    validateTripPlanRequest([{ name: "Bad", lat: 91, lng: 0 }], "2026-12-10", "2026-12-12").ok,
    false
  );
  assert.equal(
    validateTripPlanRequest([{ name: "Bad", lat: 0, lng: -181 }], "2026-12-10", "2026-12-12").ok,
    false
  );
});

test("Contract: buildRuleBasedFallbackPlan always satisfies validateAiPlanPayload across AQI and scales", () => {
  fc.assert(
    fc.property(
      fc.integer({ min: 10, max: 450 }),
      fc.constantFrom("NAQI" as const, "US_AQI" as const),
      fc.boolean(),
      (aqi, scale, hasPurifier) => {
        const plan = buildRuleBasedFallbackPlan({
          location: "Delhi, India",
          aqi,
          scale,
          pollutants: { pm25: Math.round(aqi * 0.4), pm10: Math.round(aqi * 0.7) },
          householdProfile: {
            vulnerabilities: ["children"],
            commute: "metro",
            indoorSetup: hasPurifier ? "purifier" : "natural",
          },
        });
        const validated = validateAiPlanPayload(plan);
        assert.equal(validated.ok, true);
      }
    ),
    { numRuns: 40 }
  );
});

test("Contract: AIR_PLAN_RESPONSE_SCHEMA required keys are validated by validateAiPlanPayload", () => {
  const required = AIR_PLAN_RESPONSE_SCHEMA.required ?? [];
  assert.ok(required.length >= 6);
  const fullFallback = buildRuleBasedFallbackPlan({
    location: "Bengaluru",
    aqi: 95,
    scale: "NAQI",
    pollutants: { pm25: 32 },
  }) as unknown as Record<string, unknown>;

  for (const key of required) {
    assert.ok(key in fullFallback, `Missing required schema key ${key} in fallback plan`);
    const clone = { ...fullFallback };
    delete clone[key];
    const invalid = validateAiPlanPayload(clone);
    assert.equal(invalid.ok, false, `Expected validateAiPlanPayload to reject missing ${key}`);
  }
});
