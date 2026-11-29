import "./testAlias";
import test from "node:test";
import assert from "node:assert/strict";
import { clearCache, fetchCombinedAirQuality } from "../lib/airQualityService";

function makeOpenMeteoResponse(aqi = 110) {
  return new Response(
    JSON.stringify({
      current: {
        us_aqi: aqi,
        european_aqi: 55,
        pm2_5: 38.4,
        pm10: 62.1,
        nitrogen_dioxide: 19.2,
        ozone: 41.0,
        carbon_monoxide: 420.5,
        sulphur_dioxide: 7.3,
        time: "2026-12-05T10:00",
      },
      hourly: {
        time: ["2026-12-05T10:00"],
        us_aqi: [aqi],
        pm2_5: [38.4],
        pm10: [62.1],
      },
    }),
    { status: 200, headers: { "Content-Type": "application/json" } }
  );
}

test("fetchCombinedAirQuality caches successful results within TTL and makes no second fetch", async () => {
  clearCache();
  const originalFetch = globalThis.fetch;
  let fetchCalls = 0;

  globalThis.fetch = (async () => {
    fetchCalls += 1;
    return makeOpenMeteoResponse(115);
  }) as typeof fetch;

  try {
    const first = await fetchCombinedAirQuality(28.613, 77.209);
    const second = await fetchCombinedAirQuality(28.611, 77.206); // rounds to same 28.61,77.21 key

    assert.equal(fetchCalls, 1);
    assert.equal(first?.current.usAqi, 115);
    assert.equal(second?.current.usAqi, 115);
  } finally {
    globalThis.fetch = originalFetch;
    clearCache();
  }
});

test("fetchCombinedAirQuality refetches after the 10-minute TTL expires", async () => {
  clearCache();
  const originalFetch = globalThis.fetch;
  const originalNow = Date.now;
  let nowMs = 1_700_000_000_000;
  let fetchCalls = 0;

  Date.now = () => nowMs;
  globalThis.fetch = (async () => {
    fetchCalls += 1;
    return makeOpenMeteoResponse(fetchCalls === 1 ? 105 : 145);
  }) as typeof fetch;

  try {
    const first = await fetchCombinedAirQuality(12.97, 77.59);
    assert.equal(first?.current.usAqi, 105);
    assert.equal(fetchCalls, 1);

    nowMs += 10 * 60 * 1000 + 1;

    const second = await fetchCombinedAirQuality(12.97, 77.59);
    assert.equal(second?.current.usAqi, 145);
    assert.equal(fetchCalls, 2);
  } finally {
    Date.now = originalNow;
    globalThis.fetch = originalFetch;
    clearCache();
  }
});

test("fetchCombinedAirQuality deduplicates concurrent calls for the same key into one fetch", async () => {
  clearCache();
  const originalFetch = globalThis.fetch;
  let fetchCalls = 0;

  globalThis.fetch = (async () => {
    fetchCalls += 1;
    await new Promise((resolve) => setTimeout(resolve, 10));
    return makeOpenMeteoResponse(132);
  }) as typeof fetch;

  try {
    const [a, b, c] = await Promise.all([
      fetchCombinedAirQuality(19.071, 72.877),
      fetchCombinedAirQuality(19.074, 72.881),
      fetchCombinedAirQuality(19.07, 72.88),
    ]);

    assert.equal(fetchCalls, 1);
    assert.equal(a?.current.usAqi, 132);
    assert.equal(b?.current.usAqi, 132);
    assert.equal(c?.current.usAqi, 132);
  } finally {
    globalThis.fetch = originalFetch;
    clearCache();
  }
});

test("fetchCombinedAirQuality does not cache failed upstream responses", async () => {
  clearCache();
  const originalFetch = globalThis.fetch;
  let fetchCalls = 0;

  globalThis.fetch = (async () => {
    fetchCalls += 1;
    if (fetchCalls === 1) {
      return new Response("Upstream error", { status: 502 });
    }
    return makeOpenMeteoResponse(98);
  }) as typeof fetch;

  try {
    const failed = await fetchCombinedAirQuality(13.08, 80.27);
    assert.equal(failed, null);
    assert.equal(fetchCalls, 1);

    const recovered = await fetchCombinedAirQuality(13.08, 80.27);
    assert.equal(recovered?.current.usAqi, 98);
    assert.equal(fetchCalls, 2);
  } finally {
    globalThis.fetch = originalFetch;
    clearCache();
  }
});

test("fetchCombinedAirQuality passes rounded cache-key coordinates to uncached fetch", async () => {
  clearCache();
  const originalFetch = globalThis.fetch;
  const requestedUrls: string[] = [];

  globalThis.fetch = (async (input: RequestInfo | URL) => {
    requestedUrls.push(String(input));
    return makeOpenMeteoResponse(101);
  }) as typeof fetch;

  try {
    await fetchCombinedAirQuality(28.6139, 77.2091);
    assert.equal(requestedUrls.length, 1);
    assert.ok(requestedUrls[0].includes("latitude=28.61"));
    assert.ok(requestedUrls[0].includes("longitude=77.21"));
  } finally {
    globalThis.fetch = originalFetch;
    clearCache();
  }
});

test("fetchCombinedAirQuality handles abort/network errors, invalid JSON, and missing current fields", async () => {
  clearCache();
  const originalFetch = globalThis.fetch;

  try {
    globalThis.fetch = (async () => {
      throw new DOMException("Aborted", "AbortError");
    }) as typeof fetch;
    assert.equal(await fetchCombinedAirQuality(11.11, 77.11), null);

    globalThis.fetch = (async () => new Response("{invalid-json", { status: 200 })) as typeof fetch;
    assert.equal(await fetchCombinedAirQuality(11.22, 77.22), null);

    globalThis.fetch = (async () =>
      new Response(JSON.stringify({}), { status: 200 })) as typeof fetch;
    const emptySnapshot = await fetchCombinedAirQuality(11.33, 77.33);
    assert.equal(emptySnapshot?.current.usAqi, 100);
    assert.equal(emptySnapshot?.current.pm25, 0);
    assert.equal(emptySnapshot?.current.time, "");
  } finally {
    globalThis.fetch = originalFetch;
    clearCache();
  }
});
