import "./testAlias";
import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { authStubState } from "./testAlias";
import { RATE_LIMITS } from "../lib/constants";
import { clearRateLimitStoreForTests } from "../lib/rateLimit";

function loadUserDataRoutesWithStubs() {
  const distRoot = path.resolve(__dirname, "..");
  const mongodbId = require.resolve(path.join(distRoot, "lib", "mongodb"));
  const userId = require.resolve(path.join(distRoot, "models", "User"));
  const evalId = require.resolve(path.join(distRoot, "models", "AiEvaluation"));
  const tripId = require.resolve(path.join(distRoot, "models", "TripPlan"));
  const accountRouteId = require.resolve(
    path.join(distRoot, "app", "api", "user", "account", "route")
  );
  const exportRouteId = require.resolve(
    path.join(distRoot, "app", "api", "user", "export", "route")
  );

  const prevCache = new Map<string, NodeModule | undefined>();
  for (const id of [mongodbId, userId, evalId, tripId, accountRouteId, exportRouteId]) {
    prevCache.set(id, require.cache[id]);
    delete require.cache[id];
  }

  const deletedQueries: Array<{ model: string; filter: unknown }> = [];
  const exportedQueries: Array<{ model: string; filter: unknown; select: string }> = [];

  const setStub = (id: string, exportsObj: Record<string, unknown>) => {
    require.cache[id] = {
      id,
      filename: id,
      loaded: true,
      exports: exportsObj,
    } as unknown as NodeModule;
  };

  setStub(mongodbId, { __esModule: true, default: async () => ({}) });
  setStub(userId, {
    __esModule: true,
    default: {
      findOne: (filter: unknown) => ({
        select: (fields: string) => ({
          lean: async () => {
            exportedQueries.push({ model: "User", filter, select: fields });
            return { name: "Caller", email: "caller@vayupulse.local" };
          },
        }),
      }),
      deleteOne: async (filter: unknown) => {
        deletedQueries.push({ model: "User", filter });
        return { deletedCount: 1 };
      },
    },
  });
  setStub(evalId, {
    __esModule: true,
    default: {
      find: (filter: unknown) => ({
        select: (fields: string) => ({
          sort: () => ({
            lean: async () => {
              exportedQueries.push({ model: "AiEvaluation", filter, select: fields });
              return [{ evaluationType: "onboarding_air_plan" }];
            },
          }),
        }),
      }),
      deleteMany: async (filter: unknown) => {
        deletedQueries.push({ model: "AiEvaluation", filter });
        return { deletedCount: 1 };
      },
    },
  });
  setStub(tripId, {
    __esModule: true,
    default: {
      find: (filter: unknown) => ({
        select: (fields: string) => ({
          sort: () => ({
            lean: async () => {
              exportedQueries.push({ model: "TripPlan", filter, select: fields });
              return [{ startDate: "2026-12-10" }];
            },
          }),
        }),
      }),
      deleteMany: async (filter: unknown) => {
        deletedQueries.push({ model: "TripPlan", filter });
        return { deletedCount: 1 };
      },
    },
  });

  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const accountMod = require(accountRouteId) as { DELETE: (req: Request) => Promise<Response> };
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const exportMod = require(exportRouteId) as { GET: (req: Request) => Promise<Response> };

  const restore = () => {
    for (const [id, entry] of prevCache.entries()) {
      if (entry) require.cache[id] = entry;
      else delete require.cache[id];
    }
  };

  return {
    DELETE: accountMod.DELETE,
    GET: exportMod.GET,
    deletedQueries,
    exportedQueries,
    restore,
  };
}

test("DELETE /api/user/account and GET /api/user/export enforce auth, confirm, rate limit, and caller scoping", async () => {
  clearRateLimitStoreForTests();
  const harness = loadUserDataRoutesWithStubs();

  try {
    authStubState.session = null;
    const del401 = await harness.DELETE(
      new Request("https://vayupulse.local/api/user/account", {
        method: "DELETE",
        body: JSON.stringify({ confirm: true }),
      })
    );
    assert.equal(del401.status, 401);

    const exp401 = await harness.GET(new Request("https://vayupulse.local/api/user/export"));
    assert.equal(exp401.status, 401);

    authStubState.session = { user: { email: "caller@vayupulse.local", name: "Caller" } };

    // Missing confirm -> 400 (both omitted and false)
    const missingConfirmDel = await harness.DELETE(
      new Request("https://vayupulse.local/api/user/account", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      })
    );
    assert.equal(missingConfirmDel.status, 400);

    const badDel = await harness.DELETE(
      new Request("https://vayupulse.local/api/user/account", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirm: false }),
      })
    );
    assert.equal(badDel.status, 400);
    assert.equal(harness.deletedQueries.length, 0);

    // Export returns only caller data without _id, promptText, rawResponse, or secrets
    const expRes = await harness.GET(new Request("https://vayupulse.local/api/user/export"));
    assert.equal(expRes.status, 200);
    assert.equal(expRes.headers.get("Cache-Control"), "no-store");
    const expJson = await expRes.json();
    assert.equal(expJson.user.email, "caller@vayupulse.local");
    assert.equal("_id" in expJson.user, false);
    assert.ok(Array.isArray(expJson.aiEvaluations));
    assert.ok(Array.isArray(expJson.tripPlans));
    const serializedExport = JSON.stringify(expJson);
    assert.ok(!serializedExport.includes('"_id"'));
    assert.ok(!serializedExport.includes('"promptText"'));
    assert.ok(!serializedExport.includes('"rawResponse"'));
    assert.ok(!serializedExport.includes('"secret"'));
    assert.equal(harness.exportedQueries.length, 3);
    for (const q of harness.exportedQueries) {
      assert.ok(JSON.stringify(q.filter).includes("caller@vayupulse.local"));
      assert.ok(q.select.includes("-_id"));
      assert.ok(!q.select.includes("promptText"));
      assert.ok(!q.select.includes("rawResponse"));
    }

    // Valid delete deletes only caller's documents, then hits 429 on rate limit
    clearRateLimitStoreForTests();
    for (let i = 0; i < RATE_LIMITS.userAccountDelete.limit; i++) {
      const okDel = await harness.DELETE(
        new Request("https://vayupulse.local/api/user/account", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ confirm: true }),
        })
      );
      assert.equal(okDel.status, 200);
    }
    assert.ok(harness.deletedQueries.some((q) => q.model === "User"));
    assert.ok(harness.deletedQueries.some((q) => q.model === "AiEvaluation"));
    assert.ok(harness.deletedQueries.some((q) => q.model === "TripPlan"));
    for (const q of harness.deletedQueries) {
      assert.ok(JSON.stringify(q.filter).includes("caller@vayupulse.local"));
    }

    const del429 = await harness.DELETE(
      new Request("https://vayupulse.local/api/user/account", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirm: true }),
      })
    );
    assert.equal(del429.status, 429);
  } finally {
    harness.restore();
    authStubState.session = null;
  }
});
