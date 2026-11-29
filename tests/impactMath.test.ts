import test from "node:test";
import assert from "node:assert/strict";
import {
  cigarettesEquivalent,
  co2eSavedKg,
  computeDailyImpactSummary,
  pm25InhaledUg,
  reductionPct,
  type ImpactMember,
  type TransportMode,
} from "../lib/impactMath";

test("cigarettesEquivalent applies pm25 / 22 and handles zero, negative, and non-finite inputs", () => {
  assert.equal(cigarettesEquivalent(0), 0);
  assert.equal(cigarettesEquivalent(22), 1);
  assert.equal(cigarettesEquivalent(44), 2);
  assert.equal(cigarettesEquivalent(11), 0.5);
  assert.equal(cigarettesEquivalent(-22), 0);
  assert.equal(cigarettesEquivalent(Number.NaN), 0);
  assert.equal(cigarettesEquivalent(Number.POSITIVE_INFINITY), 0);
  assert.equal(cigarettesEquivalent(Number.NEGATIVE_INFINITY), 0);
});

test("pm25InhaledUg uses child/adult/senior breathing rates and guards boundaries", () => {
  assert.equal(pm25InhaledUg(100, 2, "child"), 60);
  assert.equal(pm25InhaledUg(100, 2, "adult"), 100);
  assert.equal(pm25InhaledUg(100, 2, "senior"), 90);
  assert.equal(pm25InhaledUg(100, 2), 100);
  assert.equal(pm25InhaledUg(50, 1, "unknown" as unknown as ImpactMember), 25);

  assert.equal(pm25InhaledUg(0, 4, "adult"), 0);
  assert.equal(pm25InhaledUg(50, 0, "adult"), 0);
  assert.equal(pm25InhaledUg(-50, 4, "child"), 0);
  assert.equal(pm25InhaledUg(50, -4, "senior"), 0);
  assert.equal(pm25InhaledUg(Number.NaN, 2, "adult"), 0);
  assert.equal(pm25InhaledUg(50, Number.POSITIVE_INFINITY, "adult"), 0);
});

test("co2eSavedKg computes mode swap savings and clamps non-saving or invalid inputs", () => {
  assert.equal(co2eSavedKg(10, "car", "metro"), 1.4);
  assert.equal(co2eSavedKg(10, "bus", "metro"), 0.6);
  assert.equal(co2eSavedKg(10, "two_wheeler", "metro"), 0.4);
  assert.equal(co2eSavedKg(10, "metro", "walk"), 0.3);
  assert.equal(co2eSavedKg(10, "car", "walk"), 1.7);

  assert.equal(co2eSavedKg(10, "car", "car"), 0);
  assert.equal(co2eSavedKg(10, "walk", "car"), 0);
  assert.equal(co2eSavedKg(10, "metro", "bus"), 0);

  assert.equal(co2eSavedKg(0, "car", "metro"), 0);
  assert.equal(co2eSavedKg(-5, "car", "metro"), 0);
  assert.equal(co2eSavedKg(Number.NaN, "car", "metro"), 0);
  assert.equal(co2eSavedKg(Number.POSITIVE_INFINITY, "car", "metro"), 0);
  assert.equal(co2eSavedKg(10, "plane" as unknown as TransportMode, "metro"), 0);
});

test("reductionPct computes percentage drop and handles zero, negative, and out-of-range boundaries", () => {
  assert.equal(reductionPct(100, 58), 42);
  assert.equal(reductionPct(100, 0), 100);
  assert.equal(reductionPct(100, 100), 0);

  assert.equal(reductionPct(0, 0), 0);
  assert.equal(reductionPct(0, 20), 0);
  assert.equal(reductionPct(-100, 20), 0);
  assert.equal(reductionPct(100, -10), 100);
  assert.equal(reductionPct(100, 150), 0);
  assert.equal(reductionPct(Number.NaN, 50), 0);
  assert.equal(reductionPct(100, Number.NaN), 0);
  assert.equal(reductionPct(Number.POSITIVE_INFINITY, 50), 0);
});

test("computeDailyImpactSummary blends PM2.5, hourly forecast, member tier, and commute mode", () => {
  const carHousehold = computeDailyImpactSummary({
    currentPm25: 100,
    hourlyPm25: [80, 120],
    reductionPercentage: 44,
    commuteMode: "car",
    vulnerabilities: ["children"],
  });
  assert.equal(carHousehold.cigarettesAvoided, 2);
  assert.equal(carHousehold.pm25NotInhaledUg, 105.6);
  assert.equal(carHousehold.co2eSavedKg, 1.4);

  const seniorMetro = computeDailyImpactSummary({
    hourlyPm25: [50, Number.NaN, -5],
    reductionPercentage: 50,
    commuteMode: "metro",
    vulnerabilities: ["seniors"],
  });
  assert.equal(seniorMetro.pm25NotInhaledUg, 90);
  assert.equal(seniorMetro.co2eSavedKg, 0.3);

  const empty = computeDailyImpactSummary({ commuteMode: "wfh" });
  assert.deepEqual(empty, {
    cigarettesAvoided: 0,
    pm25NotInhaledUg: 0,
    co2eSavedKg: 0,
  });
});
