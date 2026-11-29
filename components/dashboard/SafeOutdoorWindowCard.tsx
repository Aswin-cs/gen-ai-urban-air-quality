"use client";

import HourlyForecastChart from "./HourlyForecastChart";
import { formatTimeTo12Hour } from "@/lib/airQuality";
import type { AirPlan, HourlyTimelinePoint } from "@/types/airPlan";

interface SafeOutdoorWindowCardProps {
  aiPlan: AirPlan;
  locationName?: string;
  hourlyTimeline: HourlyTimelinePoint[];
  timelineMetric: "aqi" | "pm25";
  onChangeMetric: (metric: "aqi" | "pm25") => void;
  hoveredHourIdx: number | null;
  onHoverHour: (idx: number | null) => void;
  isLoadingTimeline: boolean;
}

function resolveWindowText(aiPlan: AirPlan | null): string {
  const modern = aiPlan?.safe_outdoor_window;
  if (modern) {
    return modern.available
      ? `${formatTimeTo12Hour(modern.start)} – ${formatTimeTo12Hour(modern.end)}`
      : "No Safe Outdoor Window Today";
  }
  const start = formatTimeTo12Hour(aiPlan?.safeOutdoorWindow?.startTime) || "1:30 PM";
  const end = formatTimeTo12Hour(aiPlan?.safeOutdoorWindow?.endTime) || "4:00 PM";
  return `${start} – ${end}`;
}

function extractSafeWindowDisplay(aiPlan: AirPlan | null) {
  const modern = aiPlan?.safe_outdoor_window;
  const legacy = aiPlan?.safeOutdoorWindow;
  return {
    windowText: resolveWindowText(aiPlan),
    estPm25: modern?.expected_pm25 ?? legacy?.lowestEstimatedPm25,
    reasoning:
      modern?.reason ||
      legacy?.reasoning ||
      "Solar irradiation causes planetary boundary layer expansion, dispersing ground particulates.",
    bestFor: modern?.best_for ?? [],
  };
}

export default function SafeOutdoorWindowCard({
  aiPlan,
  locationName,
  hourlyTimeline,
  timelineMetric,
  onChangeMetric,
  hoveredHourIdx,
  onHoverHour,
  isLoadingTimeline,
}: SafeOutdoorWindowCardProps) {
  const { windowText, estPm25, reasoning, bestFor } = extractSafeWindowDisplay(aiPlan);

  return (
    <div className="lg:col-span-8 bg-surface-container-lowest rounded-3xl p-6 shadow-xs border border-outline-variant flex flex-col gap-5">
      <div className="flex items-center gap-2.5">
        <div
          aria-hidden="true"
          className="w-9 h-9 rounded-xl bg-secondary-container flex items-center justify-center text-on-secondary-container"
        >
          <span className="material-symbols-outlined text-xl">verified_user</span>
        </div>
        <div>
          <h2
            id="tab-heading-daily-plan"
            tabIndex={-1}
            className="text-lg font-bold text-on-surface"
          >
            Safe Outdoor Window
          </h2>
          <p className="text-xs text-on-surface-variant">Best time for outdoor activities today</p>
        </div>
      </div>

      <div className="p-5 rounded-2xl bg-secondary-container/30 border border-secondary/25 flex flex-col gap-3">
        <div className="flex items-center gap-4 flex-wrap">
          <div className="flex items-center gap-2">
            <span aria-hidden="true" className="material-symbols-outlined text-secondary text-3xl">
              schedule
            </span>
            <span className="text-2xl font-bold text-secondary font-headline">{windowText}</span>
          </div>
          {estPm25 != null && (
            <span className="px-3 py-1 rounded-full bg-secondary text-on-secondary text-xs font-semibold">
              Est. PM2.5: {estPm25} µg/m³
            </span>
          )}
        </div>
        <p className="text-sm text-on-surface-variant leading-relaxed">{reasoning}</p>
        {bestFor.length > 0 && (
          <div className="flex flex-wrap gap-1.5 pt-1">
            {bestFor.map((tag, i) => (
              <span
                key={i}
                className="px-2.5 py-0.5 rounded-full bg-surface-container-lowest/90 border border-secondary/25 text-xs font-medium text-secondary"
              >
                Best for: {tag}
              </span>
            ))}
          </div>
        )}
      </div>

      <HourlyForecastChart
        locationName={locationName}
        riskLevel={aiPlan?.status?.risk_level}
        hourlyTimeline={hourlyTimeline}
        timelineMetric={timelineMetric}
        onChangeMetric={onChangeMetric}
        hoveredHourIdx={hoveredHourIdx}
        onHoverHour={onHoverHour}
        isLoading={isLoadingTimeline}
      />
    </div>
  );
}
