import "./testAlias";
import test from "node:test";
import assert from "node:assert/strict";
import { enforceDoNoHarmOnPlan, evaluateDoNoHarm } from "../lib/doNoHarm";
import type { AirPlan } from "../types/airPlan";

test("evaluateDoNoHarm handles child, adult, senior, and sensitive asthma/heart_lung thresholds", () => {
  const safeRes = evaluateDoNoHarm({
    baselinePm25: 120,
    recommendedPm25: 40,
    vulnerabilities: ["young_children", "senior_citizens", "asthma"],
  });
  assert.equal(safeRes.safe, true);
  assert.equal(safeRes.adjusted, false);
  assert.equal(safeRes.evaluations.length, 3);
  assert.deepEqual(safeRes.evaluations.map((e) => e.member).sort(), ["adult", "child", "senior"]);

  // Worse than baseline -> unsafe for all evaluated members
  const worseRes = evaluateDoNoHarm({
    baselinePm25: 60,
    recommendedPm25: 90,
    vulnerabilities: ["young_children", "senior_citizens", "heart_lung"],
  });
  assert.equal(worseRes.safe, false);
  assert.equal(worseRes.adjusted, true);
  assert.match(worseRes.reason ?? "", /exceeds baseline/i);

  // Equal to baseline but above sensitive ceiling (55 µg/m³) -> unsafe for sensitive group
  const sensitiveRes = evaluateDoNoHarm({
    baselinePm25: 75,
    recommendedPm25: 75,
    vulnerabilities: ["asthma"],
  });
  assert.equal(sensitiveRes.safe, false);
  assert.match(sensitiveRes.reason ?? "", /safe threshold/i);
});

test("evaluateDoNoHarm handles missing forecast and no members edge cases", () => {
  const noMembers = evaluateDoNoHarm({
    baselinePm25: 100,
    recommendedPm25: 150,
    vulnerabilities: [],
  });
  assert.equal(noMembers.safe, true);
  assert.equal(noMembers.evaluations.length, 0);

  const missingForecast = evaluateDoNoHarm({
    vulnerabilities: ["young_children"],
  });
  assert.equal(missingForecast.safe, true);
  assert.equal(missingForecast.evaluations.length, 0);
});

test("enforceDoNoHarmOnPlan marks unsafe outdoor window unavailable and appends safety_note", () => {
  const unsafePlan: AirPlan = {
    safe_outdoor_window: {
      available: true,
      start: "14:00",
      end: "16:00",
      reason: "Afternoon window",
      expected_pm25: 140,
      best_for: ["Walk"],
    },
    safety_note: "Carry inhaler.",
  };

  const { plan, guard } = enforceDoNoHarmOnPlan(unsafePlan, {
    baselinePm25: 80,
    vulnerabilities: ["young_children", "asthma"],
  });

  assert.equal(guard.safe, false);
  assert.equal(plan.safe_outdoor_window?.available, false);
  assert.match(plan.safe_outdoor_window?.reason ?? "", /Do-no-harm guard/i);
  assert.match(plan.safety_note ?? "", /Do-no-harm guard/i);
});
