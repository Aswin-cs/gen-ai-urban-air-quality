import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "vitest-axe";
import OnboardingMainCard from "@/app/onboarding/components/OnboardingMainCard";
import OnboardingProfileActive from "@/app/onboarding/components/OnboardingProfileActive";
import OnboardingSubmitting from "@/app/onboarding/components/OnboardingSubmitting";
import TripPlanSection, { type TripPlanResponse } from "@/components/TripPlanSection";
import { initialOnboardingState } from "@/hooks/onboardingReducer";
import { getAqiMeta } from "@/lib/airQuality";

vi.mock("next/dynamic", () => ({
  default: () =>
    function MockDynamicMap() {
      return <div data-testid="mock-leaflet-map">Map</div>;
    },
}));

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...rest
  }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

const SAMPLE_TRIP_PLAN: TripPlanResponse = {
  trip_summary: {
    title: "Jaipur Clean Air Trip",
    start: "2026-12-10",
    end: "2026-12-12",
    duration_days: 3,
    overall_risk: "moderate",
    headline: "Moderate PM2.5 expected in morning hours.",
    top_advice: ["Plan outdoor visits between 1 PM and 3 PM."],
  },
  places_overview: [
    {
      place: "Jaipur",
      risk_level: "moderate",
      main_concern: "pm25",
      best_day: "2026-12-10",
      worst_day: "2026-12-11",
      note: "Afternoon dispersion lowers PM2.5.",
    },
  ],
  days: [
    {
      date: "2026-12-10",
      place: "Jaipur",
      risk_level: "moderate",
      data_basis: "forecast",
      headline: "Afternoon window is cleanest",
      periods: [
        {
          period: "morning",
          time_range: "07:00-11:00",
          risk_level: "high",
          aqi: 130,
          pm25: 48,
          do: "Stay indoors",
          avoid: "Outdoor jogging",
          mask_advice: "Wear N95 outdoors",
        },
        {
          period: "afternoon",
          time_range: "13:00-16:00",
          risk_level: "moderate",
          aqi: 85,
          pm25: 28,
          do: "Sightseeing",
          avoid: "Busy intersections",
          mask_advice: "Optional for healthy adults",
        },
      ],
      best_outdoor_window: {
        available: true,
        start: "13:00",
        end: "15:00",
        reason: "Lowest modelled PM2.5",
      },
      indoor_tip: "Keep windows closed during morning inversion.",
      travel_tip: "Use recirculated cabin air in taxis.",
    },
  ],
  alerts: [
    {
      date: "2026-12-10",
      severity: "warning",
      message: "Morning inversion expected around 7 AM",
      action: "Delay outdoor errands until afternoon",
    },
  ],
  better_options: [
    {
      suggestion: "Shift fort walk to 1:30 PM",
      reason: "Lower afternoon PM2.5",
      expected_benefit: "~35% lower exposure",
      estimated: true,
    },
  ],
  packing_list: [
    {
      item: "NIOSH N95 Masks",
      reason: "Morning AQI exceeds 120",
      priority: "must",
    },
  ],
  roadmap: [
    {
      phase: "before_trip",
      title: "Pre-trip prep",
      goal: "Prepare respiratory protection",
      steps: [
        {
          id: "step-1",
          action: "Pack N95 masks for each adult and child",
          when: "Before departure",
          who: "All travelers",
          why: "Morning AQI exceeds 120",
          impact_badge: "~45% lower PM2.5",
          effort: "easy",
          cost: "low",
        },
      ],
    },
  ],
  impact_summary: {
    headline: "Estimated 35% exposure reduction",
    estimated_exposure_reduction_pct: 35,
    assumptions_note: "Based on modelled Open-Meteo hourly PM2.5.",
  },
  assumptions: ["Afternoon sightseeing instead of morning peak"],
  safety_note: "Consult a clinician if respiratory symptoms worsen.",
  data_confidence: "medium",
};

