import type { Schema } from "@google/genai";
import { logger } from "../logger";
import {
  DEFAULT_GEMINI_CONFIG,
  GEMINI_FREE_TIER_MODELS,
  formatImagePart,
  getGeminiClient,
  type GeminiImageInput,
  type GeminiModel,
} from "./client";
import { DEFAULT_SYSTEM_INSTRUCTION } from "./prompts";

export interface GeminiGenerateParams {
  prompt: string;
  systemInstruction?: string;
  image?: GeminiImageInput;
  responseSchema?: Schema;
  responseMimeType?: string;
  temperature?: number;
  topP?: number;
  topK?: number;
  maxOutputTokens?: number;
  models?: GeminiModel[] | string;
  apiKey?: string;
  client?: ReturnType<typeof getGeminiClient>;
}

export interface GeminiGenerateResult<T = Record<string, unknown>> {
  text: string;
  parsedJson: T | null;
  modelUsed: string;
  attempts: number;
  fallbackErrors?: Array<{ model: string; error: string }>;
}

function parseJsonResponse<T>(text: string): T | null {
  try {
    return JSON.parse(text) as T;
  } catch {
    const jsonMatch = text.match(/```(?:json)?\s*([\s\S]*?)\s*```/);
    if (!jsonMatch) return null;
    try {
      return JSON.parse(jsonMatch[1]) as T;
    } catch {
      return null;
    }
  }
}

const DEFAULT_COOLDOWN_MS = 60 * 1000;
const MAX_RETRY_AFTER_MS = 5 * 60 * 1000;
const DEFAULT_ATTEMPT_TIMEOUT_MS = 20_000;
const skippedModels = new Map<string, number>();

class GeminiAttemptTimeoutError extends Error {
  constructor(model: string, timeoutMs: number) {
    super(`Gemini model "${model}" timed out after ${timeoutMs}ms`);
    this.name = "GeminiAttemptTimeoutError";
  }
}

function getAttemptTimeoutMs(): number {
  const raw = Number(process.env.GEMINI_ATTEMPT_TIMEOUT_MS);
  return Number.isFinite(raw) && raw > 0 ? raw : DEFAULT_ATTEMPT_TIMEOUT_MS;
}

/** Clears the module-level model circuit breaker map (for tests). */
export function clearModelCircuitBreaker(): void {
  skippedModels.clear();
}

function isCircuitBreakerError(error: unknown, errorMsg: string): boolean {
  if (error instanceof GeminiAttemptTimeoutError) return true;
  const errObj = error as { status?: unknown; statusCode?: unknown; code?: unknown } | null;
  const status = Number(errObj?.status ?? errObj?.statusCode ?? errObj?.code);
  if (status === 429 || status === 404 || status === 403) return true;
  return /\b(?:status|code)[:=\s]*(429|404|403)\b|invalid[-_\s]?model|model[-_\s]+not[-_\s]+found|resource_exhausted/i.test(
    errorMsg
  );
}

function readRetryAfterHeader(error: unknown): unknown {
  const errObj = error as {
    retryAfter?: unknown;
    headers?: { get?: (name: string) => string | null; [key: string]: unknown };
    response?: { headers?: { get?: (name: string) => string | null; [key: string]: unknown } };
  } | null;
  if (!errObj) return undefined;
  if (errObj.retryAfter !== undefined) return errObj.retryAfter;
  const headers = errObj.headers ?? errObj.response?.headers;
  if (!headers) return undefined;
  return typeof headers.get === "function"
    ? headers.get("retry-after")
    : (headers["retry-after"] ?? headers["Retry-After"]);
}

function parseRetryAfterMs(error: unknown, errorMsg: string, now: number): number {
  const rawHeader = readRetryAfterHeader(error);
  if (rawHeader !== undefined && rawHeader !== null) {
    const asNumber = Number(rawHeader);
    if (Number.isFinite(asNumber) && asNumber > 0) {
      return Math.min(asNumber * 1000, MAX_RETRY_AFTER_MS);
    }
    const asDate = Date.parse(String(rawHeader));
    if (Number.isFinite(asDate) && asDate > now) {
      return Math.min(asDate - now, MAX_RETRY_AFTER_MS);
    }
  }
  const msgMatch = errorMsg.match(/retry-after[:\s]+(\d+)/i);
  if (msgMatch) {
    const seconds = Number(msgMatch[1]);
    if (Number.isFinite(seconds) && seconds > 0) {
      return Math.min(seconds * 1000, MAX_RETRY_AFTER_MS);
    }
  }
  return DEFAULT_COOLDOWN_MS;
}

