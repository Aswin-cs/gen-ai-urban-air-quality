import test from "node:test";
import assert from "node:assert/strict";
import {
  PURIFIER_REMOVAL_FRACTION,
  cigarettesEquivalent,
  co2eSavedKg,
  computeDailyImpactSummary,
  computeWhatIfImpact,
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

test("computeDailyImpactSummary computes forecast-present, flat-forecast, and forecast-missing cases", () => {
  // Forecast-present using safe_outdoor_window matching forecast timestamp
  const withWindow = computeDailyImpactSummary({
    hourlyPm25: [120, 60, 100],
    hourlyTimes: ["2026-12-05T10:00", "2026-12-05T14:00", "2026-12-05T18:00"],
    safeOutdoorWindow: { available: true, start: "13:30", end: "16:00" },
    commuteMode: "car",
    vulnerabilities: ["adult"],
  });
  assert.equal(withWindow.hasForecast, true);
  assert.equal(Math.round(withWindow.computedReductionPct), 36);
  assert.equal(Number(withWindow.cigarettesAvoided.toFixed(2)), 1.52);
  assert.equal(Math.round(withWindow.pm25NotInhaledUg), 133);
  assert.equal(withWindow.co2eSavedKg, 0);

  // Forecast-present falling back to lowest 2-hour contiguous forecast window
  const lowest2h = computeDailyImpactSummary({
    hourlyPm25: [120, 80, 40, 60],
    commuteMode: "metro",
    vulnerabilities: ["children"],
  });
  assert.equal(lowest2h.hasForecast, true);
  assert.equal(Number(lowest2h.computedReductionPct.toFixed(2)), 33.33);
  assert.equal(Math.round(lowest2h.pm25NotInhaledUg), 60);
  assert.equal(lowest2h.co2eSavedKg, 0);

  // Flat-forecast: before === after => 0 reduction, 0 cigarettes, 0 µg not inhaled
  const flat = computeDailyImpactSummary({
    hourlyPm25: [80, 80, 80, 80],
    hourlyTimes: ["2026-12-05T10:00", "2026-12-05T14:00", "2026-12-05T16:00", "2026-12-05T18:00"],
    safeOutdoorWindow: { available: true, start: "13:30", end: "16:00" },
    commuteMode: "wfh",
  });
  assert.equal(flat.hasForecast, true);
  assert.equal(flat.computedReductionPct, 0);
  assert.equal(flat.cigarettesAvoided, 0);
  assert.equal(flat.pm25NotInhaledUg, 0);
  assert.equal(flat.co2eSavedKg, 0);

  // Forecast-missing: empty or all invalid readings => hasForecast false
  const missingEmpty = computeDailyImpactSummary({ commuteMode: "car" });
  assert.deepEqual(missingEmpty, {
    hasForecast: false,
    computedReductionPct: 0,
    cigarettesAvoided: 0,
    pm25NotInhaledUg: 0,
    co2eSavedKg: 0,
  });

  const missingInvalid = computeDailyImpactSummary({
    hourlyPm25: [Number.NaN, -10],
    vulnerabilities: ["seniors"],
  });
  assert.equal(missingInvalid.hasForecast, false);
  assert.equal(missingInvalid.cigarettesAvoided, 0);
  assert.equal(missingInvalid.pm25NotInhaledUg, 0);
});

test("computeWhatIfImpact computes purifier, cleanWindow, and single metro swap without magic constants", () => {
  const input = {
    hourlyPm25: [120, 60],
    hourlyTimes: ["2026-12-05T10:00", "2026-12-05T14:00"],
    safeOutdoorWindow: { available: true, start: "13:30", end: "16:00" },
    commuteMode: "car",
    vulnerabilities: ["adult"],
  };
  const baseline = computeDailyImpactSummary(input);
  assert.equal(baseline.co2eSavedKg, 0);

  const metroOnly = computeWhatIfImpact(input, baseline, {
    purifier: false,
    cleanWindow: false,
    metro: true,
  });
  assert.equal(metroOnly.co2eSavedKg, co2eSavedKg(10, "car", "metro"));
  assert.equal(metroOnly.pm25NotInhaledUg, baseline.pm25NotInhaledUg);

  const metroOnAlreadyMetro = computeWhatIfImpact(
    { ...input, commuteMode: "metro" },
    computeDailyImpactSummary({ ...input, commuteMode: "metro" }),
    { purifier: false, cleanWindow: false, metro: true }
  );
  assert.equal(metroOnAlreadyMetro.co2eSavedKg, 0);

  const purifierOnly = computeWhatIfImpact(input, baseline, {
    purifier: true,
    cleanWindow: false,
    metro: false,
  });
  const nightPct = reductionPct(90, 90 * (1 - PURIFIER_REMOVAL_FRACTION));
  assert.equal(nightPct, 50);
  assert.equal(
    purifierOnly.pm25NotInhaledUg,
    baseline.pm25NotInhaledUg + pm25InhaledUg(90 * (nightPct / 100), 8, "adult")
  );
});
