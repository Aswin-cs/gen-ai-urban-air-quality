import "./testAlias";
import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { createRequire } from "node:module";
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

test("POST /api/ai/chat handles 400 validation, 200 success, and 500 safe error", async () => {
  clearRateLimitStoreForTests();
  authStubState.session = { user: { email: "chat-route@example.com" } };

  let shouldFail = false;
  const r1 = stubModule("lib/chatPromptService", {
    validateChatRequestBody: (b: { message?: string }) =>
      b.message
        ? { ok: true, hasImage: false, hasTripPlan: false, queryText: b.message }
        : {
            ok: false,
            error: Response.json(
              { success: false, error: { code: "BAD_REQUEST", message: "Empty query." } },
              { status: 400 }
            ),
          },
    buildChatExecutionContext: async () => ({
      prompt: "Prompt",
      systemInstruction: "System instruction",
      isPlanningAssist: true,
      location: "Delhi, IN",
      currentAqi: 185,
      aqiCategory: "Moderate",
      savedTripTag: undefined,
    }),
    detectLongPlanIntent: () => true,
  });
  const r2 = stubModule("lib/gemini", {
    generateWithGeminiFallback: async () => {
      if (shouldFail) throw new Error("Gemini secret API key leaked");
      return { text: "Wear an N95 mask.", modelUsed: "gemini-2.5-flash", attempts: 1 };
    },
  });
  const r3 = stubModule("lib/chatService", {
    sanitizeChatReply: (text: string) => text.trim(),
  });
  const route = loadFreshRoute<typeof import("../app/api/ai/chat/route")>("app/api/ai/chat/route");

  try {
    const badRes = await route.mod.POST(
      new Request("https://vayupulse.local/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      })
    );
    assert.equal(badRes.status, 400);

    const okRes = await route.mod.POST(
      new Request("https://vayupulse.local/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: "Plan my week" }),
      })
    );
    assert.equal(okRes.status, 200);
    const okJson = await okRes.json();
    assert.equal(okJson.success, true);
    assert.equal(okJson.reply, "Wear an N95 mask.");
    assert.equal(okJson.suggestPlanningMode, true);
    assert.ok(okJson.tag.includes("Planning Assist"));

    shouldFail = true;
    const errRes = await route.mod.POST(
      new Request("https://vayupulse.local/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: "Hi" }),
      })
    );
    assert.equal(errRes.status, 500);
    const errJson = await errRes.json();
    assert.equal(errJson.error.code, "INTERNAL_ERROR");
    assert.ok(!JSON.stringify(errJson).includes("secret API key"));
  } finally {
    route.restore();
    r3();
    r2();
    r1();
    authStubState.session = null;
  }
});

test("POST and GET /api/ai/plan handle 400, 200 (no rawText), 404, and 500", async () => {
  clearRateLimitStoreForTests();
  authStubState.session = { user: { email: "plan-route@example.com" } };

  let throwCore = false;
  let userFound = true;
  const r1 = stubModule("lib/planGeneration", {
    generateAirPlanCore: async () => {
      if (throwCore) throw new Error("Sensitive Mongo URI mongodb+srv://...");
      return {
        location: "Delhi",
        safeLat: 28.61,
        safeLng: 77.2,
        resolvedAqi: 150,
        resolvedScale: "NAQI",
        resolvedPollutants: { pm25: 55 },
        householdProfile: {},
        promptText: "prompt",
        result: {
          parsedJson: { summary: "Stay indoors" },
          text: "raw-text-should-stay-server-side",
          modelUsed: "gemini-2.5-flash",
          attempts: 1,
        },
      };
    },
  });
  const r2 = stubModule("lib/planService", {
    validatePlanImageInput: (img?: { mimeType?: string }) =>
      img?.mimeType === "image/svg+xml"
        ? Response.json(
            { success: false, error: { code: "BAD_REQUEST", message: "Bad image" } },
            { status: 400 }
          )
        : null,
    persistGeneratedAiPlan: async () => "eval-123",
  });
  const r3 = stubModule("lib/mongodb", { default: async () => ({}) });
  const r4 = stubModule("models/User", {
    default: {
      findOne: () => ({
        populate: async () =>
          userFound
            ? {
                _id: "u1",
                email: "plan-route@example.com",
                latestAiEvaluation: { _id: "e1", aiPlan: { summary: "Refreshed" } },
              }
            : null,
      }),
    },
  });
  const r5 = stubModule("models/AiEvaluation", {
    default: { findOne: () => ({ sort: async () => null }) },
  });
  const r6 = stubModule("lib/autoUpdatePlan", {
    checkAndUpdateStalePlan: async () => ({ updated: true, evaluation: { _id: "e1" } }),
  });
  const route = loadFreshRoute<typeof import("../app/api/ai/plan/route")>("app/api/ai/plan/route");

  try {
    const badImg = await route.mod.POST(
      new Request("https://vayupulse.local/api/ai/plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image: { mimeType: "image/svg+xml", data: "abc" } }),
      })
    );
    assert.equal(badImg.status, 400);

    const okPost = await route.mod.POST(
      new Request("https://vayupulse.local/api/ai/plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ location: "Delhi" }),
      })
    );
    assert.equal(okPost.status, 200);
    const postJson = await okPost.json();
    assert.equal(postJson.success, true);
    assert.equal(postJson.evaluationId, "eval-123");
    assert.equal("rawText" in postJson, false);

    throwCore = true;
    const errPost = await route.mod.POST(
      new Request("https://vayupulse.local/api/ai/plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ location: "Delhi" }),
      })
    );
    assert.equal(errPost.status, 500);
    const errJson = await errPost.json();
    assert.ok(!JSON.stringify(errJson).includes("mongodb+srv://"));

    const okGet = await route.mod.GET(new Request("https://vayupulse.local/api/ai/plan"));
    assert.equal(okGet.status, 200);

    userFound = false;
    const notFoundGet = await route.mod.GET(new Request("https://vayupulse.local/api/ai/plan"));
    assert.equal(notFoundGet.status, 404);
  } finally {
    route.restore();
    r6();
    r5();
    r4();
    r3();
    r2();
    r1();
    authStubState.session = null;
  }
});