export function resolveCandidateModels(models?: GeminiModel[] | string): GeminiModel[] {
  const raw = models ? (Array.isArray(models) ? models : [models]) : [...GEMINI_FREE_TIER_MODELS];
  const uniqueModels = Array.from(new Set(raw)) as GeminiModel[];
  if (uniqueModels.length === 0) return uniqueModels;

  const now = Date.now();
  const available: GeminiModel[] = [];
  for (const model of uniqueModels) {
    const retryAfter = skippedModels.get(model);
    if (retryAfter === undefined || retryAfter <= now) {
      skippedModels.delete(model);
      available.push(model);
    }
  }
  if (available.length > 0) return available;

  let earliestModel = uniqueModels[0];
  let earliestExpiry = skippedModels.get(earliestModel) ?? Infinity;
  for (const model of uniqueModels.slice(1)) {
    const expiry = skippedModels.get(model) ?? Infinity;
    if (expiry < earliestExpiry) {
      earliestExpiry = expiry;
      earliestModel = model;
    }
  }
  return [earliestModel];
}

function buildGeminiConfig(params: GeminiGenerateParams, responseMimeType: string) {
  const config: Record<string, unknown> = {
    systemInstruction: params.systemInstruction ?? DEFAULT_SYSTEM_INSTRUCTION,
    temperature: params.temperature ?? DEFAULT_GEMINI_CONFIG.temperature,
    topP: params.topP ?? DEFAULT_GEMINI_CONFIG.topP,
    topK: params.topK ?? DEFAULT_GEMINI_CONFIG.topK,
    maxOutputTokens: params.maxOutputTokens ?? DEFAULT_GEMINI_CONFIG.maxOutputTokens,
    responseMimeType: params.responseSchema ? "application/json" : responseMimeType,
  };
  if (params.responseSchema) {
    config.responseSchema = params.responseSchema;
  }
  return config;
}

async function attemptGeminiModel<T>(opts: {
  client: ReturnType<typeof getGeminiClient>;
  model: GeminiModel;
  contents: Array<string | ReturnType<typeof formatImagePart>>;
  config: Record<string, unknown>;
  expectJson: boolean;
  timeoutMs: number;
}): Promise<{ text: string; parsedJson: T | null }> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const response = await Promise.race([
      opts.client.models.generateContent({
        model: opts.model,
        contents: opts.contents,
        config: opts.config,
      }),
      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(
          () => reject(new GeminiAttemptTimeoutError(opts.model, opts.timeoutMs)),
          opts.timeoutMs
        );
      }),
    ]);
    const text = response.text || "";
    return { text, parsedJson: opts.expectJson ? parseJsonResponse<T>(text) : null };
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

/**
 * Primary Generation Function with Automated Model Fallback Engine.
 */
export async function generateWithGeminiFallback<T = Record<string, unknown>>(
  params: GeminiGenerateParams
): Promise<GeminiGenerateResult<T>> {
  const candidateModels = resolveCandidateModels(params.models);
  const client = params.client ?? getGeminiClient(params.apiKey);
  const contents: Array<string | ReturnType<typeof formatImagePart>> = [params.prompt];
  if (params.image) contents.push(formatImagePart(params.image));

  const responseMimeType =
    params.responseMimeType || (params.responseSchema ? "application/json" : "text/plain");
  const config = buildGeminiConfig(params, responseMimeType);
  const expectJson = responseMimeType === "application/json" || Boolean(params.responseSchema);
  const timeoutMs = getAttemptTimeoutMs();
  const fallbackErrors: Array<{ model: string; error: string }> = [];

  for (let i = 0; i < candidateModels.length; i++) {
    const model = candidateModels[i];
    try {
      const { text, parsedJson } = await attemptGeminiModel<T>({
        client,
        model,
        contents,
        config,
        expectJson,
        timeoutMs,
      });
      skippedModels.delete(model);
      logger.info(
        `[GeminiFallback] AI evaluation complete using model: "${model}" (Attempt ${i + 1}/${candidateModels.length})`
      );
      return {
        text,
        parsedJson,
        modelUsed: model,
        attempts: i + 1,
        fallbackErrors: fallbackErrors.length > 0 ? fallbackErrors : undefined,
      };
    } catch (error: unknown) {
      const errorMsg = error instanceof Error ? error.message : String(error);
      logger.warn(
        `[GeminiFallback] Model "${model}" failed (Attempt ${i + 1}/${candidateModels.length}): ${errorMsg}`
      );
      fallbackErrors.push({ model, error: errorMsg });
      if (isCircuitBreakerError(error, errorMsg)) {
        const now = Date.now();
        skippedModels.set(model, now + parseRetryAfterMs(error, errorMsg, now));
      }
      if (i === candidateModels.length - 1) {
        throw new Error(
          `All Gemini fallback models exhausted (${candidateModels.join(" -> ")}). Last error: ${errorMsg}`
        );
      }
    }
  }

  throw new Error("No Gemini models were available to process the request.");
}
