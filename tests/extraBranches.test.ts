import "./testAlias";
import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { buildRuleBasedFallbackPlan } from "../lib/fallbackPlan";
import { fetchPlaceForecast } from "../lib/tripPlanService";

const distRoot = path.resolve(__dirname, "..");

function loadAutoUpdatePlanWithStubs(opts?: {
  findByIdDoc?: Record<string, unknown> | null;
  findOneDoc?: Record<string, unknown> | null;
  geminiResult?: {
    parsedJson: Record<string, unknown> | null;
    modelUsed: string;
    attempts: number;
  };
  geminiError?: Error;
}) {
  const mongoId = require.resolve(path.join(distRoot, "lib/mongodb"));
  const userId = require.resolve(path.join(distRoot, "models/User"));
  const evalId = require.resolve(path.join(distRoot, "models/AiEvaluation"));
  const geminiId = require.resolve(path.join(distRoot, "lib/gemini"));
  const liveId = require.resolve(path.join(distRoot, "lib/liveTelemetry"));
  const autoId = require.resolve(path.join(distRoot, "lib/autoUpdatePlan"));

  const ids = [mongoId, userId, evalId, geminiId, liveId, autoId];
  const prev = new Map<string, NodeModule | undefined>();
  for (const id of ids) {
    prev.set(id, require.cache[id]);
    delete require.cache[id];
  }

  const setStub = (id: string, exportsObj: unknown) => {
    require.cache[id] = {
      id,
      filename: id,
      loaded: true,
      exports: exportsObj,
    } as unknown as NodeModule;
  };

  setStub(mongoId, { __esModule: true, default: async () => ({}) });
  setStub(liveId, {
    __esModule: true,
    fetchLiveTelemetry: async () => ({
      aqi: 150,
      scale: "NAQI",
      pm25: 70,
      pm10: 120,
      no2: 30,
      ozone: 25,
      co: 400,
      so2: 10,
      hourlyForecast: [{ time: "2026-12-01T14:00", us_aqi: 140, pm25: 65 }],
    }),
  });
  setStub(geminiId, {
    __esModule: true,
    AIR_PLAN_RESPONSE_SCHEMA: {},
    DEFAULT_SYSTEM_INSTRUCTION: "sys",
    buildVayuPulsePrompt: () => "prompt",
    generateWithGeminiFallback: async () => {
      if (opts?.geminiError) throw opts.geminiError;
      return (
        opts?.geminiResult ?? {
          parsedJson: buildRuleBasedFallbackPlan({ location: "Delhi", aqi: 150 }),
          modelUsed: "gemini-2.5-flash",
          attempts: 1,
        }
      );
    },
  });
  setStub(userId, {
    __esModule: true,
    default: {
      findById: async () => ({
        save: async () => {},
      }),
    },
  });
  setStub(evalId, {
    __esModule: true,
    default: {
      findById: () => ({ lean: async () => opts?.findByIdDoc ?? null }),
      findOne: () => ({ sort: () => ({ lean: async () => opts?.findOneDoc ?? null }) }),
      deleteMany: async () => ({ deletedCount: 1 }),
      create: async (doc: Record<string, unknown>) => ({
        _id: "eval-new",
        updatedAt: new Date(),
        createdAt: new Date(),
        ...doc,
      }),
    },
  });

  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const mod = require(autoId) as typeof import("../lib/autoUpdatePlan");
  const restore = () => {
    for (const [id, entry] of prev.entries()) {
      if (entry) require.cache[id] = entry;
      else delete require.cache[id];
    }
  };
  return { checkAndUpdateStalePlan: mod.checkAndUpdateStalePlan, restore };
}

test("checkAndUpdateStalePlan covers missing user, no plan, fresh skip, cooldown, off-schema, and Gemini error", async () => {
  const hNoPlan = loadAutoUpdatePlanWithStubs({ findOneDoc: null });
  try {
    const noUser = await hNoPlan.checkAndUpdateStalePlan({});
    assert.equal(noUser.updated, false);
    assert.equal(noUser.reason, "No user provided");

    const created = await hNoPlan.checkAndUpdateStalePlan({
      _id: "u1" as never,
      email: "a@b.com",
    });
    assert.equal(created.updated, true);
  } finally {
    hNoPlan.restore();
  }

  const freshDate = new Date(Date.now() - 60_000).toISOString();
  const hFresh = loadAutoUpdatePlanWithStubs({
    findByIdDoc: { updatedAt: freshDate, location: { name: "Delhi", lat: 28.61, lng: 77.21 } },
  });
  try {
    const freshRes = await hFresh.checkAndUpdateStalePlan(
      { _id: "u1" as never, email: "a@b.com", latestAiEvaluation: "eval-1" },
      false
    );
    assert.equal(freshRes.updated, false);
    assert.match(freshRes.reason ?? "", /fresh/i);

    const cooldownRes = await hFresh.checkAndUpdateStalePlan(
      { _id: "u1" as never, email: "a@b.com", latestAiEvaluation: "eval-1" },
      true
    );
    assert.equal(cooldownRes.updated, false);
    assert.ok((cooldownRes.cooldownRemainingSeconds ?? 0) > 0);
  } finally {
    hFresh.restore();
  }

  const hOffSchema = loadAutoUpdatePlanWithStubs({
    geminiResult: { parsedJson: { invalid: true }, modelUsed: "gemini", attempts: 1 },
  });
  try {
    const badRes = await hOffSchema.checkAndUpdateStalePlan(
      { _id: "u1" as never, email: "a@b.com" },
      true
    );
    assert.equal(badRes.updated, false);
    assert.match(badRes.reason ?? "", /off-schema/i);
  } finally {
    hOffSchema.restore();
  }

  const hErr = loadAutoUpdatePlanWithStubs({ geminiError: new Error("Gemini 503") });
  try {
    await assert.rejects(
      () => hErr.checkAndUpdateStalePlan({ _id: "u1" as never, email: "a@b.com" }, true),
      /Gemini 503/
    );
  } finally {
    hErr.restore();
  }
});

test("fetchPlaceForecast handles non-OK response, network throw, and night-only hours", async () => {
  const origFetch = globalThis.fetch;
  try {
    globalThis.fetch = (async () => new Response("err", { status: 500 })) as typeof fetch;
    assert.deepEqual(
      await fetchPlaceForecast({ name: "Delhi", lat: 28.61, lng: 77.21 }, ["2026-12-01"]),
      []
    );

    globalThis.fetch = (async () => {
      throw new Error("Network down");
    }) as typeof fetch;
    assert.deepEqual(
      await fetchPlaceForecast({ name: "Delhi", lat: 28.61, lng: 77.21 }, ["2026-12-01"]),
      []
    );

    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          hourly: {
            time: ["2026-12-01T01:00", "2026-12-01T02:00"],
            us_aqi: [120, 130],
            pm2_5: [45, 50],
          },
        }),
        { status: 200 }
      )) as typeof fetch;
    const nightOnly = await fetchPlaceForecast({ name: "Delhi", lat: 28.61, lng: 77.21 }, [
      "2026-12-01",
    ]);
    assert.equal(nightOnly.length, 1);
    assert.equal(nightOnly[0].cleanest_window, null);
  } finally {
    globalThis.fetch = origFetch;
  }
});