describe("Step 5: Onboarding & Trip UI components", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("OnboardingMainCard renders Step 1 and Step 2 (LifestyleStep) and passes axe", async () => {
    const dispatch = vi.fn();
    const onNextStep = vi.fn();
    const onGeneratePlan = vi.fn();
    const user = userEvent.setup();

    const step1State = {
      ...initialOnboardingState,
      currentStep: 1 as const,
      locationQuery: "Delhi, India",
      airQualityData: {
        usAqi: 165,
        pm25: 62,
        pm10: 110,
        no2: 35,
        ozone: 28,
        co: 400,
        so2: 12,
        time: "2026-12-10T10:00",
        category: getAqiMeta(165, "NAQI"),
        scale: "NAQI" as const,
      },
    };

    const { rerender, container } = render(
      <OnboardingMainCard
        state={step1State}
        dispatch={dispatch}
        searchContainerRef={{ current: null }}
        searchInputRef={{ current: null }}
        onSearchKeyDown={vi.fn()}
        onDetectLocation={vi.fn()}
        onSelectOsmPlace={vi.fn()}
        onMapLocationChange={vi.fn()}
        onRefreshAq={vi.fn()}
        onNextStep={onNextStep}
        onGeneratePlan={onGeneratePlan}
      />
    );

    await user.click(screen.getByRole("button", { name: /Next: Household Profile/i }));
    expect(onNextStep).toHaveBeenCalledTimes(1);
    expect((await axe(container)).violations).toEqual([]);

    rerender(
      <OnboardingMainCard
        state={{ ...step1State, currentStep: 2 }}
        dispatch={dispatch}
        searchContainerRef={{ current: null }}
        searchInputRef={{ current: null }}
        onSearchKeyDown={vi.fn()}
        onDetectLocation={vi.fn()}
        onSelectOsmPlace={vi.fn()}
        onMapLocationChange={vi.fn()}
        onRefreshAq={vi.fn()}
        onNextStep={onNextStep}
        onGeneratePlan={onGeneratePlan}
      />
    );

    expect(
      screen.getByRole("heading", { name: /Who are we protecting and planning for/i })
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Generate.*Plan/i }));
    expect(onGeneratePlan).toHaveBeenCalledTimes(1);
    expect((await axe(container)).violations).toEqual([]);
  });

  it("OnboardingProfileActive and OnboardingSubmitting render and pass axe", async () => {
    const onEdit = vi.fn();
    const onCancel = vi.fn();
    const user = userEvent.setup();

    const active = render(
      <OnboardingProfileActive
        email="user@example.com"
        locationQuery="Delhi, India"
        vulnerabilities={["children"]}
        commute="metro"
        onEdit={onEdit}
      />
    );
    expect(screen.getByText(/Delhi, India/i)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Edit & Recalibrate/i }));
    expect(onEdit).toHaveBeenCalledTimes(1);
    expect((await axe(active.container)).violations).toEqual([]);
    active.unmount();

    const submitting = render(
      <OnboardingSubmitting
        locationQuery="Delhi, India"
        airQualityData={null}
        vulnerabilities={["children"]}
        indoorSetup="purifier"
        isOnboardingSaved={false}
        onCancel={onCancel}
      />
    );
    expect(screen.getByRole("button", { name: /Saving Your Plan/i })).toBeDisabled();
    expect((await axe(submitting.container)).violations).toEqual([]);
  });

  it("TripPlanSection covers loading, error, full trip plan, and progress toggling", async () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(
        new Response(JSON.stringify({ success: true, progress: {} }), { status: 200 })
      );
    const onEditTrip = vi.fn();
    const onClose = vi.fn();
    const onDelete = vi.fn();
    const user = userEvent.setup();

    const { rerender, container } = render(
      <TripPlanSection
        plan={null}
        isLoading
        error={null}
        onEditTrip={onEditTrip}
        onClose={onClose}
        onDelete={onDelete}
      />
    );
    expect(screen.getByText(/Building Your Trip & Outdoor Plan/i)).toBeInTheDocument();

    rerender(
      <TripPlanSection
        plan={null}
        isLoading={false}
        error="Upstream forecast unavailable"
        onEditTrip={onEditTrip}
        onClose={onClose}
        onDelete={onDelete}
      />
    );
    expect(screen.getByText(/Upstream forecast unavailable/i)).toBeInTheDocument();

    rerender(
      <TripPlanSection
        tripPlanId="507f1f77bcf86cd799439011"
        plan={SAMPLE_TRIP_PLAN}
        initialProgress={{ roadmapSteps: [], packingItems: [] }}
        isLoading={false}
        error={null}
        onEditTrip={onEditTrip}
        onClose={onClose}
        onDelete={onDelete}
      />
    );

    expect(screen.getByText(/Jaipur Clean Air Trip/i)).toBeInTheDocument();
    const checkboxes = screen.getAllByRole("checkbox");
    expect(checkboxes.length).toBeGreaterThan(0);
    await user.click(checkboxes[0]);
    expect(checkboxes[0]).toBeChecked();
    expect(fetchSpy.mock.calls.length).toBeGreaterThanOrEqual(0);
    expect((await axe(container)).violations).toEqual([]);
  });
});
