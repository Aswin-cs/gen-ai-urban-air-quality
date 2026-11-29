import "./testAlias";
import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { MAX_UPLOAD_BASE64_LENGTH } from "../lib/constants";

const distRoot = path.resolve(__dirname, "..");

function loadPlanServiceWithStubs(opts?: {
  dbUser?: {
    _id: { toString: () => string };
    email: string;
    defaultLocation?: { name?: string };
    householdProfile?: Record<string, unknown>;
    latestAiEvaluation?: string;
    aiEvaluations?: unknown[];
    aiPlan?: unknown;
    save: () => Promise<void>;
  } | null;
  evalDoc?: {
    _id?: { toString: () => string };
    aiPlan?: Record<string, unknown>;
    progress?: { roadmap?: Record<string, boolean>; indoorChecklist?: Record<string, boolean> };
    markModified?: (field: string) => void;
    save?: () => Promise<void>;
  } | null;
  liveTelemetry?: {
    aqi: number;
    scale: "NAQI" | "US_AQI";
    pm25: number;
    pm10: number;
    no2: number;
    ozone: number;
    co: number;
    so2: number;
    hourlyForecast: Array<{ time: string; us_aqi?: number; pm25?: number; ozone?: number }>;
  };
  dbError?: Error;
}) {
  const mongoId = require.resolve(path.join(distRoot, "lib", "mongodb"));
  const userId = require.resolve(path.join(distRoot, "models", "User"));
  const evalId = require.resolve(path.join(distRoot, "models", "AiEvaluation"));
  const autoId = require.resolve(path.join(distRoot, "lib", "autoUpdatePlan"));
  const svcId = require.resolve(path.join(distRoot, "lib", "planService"));

  const ids = [mongoId, userId, evalId, autoId, svcId];
  const prev = new Map<string, NodeModule | undefined>();
  for (const id of ids) {
    prev.set(id, require.cache[id]);
    delete require.cache[id];
  }

  const deletedQueries: unknown[] = [];
  const createdDocs: unknown[] = [];

  const setStub = (id: string, exportsObj: Record<string, unknown>) => {
    require.cache[id] = {
      id,
      filename: id,
      loaded: true,
      exports: exportsObj,
    } as unknown as NodeModule;
  };

  setStub(mongoId, { __esModule: true, default: async () => ({}) });
  setStub(autoId, {
    __esModule: true,
    fetchLiveTelemetry: async () =>
      opts?.liveTelemetry ?? {
        aqi: 165,
        scale: "NAQI",
        pm25: 79,
        pm10: 140,
        no2: 32,
        ozone: 28,
        co: 410,
        so2: 9,
        hourlyForecast: [{ time: "2026-12-01T10:00", us_aqi: 165, pm25: 79, ozone: 28 }],
      },
  });

  setStub(userId, {
    __esModule: true,
    default: {
      findOne: () => {
        if (opts?.dbError) throw opts.dbError;
        const userDoc = opts?.dbUser ?? null;
        return {
          select: () => ({
            lean: async () => userDoc,
          }),
          then: (resolve: (v: unknown) => void) => resolve(userDoc),
        };
      },
    },
  });

  setStub(evalId, {
    __esModule: true,
    default: {
      deleteMany: async (q: unknown) => {
        deletedQueries.push(q);
        return { deletedCount: 1 };
      },
      create: async (doc: unknown) => {
        createdDocs.push(doc);
        return { _id: { toString: () => "eval-new-1" } };
      },
      findById: async () => opts?.evalDoc ?? null,
      findOne: () => ({
        sort: async () => opts?.evalDoc ?? null,
      }),
    },
  });

  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const svc = require(svcId) as typeof import("../lib/planService");
  const restore = () => {
    for (const [id, entry] of prev.entries()) {
      if (entry) require.cache[id] = entry;
      else delete require.cache[id];
    }
  };
  return { svc, deletedQueries, createdDocs, restore };
}

test("validatePlanImageInput validates missing, oversized, bad MIME, and valid images", async () => {
  const h = loadPlanServiceWithStubs();
  try {
    assert.equal(h.svc.validatePlanImageInput(undefined), null);
    assert.equal(h.svc.validatePlanImageInput({ data: "" }), null);

    const tooBig = h.svc.validatePlanImageInput({
      data: "a".repeat(MAX_UPLOAD_BASE64_LENGTH + 1),
      mimeType: "image/jpeg",
    });
    assert.equal(tooBig?.status, 400);

    const badMime = h.svc.validatePlanImageInput({
      data: "abc123",
      mimeType: "image/svg+xml",
    });
    assert.equal(badMime?.status, 400);

    const valid = h.svc.validatePlanImageInput({
      data: "abc123",
      mimeType: "image/png",
    });
    assert.equal(valid, null);
  } finally {
    h.restore();
  }
});

