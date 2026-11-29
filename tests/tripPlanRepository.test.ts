import "./testAlias";
import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";

const distRoot = path.resolve(__dirname, "..");

function createValidTripPlanOutput() {
  return {
    trip_summary: {
      title: "Delhi Weekend",
      overall_risk: "high",
      headline: "High PM2.5 expected",
      advice: "Wear N95 outdoors",
    },
    roadmap: [
      {
        phase: "pre_trip",
        title: "Before Departure",
        steps: [{ id: "step-1", label: "Pack N95 masks", priority: "high" }],
      },
    ],
    packing_list: [{ item: "N95 Mask", reason: "PM2.5 protection", priority: "essential" }],
  };
}

function loadRepoWithStubs(opts?: {
  dbUser?: { _id: string; householdProfile?: Record<string, unknown> } | null;
  tripDoc?: {
    plan?: ReturnType<typeof createValidTripPlanOutput>;
    progress?: unknown;
    markModified?: (field: string) => void;
    save?: () => Promise<void>;
  } | null;
  findOneError?: Error;
  createError?: Error;
  listItems?: Array<Record<string, unknown>>;
  geminiError?: Error;
}) {
  const mongoId = require.resolve(path.join(distRoot, "lib", "mongodb"));
  const userId = require.resolve(path.join(distRoot, "models", "User"));
  const tripId = require.resolve(path.join(distRoot, "models", "TripPlan"));
  const geminiId = require.resolve(path.join(distRoot, "lib", "gemini"));
  const tripSvcId = require.resolve(path.join(distRoot, "lib", "tripPlanService"));
  const repoId = require.resolve(path.join(distRoot, "lib", "tripPlanRepository"));

  const ids = [mongoId, userId, tripId, geminiId, tripSvcId, repoId];
  const prevCache = new Map<string, NodeModule | undefined>();
  for (const id of ids) {
    prevCache.set(id, require.cache[id]);
    delete require.cache[id];
  }

  const calls: { findQueries: unknown[]; createPayloads: unknown[]; countQueries: unknown[] } = {
    findQueries: [],
    createPayloads: [],
    countQueries: [],
  };

  const setStub = (id: string, exportsObj: Record<string, unknown>) => {
    require.cache[id] = {
      id,
      filename: id,
      loaded: true,
      exports: exportsObj,
    } as unknown as NodeModule;
  };

  setStub(mongoId, { __esModule: true, default: async () => ({}) });
  setStub(userId, {
    __esModule: true,
    default: {
      findOne: () => ({
        select: () => ({
          lean: async () => opts?.dbUser ?? null,
        }),
      }),
    },
  });

  const makeFindChain = (items: Array<Record<string, unknown>>) => ({
    select: () => ({
      sort: () => ({
        skip: () => ({
          limit: () => ({
            lean: async () => items,
          }),
        }),
        limit: () => ({
          lean: async () => items,
        }),
      }),
    }),
  });

  setStub(tripId, {
    __esModule: true,
    default: {
      create: async (payload: unknown) => {
        if (opts?.createError) throw opts.createError;
        calls.createPayloads.push(payload);
        return {
          _id: "trip-123",
          toObject: () => ({ _id: "trip-123", ...(payload as Record<string, unknown>) }),
        };
      },
      countDocuments: async (q: unknown) => {
        calls.countQueries.push(q);
        return opts?.listItems?.length ?? 0;
      },
      find: (q: unknown) => {
        calls.findQueries.push(q);
        return makeFindChain(opts?.listItems ?? []);
      },
      findOne: async (q: unknown) => {
        calls.findQueries.push(q);
        if (opts?.findOneError) throw opts.findOneError;
        return opts?.tripDoc ?? null;
      },
    },
  });

  setStub(geminiId, {
    __esModule: true,
    generateWithGeminiFallback: async () => {
      if (opts?.geminiError) throw opts.geminiError;
      return {
        text: JSON.stringify(createValidTripPlanOutput()),
        modelUsed: "gemini-2.5-flash",
      };
    },
  });

  setStub(tripSvcId, {
    __esModule: true,
    fetchPlaceForecast: async (_d: unknown, dates: string[]) =>
      dates.map((date) => ({ date, place: "Delhi", max_aqi: 180 })),
    sanitizeTripJsonText: (text: string) => JSON.parse(text),
  });

  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const repo = require(repoId) as typeof import("../lib/tripPlanRepository");
  const restore = () => {
    for (const [id, entry] of prevCache.entries()) {
      if (entry) require.cache[id] = entry;
      else delete require.cache[id];
    }
  };
  return { repo, calls, restore };
}

