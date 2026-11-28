import { NextResponse } from "next/server";
import { errorResponse } from "@/lib/apiAuth";
import { withAuthApiHandler } from "@/lib/apiHandler";
import { RATE_LIMITS } from "@/lib/constants";
import { validateOnboardingPayload } from "@/lib/onboardingValidation";
import { saveUserOnboardingProfile } from "@/lib/userService";

export const POST = withAuthApiHandler(
  {
    context: "Error saving onboarding data in /api/user/onboarding",
    fallbackError: "Failed to save profile",
    unauthorizedMessage: "Unauthorized. Please sign in to save your air profile.",
    rateLimit: {
      prefix: "onboarding",
      limit: RATE_LIMITS.onboarding.limit,
      windowMs: RATE_LIMITS.onboarding.windowMs,
    },
  },
  async (req, auth) => {
    const validation = validateOnboardingPayload(await req.text());
    if (!validation.ok) {
      return errorResponse(validation.code, validation.error, validation.status);
    }

    const { dbUser, savedAiEvaluation } = await saveUserOnboardingProfile({
      email: auth.email,
      sessionUser: auth.session.user,
      data: validation.data,
    });

    return NextResponse.json({
      success: true,
      message: "Onboarding profile and AI evaluation saved successfully",
      evaluationId: savedAiEvaluation?._id?.toString() || null,
      user: {
        id: dbUser._id.toString(),
        name: dbUser.name,
        email: dbUser.email,
        onboardingCompleted: dbUser.onboardingCompleted,
        defaultLocation: dbUser.defaultLocation,
        latestAiEvaluation: dbUser.latestAiEvaluation,
      },
    });
  }
);
