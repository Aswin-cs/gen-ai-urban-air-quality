import "./testAlias";
import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";

const distRoot = path.resolve(__dirname, "..");

function loadUserServiceWithStubs(opts?: {
  dbUser?: {
    _id: string;
    name: string;
    email: string;
    image?: string;
    onboardingCompleted?: boolean;
    defaultLocation?: unknown;
    savedLocations?: unknown[];
    householdProfile?: unknown;
    latestAiEvaluation?: unknown;
    aiPlan?: unknown;
    save: () => Promise<void>;
    toObject: () => Record<string, unknown>;
  } | null;
  fallbackEval?: {
    _id: string;
    aiPlan: unknown;
    toObject: () => Record<string, unknown>;
  } | null;
  refreshedUser?: Record<string, unknown> | null;
  staleUpdated?: boolean;
  autoUpdateError?: Error;
  dbError?: Error;
}) {
  const mongoId = require.resolve(path.join(distRoot, "lib", "mongodb"));
  const userId = require.resolve(path.join(distRoot, "models", "User"));
  const evalId = require.resolve(path.join(distRoot, "models", "AiEvaluation"));
  const autoId = require.resolve(path.join(distRoot, "lib", "autoUpdatePlan"));
  const svcId = require.resolve(path.join(distRoot, "lib", "userService"));

  const ids = [mongoId, userId, evalId, autoId, svcId];
  const prev = new Map<string, NodeModule | undefined>();
  for (const id of ids) {
    prev.set(id, require.cache[id]);
    delete require.cache[id];
  }

  const calls: { userCreated: unknown[]; evalDeleted: unknown[]; evalCreated: unknown[] } = {
    userCreated: [],
    evalDeleted: [],
    evalCreated: [],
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
  setStub(autoId, {
    __esModule: true,
    checkAndUpdateStalePlan: async () => {
      if (opts?.autoUpdateError) throw opts.autoUpdateError;
      return { updated: Boolean(opts?.staleUpdated) };
    },
  });

  let findOneCallCount = 0;
  setStub(userId, {
    __esModule: true,
    default: {
      findOne: () => {
        if (opts?.dbError) throw opts.dbError;
        findOneCallCount += 1;
        const currentCall = findOneCallCount;
        const userDoc = opts?.dbUser ?? null;
        return {
          populate: () => ({
            lean: async () => opts?.refreshedUser ?? null,
            then: (resolve: (v: unknown) => void) =>
              resolve(currentCall === 1 ? userDoc : (opts?.refreshedUser ?? null)),
          }),
          then: (resolve: (v: unknown) => void) => resolve(userDoc),
        };
      },
      create: async (doc: unknown) => {
        calls.userCreated.push(doc);
        return {
          _id: "new-user-1",
          ...(doc as Record<string, unknown>),
          save: async () => {},
        };
      },
    },
  });

  setStub(evalId, {
    __esModule: true,
    default: {
      deleteMany: async (q: unknown) => {
        calls.evalDeleted.push(q);
        return { deletedCount: 1 };
      },
      create: async (doc: unknown) => {
        calls.evalCreated.push(doc);
        return { _id: "new-eval-1", ...(doc as Record<string, unknown>) };
      },
      findOne: () => ({
        select: () => ({
          sort: async () => opts?.fallbackEval ?? null,
        }),
      }),
    },
  });

  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const svc = require(svcId) as typeof import("../lib/userService");
  const restore = () => {
    for (const [id, entry] of prev.entries()) {
      if (entry) require.cache[id] = entry;
      else delete require.cache[id];
    }
  };
  return { svc, calls, restore };
}

test("saveUserOnboardingProfile creates new user with evaluation and updates existing user", async () => {
  const hNew = loadUserServiceWithStubs({ dbUser: null });
  try {
    const res = await hNew.svc.saveUserOnboardingProfile({
      email: "new@example.com",
      sessionUser: { name: "New User", image: "https://img.test/u.png" },
      data: {
        locationName: "Delhi",
        lat: 28.61,
        lng: 77.21,
        airQualityData: { usAqi: 180, scale: "NAQI", pm25: 85, category: "Poor" },
        aiPlan: { status: { risk_level: "high" } },
        modelUsed: "gemini-2.5-flash",
      },
    });
    assert.equal(res.dbUser.email, "new@example.com");
    assert.equal(hNew.calls.userCreated.length, 1);
    assert.equal(hNew.calls.evalDeleted.length, 1);
    assert.equal(hNew.calls.evalCreated.length, 1);
  } finally {
    hNew.restore();
  }

  let existingSaved = false;
  const existingUser = {
    _id: "u-existing",
    name: "Existing",
    email: "existing@example.com",
    savedLocations: Array.from({ length: 12 }, (_, i) => ({ name: `Loc ${i}` })),
    save: async () => {
      existingSaved = true;
    },
    toObject: () => ({ _id: "u-existing", email: "existing@example.com" }),
  };
  const hExisting = loadUserServiceWithStubs({ dbUser: existingUser });
  try {
    const res = await hExisting.svc.saveUserOnboardingProfile({
      email: "existing@example.com",
      sessionUser: { image: "https://img.test/new.png" },
      data: {
        locationName: "Mumbai",
        lat: 19.07,
        lng: 72.87,
        modelUsed: "rule-based-fallback",
        householdProfile: {
          commute: "metro",
          vulnerabilities: ["children"],
          indoorSetup: "hepa_purifier",
          windows: { morning: true, commute: true, evening: false },
        },
      },
    });
    assert.equal(existingSaved, true);
    assert.equal(res.savedAiEvaluation, null);
    assert.equal(existingUser.savedLocations.length, 10);
  } finally {
    hExisting.restore();
  }
});

test("loadAuthenticatedUserStatus handles missing user, fallback eval hydration, stale refresh, and auto-update error", async () => {
  const hNone = loadUserServiceWithStubs({ dbUser: null });
  try {
    const res = await hNone.svc.loadAuthenticatedUserStatus("nobody@example.com");
    assert.equal(res.authenticated, true);
    assert.equal(res.inDb, false);
    assert.equal(res.user, null);
  } finally {
    hNone.restore();
  }

  let hydratedSaved = false;
  const userWithoutEval = {
    _id: "u-2",
    name: "Hydrated",
    email: "hydrated@example.com",
    onboardingCompleted: true,
    latestAiEvaluation: null,
    save: async () => {
      hydratedSaved = true;
    },
    toObject: () => ({
      _id: "u-2",
      name: "Hydrated",
      email: "hydrated@example.com",
      onboardingCompleted: true,
      latestAiEvaluation: null,
    }),
  };
  const hHydrate = loadUserServiceWithStubs({
    dbUser: userWithoutEval,
    fallbackEval: {
      _id: "eval-fallback",
      aiPlan: JSON.stringify({ status: { risk_level: "moderate" } }),
      toObject: () => ({
        _id: "eval-fallback",
        aiPlan: JSON.stringify({ status: { risk_level: "moderate" } }),
      }),
    },
    staleUpdated: true,
    refreshedUser: {
      _id: "u-2",
      name: "Hydrated",
      email: "hydrated@example.com",
      onboardingCompleted: true,
      latestAiEvaluation: { aiPlan: { status: { risk_level: "high" } } },
    },
  });
  try {
    const res = await hHydrate.svc.loadAuthenticatedUserStatus("hydrated@example.com");
    assert.equal(hydratedSaved, true);
    assert.equal(res.inDb, true);
    assert.equal(res.hasAiEvaluation, true);
    assert.equal(res.onboardingCompleted, true);
    assert.deepEqual(res.user?.aiPlan, { status: { risk_level: "high" } });
  } finally {
    hHydrate.restore();
  }

  const hAutoErr = loadUserServiceWithStubs({
    dbUser: {
      _id: "u-3",
      name: "ErrUser",
      email: "err@example.com",
      onboardingCompleted: true,
      latestAiEvaluation: { aiPlan: "{bad-json" },
      save: async () => {},
      toObject: () => ({
        _id: "u-3",
        name: "ErrUser",
        email: "err@example.com",
        onboardingCompleted: true,
        latestAiEvaluation: { aiPlan: "{bad-json" },
      }),
    },
    autoUpdateError: new Error("Auto update failed"),
  });
  try {
    const res = await hAutoErr.svc.loadAuthenticatedUserStatus("err@example.com");
    assert.equal(res.inDb, true);
    assert.equal(res.user?.aiPlan, "{bad-json");
  } finally {
    hAutoErr.restore();
  }

  const hDbErr = loadUserServiceWithStubs({ dbError: new Error("Mongo timeout") });
  try {
    await assert.rejects(
      () => hDbErr.svc.loadAuthenticatedUserStatus("u@example.com"),
      /Mongo timeout/
    );
  } finally {
    hDbErr.restore();
  }
});
