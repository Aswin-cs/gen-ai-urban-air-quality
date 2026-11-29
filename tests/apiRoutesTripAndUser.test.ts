import "./testAlias";
import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { createRequire } from "node:module";
import mongoose from "mongoose";
import { authStubState } from "./testAlias";
import { clearRateLimitStoreForTests } from "../lib/rateLimit";

const distRoot = path.resolve(__dirname, "..");
const loadDistModule = createRequire(__filename);

function stubModule(relPath: string, exportsObj: Record<string, unknown>) {
  const id = require.resolve(path.join(distRoot, relPath));
  const prev = require.cache[id];
  require.cache[id] = {
    id,
    filename: id,
    loaded: true,
    exports: { __esModule: true, ...exportsObj },
  } as unknown as NodeModule;
  return () => {
    if (prev) require.cache[id] = prev;
    else delete require.cache[id];
  };
}

function loadFreshRoute<T>(relPath: string): { mod: T; restore: () => void } {
  const id = require.resolve(path.join(distRoot, relPath));
  const prev = require.cache[id];
  delete require.cache[id];
  const mod = loadDistModule(id) as T;
  return {
    mod,
    restore: () => {
      if (prev) require.cache[id] = prev;
      else delete require.cache[id];
    },
  };
}

test("POST, GET, and DELETE /api/ai/trip-plan cover validation, pagination, 404, and 500", async () => {
  clearRateLimitStoreForTests();
  authStubState.session = { user: { email: "trip@example.com" } };
  const origMongo = process.env.MONGODB_URI;
  process.env.MONGODB_URI = "mongodb://127.0.0.1:27017/test";

  let throwGen = false;
  let deleteCount = 1;
  const validId = new mongoose.Types.ObjectId().toString();

  const r1 = stubModule("lib/tripPlanRepository", {
    generateTripPlanForUser: async () => {
      if (throwGen) throw new Error("Sensitive trip DB leak");
      return { tripPlan: { _id: validId, title: "Jaipur Trip" } };
    },
    listTripPlansForUser: async () => ({
      tripPlans: [{ _id: validId }],
      total: 1,
      page: 1,
      limit: 10,
    }),
  });
  const r2 = stubModule("lib/mongodb", { default: async () => ({}) });
  const r3 = stubModule("models/TripPlan", {
    default: {
      deleteOne: async () => ({ deletedCount: deleteCount }),
      deleteMany: async () => ({ deletedCount: 2 }),
    },
  });
  const route = loadFreshRoute<typeof import("../app/api/ai/trip-plan/route")>(
    "app/api/ai/trip-plan/route"
  );

  try {
    const badPost = await route.mod.POST(
      new Request("https://vayupulse.local/api/ai/trip-plan", {
        method: "POST",
        body: JSON.stringify({ destinations: [] }),
      })
    );
    assert.equal(badPost.status, 400);

    const okPost = await route.mod.POST(
      new Request("https://vayupulse.local/api/ai/trip-plan", {
        method: "POST",
        body: JSON.stringify({
          destinations: [{ name: "Jaipur", lat: 26.91, lng: 75.78 }],
          startDate: "2026-12-10",
          endDate: "2026-12-12",
        }),
      })
    );
    assert.equal(okPost.status, 200);
    const postJson = await okPost.json();
    assert.equal(postJson.tripPlan.title, "Jaipur Trip");

    throwGen = true;
    const errPost = await route.mod.POST(
      new Request("https://vayupulse.local/api/ai/trip-plan", {
        method: "POST",
        body: JSON.stringify({
          destinations: [{ name: "Jaipur", lat: 26.91, lng: 75.78 }],
          startDate: "2026-12-10",
          endDate: "2026-12-12",
        }),
      })
    );
    assert.equal(errPost.status, 500);
    assert.ok(!(await errPost.text()).includes("Sensitive trip DB leak"));

    const getRes = await route.mod.GET(
      new Request("https://vayupulse.local/api/ai/trip-plan?page=1&limit=10")
    );
    assert.equal(getRes.status, 200);
    assert.equal((await getRes.json()).total, 1);

    const badDel = await route.mod.DELETE(
      new Request("https://vayupulse.local/api/ai/trip-plan?id=not-an-object-id", {
        method: "DELETE",
      })
    );
    assert.equal(badDel.status, 400);

    deleteCount = 0;
    const missingDel = await route.mod.DELETE(
      new Request(`https://vayupulse.local/api/ai/trip-plan?id=${validId}`, {
        method: "DELETE",
      })
    );
    assert.equal(missingDel.status, 200);

    deleteCount = 1;
    const okDel = await route.mod.DELETE(
      new Request(`https://vayupulse.local/api/ai/trip-plan?id=${validId}`, {
        method: "DELETE",
      })
    );
    assert.equal(okDel.status, 200);

    const okDelAll = await route.mod.DELETE(
      new Request("https://vayupulse.local/api/ai/trip-plan", { method: "DELETE" })
    );
    assert.equal(okDelAll.status, 200);
  } finally {
    if (origMongo === undefined) delete process.env.MONGODB_URI;
    else process.env.MONGODB_URI = origMongo;
    route.restore();
    r3();
    r2();
    r1();
    authStubState.session = null;
  }
});

