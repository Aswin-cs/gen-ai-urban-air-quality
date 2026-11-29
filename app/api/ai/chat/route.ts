import { NextResponse } from "next/server";
import { generateWithGeminiFallback } from "@/lib/gemini";
import { withAuthApiHandler } from "@/lib/apiHandler";
import { RATE_LIMITS } from "@/lib/constants";
import {
  buildChatExecutionContext,
  detectLongPlanIntent,
  validateChatRequestBody,
  type ChatRequestPayload,
} from "@/lib/chatPromptService";
import { sanitizeChatReply } from "@/lib/chatService";

export const POST = withAuthApiHandler(
  {
    context: "VayuPulse Chat Error",
    fallbackError: "Failed to process air quality query",
    unauthorizedMessage: "Unauthorized. Please sign in to use VayuPulse AI chat.",
    rateLimit: {
      prefix: "chat",
      limit: RATE_LIMITS.chat.limit,
      windowMs: RATE_LIMITS.chat.windowMs,
    },
  },
  async (req, auth) => {
    const body = (await req.json()) as ChatRequestPayload;
    const validation = validateChatRequestBody(body);
    if (!validation.ok) return validation.error;

    const { hasImage, hasTripPlan, queryText } = validation;
    const ctx = await buildChatExecutionContext({
      body,
      email: auth.email,
      hasImage,
      queryText,
    });

    const result = await generateWithGeminiFallback({
      prompt: ctx.prompt,
      systemInstruction: ctx.systemInstruction,
      image: hasImage
        ? { data: body.image!.data!, mimeType: body.image!.mimeType || "image/jpeg" }
        : undefined,
      temperature: 0.3,
      maxOutputTokens: 1024,
      responseMimeType: "text/plain",
    });

    const reply = sanitizeChatReply(result.text || "", ctx.systemInstruction);
    const suggestPlanningMode = detectLongPlanIntent({
      isPlanningAssist: ctx.isPlanningAssist,
      hasTripPlan,
      selectedTripPlanId: body.selectedTripPlanId,
      queryText,
      reply,
    });

    const prefix = ctx.isPlanningAssist ? "Planning Assist • " : "";
    const tag =
      ctx.savedTripTag ||
      `${prefix}${ctx.location.split(",")[0]} • AQI ${ctx.currentAqi} (${ctx.aqiCategory})`;

    return NextResponse.json({
      success: true,
      reply,
      suggestPlanningMode,
      tag,
      modelUsed: result.modelUsed,
      attempts: result.attempts,
    });
  }
);