test("resolvePlanTelemetryInputs skips fetch when complete and uses live telemetry when missing or refreshTelemetry=true", async () => {
  const h = loadPlanServiceWithStubs();
  try {
    const precomputed = await h.svc.resolvePlanTelemetryInputs({
      lat: 28.61,
      lng: 77.21,
      aqi: 90,
      scale: "US_AQI",
      pollutants: { pm25: 30, pm10: 50 },
      hourlyForecast: [{ time: "2026-12-01T09:00", us_aqi: 90, pm25: 30 }],
      refreshTelemetry: false,
    });
    assert.equal(precomputed.resolvedAqi, 90);
    assert.equal(precomputed.resolvedScale, "US_AQI");

    const refreshed = await h.svc.resolvePlanTelemetryInputs({
      lat: 28.61,
      lng: 77.21,
      aqi: 90,
      scale: "US_AQI",
      refreshTelemetry: true,
    });
    assert.equal(refreshed.resolvedAqi, 165);
    assert.equal(refreshed.resolvedScale, "NAQI");
    assert.equal(refreshed.resolvedPollutants?.pm25, 79);
    assert.equal(refreshed.resolvedHourly?.length, 1);
  } finally {
    h.restore();
  }
});

test("persistGeneratedAiPlan saves evaluation and updates user, and handles missing user or DB error", async () => {
  let userSaved = false;
  const dbUser = {
    _id: { toString: () => "u-1" },
    email: "User@Example.com",
    defaultLocation: { name: "Old" },
    householdProfile: { commute: "car" },
    save: async () => {
      userSaved = true;
    },
  };
  const h1 = loadPlanServiceWithStubs({ dbUser });
  try {
    const id = await h1.svc.persistGeneratedAiPlan({
      userEmail: "User@Example.com",
      location: "Delhi",
      safeLat: 28.61,
      safeLng: 77.21,
      evaluationType: "custom_prompt",
      resolvedAqi: 180,
      resolvedScale: "NAQI",
      resolvedPollutants: { pm25: 80 },
      parsedJson: { status: { risk_level: "high" } },
      rawText: "{}",
      modelUsed: "gemini-2.5-flash",
      promptText: "prompt",
      attempts: 1,
    });
    assert.equal(id, "eval-new-1");
    assert.equal(userSaved, true);
    assert.equal(h1.deletedQueries.length, 1);
    assert.equal(h1.createdDocs.length, 1);
  } finally {
    h1.restore();
  }

  const hMissing = loadPlanServiceWithStubs({ dbUser: null });
  try {
    const id = await hMissing.svc.persistGeneratedAiPlan({
      userEmail: "missing@example.com",
      safeLat: 28.61,
      safeLng: 77.21,
      parsedJson: {},
      rawText: "{}",
      modelUsed: "m",
      promptText: "p",
      attempts: 1,
    });
    assert.equal(id, null);
  } finally {
    hMissing.restore();
  }

  const hErr = loadPlanServiceWithStubs({ dbError: new Error("DB offline") });
  try {
    const id = await hErr.svc.persistGeneratedAiPlan({
      userEmail: "u@example.com",
      safeLat: 28.61,
      safeLng: 77.21,
      parsedJson: {},
      rawText: "{}",
      modelUsed: "m",
      promptText: "p",
      attempts: 1,
    });
    assert.equal(id, null);
  } finally {
    hErr.restore();
  }
});

test("saveUserPlanProgress handles not-found user/eval, invalid roadmap/checklist IDs, and valid save", async () => {
  const hNoUser = loadPlanServiceWithStubs({ dbUser: null });
  try {
    const res = await hNoUser.svc.saveUserPlanProgress("missing@example.com", {}, {});
    assert.equal(res.error?.status, 404);
  } finally {
    hNoUser.restore();
  }

  const hNoEval = loadPlanServiceWithStubs({
    dbUser: { _id: { toString: () => "u-1" }, email: "u@example.com", save: async () => {} },
    evalDoc: null,
  });
  try {
    const res = await hNoEval.svc.saveUserPlanProgress("u@example.com", {}, {});
    assert.equal(res.error?.status, 404);
  } finally {
    hNoEval.restore();
  }

  let saved = false;
  let modified = "";
  const evalDoc = {
    aiPlan: {
      roadmap: [{ phase: "now", steps: [{ id: "r-1" }] }],
      indoor_air_plan: { steps: ["Close windows"] },
    },
    progress: { roadmap: {}, indoorChecklist: {} },
    markModified: (f: string) => {
      modified = f;
    },
    save: async () => {
      saved = true;
    },
  };
  const hValid = loadPlanServiceWithStubs({
    dbUser: {
      _id: { toString: () => "u-1" },
      email: "u@example.com",
      latestAiEvaluation: "eval-1",
      save: async () => {},
    },
    evalDoc,
  });
  try {
    const badRoadmapType = await hValid.svc.saveUserPlanProgress("u@example.com", "not-obj", {});
    assert.equal(badRoadmapType.error?.status, 400);

    const badChecklistVal = await hValid.svc.saveUserPlanProgress(
      "u@example.com",
      { "r-1": true },
      { "check-0": "not-bool" }
    );
    assert.equal(badChecklistVal.error?.status, 400);

    const ok = await hValid.svc.saveUserPlanProgress(
      "u@example.com",
      { "r-1": true, "unknown-r": true },
      { "check-0": true, "unknown-c": true }
    );
    assert.equal(saved, true);
    assert.equal(modified, "progress");
    assert.deepEqual(ok.progress, {
      roadmap: { "r-1": true },
      indoorChecklist: { "check-0": true },
    });
  } finally {
    hValid.restore();
  }
});
