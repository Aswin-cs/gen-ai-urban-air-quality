import test from "node:test";
import assert from "node:assert/strict";
import {
  computeCoSubIndex,
  computeCpcbNaqi,
  computeNaqiWithDetails,
  computeNo2SubIndex,
  computeO3SubIndex,
  computePm10SubIndex,
  computePm25SubIndex,
  computeSo2SubIndex,
} from "../lib/naqi";

test("computePm25SubIndex and computePm10SubIndex cover every band edge and invalid inputs", () => {
  const pm25Edges: Array<[number, number]> = [
    [0, 0],
    [30, 50],
    [60, 100],
    [90, 200],
    [120, 300],
    [250, 400],
    [380, 500],
    [600, 500],
  ];
  for (const [conc, expected] of pm25Edges) {
    assert.equal(computePm25SubIndex(conc), expected);
  }
  assert.equal(computePm25SubIndex(-1), null);
  assert.equal(computePm25SubIndex(Number.NaN), null);

  const pm10Edges: Array<[number, number]> = [
    [0, 0],
    [50, 50],
    [100, 100],
    [250, 200],
    [350, 300],
    [430, 400],
    [510, 500],
    [800, 500],
  ];
  for (const [conc, expected] of pm10Edges) {
    assert.equal(computePm10SubIndex(conc), expected);
  }
  assert.equal(computePm10SubIndex(-5), null);
  assert.equal(computePm10SubIndex(Number.NEGATIVE_INFINITY), null);
});

test("computeNo2SubIndex, computeSo2SubIndex, computeO3SubIndex, and computeCoSubIndex cover every band edge", () => {
  const no2Edges: Array<[number, number]> = [
    [0, 0],
    [40, 50],
    [80, 100],
    [180, 200],
    [280, 300],
    [400, 400],
    [450, 401],
  ];
  for (const [c, e] of no2Edges) assert.equal(computeNo2SubIndex(c), e);
  assert.equal(computeNo2SubIndex(-1), null);

  const so2Edges: Array<[number, number]> = [
    [0, 0],
    [40, 50],
    [80, 100],
    [380, 200],
    [800, 300],
    [1600, 400],
    [1800, 401],
  ];
  for (const [c, e] of so2Edges) assert.equal(computeSo2SubIndex(c), e);
  assert.equal(computeSo2SubIndex(-1), null);

  const o3Edges: Array<[number, number]> = [
    [0, 0],
    [50, 50],
    [100, 100],
    [168, 200],
    [208, 300],
    [748, 400],
    [800, 401],
  ];
  for (const [c, e] of o3Edges) assert.equal(computeO3SubIndex(c), e);
  assert.equal(computeO3SubIndex(-1), null);

  const coEdges: Array<[number, number]> = [
    [0, 0],
    [1.0, 50],
    [2.0, 100],
    [10, 200],
    [17, 300],
    [34, 400],
    [40, 401],
  ];
  for (const [c, e] of coEdges) assert.equal(computeCoSubIndex(c), e);
  assert.equal(computeCoSubIndex(-0.5), null);
});

test("computeNaqiWithDetails enforces CPCB 3-pollutant + particulate rule and reports dominant pollutant", () => {
  // Fewer than 3 pollutants -> null
  assert.equal(computeCpcbNaqi({ pm25: 104, pm10: 125 }), null);
  // 3 gaseous pollutants without PM2.5 or PM10 -> null
  assert.equal(computeCpcbNaqi({ no2: 80, so2: 40, o3: 100 }), null);

  // 3 pollutants including PM2.5, with O3 dominant
  const o3Dominant = computeNaqiWithDetails({
    pm25: 30,
    no2: 40,
    o3: 168,
    isInstantaneous: true,
  });
  assert.equal(o3Dominant.meetsMinimumCriteria, true);
  assert.equal(o3Dominant.aqi, 200);
  assert.equal(o3Dominant.dominantPollutant, "o3");
  assert.equal(o3Dominant.isApproximation, true);

  // Invalid inputs ignored; 3 valid pollutants with PM10 dominant
  const pm10Dominant = computeNaqiWithDetails({
    pm25: -10,
    pm10: 350,
    no2: 40,
    co: 1.0,
  });
  assert.equal(pm10Dominant.aqi, 300);
  assert.equal(pm10Dominant.dominantPollutant, "pm10");
});
