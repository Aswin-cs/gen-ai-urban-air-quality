import test from "node:test";
import assert from "node:assert/strict";
import { computeCpcbNaqi, computePm10SubIndex, computePm25SubIndex } from "../lib/naqi";

test("computePm25SubIndex interpolates CPCB NAQI breakpoints and guards invalid inputs", () => {
  assert.equal(computePm25SubIndex(0), 0);
  assert.equal(computePm25SubIndex(15), 25);
  assert.equal(computePm25SubIndex(30), 50);
  assert.equal(computePm25SubIndex(45), 75);
  assert.equal(computePm25SubIndex(60), 100);
  assert.equal(computePm25SubIndex(75), 150);
  assert.equal(computePm25SubIndex(90), 200);
  assert.equal(computePm25SubIndex(104), 247);
  assert.equal(computePm25SubIndex(105), 250);
  assert.equal(computePm25SubIndex(120), 300);
  assert.equal(computePm25SubIndex(185), 350);
  assert.equal(computePm25SubIndex(215), 373);
  assert.equal(computePm25SubIndex(250), 400);
  assert.equal(computePm25SubIndex(315), 450);
  assert.equal(computePm25SubIndex(380), 500);
  assert.equal(computePm25SubIndex(600), 500);

  assert.equal(computePm25SubIndex(-1), null);
  assert.equal(computePm25SubIndex(Number.NaN), null);
  assert.equal(computePm25SubIndex(Number.POSITIVE_INFINITY), null);
});

test("computePm10SubIndex interpolates CPCB NAQI breakpoints and guards invalid inputs", () => {
  assert.equal(computePm10SubIndex(0), 0);
  assert.equal(computePm10SubIndex(25), 25);
  assert.equal(computePm10SubIndex(50), 50);
  assert.equal(computePm10SubIndex(75), 75);
  assert.equal(computePm10SubIndex(100), 100);
  assert.equal(computePm10SubIndex(125), 117);
  assert.equal(computePm10SubIndex(175), 150);
  assert.equal(computePm10SubIndex(250), 200);
  assert.equal(computePm10SubIndex(300), 250);
  assert.equal(computePm10SubIndex(350), 300);
  assert.equal(computePm10SubIndex(390), 350);
  assert.equal(computePm10SubIndex(430), 400);
  assert.equal(computePm10SubIndex(470), 450);
  assert.equal(computePm10SubIndex(510), 500);
  assert.equal(computePm10SubIndex(800), 500);

  assert.equal(computePm10SubIndex(-5), null);
  assert.equal(computePm10SubIndex(Number.NaN), null);
  assert.equal(computePm10SubIndex(Number.NEGATIVE_INFINITY), null);
});

test("computeCpcbNaqi selects maximum sub-index across valid PM2.5 and PM10 readings", () => {
  assert.equal(computeCpcbNaqi({ pm25: 104, pm10: 125 }), 247);
  assert.equal(computeCpcbNaqi({ pm25: 20, pm10: 250 }), 200);
  assert.equal(computeCpcbNaqi({ pm25: 60 }), 100);
  assert.equal(computeCpcbNaqi({ pm10: 350 }), 300);
  assert.equal(computeCpcbNaqi({}), null);
  assert.equal(computeCpcbNaqi({ pm25: -10, pm10: Number.NaN }), null);
});
