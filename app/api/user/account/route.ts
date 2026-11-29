import { NextResponse } from "next/server";
import type { Types } from "mongoose";
import { errorResponse } from "@/lib/apiAuth";
import { withAuthApiHandler } from "@/lib/apiHandler";
import { RATE_LIMITS } from "@/lib/constants";
import connectToDatabase from "@/lib/mongodb";
import AiEvaluation from "@/models/AiEvaluation";
import TripPlan from "@/models/TripPlan";
import User from "@/models/User";

export const DELETE = withAuthApiHandler(
  {
    context: "Error in DELETE /api/user/account",
    fallbackError: "Failed to delete user account and data.",
    unauthorizedMessage: "Unauthorized. Please sign in to delete your account.",
    rateLimit: {
      prefix: "user-delete",
      limit: RATE_LIMITS.userAccountDelete.limit,
      windowMs: RATE_LIMITS.userAccountDelete.windowMs,
    },
  },
  async (req, auth) => {
    let body: { confirm?: unknown } | null = null;
    try {
      body = (await req.json()) as { confirm?: unknown };
    } catch {
      body = null;
    }

    if (!body || body.confirm !== true) {
      return errorResponse(
        "BAD_REQUEST",
        "Request body must include { confirm: true } to delete your account.",
        400
      );
    }

    await connectToDatabase();
    const dbUser = (await User.findOne({ email: auth.email }).select("_id email").lean()) as {
      _id: Types.ObjectId;
    } | null;

    const ownerFilter = dbUser
      ? { $or: [{ userEmail: auth.email }, { user: dbUser._id }] }
      : { userEmail: auth.email };

    await Promise.all([
      AiEvaluation.deleteMany(ownerFilter),
      TripPlan.deleteMany(ownerFilter),
      User.deleteOne({ email: auth.email }),
    ]);

    return NextResponse.json(
      { success: true, deleted: true },
      { headers: { "Cache-Control": "no-store" } }
    );
  }
);