test("POST /api/ai/plan/progress handles 401, 400 oversize, 200, and service error", async () => {
  clearRateLimitStoreForTests();
  authStubState.session = null;
  let returnError = false;
  const r1 = stubModule("lib/planService", {
    saveUserPlanProgress: async () =>
      returnError
        ? {
            error: Response.json(
              { success: false, error: { code: "NOT_FOUND", message: "No eval" } },
              { status: 404 }
            ),
          }
        : { progress: { roadmap: { r1: true }, indoorChecklist: {} } },
  });
  const route = loadFreshRoute<typeof import("../app/api/ai/plan/progress/route")>(
    "app/api/ai/plan/progress/route"
  );

  try {
    const unauth = await route.mod.POST(
      new Request("https://vayupulse.local/api/ai/plan/progress", {
        method: "POST",
        body: JSON.stringify({}),
      })
    );
    assert.equal(unauth.status, 401);

    authStubState.session = { user: { email: "progress@example.com" } };
    const tooLarge = await route.mod.POST(
      new Request("https://vayupulse.local/api/ai/plan/progress", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pad: "x".repeat(33 * 1024) }),
      })
    );
    assert.equal(tooLarge.status, 400);
    assert.ok((await tooLarge.json()).error.message.includes("32 KB"));

    const okRes = await route.mod.POST(
      new Request("https://vayupulse.local/api/ai/plan/progress", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ roadmap: { r1: true } }),
      })
    );
    assert.equal(okRes.status, 200);
    const okJson = await okRes.json();
    assert.equal(okJson.progress.roadmap.r1, true);

    returnError = true;
    const errRes = await route.mod.POST(
      new Request("https://vayupulse.local/api/ai/plan/progress", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ roadmap: { r1: true } }),
      })
    );
    assert.equal(errRes.status, 404);
  } finally {
    route.restore();
    r1();
    authStubState.session = null;
  }
});

test("POST and GET /api/ai/plan/auto-update enforce validation, Retry-After, and cron auth", async () => {
  clearRateLimitStoreForTests();
  const origCron = process.env.CRON_SECRET;
  authStubState.session = { user: { email: "auto@example.com" } };

  const r1 = stubModule("lib/mongodb", { default: async () => ({}) });
  const r2 = stubModule("models/User", {
    default: { findOne: async () => ({ _id: "u1", email: "auto@example.com" }) },
  });
  const r3 = stubModule("lib/autoUpdatePlan", {
    checkAndUpdateStalePlan: async () => ({
      updated: false,
      reason: "cooldown",
      cooldownRemainingSeconds: 180,
      evaluation: null,
    }),
    updateAllStalePlans: async () => ({ scanned: 3, updated: 1, errors: 0 }),
  });
  const route = loadFreshRoute<typeof import("../app/api/ai/plan/auto-update/route")>(
    "app/api/ai/plan/auto-update/route"
  );

  try {
    const badForce = await route.mod.POST(
      new Request("https://vayupulse.local/api/ai/plan/auto-update", {
        method: "POST",
        body: JSON.stringify({ force: "yes" }),
      })
    );
    assert.equal(badForce.status, 400);

    const cooldownRes = await route.mod.POST(
      new Request("https://vayupulse.local/api/ai/plan/auto-update", {
        method: "POST",
        body: JSON.stringify({ force: false }),
      })
    );
    assert.equal(cooldownRes.status, 200);
    assert.equal(cooldownRes.headers.get("Retry-After"), "180");

    delete process.env.CRON_SECRET;
    const noSecret = await route.mod.GET(
      new Request("https://vayupulse.local/api/ai/plan/auto-update")
    );
    assert.equal(noSecret.status, 503);

    process.env.CRON_SECRET = "super-secret-cron-token";
    const badToken = await route.mod.GET(
      new Request("https://vayupulse.local/api/ai/plan/auto-update", {
        headers: { authorization: "Bearer wrong-token" },
      })
    );
    assert.equal(badToken.status, 403);

    const okCron = await route.mod.GET(
      new Request("https://vayupulse.local/api/ai/plan/auto-update", {
        headers: { authorization: "Bearer super-secret-cron-token" },
      })
    );
    assert.equal(okCron.status, 200);
    const cronJson = await okCron.json();
    assert.equal(cronJson.scanned, 3);
    assert.equal(cronJson.updated, 1);
  } finally {
    if (origCron === undefined) delete process.env.CRON_SECRET;
    else process.env.CRON_SECRET = origCron;
    route.restore();
    r3();
    r2();
    r1();
    authStubState.session = null;
  }
});