test("generateTripPlanForUser creates and persists trip plan, and handles missing MONGODB_URI and DB errors", async () => {
  const prevUri = process.env.MONGODB_URI;
  process.env.MONGODB_URI = "mongodb://localhost:27017/test";
  const h1 = loadRepoWithStubs({
    dbUser: { _id: "user-1", householdProfile: { commute: "metro", vulnerabilities: ["seniors"] } },
  });

  try {
    const res = await h1.repo.generateTripPlanForUser({
      email: "user@example.com",
      destinations: [{ name: "Delhi", lat: 28.61, lng: 77.21 }],
      startDate: "2026-12-10",
      startTime: "09:00",
      endDate: "2026-12-11",
    });
    assert.equal(res.tripPlanId, "trip-123");
    assert.equal(res.modelUsed, "gemini-2.5-flash");
    assert.equal(h1.calls.createPayloads.length, 1);
    const created = h1.calls.createPayloads[0] as { userEmail: string; user: string };
    assert.equal(created.userEmail, "user@example.com");
    assert.equal(created.user, "user-1");

    delete process.env.MONGODB_URI;
    const noDb = await h1.repo.generateTripPlanForUser({
      email: "user@example.com",
      destinations: [{ name: "Delhi", lat: 28.61, lng: 77.21 }],
      startDate: "2026-12-10",
      startTime: "09:00",
      endDate: "2026-12-10",
    });
    assert.equal(noDb.tripPlanId, null);
    assert.equal(noDb.tripPlan, null);
  } finally {
    h1.restore();
    if (prevUri === undefined) delete process.env.MONGODB_URI;
    else process.env.MONGODB_URI = prevUri;
  }

  process.env.MONGODB_URI = "mongodb://localhost:27017/test";
  const h2 = loadRepoWithStubs({ createError: new Error("DB write failed") });
  try {
    const res = await h2.repo.generateTripPlanForUser({
      email: "user@example.com",
      destinations: [{ name: "Delhi", lat: 28.61, lng: 77.21 }],
      startDate: "2026-12-10",
      startTime: "09:00",
      endDate: "2026-12-10",
    });
    assert.equal(res.tripPlanId, null);
  } finally {
    h2.restore();
    if (prevUri === undefined) delete process.env.MONGODB_URI;
    else process.env.MONGODB_URI = prevUri;
  }

  const h3 = loadRepoWithStubs({ geminiError: new Error("All models failed") });
  try {
    await assert.rejects(
      () =>
        h3.repo.generateTripPlanForUser({
          email: "user@example.com",
          destinations: [{ name: "Delhi", lat: 28.61, lng: 77.21 }],
          startDate: "2026-12-10",
          startTime: "09:00",
          endDate: "2026-12-10",
        }),
      /All models failed/
    );
  } finally {
    h3.restore();
  }
});

test("listTripPlansForUser scopes by userEmail, supports pagination/clamping, and handles missing URI", async () => {
  const prevUri = process.env.MONGODB_URI;
  delete process.env.MONGODB_URI;
  const h = loadRepoWithStubs({ listItems: [{ _id: "t1" }, { _id: "t2" }] });

  try {
    const empty = await h.repo.listTripPlansForUser("a@b.com", null, null);
    assert.equal(empty.total, 0);
    assert.deepEqual(empty.tripPlans, []);

    process.env.MONGODB_URI = "mongodb://localhost:27017/test";
    const full = await h.repo.listTripPlansForUser("owner@example.com", null, null);
    assert.equal(full.total, 2);
    assert.deepEqual(h.calls.findQueries[0], { userEmail: "owner@example.com", status: "active" });

    const paged = await h.repo.listTripPlansForUser("owner@example.com", "99", "1");
    assert.equal(paged.page, 2);
    assert.equal(paged.totalPages, 2);
  } finally {
    h.restore();
    if (prevUri === undefined) delete process.env.MONGODB_URI;
    else process.env.MONGODB_URI = prevUri;
  }
});

test("updateTripPlanProgress validates ownership, known IDs, and surfaces DB errors", async () => {
  const hNotFound = loadRepoWithStubs({ tripDoc: null });
  try {
    const nf = await hNotFound.repo.updateTripPlanProgress({
      email: "owner@example.com",
      tripPlanId: "missing-id",
      roadmapSteps: ["step-1"],
      packingItems: ["N95 Mask"],
    });
    assert.deepEqual(nf, { notFound: true });
    assert.deepEqual(hNotFound.calls.findQueries[0], {
      _id: "missing-id",
      userEmail: "owner@example.com",
      status: "active",
    });
  } finally {
    hNotFound.restore();
  }

  let saved = false;
  let modifiedField = "";
  const hValid = loadRepoWithStubs({
    tripDoc: {
      plan: createValidTripPlanOutput(),
      markModified: (f) => {
        modifiedField = f;
      },
      save: async () => {
        saved = true;
      },
    },
  });
  try {
    const badRoadmap = await hValid.repo.updateTripPlanProgress({
      email: "owner@example.com",
      tripPlanId: "trip-1",
      roadmapSteps: "not-array",
      packingItems: [],
    });
    assert.ok("badRequest" in badRoadmap);

    const badPacking = await hValid.repo.updateTripPlanProgress({
      email: "owner@example.com",
      tripPlanId: "trip-1",
      roadmapSteps: ["step-1"],
      packingItems: [123],
    });
    assert.ok("badRequest" in badPacking);

    const ok = await hValid.repo.updateTripPlanProgress({
      email: "owner@example.com",
      tripPlanId: "trip-1",
      roadmapSteps: ["step-1", "unknown-step"],
      packingItems: ["N95 Mask", "Unknown Item"],
    });
    assert.equal(saved, true);
    assert.equal(modifiedField, "progress");
    assert.deepEqual(ok.progress, { roadmapSteps: ["step-1"], packingItems: ["N95 Mask"] });
  } finally {
    hValid.restore();
  }

  const hErr = loadRepoWithStubs({ findOneError: new Error("CastError: invalid ObjectId") });
  try {
    await assert.rejects(
      () =>
        hErr.repo.updateTripPlanProgress({
          email: "owner@example.com",
          tripPlanId: "bad-object-id",
          roadmapSteps: [],
          packingItems: [],
        }),
      /CastError/
    );
  } finally {
    hErr.restore();
  }
});
