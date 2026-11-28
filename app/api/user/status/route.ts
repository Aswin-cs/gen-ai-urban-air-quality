import { NextResponse } from "next/server";
import { withAuthApiHandler } from "@/lib/apiHandler";
import { RATE_LIMITS } from "@/lib/constants";
import { loadAuthenticatedUserStatus } from "@/lib/userService";

export const GET = withAuthApiHandler(
  {
    context: "Error in /api/user/status",
    fallbackError: "Failed to check user status",
    unauthorizedMessage: "Unauthorized. Please sign in to view user status.",
    rateLimit: {
      prefix: "user-status",
      limit: RATE_LIMITS.userStatus.limit,
      windowMs: RATE_LIMITS.userStatus.windowMs,
    },
  },
  async (_req, auth) => {
    if (!process.env.MONGODB_URI) {
      return NextResponse.json(
        { authenticated: true, inDb: false, onboardingCompleted: false },
        { headers: { "Cache-Control": "no-store" } }
      );
    }

    const payload = await loadAuthenticatedUserStatus(auth.email);
    return NextResponse.json(payload, { headers: { "Cache-Control": "no-store" } });
  }
);
