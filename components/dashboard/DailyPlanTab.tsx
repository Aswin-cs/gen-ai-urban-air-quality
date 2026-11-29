"use client";

import type { DashboardTab } from "@/hooks/useDashboardUi";
import { getContentLangAttr, type SupportedLanguage } from "@/lib/validation";
import type { AirPlan, HourlyTimelinePoint } from "@/types/airPlan";
import DailyRoutineGrid from "./DailyRoutineGrid";
import ExposureProtectionSidebar from "./ExposureProtectionSidebar";
import SafeOutdoorWindowCard from "./SafeOutdoorWindowCard";

interface DailyPlanTabProps {
  aiPlan: AirPlan;
  locationName?: string;
  hourlyTimeline: HourlyTimelinePoint[];
  timelineMetric: "aqi" | "pm25";
  onChangeMetric: (metric: "aqi" | "pm25") => void;
  hoveredHourIdx: number | null;
  onHoverHour: (idx: number | null) => void;
  isLoadingTimeline: boolean;
  onNavigateTab: (tab: DashboardTab) => void;
  vulnerabilities?: string[];
  language?: SupportedLanguage;
}

export default function DailyPlanTab({
  aiPlan,
  locationName,
  hourlyTimeline,
  timelineMetric,
  onChangeMetric,
  hoveredHourIdx,
  onHoverHour,
  isLoadingTimeline,
  onNavigateTab,
  vulnerabilities,
  language,
}: DailyPlanTabProps) {
  return (
    <section
      lang={getContentLangAttr(language)}
      className="flex flex-col gap-6 w-full animate-fade-in"
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 w-full items-stretch">
        <SafeOutdoorWindowCard
          aiPlan={aiPlan}
          locationName={locationName}
          hourlyTimeline={hourlyTimeline}
          timelineMetric={timelineMetric}
          onChangeMetric={onChangeMetric}
          hoveredHourIdx={hoveredHourIdx}
          onHoverHour={onHoverHour}
          isLoadingTimeline={isLoadingTimeline}
        />
        <ExposureProtectionSidebar aiPlan={aiPlan} onNavigateTab={onNavigateTab} />
      </div>

      <DailyRoutineGrid
        routines={aiPlan?.daily_routine || []}
        hourlyTimeline={hourlyTimeline}
        cleanWindowPm25={
          aiPlan?.safe_outdoor_window?.expected_pm25 ??
          aiPlan?.safeOutdoorWindow?.lowestEstimatedPm25
        }
        vulnerabilities={vulnerabilities}
      />

      {aiPlan?.safety_note && (
        <div className="p-4 rounded-2xl bg-error-container/40 border border-error/20 flex items-start gap-3 text-xs text-on-surface">
          <span
            aria-hidden="true"
            className="material-symbols-outlined text-error text-xl shrink-0"
          >
            medical_services
          </span>
          <p className="leading-relaxed">{aiPlan.safety_note}</p>
        </div>
      )}
    </section>
  );
}
