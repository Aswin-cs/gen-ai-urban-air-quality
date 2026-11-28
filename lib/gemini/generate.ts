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

function resolveCandidateModels(models?: GeminiModel[] | string): GeminiModel[] {
  const raw = models ? (Array.isArray(models) ? models : [models]) : [...GEMINI_FREE_TIER_MODELS];
  return Array.from(new Set(raw)) as GeminiModel[];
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
}): Promise<{ text: string; parsedJson: T | null }> {
  const response = await opts.client.models.generateContent({
    model: opts.model,
    contents: opts.contents,
    config: opts.config,
  });
  const text = response.text || "";
  return { text, parsedJson: opts.expectJson ? parseJsonResponse<T>(text) : null };
}

/**
 * Primary Generation Function with Automated Model Fallback Engine.
 */
export async function generateWithGeminiFallback<T = Record<string, unknown>>(
  params: GeminiGenerateParams
): Promise<GeminiGenerateResult<T>> {
  const candidateModels = resolveCandidateModels(params.models);
  const client = getGeminiClient(params.apiKey);
  const contents: Array<string | ReturnType<typeof formatImagePart>> = [params.prompt];
  if (params.image) contents.push(formatImagePart(params.image));

  const responseMimeType =
    params.responseMimeType || (params.responseSchema ? "application/json" : "text/plain");
  const config = buildGeminiConfig(params, responseMimeType);
  const expectJson = responseMimeType === "application/json" || Boolean(params.responseSchema);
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
      });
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
      if (i === candidateModels.length - 1) {
        throw new Error(
          `All Gemini fallback models exhausted (${candidateModels.join(" -> ")}). Last error: ${errorMsg}`
        );
      }
    }
  }

  throw new Error("No Gemini models were available to process the request.");
}
