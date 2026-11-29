import { NextResponse } from "next/server";
import { errorResponse } from "@/lib/apiAuth";
import { withPublicApiHandler } from "@/lib/apiHandler";
import { RATE_LIMITS } from "@/lib/constants";
import { fetchCombinedAirQuality } from "@/lib/airQualityService";

export const GET = withPublicApiHandler(
  {
    context: "Error in /api/air-quality",
    fallbackError: "Unable to fetch air quality telemetry.",
    rateLimit: {
      prefix: "aq",
      limit: RATE_LIMITS.airQuality.limit,
      windowMs: RATE_LIMITS.airQuality.windowMs,
    },
  },
  async (req) => {
    const { searchParams } = new URL(req.url);
    const lat = Number(searchParams.get("lat"));
    const lng = Number(searchParams.get("lng"));

    const validCoords =
      Number.isFinite(lat) &&
      lat >= -90 &&
      lat <= 90 &&
      Number.isFinite(lng) &&
      lng >= -180 &&
      lng <= 180;
    if (!validCoords) {
      return errorResponse("BAD_REQUEST", "Valid lat and lng query parameters are required.", 400);
    }

    const payload = await fetchCombinedAirQuality(lat, lng);
    if (!payload) {
      return errorResponse("UPSTREAM_ERROR", "Unable to fetch air quality telemetry.", 502);
    }

    return NextResponse.json(payload, {
      headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600" },
    });
  }
);
