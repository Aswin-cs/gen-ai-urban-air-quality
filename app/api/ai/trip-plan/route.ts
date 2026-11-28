import { NextResponse } from "next/server";
import mongoose from "mongoose";
import connectToDatabase from "@/lib/mongodb";
import TripPlan from "@/models/TripPlan";
import { errorResponse } from "@/lib/apiAuth";
import { withAuthApiHandler } from "@/lib/apiHandler";
import { RATE_LIMITS } from "@/lib/constants";
import { generateTripPlanForUser, listTripPlansForUser } from "@/lib/tripPlanRepository";
import { validateTripPlanRequest } from "@/lib/validation";

export const POST = withAuthApiHandler(
  {
    context: "VayuPulse Trip Plan Error",
    fallbackError: "Failed to generate trip air-quality plan",
    unauthorizedMessage: "Unauthorized. Please sign in to generate a trip plan.",
    rateLimit: {
      prefix: "trip-plan",
      limit: RATE_LIMITS.tripPlan.limit,
      windowMs: RATE_LIMITS.tripPlan.windowMs,
    },
  },
  async (req, auth) => {
    const body = await req.json();
    const {
      destinations = [],
      startDate,
      startTime = "09:00",
      endDate,
      householdProfile: bodyProfile,
      language = "en",
    } = body;

    const validated = validateTripPlanRequest(destinations, startDate, endDate);
    if (!validated.ok) {
      return errorResponse("BAD_REQUEST", validated.error || "Invalid trip plan input.", 400);
    }

    const data = await generateTripPlanForUser({
      email: auth.email,
      destinations: validated.destinations,
      startDate,
      startTime,
      endDate,
      bodyProfile,
      language,
    });

    return NextResponse.json({ success: true, ...data });
  }
);

export const GET = withAuthApiHandler(
  {
    context: "Error loading TripPlan",
    fallbackError: "Failed to load trip plan",
    rateLimit: {
      prefix: "trip-plan-read",
      limit: RATE_LIMITS.tripPlanRead.limit,
      windowMs: RATE_LIMITS.tripPlanRead.windowMs,
    },
  },
  async (req, auth) => {
    const { searchParams } = new URL(req.url);
    const data = await listTripPlansForUser(
      auth.email,
      searchParams.get("page"),
      searchParams.get("limit")
    );
    return NextResponse.json({ success: true, ...data });
  }
);

export const DELETE = withAuthApiHandler(
  {
    context: "Error deleting TripPlan",
    fallbackError: "Failed to delete trip plan",
    rateLimit: {
      prefix: "trip-plan-read",
      limit: RATE_LIMITS.tripPlanRead.limit,
      windowMs: RATE_LIMITS.tripPlanRead.windowMs,
    },
  },
  async (req, auth) => {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");

    if (process.env.MONGODB_URI) {
      await connectToDatabase();
      if (id) {
        if (!mongoose.Types.ObjectId.isValid(id)) {
          return errorResponse("BAD_REQUEST", "Invalid trip plan ID.", 400);
        }
        await TripPlan.deleteOne({ _id: id, userEmail: auth.email });
      } else {
        await TripPlan.deleteMany({ userEmail: auth.email, status: "active" });
      }
    }

    return NextResponse.json({ success: true });
  }
);
