import React from "react";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "vitest-axe";
import ThemeToggle from "@/components/ThemeToggle";
import DashboardFooter from "@/components/dashboard/DashboardFooter";
import LangSync from "@/components/LangSync";
import DashboardHeader from "@/components/dashboard/DashboardHeader";
import DashboardSidebar from "@/components/dashboard/DashboardSidebar";
import GuestModeBanner from "@/components/dashboard/GuestModeBanner";
import HeroStatusBanner from "@/components/dashboard/HeroStatusBanner";
import DailyPlanTab from "@/components/dashboard/DailyPlanTab";
import OnboardingLockScreen from "@/components/dashboard/OnboardingLockScreen";
import DailyRoutineGrid from "@/components/dashboard/DailyRoutineGrid";
import RoadmapTab from "@/components/dashboard/RoadmapTab";
import IndoorAirLabTab from "@/components/dashboard/IndoorAirLabTab";
import SwapsImpactTab from "@/components/dashboard/SwapsImpactTab";
import PlanningAssistTab from "@/components/dashboard/PlanningAssistTab";
import DashboardEmptyState from "@/components/dashboard/DashboardEmptyState";
import HourlyForecastChart from "@/components/dashboard/HourlyForecastChart";
import DashboardMainContent from "@/components/dashboard/DashboardMainContent";
import RecalibratingOverlay from "@/components/dashboard/RecalibratingOverlay";
import { initialChatState } from "@/hooks/chatReducer";
import { useDashboardUi } from "@/hooks/useDashboardUi";
import { isSoundEnabled, playAiResponseSound, setSoundEnabled } from "@/lib/sound";
import type { AirPlan, HourlyTimelinePoint } from "@/types/airPlan";

const signOutMock = vi.fn();
const signInMock = vi.fn();

