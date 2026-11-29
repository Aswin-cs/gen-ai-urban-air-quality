import "./testAlias";
import test from "node:test";
import assert from "node:assert/strict";
import {
  clearModelCircuitBreaker,
  generateWithGeminiFallback,
  resolveCandidateModels,
} from "../lib/gemini/generate";
import type { getGeminiClient } from "../lib/gemini/client";

type MockClient = ReturnType<typeof getGeminiClient>;

function createMockClient(handler: (model: string) => Promise<{ text: string }>): {
  client: MockClient;
  calledModels: string[];
} {
  const calledModels: string[] = [];
  const client = {
    models: {
      generateContent: async (req: { model: string }) => {
        calledModels.push(req.model);
        return handler(req.model);
      },
    },
  } as unknown as MockClient;
  return { client, calledModels };
}

test("circuit breaker skips model A after 429 and retries it after 60s window", async () => {
  clearModelCircuitBreaker();
  const originalNow = Date.now;
  let nowMs = 1_700_000_000_000;
  Date.now = () => nowMs;

  try {
    let failModelA = true;
    const { client, calledModels } = createMockClient(async (model) => {
      if (model === "model-a" && failModelA) {
        const err = new Error("429 Too Many Requests") as Error & { status: number };
        err.status = 429;
        throw err;
      }
      return { text: `ok-from-${model}` };
    });

    // 1st request: A fails with 429, falls back to B
    const first = await generateWithGeminiFallback({
      prompt: "hello",
      models: ["model-a", "model-b"],
      client,
    });
    assert.equal(first.modelUsed, "model-b");
    assert.equal(first.attempts, 2);
    assert.equal(first.fallbackErrors?.length, 1);
    assert.equal(first.fallbackErrors?.[0].model, "model-a");
    assert.deepEqual(calledModels, ["model-a", "model-b"]);

    // 2nd request within 60s: A is skipped, goes directly to B
    calledModels.length = 0;
    nowMs += 30_000;
    const second = await generateWithGeminiFallback({
      prompt: "hello again",
      models: ["model-a", "model-b"],
      client,
    });
    assert.equal(second.modelUsed, "model-b");
    assert.equal(second.attempts, 1);
    assert.equal(second.fallbackErrors, undefined);
    assert.deepEqual(calledModels, ["model-b"]);

    // After 60s window expires, A is tried again and succeeds
    calledModels.length = 0;
    failModelA = false;
    nowMs += 31_000;
    const third = await generateWithGeminiFallback({
      prompt: "hello after cooldown",
      models: ["model-a", "model-b"],
      client,
    });
    assert.equal(third.modelUsed, "model-a");
    assert.equal(third.attempts, 1);
    assert.deepEqual(calledModels, ["model-a"]);
  } finally {
    Date.now = originalNow;
    clearModelCircuitBreaker();
  }
});

test("circuit breaker honors Retry-After and tries earliest-expiry model when all are skipped", async () => {
  clearModelCircuitBreaker();
  const originalNow = Date.now;
  let nowMs = 1_700_000_000_000;
  Date.now = () => nowMs;

  try {
    let failAll = true;
    const { client, calledModels } = createMockClient(async (model) => {
      if (failAll) {
        const err = new Error(`Model ${model} failed`) as Error & {
          status: number;
          headers: { get: (name: string) => string | null };
        };
        err.status = model === "model-a" ? 404 : 429;
        err.headers = {
          get: (name: string) =>
            name.toLowerCase() === "retry-after" && model === "model-b" ? "120" : null,
        };
        throw err;
      }
      return { text: `recovered-${model}` };
    });

    await assert.rejects(() =>
      generateWithGeminiFallback({
        prompt: "fail all",
        models: ["model-a", "model-b"],
        client,
      })
    );

    // model-a expires at +60s, model-b expires at +120s
    nowMs += 10_000;
    assert.deepEqual(resolveCandidateModels(["model-a", "model-b"]), ["model-a"]);

    // When earliest-expiry model succeeds, its circuit breaker entry is cleared
    calledModels.length = 0;
    failAll = false;
    const recovered = await generateWithGeminiFallback({
      prompt: "recover",
      models: ["model-a", "model-b"],
      client,
    });
    assert.equal(recovered.modelUsed, "model-a");
    assert.equal(recovered.attempts, 1);
    assert.deepEqual(calledModels, ["model-a"]);
  } finally {
    Date.now = originalNow;
    clearModelCircuitBreaker();
  }
});

test("attempt timeout via GEMINI_ATTEMPT_TIMEOUT_MS trips circuit breaker and falls back", async () => {
  clearModelCircuitBreaker();
  const prevTimeout = process.env.GEMINI_ATTEMPT_TIMEOUT_MS;
  process.env.GEMINI_ATTEMPT_TIMEOUT_MS = "25";

  try {
    const { client, calledModels } = createMockClient(async (model) => {
      if (model === "slow-model") {
        await new Promise((resolve) => setTimeout(resolve, 120));
      }
      return { text: `ok-${model}` };
    });

    const first = await generateWithGeminiFallback({
      prompt: "hello",
      models: ["slow-model", "fast-model"],
      client,
    });
    assert.equal(first.modelUsed, "fast-model");
    assert.equal(first.attempts, 2);
    assert.match(first.fallbackErrors?.[0]?.error ?? "", /timed out/i);

    calledModels.length = 0;
    const second = await generateWithGeminiFallback({
      prompt: "hello again",
      models: ["slow-model", "fast-model"],
      client,
    });
    assert.equal(second.modelUsed, "fast-model");
    assert.deepEqual(calledModels, ["fast-model"]);
  } finally {
    if (prevTimeout === undefined) delete process.env.GEMINI_ATTEMPT_TIMEOUT_MS;
    else process.env.GEMINI_ATTEMPT_TIMEOUT_MS = prevTimeout;
    clearModelCircuitBreaker();
  }
});

test("parseRetryAfterMs caps cooldown at 5 minutes and isCircuitBreakerError uses tightened message regex", async () => {
  clearModelCircuitBreaker();
  const originalNow = Date.now;
  let nowMs = 1_700_000_000_000;
  Date.now = () => nowMs;

  try {
    const { client } = createMockClient(async (model) => {
      if (model === "huge-retry") {
        const err = new Error("status: 429") as Error & {
          headers: { get: (name: string) => string | null };
        };
        err.headers = { get: () => "86400" };
        throw err;
      }
      if (model === "non-breaker-num") {
        throw new Error("Processed 429 items with request id 404");
      }
      if (model === "resource-exhausted") {
        throw new Error("RESOURCE_EXHAUSTED quota");
      }
      if (model === "model-not-found") {
        throw new Error("model-not-found");
      }
      return { text: `ok-${model}` };
    });

    await generateWithGeminiFallback({
      prompt: "test",
      models: ["huge-retry", "non-breaker-num", "resource-exhausted", "model-not-found", "good"],
      client,
    });

    assert.deepEqual(resolveCandidateModels(["huge-retry", "non-breaker-num", "good"]), [
      "non-breaker-num",
      "good",
    ]);
    assert.deepEqual(resolveCandidateModels(["resource-exhausted", "model-not-found", "good"]), [
      "good",
    ]);

    nowMs += 299_000;
    assert.deepEqual(resolveCandidateModels(["huge-retry", "good"]), ["good"]);
    nowMs += 1_000;
    assert.deepEqual(resolveCandidateModels(["huge-retry", "good"]), ["huge-retry", "good"]);
  } finally {
    Date.now = originalNow;
    clearModelCircuitBreaker();
  }
});
