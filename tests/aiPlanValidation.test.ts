import "./testAlias";
import test from "node:test";
import assert from "node:assert/strict";
import { validateAiPlanPayload } from "../lib/aiPlanValidation";
import { buildRuleBasedFallbackPlan } from "../lib/fallbackPlan";

function makeValidPlan(): Record<string, unknown> {
  return buildRuleBasedFallbackPlan({
    location: "Delhi",
    aqi: 180,
    scale: "NAQI",
    pollutants: { pm25: 85, pm10: 140 },
    hourlyForecast: [
      { time: "2026-12-01T10:00", us_aqi: 180, pm25: 85 },
      { time: "2026-12-01T14:00", us_aqi: 140, pm25: 65 },
    ],
    householdProfile: {
      vulnerabilities: ["children"],
      commute: "car",
      indoorSetup: "hepa_purifier",
    },
  });
}

test("validateAiPlanPayload rejects each invalid top-level and nested section branch", () => {
  assert.equal(validateAiPlanPayload(null).ok, false);

  const cases: Array<[string, (p: Record<string, unknown>) => void]> = [
    ["invalid status", (p) => (p.status = { risk_level: "bad" })],
    ["invalid do_this_now", (p) => (p.do_this_now = "not-obj")],
    ["invalid safe_outdoor_window", (p) => (p.safe_outdoor_window = {})],
    ["invalid member_guidance", (p) => (p.member_guidance = "not-arr")],
    ["invalid daily_routine", (p) => (p.daily_routine = [{}])],
    ["invalid outdoor_window_review", (p) => (p.outdoor_window_review = "not-arr")],
    ["invalid indoor_air_plan container", (p) => (p.indoor_air_plan = "not-obj")],
    ["invalid indoor_air_plan setup", (p) => (p.indoor_air_plan = { setup: "unknown", steps: [] })],
    [
      "invalid indoor_air_plan step",
      (p) => (p.indoor_air_plan = { setup: "hepa_purifier", steps: [{ action: "" }] }),
    ],
    ["invalid commute_plan container", (p) => (p.commute_plan = "not-obj")],
    ["invalid commute_plan fields", (p) => (p.commute_plan = { mode: "car" })],
    ["invalid roadmap", (p) => (p.roadmap = [{}])],
    [
      "invalid roadmap step",
      (p) =>
        (p.roadmap = [{ phase: "now", title: "T", goal: "G", steps: [{ id: "1", action: "" }] }]),
    ],
    ["invalid sustainable_swaps", (p) => (p.sustainable_swaps = [{}])],
    ["invalid impact_summary container", (p) => (p.impact_summary = "not-obj")],
    ["invalid impact_summary fields", (p) => (p.impact_summary = { headline: "x" })],
    ["invalid safety_note", (p) => (p.safety_note = "")],
    ["invalid data_confidence", (p) => (p.data_confidence = "extreme")],
    ["invalid source", (p) => (p.source = "unknown-source")],
  ];

  for (const [label, mutate] of cases) {
    const plan = makeValidPlan();
    mutate(plan);
    const result = validateAiPlanPayload(plan);
    assert.equal(result.ok, false, `Expected failure for case: ${label}`);
  }

  const valid = makeValidPlan();
  valid.commute_plan = {
    mode: "metro",
    best_departure: "09:00",
    protection: "N95",
    tips: ["Use AC recirculation"],
  };
  valid.outdoor_window_review = [
    { usual_activity: "Morning jog", verdict: "shift", suggestion: "Shift to 2 PM" },
  ];
  const okRes = validateAiPlanPayload(valid);
  assert.equal(okRes.ok, true);
});