vi.mock("next-auth/react", () => ({
  signIn: (...args: unknown[]) => signInMock(...args),
  signOut: (...args: unknown[]) => signOutMock(...args),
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

vi.mock("next/image", () => ({
  default: ({
    src,
    alt,
    width,
    height,
    className,
  }: {
    src: string;
    alt: string;
    width: number;
    height: number;
    className?: string;
  }) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt={alt} width={width} height={height} className={className} />
  ),
}));

vi.mock("next/dynamic", () => ({
  default: () =>
    function MockMap() {
      return <div data-testid="mock-leaflet-map">Map</div>;
    },
}));

const SAMPLE_PLAN: AirPlan = {
  status: {
    risk_level: "high",
    headline: "Morning smog spike expected until noon",
    plain_explanation: "Keep intense outdoor exertion for the early afternoon window.",
    main_concern: "pm25",
  },
  do_this_now: {
    action: "Close street-facing windows",
    reason: "Traps cooler humid morning particulates outside.",
  },
  safe_outdoor_window: {
    available: true,
    start: "13:30",
    end: "16:00",
    reason: "Strongest afternoon vertical mixing.",
    expected_pm25: 58,
    best_for: ["Brisk walk", "School pickup"],
  },
  impact_summary: {
    headline: "Masking and timing cut inhaled PM2.5",
    estimated_exposure_reduction_pct: 42,
    assumptions: "Assumes fitted N95 on main road commutes.",
    community_note: "Share clean-air commute slots with neighbors.",
  },
  outdoor_window_review: [
    { usual_activity: "Morning jog", verdict: "shift", suggestion: "Move to 2 PM" },
  ],
  member_guidance: [
    {
      member: "young_children",
      outdoor_limit: "Max 25 min",
      mask_advice: "KF94 child fit",
      key_tips: ["Avoid roadside wait"],
    },
  ],
  daily_routine: [
    {
      period: "morning",
      time_range: "07:00 - 10:00",
      risk_level: "high",
      instead_of: "Outdoor run",
      do_this: "Indoor mobility",
      why_it_matters: "Avoids peak inversion smog",
      impact: { badge: "~35% lower peak dose", estimated: true },
    },
  ],
  indoor_air_plan: {
    setup: "hepa_purifier",
    steps: [{ action: "Run HEPA on medium", when: "06:00 - 11:00", cost: "low" }],
  },
  commute_plan: {
    mode: "metro",
    best_departure: "10:15",
    protection: "N95 on feeder walk",
    tips: ["Use AC recirculation in cabs"],
  },
  roadmap: [
    {
      phase: "now",
      title: "Immediate Setup",
      goal: "Lower indoor PM2.5",
      steps: [
        {
          id: "step-1",
          action: "Seal balcony door gap",
          when: "Now",
          who: "Household",
          why: "Cuts infiltration",
          impact_badge: "~20% cleaner indoors",
          effort: "easy",
          cost: "free",
        },
      ],
    },
  ],
  sustainable_swaps: [
    {
      from_habit: "Solo petrol scoop",
      to_habit: "Metro + EV feeder",
      benefit_to_air: "Cuts NOx and tailpipe PM",
      benefit_to_family: "Calmer commute & cleaner lungs",
      effort: "easy",
    },
  ],
  safety_note: "Seek medical care for wheezing.",
  data_confidence: "high",
};

const SAMPLE_TIMELINE: HourlyTimelinePoint[] = [
  { time: "2026-12-05T10:00", label: "Now", aqi: 185, pm25: 102, pm10: 150, isNow: true },
  { time: "2026-12-05T14:00", label: "2 PM", aqi: 118, pm25: 55, pm10: 95, isNow: false },
];

describe("Dashboard Components & Accessibility", () => {
  it("ThemeToggle announces state, toggles theme class cleanly, and passes axe", async () => {
    document.documentElement.classList.remove("dark");
    const { container } = render(<ThemeToggle />);
    const btn = screen.getByRole("button", { name: /Switch to Night mode/i });
    expect(btn).toHaveAttribute("aria-pressed", "false");
    const iconSpan = btn.querySelector("span[aria-hidden='true']");
    expect(iconSpan).toHaveClass("material-symbols-outlined");

    fireEvent.click(btn);
    expect(screen.getByRole("button", { name: /Switch to Day mode/i })).toHaveAttribute(
      "aria-pressed",
      "true"
    );
    expect((await axe(container)).violations).toEqual([]);
  });

  it("OnboardingLockScreen renders setup link and passes axe", async () => {
    const { container } = render(<OnboardingLockScreen />);
    expect(
      screen.getByRole("heading", { name: /Complete the Onboarding Setup/i })
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Go to Onboarding Setup/i })).toHaveAttribute(
      "href",
      "/onboarding"
    );
    expect((await axe(container)).violations).toEqual([]);
  });

  it("HeroStatusBanner renders all risk levels and passes axe", async () => {
    const { container, rerender } = render(
      <HeroStatusBanner
        status={SAMPLE_PLAN.status!}
        doThisNow={SAMPLE_PLAN.do_this_now}
        dataConfidence="high"
      />
    );
    expect(screen.getByText(/high risk/i)).toBeInTheDocument();
    expect(screen.getByText(/Focus: pm25/i)).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /Morning smog spike/i })).toBeInTheDocument();
    expect((await axe(container)).violations).toEqual([]);

    for (const risk of ["low", "moderate", "severe"] as const) {
      rerender(
        <HeroStatusBanner
          status={{ ...SAMPLE_PLAN.status!, risk_level: risk }}
          doThisNow={undefined}
          dataConfidence={undefined}
        />
      );
      expect(screen.getByText(new RegExp(`${risk} risk`, "i"))).toBeInTheDocument();
    }
  });

  it("DashboardHeader handles mobile toggle, language switching, recalibrate state, and passes axe", async () => {
    const onLanguageChange = vi.fn();
    const onRecalibrate = vi.fn();
    const onToggleMobileNav = vi.fn();
    const { container, rerender } = render(
      <DashboardHeader
        mobileNavOpen={false}
        onToggleMobileNav={onToggleMobileNav}
        userProfile={{
          location: "Rohini, Delhi",
          aqi: 185,
          pollutants: { pm25: 102, pm10: 150, no2: 34 },
        }}
        aiPlan={SAMPLE_PLAN}
        language="en"
        onLanguageChange={onLanguageChange}
        isRecalibrating={false}
        onRecalibrate={onRecalibrate}
      />
    );

    expect(screen.getByText("185")).toBeInTheDocument();
    expect(screen.getByText("US AQI")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Open navigation menu/i }));
    expect(onToggleMobileNav).toHaveBeenCalledTimes(1);

    fireEvent.change(screen.getByRole("combobox", { name: /Select preferred language/i }), {
      target: { value: "hi" },
    });
    expect(onLanguageChange).toHaveBeenCalledWith("hi");

    fireEvent.click(screen.getByRole("button", { name: /Recalibrate/i }));
    expect(onRecalibrate).toHaveBeenCalledTimes(1);

    expect((await axe(container)).violations).toEqual([]);

    rerender(
      <DashboardHeader
        mobileNavOpen={true}
        onToggleMobileNav={onToggleMobileNav}
        userProfile={{ location: "Rohini, Delhi", aqi: 185 }}
        aiPlan={SAMPLE_PLAN}
        language="hi"
        onLanguageChange={onLanguageChange}
        isRecalibrating={true}
        onRecalibrate={onRecalibrate}
      />
    );
    expect(screen.getByRole("button", { name: /Recalibrating/i })).toBeDisabled();

    rerender(
      <DashboardHeader
        mobileNavOpen={false}
        onToggleMobileNav={onToggleMobileNav}
        userProfile={{ location: "Delhi", aqi: 150, aqiScale: "NAQI" }}
        aiPlan={null}
        language="en"
        onLanguageChange={onLanguageChange}
        isRecalibrating={false}
        onRecalibrate={onRecalibrate}
      />
    );
    expect(screen.getByText("150")).toBeInTheDocument();
    expect(screen.getByText("NAQI")).toBeInTheDocument();
    expect(screen.getByText("Moderate Risk")).toBeInTheDocument();

    rerender(
      <DashboardHeader
        mobileNavOpen={false}
        onToggleMobileNav={onToggleMobileNav}
        userProfile={{ location: "Seattle", aqi: 150, aqiScale: "US_AQI" }}
        aiPlan={null}
        language="en"
        onLanguageChange={onLanguageChange}
        isRecalibrating={false}
        onRecalibrate={onRecalibrate}
      />
    );
    expect(screen.getByText("150")).toBeInTheDocument();
    expect(screen.getByText("US AQI")).toBeInTheDocument();
    expect(screen.getByText("High Risk")).toBeInTheDocument();
  });

  it("DashboardSidebar switches tabs, handles guest sign-in & sign-out menus, and passes axe", async () => {
    const onSelectTab = vi.fn();
    const onToggleUserMenu = vi.fn();
    const { container, rerender } = render(
      <DashboardSidebar
        activeTab="daily-plan"
        onSelectTab={onSelectTab}
        mobileNavOpen={false}
        onCloseMobileNav={vi.fn()}
        userMenuOpen={true}
        onToggleUserMenu={onToggleUserMenu}
        onCloseUserMenu={vi.fn()}
        isRecalibrating={false}
        onRecalibrate={vi.fn()}
        userProfile={{ location: "Rohini, Delhi" }}
        session={{
          expires: "2026-12-31",
          user: {
            name: "Asha",
            email: "asha@example.com",
            image: "https://lh3.googleusercontent.com/a/avatar",
          },
        }}
      />
    );

    expect(screen.getByRole("button", { name: /Daily Plan/i })).toHaveAttribute(
      "aria-current",
      "page"
    );
    fireEvent.click(screen.getByRole("button", { name: /Action Roadmap/i }));
    expect(onSelectTab).toHaveBeenCalledWith("roadmap");
    fireEvent.click(screen.getByRole("button", { name: /Account menu/i }));
    expect(onToggleUserMenu).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("menuitem", { name: /Sign Out/i }));
    expect(signOutMock).toHaveBeenCalledTimes(1);

    expect((await axe(container)).violations).toEqual([]);

    rerender(
      <DashboardSidebar
        activeTab="roadmap"
        onSelectTab={onSelectTab}
        mobileNavOpen={true}
        onCloseMobileNav={vi.fn()}
        userMenuOpen={true}
        onToggleUserMenu={onToggleUserMenu}
        onCloseUserMenu={vi.fn()}
        isRecalibrating={true}
        onRecalibrate={vi.fn()}
        userProfile={{ location: "" }}
        session={null}
      />
    );
    fireEvent.click(screen.getByRole("menuitem", { name: /Sign In/i }));
    expect(signInMock).toHaveBeenCalledTimes(1);
  });

  it("DailyPlanTab, RoadmapTab, IndoorAirLabTab, SwapsImpactTab, and PlanningAssistTab render and pass axe", async () => {
    const onNavigateTab = vi.fn();
    const onChangeMetric = vi.fn();
    const onHoverHour = vi.fn();
    const { container: c1, rerender: r1 } = render(
      <DailyPlanTab
        aiPlan={SAMPLE_PLAN}
        locationName="Rohini, Delhi"
        hourlyTimeline={SAMPLE_TIMELINE}
        timelineMetric="aqi"
        onChangeMetric={onChangeMetric}
        hoveredHourIdx={0}
        onHoverHour={onHoverHour}
        isLoadingTimeline={false}
        onNavigateTab={onNavigateTab}
      />
    );
    expect(screen.getByText(/Safe Outdoor Window/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /PM2.5/i }));
    expect(onChangeMetric).toHaveBeenCalledWith("pm25");
    fireEvent.click(screen.getByRole("button", { name: /US AQI/i }));
    expect(onChangeMetric).toHaveBeenCalledWith("aqi");
    fireEvent.click(screen.getByRole("button", { name: /View all tips/i }));
    expect(onNavigateTab).toHaveBeenCalledWith("indoor-air-lab");
    fireEvent.click(screen.getByRole("button", { name: /Open Checkable Roadmap/i }));
    expect(onNavigateTab).toHaveBeenCalledWith("roadmap");
    expect((await axe(c1)).violations).toEqual([]);

    r1(
      <DailyPlanTab
        aiPlan={{
          ...SAMPLE_PLAN,
          safe_outdoor_window: {
            available: false,
            start: "",
            end: "",
            reason: "Stagnant boundary layer",
            expected_pm25: 190,
            best_for: [],
          },
          outdoor_window_review: [
            { usual_activity: "Lunch stroll", verdict: "keep", suggestion: "Carry water" },
            { usual_activity: "Dawn sprint", verdict: "cancel", suggestion: "Stay indoors" },
          ],
          daily_routine: [
            {
              period: "afternoon",
              time_range: "12:00 - 16:00",
              risk_level: "moderate",
              instead_of: "",
              do_this: "Short walk",
              why_it_matters: "",
            } as NonNullable<AirPlan["daily_routine"]>[number],
            { ...SAMPLE_PLAN.daily_routine![0], period: "evening", risk_level: "severe" },
            { ...SAMPLE_PLAN.daily_routine![0], period: "night", risk_level: "low" },
          ],
          safety_note: undefined,
        }}
        locationName="Rohini, Delhi"
        hourlyTimeline={SAMPLE_TIMELINE}
        timelineMetric="pm25"
        onChangeMetric={onChangeMetric}
        hoveredHourIdx={null}
        onHoverHour={onHoverHour}
        isLoadingTimeline={true}
        onNavigateTab={onNavigateTab}
      />
    );
    expect(screen.getByText(/No Safe Outdoor Window Today/i)).toBeInTheDocument();
    expect((await axe(c1)).violations).toEqual([]);

    // Legacy safeOutdoorWindow camelCase fallback & default window fallback
    r1(
      <DailyPlanTab
        aiPlan={{
          status: SAMPLE_PLAN.status,
          do_this_now: SAMPLE_PLAN.do_this_now,
          safeOutdoorWindow: {
            startTime: "14:00",
            endTime: "16:30",
            lowestEstimatedPm25: 48,
            reasoning: "Afternoon sun",
          },
          data_confidence: "medium",
        }}
        locationName={undefined}
        hourlyTimeline={[]}
        timelineMetric="aqi"
        onChangeMetric={onChangeMetric}
        hoveredHourIdx={null}
        onHoverHour={onHoverHour}
        isLoadingTimeline={false}
        onNavigateTab={onNavigateTab}
      />
    );
    expect(screen.getByText(/2:00 PM – 4:30 PM/i)).toBeInTheDocument();
    expect(screen.getByText(/Afternoon sun/i)).toBeInTheDocument();

    const onToggleStep = vi.fn();
    const onChangePhaseFilter = vi.fn();
    const { container: c2, rerender: r2 } = render(
      <RoadmapTab
        aiPlan={{
          ...SAMPLE_PLAN,
          roadmap: [
            {
              phase: "now",
              title: "Immediate Setup",
              goal: "Lower indoor PM2.5",
              steps: SAMPLE_PLAN.roadmap![0].steps,
            },
            {
              phase: "today",
              title: "Afternoon Routine",
              goal: "Ventilate safely",
              steps: [
                {
                  id: "",
                  action: "Air bedrooms",
                  when: "15:00",
                  who: "Family",
                  why: "Lower CO2",
                  impact_badge: "",
                  effort: "easy",
                  cost: "free",
                },
              ],
            },
            {
              phase: "this_week",
              title: "Weekly Prep",
              goal: "Stock filters",
              steps: [
                {
                  id: "step-w",
                  action: "Check HEPA indicator",
                  when: "Weekend",
                  who: "Home",
                  why: "Maintain CADR",
                  impact_badge: "",
                  effort: "easy",
                  cost: "low",
                },
              ],
            },
            {
              phase: "this_month",
              title: "Monthly Check",
              goal: "Seal gaps",
              steps: [
                {
                  id: "step-m",
                  action: "Inspect door weatherstrips",
                  when: "Month end",
                  who: "Home",
                  why: "Block infiltration",
                  impact_badge: "",
                  effort: "medium",
                  cost: "low",
                },
              ],
            },
          ],
        }}
        aiEvalMeta={{ modelUsed: "gemini-3.8-flash", updatedAt: "2026-12-05T08:00:00Z" }}
        roadmapCompleted={{}}
        onToggleStep={onToggleStep}
        phaseFilter="all"
        onChangePhaseFilter={onChangePhaseFilter}
        isSavingProgress={false}
        progressSaved={false}
        hasUnsavedProgress={false}
        onSaveProgress={vi.fn()}
      />
    );
    fireEvent.click(screen.getByRole("button", { name: /Today/i }));
    expect(onChangePhaseFilter).toHaveBeenCalledWith("today");
    fireEvent.click(screen.getByText(/Seal balcony door gap/i));
    expect(onToggleStep).toHaveBeenCalled();
    expect((await axe(c2)).violations).toEqual([]);

    r2(
      <RoadmapTab
        aiPlan={{ ...SAMPLE_PLAN, roadmap: [] }}
        aiEvalMeta={null}
        roadmapCompleted={{ "step-1": true }}
        onToggleStep={onToggleStep}
        phaseFilter="now"
        onChangePhaseFilter={onChangePhaseFilter}
        isSavingProgress={true}
        progressSaved={true}
        hasUnsavedProgress={false}
        onSaveProgress={vi.fn()}
      />
    );

    const onToggleChecklist = vi.fn();
    const { container: c3, rerender: r3 } = render(
      <IndoorAirLabTab
        aiPlan={{
          ...SAMPLE_PLAN,
          member_guidance: [
            { ...SAMPLE_PLAN.member_guidance![0], warning_signs: ["Persistent cough"] },
          ],
        }}
        completedChecklist={{ "check-0": true }}
        onToggleChecklist={onToggleChecklist}
        isSavingProgress={false}
        progressSaved={true}
        hasUnsavedProgress={false}
        onSaveProgress={vi.fn()}
      />
    );
    fireEvent.click(screen.getByText(/Run HEPA on medium/i));
    expect(onToggleChecklist).toHaveBeenCalled();
    expect(screen.getByText(/Persistent cough/i)).toBeInTheDocument();
    expect((await axe(c3)).violations).toEqual([]);

    r3(
      <IndoorAirLabTab
        aiPlan={{
          ...SAMPLE_PLAN,
          indoor_air_plan: {
            setup: undefined,
            steps: [{ action: "Wet mop floors", when: "18:00", cost: "free" }],
          } as unknown as AirPlan["indoor_air_plan"],
          commute_plan: undefined,
          member_guidance: [{ ...SAMPLE_PLAN.member_guidance![0], warning_signs: [] }],
        }}
        completedChecklist={{}}
        onToggleChecklist={onToggleChecklist}
        isSavingProgress={false}
        progressSaved={false}
        hasUnsavedProgress={false}
        onSaveProgress={vi.fn()}
      />
    );
    expect((await axe(c3)).violations).toEqual([]);

    const onCopy = vi.fn();
    const { container: c4, rerender: r4 } = render(
      <SwapsImpactTab
        aiPlan={SAMPLE_PLAN}
        userProfile={{
          location: "Delhi",
          pollutants: { pm25: 110, pm10: 190, no2: 45 },
          householdProfile: { commute: "car", vulnerabilities: ["children"] },
        }}
        hourlyTimeline={SAMPLE_TIMELINE}
        copiedNotice={false}
        onCopyCommunityNote={onCopy}
      />
    );
    fireEvent.click(screen.getByRole("button", { name: /Copy Community Note/i }));
    expect(onCopy).toHaveBeenCalled();
    expect(screen.getByText(/Metro \+ EV feeder/i)).toBeInTheDocument();
    expect(screen.getByText(/AI estimate/i)).toBeInTheDocument();
    expect(screen.getByText(/Impact in numbers/i)).toBeInTheDocument();
    expect(screen.getByText(/Awareness estimate, not medical advice/i)).toBeInTheDocument();
    expect(screen.getByText(/≈ 1\.1 cigarettes avoided today/i)).toBeInTheDocument();
    expect(screen.getByText(/56 µg PM2\.5 not inhaled/i)).toBeInTheDocument();
    expect(screen.getByText(/^0 kg CO2e saved$/i)).toBeInTheDocument();
    expect((await axe(c4)).violations).toEqual([]);

    // Forecast-missing case: shows "Forecast unavailable" instead of any number
    r4(
      <SwapsImpactTab
        aiPlan={{ ...SAMPLE_PLAN, sustainable_swaps: undefined }}
        hourlyTimeline={[]}
        copiedNotice={true}
        onCopyCommunityNote={onCopy}
      />
    );
    expect(screen.getByText(/Copied Note!/i)).toBeInTheDocument();
    expect(screen.getByText("Forecast unavailable")).toBeInTheDocument();
    expect(screen.queryByText(/cigarettes avoided today/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/µg PM2\.5 not inhaled/i)).not.toBeInTheDocument();
    expect((await axe(c4)).violations).toEqual([]);

    // Flat-forecast case: before === after => 0 avoided
    r4(
      <SwapsImpactTab
        aiPlan={SAMPLE_PLAN}
        userProfile={{
          location: "Delhi",
          householdProfile: { commute: "wfh", vulnerabilities: ["adult"] },
        }}
        hourlyTimeline={[
          { time: "2026-12-05T10:00", label: "10 AM", aqi: 150, pm25: 80, pm10: 120 },
          { time: "2026-12-05T14:00", label: "2 PM", aqi: 150, pm25: 80, pm10: 120 },
        ]}
        copiedNotice={false}
        onCopyCommunityNote={onCopy}
      />
    );
    expect(screen.getByText(/≈ 0 cigarettes avoided today/i)).toBeInTheDocument();
    expect(screen.getByText(/^0 µg PM2\.5 not inhaled$/i)).toBeInTheDocument();

    r4(
      <SwapsImpactTab
        aiPlan={{ ...SAMPLE_PLAN, sustainable_swaps: [], impact_summary: undefined }}
        copiedNotice={false}
        onCopyCommunityNote={onCopy}
      />
    );

    const onAddTrip = vi.fn();
    const onToggleOpenTrip = vi.fn();
    const onDeleteTrip = vi.fn();
    const { container: c5, rerender: r5 } = render(
      <PlanningAssistTab
        tripSectionRef={{ current: null }}
        userProfile={{ location: "Delhi", coords: { lat: 28.61, lng: 77.2 } }}
        savedTripPlans={[
          {
            _id: "tp-1",
            destinations: [
              {
                name: "Shimla",
                fullName: "Shimla, HP",
                lat: 31.1,
                lng: 77.17,
                usAqi: 38,
                pm25: 10,
                pm10: 18,
                no2: 8,
                ozone: 22,
                categoryLabel: "Good",
              },
            ],
            startDate: "2026-12-15",
            startTime: "08:00",
            endDate: "2026-12-17",
            plan: {
              trip_summary: {
                title: "Shimla Weekend",
                start: "2026-12-15",
                end: "2026-12-17",
                duration_days: 3,
                overall_risk: "low",
                headline: "Clean air mountain escape",
                top_advice: ["Morning walk"],
              },
              places_overview: [],
              days: [],
              alerts: [],
              better_options: [],
              packing_list: [],
              roadmap: [],
              impact_summary: {
                headline: "Minimal PM2.5 exposure",
                estimated_exposure_reduction_pct: 55,
                assumptions_note: "Based on forecast",
              },
              assumptions: [],
              safety_note: "Consult physician if symptomatic.",
              data_confidence: "high",
            },
          },
          {
            _id: "tp-untitled",
            destinations: [
              {
                name: "Nainital",
                fullName: "Nainital, UK",
                lat: 29.38,
                lng: 79.45,
                usAqi: 42,
                pm25: 11,
                pm10: 19,
                no2: 9,
                ozone: 21,
                categoryLabel: "Good",
              },
            ],
            startDate: "2026-12-20",
            startTime: "09:00",
            endDate: "2026-12-21",
          } as unknown as Parameters<typeof PlanningAssistTab>[0]["savedTripPlans"][number],
        ]}
        openTripPlanId="tp-1"
        activeTripPlan={null}
        showPlanningWizard={true}
        isAddingNewTrip={true}
        isGeneratingTripPlan={false}
        tripPlanError={null}
        onAddTripClick={onAddTrip}
        onToggleOpenTrip={onToggleOpenTrip}
        onDeleteTrip={onDeleteTrip}
        onCancelWizard={vi.fn()}
        onSubmitPlan={vi.fn()}
        onProgressSaved={vi.fn()}
        onEditTrip={vi.fn()}
        onCloseTripSection={vi.fn()}
      />
    );
    fireEvent.click(screen.getByRole("button", { name: /Add Trip Plan/i }));
    expect(onAddTrip).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: /^Shimla Weekend/i }));
    expect(onToggleOpenTrip).toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: /Delete Shimla Weekend/i }));
    expect(onDeleteTrip).toHaveBeenCalledWith("tp-1");
    // Delete button inside TripPlanSection triggers onDelete(openTripRecord._id)
    const deleteBtns = screen.getAllByRole("button", { name: /^Delete$/i });
    fireEvent.click(deleteBtns[0]);
    expect(onDeleteTrip).toHaveBeenCalledWith("tp-1");
    expect((await axe(c5)).violations).toEqual([]);

    r5(
      <PlanningAssistTab
        tripSectionRef={{ current: null }}
        userProfile={{ location: "" }}
        savedTripPlans={[]}
        openTripPlanId={null}
        activeTripPlan={null}
        showPlanningWizard={false}
        isAddingNewTrip={false}
        isGeneratingTripPlan={true}
        tripPlanError={null}
        onAddTripClick={onAddTrip}
        onToggleOpenTrip={onToggleOpenTrip}
        onDeleteTrip={onDeleteTrip}
        onCancelWizard={vi.fn()}
        onSubmitPlan={vi.fn()}
        onProgressSaved={vi.fn()}
        onEditTrip={vi.fn()}
        onCloseTripSection={vi.fn()}
      />
    );
  });

  it("DashboardEmptyState, RecalibratingOverlay, and DashboardMainContent render all branches cleanly and pass axe", async () => {
    const onRecalibrate = vi.fn();
    const {
      container: emptyC,
      rerender: rerenderEmpty,
      unmount: unmountEmpty,
    } = render(
      <DashboardEmptyState isLoading={true} isRecalibrating={false} onRecalibrate={onRecalibrate} />
    );
    expect(screen.getByText(/Calibrating VayuPulse AI/i)).toBeInTheDocument();
    expect((await axe(emptyC)).violations).toEqual([]);

    rerenderEmpty(
      <DashboardEmptyState
        isLoading={false}
        isRecalibrating={false}
        onRecalibrate={onRecalibrate}
      />
    );
    fireEvent.click(screen.getByRole("button", { name: /Generate Plan/i }));
    expect(onRecalibrate).toHaveBeenCalledTimes(1);
    unmountEmpty();

    const {
      container: overlayC,
      rerender: rerenderOverlay,
      unmount: unmountOverlay,
    } = render(
      <RecalibratingOverlay
        isRecalibrating={true}
        isGeneratingTripPlan={false}
        isPlanningTab={false}
        locationName="Kochi, India"
      />
    );
    expect(screen.getByText(/Recalibrating Air Quality Plan/i)).toBeInTheDocument();
    const overlayStatus = overlayC.querySelector('[role="status"]');
    expect(overlayStatus).toHaveAttribute("aria-live", "polite");
    expect(overlayStatus).toHaveAttribute("aria-busy", "true");
    expect((await axe(overlayC)).violations).toEqual([]);

    rerenderOverlay(
      <RecalibratingOverlay
        isRecalibrating={false}
        isGeneratingTripPlan={true}
        isPlanningTab={true}
        locationName="Kochi, India"
      />
    );
    expect(screen.getByText(/Building Trip & Outdoor Plan/i)).toBeInTheDocument();
    unmountOverlay();

    const basePlanMock = {
      needsOnboarding: false,
      language: "en" as const,
      setLanguage: vi.fn(),
      userProfile: { location: "Kochi, India", coords: { lat: 9.93, lng: 76.26 } },
      setUserProfile: vi.fn(),
      aiPlan: SAMPLE_PLAN,
      aiEvalMeta: { modelUsed: "gemini-2.5-flash" },
      roadmapCompleted: {},
      setRoadmapCompleted: vi.fn(),
      completedChecklist: {},
      setCompletedChecklist: vi.fn(),
      isSavingProgress: false,
      progressSaved: false,
      hasUnsavedProgress: false,
      setHasUnsavedProgress: vi.fn(),
      setProgressSaved: vi.fn(),
      isLoading: false,
      isRecalibrating: false,
      handleSaveProgress: vi.fn(),
      handleRecalibratePlan: vi.fn(),
      activeTripPlan: null,
      setActiveTripPlan: vi.fn(),
      savedTripPlans: [],
      setSavedTripPlans: vi.fn(),
      openTripPlanId: null,
      setOpenTripPlanId: vi.fn(),
      isGeneratingTripPlan: false,
      tripPlanError: null,
      setTripPlanError: vi.fn(),
      submitTripPlan: vi.fn(async () => ({ ok: true as const })),
      deleteTripPlan: vi.fn(async () => {}),
    };
    const baseAqMock = {
      hourlyTimeline: SAMPLE_TIMELINE,
      timelineMetric: "aqi" as const,
      setTimelineMetric: vi.fn(),
      hoveredHourIdx: null,
      setHoveredHourIdx: vi.fn(),
      isLoadingTimeline: false,
      fetch12HrTimeline: vi.fn(async () => {}),
      liveTelemetrySyncedRef: { current: false },
    };

    const makeUi = (
      activeTab:
        "daily-plan" | "roadmap" | "indoor-air-lab" | "sustainable-swaps" | "planning-assist"
    ) => ({
      activeTab,
      setActiveTab: vi.fn(),
      mobileNavOpen: false,
      setMobileNavOpen: vi.fn(),
      userMenuOpen: false,
      setUserMenuOpen: vi.fn(),
      roadmapPhaseFilter: "all" as const,
      setRoadmapPhaseFilter: vi.fn(),
      copiedNotice: false,
      copyCommunityNote: vi.fn(),
      clearClientStorage: vi.fn(),
    });

    const { rerender: rerenderMain } = render(
      <DashboardMainContent
        tripSectionRef={{ current: null }}
        ui={makeUi("daily-plan")}
        plan={basePlanMock}
        aq={baseAqMock}
        chatState={initialChatState}
        chatDispatch={vi.fn()}
        onSubmitTripPlan={vi.fn(async () => {})}
      />
    );
    expect(screen.getByText(/Safe Outdoor Window/i)).toBeInTheDocument();

    for (const tab of [
      "roadmap",
      "indoor-air-lab",
      "sustainable-swaps",
      "planning-assist",
    ] as const) {
      rerenderMain(
        <DashboardMainContent
          tripSectionRef={{ current: null }}
          ui={makeUi(tab)}
          plan={basePlanMock}
          aq={baseAqMock}
          chatState={initialChatState}
          chatDispatch={vi.fn()}
          onSubmitTripPlan={vi.fn(async () => {})}
        />
      );
    }
    expect(screen.getByText(/Trip & Outdoor Planning Assist/i)).toBeInTheDocument();

    rerenderMain(
      <DashboardMainContent
        tripSectionRef={{ current: null }}
        ui={makeUi("daily-plan")}
        plan={{ ...basePlanMock, aiPlan: null }}
        aq={baseAqMock}
        chatState={initialChatState}
        chatDispatch={vi.fn()}
        onSubmitTripPlan={vi.fn(async () => {})}
      />
    );
    expect(screen.getByText(/Welcome to VayuPulse/i)).toBeInTheDocument();
  });

  it("DailyRoutineGrid shows PM2.5 savings when forecast is present and renders nothing when forecast is missing", () => {
    const routine = SAMPLE_PLAN.daily_routine![0];
    const { rerender } = render(
      <DailyRoutineGrid
        routines={[routine]}
        hourlyTimeline={SAMPLE_TIMELINE}
        cleanWindowPm25={58}
      />
    );
    expect(screen.getByText(/~35% lower peak dose/i)).toBeInTheDocument();
    expect(screen.getByText(/Avoids peak inversion smog/i)).toBeInTheDocument();
    expect(screen.getByText("Shifting this saves ≈ 66 µg PM2.5")).toBeInTheDocument();

    rerender(
      <DailyRoutineGrid
        routines={[
          {
            ...routine,
            period: "evening",
            time_range: "5:00 PM - 7:00 PM",
            impact: undefined,
          } as unknown as NonNullable<AirPlan["daily_routine"]>[number],
        ]}
        hourlyTimeline={[]}
        cleanWindowPm25={58}
        vulnerabilities={["children"]}
      />
    );
    expect(screen.queryByText(/Shifting this saves/i)).not.toBeInTheDocument();
    expect(screen.getByText(/Avoids peak inversion smog/i)).toBeInTheDocument();

    rerender(
      <DailyRoutineGrid
        routines={[
          {
            ...routine,
            period: "afternoon",
            time_range: "1:00 PM - 3:00 PM",
          },
        ]}
        hourlyTimeline={[{ time: "2026-12-05T14:00", label: "2 PM", aqi: 90, pm25: 50, pm10: 80 }]}
        cleanWindowPm25={58}
      />
    );
    expect(screen.queryByText(/Shifting this saves/i)).not.toBeInTheDocument();

    rerender(
      <DailyRoutineGrid
        routines={[
          {
            ...routine,
            period: "evening",
            time_range: "5:30 PM - 7:30 PM",
          },
        ]}
        hourlyTimeline={[
          { time: "2026-12-05T18:00", label: "6 PM", aqi: 180, pm25: 108, pm10: 140 },
        ]}
        cleanWindowPm25={58}
        vulnerabilities={["seniors"]}
      />
    );
    expect(screen.getByText("Shifting this saves ≈ 45 µg PM2.5")).toBeInTheDocument();
  });

  it("SwapsImpactTab What-If toggles recompute numbers client-side with before/after diff, aria-live updates, and pass axe", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    const { container } = render(
      <SwapsImpactTab
        aiPlan={SAMPLE_PLAN}
        userProfile={{
          location: "Delhi",
          pollutants: { pm25: 110, pm10: 190, no2: 45 },
          householdProfile: { commute: "two_wheeler", vulnerabilities: ["adult"] },
        }}
        hourlyTimeline={SAMPLE_TIMELINE}
        copiedNotice={false}
        onCopyCommunityNote={vi.fn()}
      />
    );

    expect(screen.getByText(/What if I\.\.\./i)).toBeInTheDocument();
    const purifierSwitch = screen.getByRole("switch", { name: /run purifier at night/i });
    const cleanWindowSwitch = screen.getByRole("switch", {
      name: /shift outdoor activity to the clean window/i,
    });
    const metroSwitch = screen.getByRole("switch", { name: /take metro instead of car/i });

    expect(purifierSwitch).toHaveAttribute("aria-checked", "false");
    expect(cleanWindowSwitch).toHaveAttribute("aria-checked", "false");
    expect(metroSwitch).toHaveAttribute("aria-checked", "false");

    const liveRegion = container.querySelector('[aria-live="polite"].sr-only');
    expect(liveRegion).toHaveTextContent(/Showing baseline daily impact numbers/i);

    fireEvent.click(purifierSwitch);
    expect(purifierSwitch).toHaveAttribute("aria-checked", "true");
    expect(screen.getByText(/Before → After:/i)).toBeInTheDocument();
    expect(liveRegion).toHaveTextContent(/Simulated impact:/i);

    fireEvent.click(cleanWindowSwitch);
    fireEvent.click(metroSwitch);
    expect(cleanWindowSwitch).toHaveAttribute("aria-checked", "true");
    expect(metroSwitch).toHaveAttribute("aria-checked", "true");
    expect(screen.getByText(/^0\.4 kg CO2e saved$/i)).toBeInTheDocument();
    expect(fetchSpy).not.toHaveBeenCalled();

    expect((await axe(container)).violations).toEqual([]);
    vi.unstubAllGlobals();
  });

  it("SwapsImpactTab regression: commute 'car' starts at 0 baseline CO2e and metro toggle yields co2eSavedKg(10, 'car', 'metro') exactly once", () => {
    render(
      <SwapsImpactTab
        aiPlan={SAMPLE_PLAN}
        userProfile={{
          location: "Delhi",
          householdProfile: { commute: "car", vulnerabilities: ["adult"] },
        }}
        hourlyTimeline={SAMPLE_TIMELINE}
        copiedNotice={false}
        onCopyCommunityNote={vi.fn()}
      />
    );

    expect(screen.getByText(/^0 kg CO2e saved$/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("switch", { name: /take metro instead of car/i }));
    expect(screen.getByText(/^1\.4 kg CO2e saved$/i)).toBeInTheDocument();
    expect(screen.getByText(/0 → 1\.4 kg CO2e \(\+1\.4 kg\)/i)).toBeInTheDocument();
  });

  it("HourlyForecastChart skips missing values, shows AQI scale label, and renders unavailable message when no valid metric values exist", () => {
    const { rerender } = render(
      <HourlyForecastChart
        locationName="Delhi"
        hourlyTimeline={[
          { time: "2026-12-05T10:00", label: "10 AM", aqi: Number.NaN, pm25: 50, pm10: Number.NaN },
          {
            time: "2026-12-05T14:00",
            label: "2 PM",
            aqi: 120,
            scale: "US_AQI",
            pm25: 45,
            pm10: 80,
          },
        ]}
        timelineMetric="aqi"
        onChangeMetric={vi.fn()}
        hoveredHourIdx={null}
        onHoverHour={vi.fn()}
        isLoading={false}
      />
    );
    expect(screen.getAllByText("US AQI 120").length).toBeGreaterThanOrEqual(1);

    rerender(
      <HourlyForecastChart
        locationName="Delhi"
        hourlyTimeline={[
          {
            time: "2026-12-05T14:00",
            label: "Now",
            isNow: true,
            aqi: 150,
            scale: "NAQI",
            pm25: 75,
            pm10: 120,
          },
        ]}
        timelineMetric="aqi"
        onChangeMetric={vi.fn()}
        hoveredHourIdx={null}
        onHoverHour={vi.fn()}
        isLoading={false}
      />
    );
    expect(screen.getAllByText("NAQI 150").length).toBeGreaterThanOrEqual(1);

    rerender(
      <HourlyForecastChart
        locationName="Delhi"
        hourlyTimeline={[
          {
            time: "2026-12-05T10:00",
            label: "10 AM",
            aqi: Number.NaN,
            pm25: Number.NaN,
            pm10: Number.NaN,
          },
        ]}
        timelineMetric="pm25"
        onChangeMetric={vi.fn()}
        hoveredHourIdx={null}
        onHoverHour={vi.fn()}
        isLoading={false}
      />
    );
    expect(screen.getByText(/12-hour forecast unavailable right now\./i)).toBeInTheDocument();
  });

  it("LangSync sets documentElement.lang to 'hi' when switched to Hindi and restores 'en' when switched back", () => {
    document.documentElement.lang = "en";
    function Harness() {
      const [language, setLanguage] = React.useState<"en" | "hi" | "ta" | "te" | "ml" | "kn">("en");
      return (
        <>
          <LangSync language={language} />
          <DashboardHeader
            mobileNavOpen={false}
            onToggleMobileNav={vi.fn()}
            userProfile={{ location: "Delhi", aqi: 150, aqiScale: "NAQI" }}
            aiPlan={SAMPLE_PLAN}
            language={language}
            onLanguageChange={setLanguage}
            isRecalibrating={false}
            onRecalibrate={vi.fn()}
          />
        </>
      );
    }

    render(<Harness />);
    expect(document.documentElement.lang).toBe("en");

    const select = screen.getByRole("combobox", { name: /Select preferred language/i });
    fireEvent.change(select, { target: { value: "hi" } });
    expect(document.documentElement.lang).toBe("hi");

    fireEvent.change(select, { target: { value: "en" } });
    expect(document.documentElement.lang).toBe("en");
  });

  it("plan section containers add lang attribute only when language is not 'en'", () => {
    const { container, rerender } = render(
      <>
        <HeroStatusBanner
          status={SAMPLE_PLAN.status!}
          doThisNow={SAMPLE_PLAN.do_this_now}
          dataConfidence="high"
          language="hi"
        />
        <DailyPlanTab
          aiPlan={SAMPLE_PLAN}
          locationName="Delhi"
          hourlyTimeline={SAMPLE_TIMELINE}
          timelineMetric="aqi"
          onChangeMetric={vi.fn()}
          hoveredHourIdx={null}
          onHoverHour={vi.fn()}
          isLoadingTimeline={false}
          onNavigateTab={vi.fn()}
          language="hi"
        />
        <RoadmapTab
          aiPlan={SAMPLE_PLAN}
          aiEvalMeta={null}
          roadmapCompleted={{}}
          onToggleStep={vi.fn()}
          phaseFilter="all"
          onChangePhaseFilter={vi.fn()}
          isSavingProgress={false}
          progressSaved={false}
          hasUnsavedProgress={false}
          onSaveProgress={vi.fn()}
          language="hi"
        />
        <IndoorAirLabTab
          aiPlan={SAMPLE_PLAN}
          completedChecklist={{}}
          onToggleChecklist={vi.fn()}
          isSavingProgress={false}
          progressSaved={false}
          hasUnsavedProgress={false}
          onSaveProgress={vi.fn()}
          language="hi"
        />
        <SwapsImpactTab
          aiPlan={SAMPLE_PLAN}
          userProfile={{ location: "Delhi", householdProfile: { commute: "car" } }}
          hourlyTimeline={SAMPLE_TIMELINE}
          copiedNotice={false}
          onCopyCommunityNote={vi.fn()}
          language="hi"
        />
      </>
    );

    expect(container.querySelectorAll('[lang="hi"]').length).toBe(5);

    rerender(
      <>
        <HeroStatusBanner
          status={SAMPLE_PLAN.status!}
          doThisNow={SAMPLE_PLAN.do_this_now}
          dataConfidence="high"
          language="en"
        />
        <DailyPlanTab
          aiPlan={SAMPLE_PLAN}
          locationName="Delhi"
          hourlyTimeline={SAMPLE_TIMELINE}
          timelineMetric="aqi"
          onChangeMetric={vi.fn()}
          hoveredHourIdx={null}
          onHoverHour={vi.fn()}
          isLoadingTimeline={false}
          onNavigateTab={vi.fn()}
          language="en"
        />
        <RoadmapTab
          aiPlan={SAMPLE_PLAN}
          aiEvalMeta={null}
          roadmapCompleted={{}}
          onToggleStep={vi.fn()}
          phaseFilter="all"
          onChangePhaseFilter={vi.fn()}
          isSavingProgress={false}
          progressSaved={false}
          hasUnsavedProgress={false}
          onSaveProgress={vi.fn()}
          language="en"
        />
        <IndoorAirLabTab
          aiPlan={SAMPLE_PLAN}
          completedChecklist={{}}
          onToggleChecklist={vi.fn()}
          isSavingProgress={false}
          progressSaved={false}
          hasUnsavedProgress={false}
          onSaveProgress={vi.fn()}
          language="en"
        />
        <SwapsImpactTab
          aiPlan={SAMPLE_PLAN}
          userProfile={{ location: "Delhi", householdProfile: { commute: "car" } }}
          hourlyTimeline={SAMPLE_TIMELINE}
          copiedNotice={false}
          onCopyCommunityNote={vi.fn()}
          language="en"
        />
      </>
    );

    expect(container.querySelectorAll("[lang]").length).toBe(0);
  });

  it("HourlyForecastChart renders an accessible sr-only data table matching chart rows and passes axe", async () => {
    const timeline: HourlyTimelinePoint[] = [
      {
        time: "2026-12-05T10:00",
        label: "Now",
        isNow: true,
        aqi: 150,
        scale: "NAQI",
        pm25: 75,
        pm10: 120,
      },
      {
        time: "2026-12-05T11:00",
        label: "11 AM",
        aqi: 110,
        scale: "US_AQI",
        pm25: 42,
        pm10: 78,
      },
      {
        time: "2026-12-05T12:00",
        label: "12 PM",
        aqi: 95,
        scale: "US_AQI",
        pm25: 34,
        pm10: 60,
      },
    ];
    const { container } = render(
      <HourlyForecastChart
        locationName="Jaipur, India"
        hourlyTimeline={timeline}
        timelineMetric="aqi"
        onChangeMetric={vi.fn()}
        hoveredHourIdx={null}
        onHoverHour={vi.fn()}
        isLoading={false}
      />
    );

    const svg = screen.getByRole("img", {
      name: /12-hour air quality forecast for Jaipur\./i,
    });
    expect(svg).toBeInTheDocument();

    const table = container.querySelector("table.sr-only");
    expect(table).toBeInTheDocument();
    expect(table?.querySelector("caption")).toHaveTextContent(
      "Hourly air quality forecast for Jaipur"
    );

    const colHeaders = Array.from(table?.querySelectorAll('thead th[scope="col"]') ?? []).map(
      (th) => th.textContent
    );
    expect(colHeaders).toEqual(["Time", "AQI", "PM2.5"]);

    const rows = table?.querySelectorAll("tbody tr") ?? [];
    expect(rows).toHaveLength(timeline.length);
    expect(rows[0]).toHaveTextContent("NowNAQI 15075 µg/m³");
    expect(rows[1]).toHaveTextContent("11 AMUS AQI 11042 µg/m³");

    expect((await axe(container)).violations).toEqual([]);
  });

  it("switching dashboard tabs via userEvent updates document.title and focuses the new tab h1 without stealing initial focus", async () => {
    document.title = "VayuPulse – Initial";
    const user = userEvent.setup();

    function TabNavigationHarness() {
      const ui = useDashboardUi();
      const planMock = {
        needsOnboarding: false,
        language: "en" as const,
        setLanguage: vi.fn(),
        userProfile: { location: "Kochi, India", coords: { lat: 9.93, lng: 76.26 } },
        setUserProfile: vi.fn(),
        aiPlan: SAMPLE_PLAN,
        aiEvalMeta: null,
        roadmapCompleted: {},
        setRoadmapCompleted: vi.fn(),
        completedChecklist: {},
        setCompletedChecklist: vi.fn(),
        isSavingProgress: false,
        progressSaved: false,
        hasUnsavedProgress: false,
        setHasUnsavedProgress: vi.fn(),
        setProgressSaved: vi.fn(),
        isLoading: false,
        isRecalibrating: false,
        handleSaveProgress: vi.fn(),
        handleRecalibratePlan: vi.fn(),
        activeTripPlan: null,
        setActiveTripPlan: vi.fn(),
        savedTripPlans: [],
        setSavedTripPlans: vi.fn(),
        openTripPlanId: null,
        setOpenTripPlanId: vi.fn(),
        isGeneratingTripPlan: false,
        tripPlanError: null,
        setTripPlanError: vi.fn(),
        submitTripPlan: vi.fn(async () => ({ ok: true as const })),
        deleteTripPlan: vi.fn(async () => {}),
      };
      const aqMock = {
        hourlyTimeline: SAMPLE_TIMELINE,
        timelineMetric: "aqi" as const,
        setTimelineMetric: vi.fn(),
        hoveredHourIdx: null,
        setHoveredHourIdx: vi.fn(),
        isLoadingTimeline: false,
        fetch12HrTimeline: vi.fn(async () => {}),
        liveTelemetrySyncedRef: { current: false },
      };

      return (
        <>
          <DashboardSidebar
            activeTab={ui.activeTab}
            onSelectTab={ui.setActiveTab}
            mobileNavOpen={ui.mobileNavOpen}
            onCloseMobileNav={() => ui.setMobileNavOpen(false)}
            userMenuOpen={ui.userMenuOpen}
            onToggleUserMenu={() => ui.setUserMenuOpen((prev) => !prev)}
            onCloseUserMenu={() => ui.setUserMenuOpen(false)}
            isRecalibrating={false}
            onRecalibrate={vi.fn()}
            userProfile={planMock.userProfile}
            session={null}
          />
          <main id="main-content" tabIndex={-1}>
            <DashboardMainContent
              tripSectionRef={{ current: null }}
              ui={ui}
              plan={planMock}
              aq={aqMock}
              chatState={initialChatState}
              chatDispatch={vi.fn()}
              onSubmitTripPlan={vi.fn(async () => {})}
            />
          </main>
        </>
      );
    }

    render(<TabNavigationHarness />);
    expect(document.activeElement).toBe(document.body);
    expect(document.title).toBe("VayuPulse – Initial");

    await user.click(screen.getByRole("button", { name: /Action Roadmap/i }));
    expect(document.title).toBe("Action Roadmap – VayuPulse");
    const roadmapHeading = document.getElementById("tab-heading-roadmap");
    expect(roadmapHeading).not.toBeNull();
    expect(document.activeElement).toBe(roadmapHeading);
    expect(roadmapHeading).toHaveAttribute("tabindex", "-1");

    await user.click(screen.getByRole("button", { name: /Family & Home/i }));
    expect(document.title).toBe("Family & Home – VayuPulse");
    const indoorHeading = document.getElementById("tab-heading-indoor-air-lab");
    expect(indoorHeading).not.toBeNull();
    expect(document.activeElement).toBe(indoorHeading);
    expect(indoorHeading).toHaveAttribute("tabindex", "-1");

    await user.click(screen.getByRole("button", { name: /Swaps & Impact/i }));
    expect(document.title).toBe("Swaps & Impact – VayuPulse");
    const swapsHeading = document.getElementById("tab-heading-sustainable-swaps");
    expect(swapsHeading).not.toBeNull();
    expect(document.activeElement).toBe(swapsHeading);
    expect(swapsHeading).toHaveAttribute("tabindex", "-1");

    await user.click(screen.getByRole("button", { name: /Planning Assist/i }));
    expect(document.title).toBe("Planning Assist – VayuPulse");
    const planningHeading = screen.getByRole("heading", {
      level: 1,
      name: /Trip & Outdoor Planning Assist/i,
    });
    expect(document.activeElement).toBe(planningHeading);
    expect(planningHeading).toHaveAttribute("tabindex", "-1");

    await user.click(screen.getByRole("button", { name: /Daily Plan/i }));
    expect(document.title).toBe("Daily Plan – VayuPulse");
    const dailyHeading = document.getElementById("tab-heading-daily-plan");
    expect(dailyHeading).not.toBeNull();
    expect(document.activeElement).toBe(dailyHeading);
    expect(dailyHeading).toHaveAttribute("tabindex", "-1");
  });

  it("DashboardHeader mute toggle flips aria-pressed and muted state skips AudioContext", async () => {
    window.localStorage.clear();
    const audioCtxSpy = vi.fn();
    const originalAudioContext = window.AudioContext;
    window.AudioContext = audioCtxSpy as unknown as typeof AudioContext;

    try {
      const user = userEvent.setup();
      const { unmount } = render(
        <DashboardHeader
          mobileNavOpen={false}
          onToggleMobileNav={vi.fn()}
          userProfile={{ location: "Delhi", aqi: 120 }}
          aiPlan={SAMPLE_PLAN}
          language="en"
          onLanguageChange={vi.fn()}
          isRecalibrating={false}
          onRecalibrate={vi.fn()}
        />
      );

      const muteBtn = screen.getByRole("button", { name: /Mute notification sounds/i });
      expect(muteBtn).toHaveAttribute("aria-pressed", "false");
      expect(isSoundEnabled()).toBe(true);

      await user.click(muteBtn);
      expect(muteBtn).toHaveAttribute("aria-pressed", "true");
      expect(muteBtn).toHaveAccessibleName("Unmute notification sounds");
      expect(isSoundEnabled()).toBe(false);

      playAiResponseSound();
      expect(audioCtxSpy).not.toHaveBeenCalled();

      unmount();

      // Also verify prefers-reduced-motion defaults sound to off when no preference is stored
      window.localStorage.clear();
      const origMatchMedia = window.matchMedia;
      window.matchMedia = vi.fn().mockImplementation((query: string) => ({
        matches: query === "(prefers-reduced-motion: reduce)",
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      }));
      try {
        expect(isSoundEnabled()).toBe(false);
        playAiResponseSound();
        expect(audioCtxSpy).not.toHaveBeenCalled();
      } finally {
        window.matchMedia = origMatchMedia;
      }

      setSoundEnabled(true);
    } finally {
      window.AudioContext = originalAudioContext;
      window.localStorage.clear();
    }
  });

  it("GuestModeBanner explains sign-in benefits, triggers Google sign-in, and passes axe", async () => {
    signInMock.mockClear();
    const user = userEvent.setup();
    const { container } = render(<GuestModeBanner />);

    expect(screen.getByRole("region", { name: /Guest mode notice/i })).toBeInTheDocument();
    expect(
      screen.getByText(/saved progress, trip plans, auto-updates, and chat history/i)
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Sign in with Google/i }));
    expect(signInMock).toHaveBeenCalledWith("google", { callbackUrl: "/auth-check" });
    expect((await axe(container)).violations).toEqual([]);
  });

  it("HeroStatusBanner shows rule-based fallback label when source is rule-based", async () => {
    const { container } = render(
      <HeroStatusBanner
        status={SAMPLE_PLAN.status!}
        doThisNow={SAMPLE_PLAN.do_this_now}
        dataConfidence="medium"
        source="rule-based"
      />
    );
    expect(screen.getByText("Rule-based guidance: AI is unavailable")).toBeInTheDocument();
    expect((await axe(container)).violations).toEqual([]);
  });

  it("SwapsImpactTab rejects what-if cleanWindow toggle when Do-No-Harm guard detects higher exposure", async () => {
    const user = userEvent.setup();
    const unsafePlan: AirPlan = {
      ...SAMPLE_PLAN,
      safe_outdoor_window: {
        available: true,
        start: "14:00",
        end: "16:00",
        reason: "Afternoon",
        expected_pm25: 160,
        best_for: ["Walk"],
      },
    };
    const { container } = render(
      <SwapsImpactTab
        aiPlan={unsafePlan}
        userProfile={{
          location: "Delhi",
          pollutants: { pm25: 80, pm10: 120, no2: 30 },
          householdProfile: { commute: "car", vulnerabilities: ["young_children", "asthma"] },
        }}
        hourlyTimeline={SAMPLE_TIMELINE}
        copiedNotice={false}
        onCopyCommunityNote={vi.fn()}
      />
    );

    const cleanWindowSwitch = screen.getByRole("switch", {
      name: /shift outdoor activity to the clean window/i,
    });
    await user.click(cleanWindowSwitch);
    expect(cleanWindowSwitch).toHaveAttribute("aria-checked", "false");
    expect(screen.getByText(/Do-no-harm guard/i)).toBeInTheDocument();
    expect((await axe(container)).violations).toEqual([]);
  });

  it("DashboardSidebar profile menu supports Download my data and accessible Delete my data dialog", async () => {
    signOutMock.mockClear();
    const user = userEvent.setup();
    const origFetch = globalThis.fetch;
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/api/user/export")) {
        return new Response(JSON.stringify({ user: { email: "u@example.com" } }), { status: 200 });
      }
      return new Response(JSON.stringify({ success: true, deleted: true }), { status: 200 });
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    const origCreateObjectUrl = URL.createObjectURL;
    const origRevokeObjectUrl = URL.revokeObjectURL;
    URL.createObjectURL = vi.fn(() => "blob:mock-export");
    URL.revokeObjectURL = vi.fn();

    localStorage.setItem("vayupulse_active_plan", "1");
    localStorage.setItem("vayupulse_user_profile", "2");
    localStorage.setItem("vayupulse_progress", "3");

    try {
      function SidebarHarness() {
        const [menuOpen, setMenuOpen] = React.useState(false);
        return (
          <DashboardSidebar
            activeTab="daily-plan"
            onSelectTab={vi.fn()}
            mobileNavOpen={false}
            onCloseMobileNav={vi.fn()}
            userMenuOpen={menuOpen}
            onToggleUserMenu={() => setMenuOpen((p) => !p)}
            onCloseUserMenu={() => setMenuOpen(false)}
            isRecalibrating={false}
            onRecalibrate={vi.fn()}
            userProfile={{ location: "Delhi" }}
            session={{ user: { name: "Test User", email: "u@example.com" }, expires: "2099-01-01" }}
          />
        );
      }

      const { container } = render(<SidebarHarness />);
      const menuTrigger = screen.getByRole("button", { name: /Account menu/i });

      await user.click(menuTrigger);
      await user.click(screen.getByRole("menuitem", { name: /Download my data/i }));
      expect(fetchMock).toHaveBeenCalledWith("/api/user/export", { cache: "no-store" });

      await user.click(menuTrigger);
      await user.click(screen.getByRole("menuitem", { name: /Delete my data/i }));

      const dialog = screen.getByRole("dialog");
      expect(dialog).toHaveAttribute("aria-modal", "true");
      expect(document.activeElement).toBe(screen.getByRole("button", { name: /^Cancel$/i }));
      expect((await axe(container)).violations).toEqual([]);

      // Focus trap wraps Tab and Shift+Tab
      await user.tab();
      expect(document.activeElement).toBe(
        screen.getByRole("button", { name: /^Delete my data$/i })
      );
      await user.tab();
      expect(document.activeElement).toBe(screen.getByRole("button", { name: /^Cancel$/i }));

      // Escape closes dialog and returns focus to trigger (from Cancel and from Confirm)
      await user.keyboard("{Escape}");
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      expect(document.activeElement).toBe(menuTrigger);

      // Re-open, Tab to Confirm button, press Escape -> closes and returns focus to trigger
      await user.click(menuTrigger);
      await user.click(screen.getByRole("menuitem", { name: /Delete my data/i }));
      await user.tab();
      expect(document.activeElement).toBe(
        screen.getByRole("button", { name: /^Delete my data$/i })
      );
      await user.keyboard("{Escape}");
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      expect(document.activeElement).toBe(menuTrigger);

      // Re-open and confirm deletion
      await user.click(menuTrigger);
      await user.click(screen.getByRole("menuitem", { name: /Delete my data/i }));
      await user.click(screen.getByRole("button", { name: /^Delete my data$/i }));

      expect(fetchMock).toHaveBeenCalledWith(
        "/api/user/account",
        expect.objectContaining({ method: "DELETE" })
      );
      expect(localStorage.getItem("vayupulse_active_plan")).toBeNull();
      expect(signOutMock).toHaveBeenCalledWith({ callbackUrl: "/" });
    } finally {
      globalThis.fetch = origFetch;
      URL.createObjectURL = origCreateObjectUrl;
      URL.revokeObjectURL = origRevokeObjectUrl;
      localStorage.clear();
    }
  });

  it("renders medical-advice disclaimer in DashboardFooter and DailyPlanTab fallback when safety_note is absent", async () => {
    const { container: footerContainer } = render(<DashboardFooter />);
    expect(
      screen.getByText(/Guidance is for awareness only and is not medical advice\./i)
    ).toBeInTheDocument();
    expect((await axe(footerContainer)).violations).toEqual([]);

    const { safety_note: _omitted, ...planWithoutNote } = SAMPLE_PLAN;
    void _omitted;
    const { container: planContainer } = render(
      <DailyPlanTab
        aiPlan={planWithoutNote}
        locationName="Delhi"
        hourlyTimeline={SAMPLE_TIMELINE}
        timelineMetric="aqi"
        onChangeMetric={vi.fn()}
        hoveredHourIdx={null}
        onHoverHour={vi.fn()}
        isLoadingTimeline={false}
        onNavigateTab={vi.fn()}
      />
    );
    expect(
      screen.getAllByText(/Guidance is for awareness only and is not medical advice\./i).length
    ).toBeGreaterThanOrEqual(1);
    expect((await axe(planContainer)).violations).toEqual([]);
  });
});