test("POST /api/ai/trip-plan/progress validates tripPlanId, handles 404/400, and saves", async () => {
  clearRateLimitStoreForTests();
  authStubState.session = { user: { email: "trip-prog@example.com" } };
  const validId = new mongoose.Types.ObjectId().toString();
  let repoResult: Record<string, unknown> = {
    progress: { roadmapSteps: { s1: true }, packingItems: {} },
  };

  const r1 = stubModule("lib/tripPlanRepository", {
    updateTripPlanProgress: async () => repoResult,
  });
  const route = loadFreshRoute<typeof import("../app/api/ai/trip-plan/progress/route")>(
    "app/api/ai/trip-plan/progress/route"
  );

  try {
    const badId = await route.mod.POST(
      new Request("https://vayupulse.local/api/ai/trip-plan/progress", {
        method: "POST",
        body: JSON.stringify({ tripPlanId: "bad" }),
      })
    );
    assert.equal(badId.status, 400);

    repoResult = { notFound: true };
    const notFound = await route.mod.POST(
      new Request("https://vayupulse.local/api/ai/trip-plan/progress", {
        method: "POST",
        body: JSON.stringify({ tripPlanId: validId }),
      })
    );
    assert.equal(notFound.status, 404);

    repoResult = { badRequest: "Invalid step key" };
    const badReq = await route.mod.POST(
      new Request("https://vayupulse.local/api/ai/trip-plan/progress", {
        method: "POST",
        body: JSON.stringify({ tripPlanId: validId }),
      })
    );
    assert.equal(badReq.status, 400);

    repoResult = { progress: { roadmapSteps: { s1: true }, packingItems: { p1: true } } };
    const ok = await route.mod.POST(
      new Request("https://vayupulse.local/api/ai/trip-plan/progress", {
        method: "POST",
        body: JSON.stringify({
          tripPlanId: validId,
          roadmapSteps: { s1: true },
          packingItems: { p1: true },
        }),
      })
    );
    assert.equal(ok.status, 200);
    assert.equal((await ok.json()).progress.packingItems.p1, true);
  } finally {
    route.restore();
    r1();
    authStubState.session = null;
  }
});

test("GET /api/user/status handles unauthenticated, missing MONGODB_URI, and DB status with no-store", async () => {
  clearRateLimitStoreForTests();
  const origMongo = process.env.MONGODB_URI;
  const r1 = stubModule("lib/userService", {
    loadAuthenticatedUserStatus: async () => ({
      authenticated: true,
      inDb: true,
      onboardingCompleted: true,
    }),
  });
  const route = loadFreshRoute<typeof import("../app/api/user/status/route")>(
    "app/api/user/status/route"
  );

  try {
    authStubState.session = null;
    const unauth = await route.mod.GET(new Request("https://vayupulse.local/api/user/status"));
    assert.equal(unauth.status, 401);

    authStubState.session = { user: { email: "status@example.com" } };
    delete process.env.MONGODB_URI;
    const noDb = await route.mod.GET(new Request("https://vayupulse.local/api/user/status"));
    assert.equal(noDb.status, 200);
    assert.equal(noDb.headers.get("Cache-Control"), "no-store");
    assert.deepEqual(await noDb.json(), {
      authenticated: true,
      inDb: false,
      onboardingCompleted: false,
    });

    process.env.MONGODB_URI = "mongodb://127.0.0.1:27017/test";
    const withDb = await route.mod.GET(new Request("https://vayupulse.local/api/user/status"));
    assert.equal(withDb.status, 200);
    assert.equal(withDb.headers.get("Cache-Control"), "no-store");
    assert.equal((await withDb.json()).onboardingCompleted, true);
  } finally {
    if (origMongo === undefined) delete process.env.MONGODB_URI;
    else process.env.MONGODB_URI = origMongo;
    route.restore();
    r1();
    authStubState.session = null;
  }
});
