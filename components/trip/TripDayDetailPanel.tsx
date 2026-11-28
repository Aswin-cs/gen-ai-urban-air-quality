"use client";

import {
  Ban,
  Car,
  CheckCircle2,
  Clock,
  Home,
  Moon,
  Shield,
  Sun,
  Sunrise,
  Sunset,
} from "lucide-react";
import { formatTimeTo12Hour } from "@/lib/airQuality";
import { formatShortDate, getRiskMeta, type TripPlanResponse } from "./tripPlanUtils";

function PeriodIcon({ period }: { period: "morning" | "afternoon" | "evening" | "night" }) {
  switch (period) {
    case "morning":
      return <Sunrise className="w-4 h-4 text-tertiary" aria-hidden="true" />;
    case "afternoon":
      return <Sun className="w-4 h-4 text-tertiary" aria-hidden="true" />;
    case "evening":
      return <Sunset className="w-4 h-4 text-error" aria-hidden="true" />;
    case "night":
      return <Moon className="w-4 h-4 text-primary" aria-hidden="true" />;
  }
}

function TripPeriodCard({
  periodData,
  dataBasis,
}: {
  periodData: TripPlanResponse["days"][number]["periods"][number];
  dataBasis: string;
}) {
  const pBadge = getRiskMeta(periodData.risk_level);
  return (
    <div className="group p-4 rounded-3xl bg-surface-container-lowest border border-outline-variant hover:border-primary/40 shadow-2xs hover:-translate-y-0.5 transition-all duration-300 flex flex-col gap-3">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-full bg-primary-fixed/50 flex items-center justify-center shrink-0">
            <PeriodIcon period={periodData.period} />
          </div>
          <div>
            <span className="text-sm font-semibold capitalize text-on-surface group-hover:text-primary transition-colors block leading-tight">
              {periodData.period}
            </span>
            <span className="text-xs text-on-surface-variant">
              {formatTimeTo12Hour(periodData.time_range)}
            </span>
          </div>
        </div>
        <span
          className={`px-2.5 py-0.5 rounded-full text-xs font-bold border shrink-0 ${pBadge.bg} ${pBadge.text} ${pBadge.border}`}
        >
          {pBadge.shortLabel}
        </span>
      </div>

      {dataBasis === "forecast" && (periodData.aqi || periodData.pm25) ? (
        <div className="flex flex-wrap gap-1.5">
          {periodData.aqi ? (
            <span className="text-xs font-bold text-primary bg-primary-fixed/60 px-2.5 py-0.5 rounded-full">
              AQI {periodData.aqi}
            </span>
          ) : null}
          {periodData.pm25 ? (
            <span className="text-xs font-semibold text-on-primary-fixed-variant bg-primary-fixed/60 px-2.5 py-0.5 rounded-full">
              PM2.5 {periodData.pm25} µg/m³
            </span>
          ) : null}
        </div>
      ) : null}

      <div className="flex flex-col gap-2 text-xs leading-snug">
        <div className="p-2.5 rounded-2xl bg-secondary-container/40 border border-secondary/20 flex items-start gap-1.5 text-secondary">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
          <span>
            <strong>Do:</strong> <span className="text-on-surface">{periodData.do}</span>
          </span>
        </div>
        <div className="p-2.5 rounded-2xl bg-error-container/45 border border-error/20 flex items-start gap-1.5 text-error">
          <Ban className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
          <span>
            <strong>Avoid:</strong> <span className="text-on-surface">{periodData.avoid}</span>
          </span>
        </div>
        <div className="p-2.5 rounded-2xl bg-surface-container flex items-start gap-1.5 text-on-surface-variant">
          <Shield className="w-3.5 h-3.5 text-primary shrink-0 mt-0.5" aria-hidden="true" />
          <span>
            <strong className="text-on-surface">Mask:</strong> {periodData.mask_advice}
          </span>
        </div>
      </div>
    </div>
  );
}

function TripDaySummaryHeader({ activeDay }: { activeDay: TripPlanResponse["days"][number] }) {
  const dayRisk = getRiskMeta(activeDay.risk_level);
  const winAvail = activeDay.best_outdoor_window.available;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
      <div className="lg:col-span-7 flex flex-col gap-1.5">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-lg font-bold text-on-surface font-headline">
            {formatShortDate(activeDay.date)} — {activeDay.place}
          </span>
          <span
            className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${dayRisk.bg} ${dayRisk.text} ${dayRisk.border}`}
          >
            {dayRisk.label}
          </span>
          <span className="px-2.5 py-0.5 rounded-full bg-surface-container-lowest border border-outline-variant text-xs font-medium text-on-surface-variant">
            {activeDay.data_basis === "forecast" ? "Forecast Data" : "Seasonal Estimate"}
          </span>
        </div>
        <p className="text-xs md:text-sm text-on-surface-variant leading-relaxed">
          {activeDay.headline}
        </p>
      </div>

      <div
        className={`group lg:col-span-5 p-4 rounded-3xl border shadow-2xs hover:-translate-y-0.5 transition-all duration-300 flex items-start gap-3 ${
          winAvail
            ? "bg-secondary-container/50 border-secondary/25"
            : "bg-error-container/50 border-error/25"
        }`}
      >
        <div
          aria-hidden="true"
          className={`w-10 h-10 rounded-full bg-surface-container-lowest flex items-center justify-center shrink-0 ${
            winAvail ? "text-secondary" : "text-error"
          }`}
        >
          <Clock className="w-5 h-5" />
        </div>
        <div className="flex flex-col gap-0.5">
          <span
            className={`text-xs font-bold uppercase tracking-wider ${winAvail ? "text-secondary" : "text-error"}`}
          >
            Best Outdoor Window
          </span>
          <span className="text-sm font-extrabold text-on-surface">
            {winAvail
              ? `${formatTimeTo12Hour(activeDay.best_outdoor_window.start)} – ${formatTimeTo12Hour(activeDay.best_outdoor_window.end)}`
              : "Avoid Non-Essential Outdoor Time"}
          </span>
          <span className="text-xs text-on-surface-variant leading-snug">
            {activeDay.best_outdoor_window.reason}
          </span>
        </div>
      </div>
    </div>
  );
}

export default function TripDayDetailPanel({
  activeDay,
  safeDayIdx,
}: {
  activeDay: TripPlanResponse["days"][number];
  safeDayIdx: number;
}) {
  return (
    <div
      id="trip-day-tabpanel"
      role="tabpanel"
      aria-labelledby={`trip-day-tab-${safeDayIdx}`}
      className="p-4 md:p-6 rounded-3xl bg-surface-container-low border border-outline-variant flex flex-col gap-5"
    >
      <TripDaySummaryHeader activeDay={activeDay} />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        {activeDay.periods.map((per, idx) => (
          <TripPeriodCard key={idx} periodData={per} dataBasis={activeDay.data_basis} />
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        <div className="p-4 rounded-3xl bg-surface-container-lowest border border-outline-variant shadow-2xs flex items-start gap-3 text-xs">
          <div
            aria-hidden="true"
            className="w-9 h-9 rounded-full bg-primary-fixed/60 text-primary flex items-center justify-center shrink-0"
          >
            <Home className="w-4 h-4" />
          </div>
          <div>
            <strong className="text-on-surface block mb-0.5">Indoor Air Tip</strong>
            <span className="text-on-surface-variant leading-relaxed">{activeDay.indoor_tip}</span>
          </div>
        </div>
        {activeDay.travel_tip && (
          <div className="p-4 rounded-3xl bg-surface-container-lowest border border-outline-variant shadow-2xs flex items-start gap-3 text-xs">
            <div
              aria-hidden="true"
              className="w-9 h-9 rounded-full bg-primary-fixed/60 text-primary flex items-center justify-center shrink-0"
            >
              <Car className="w-4 h-4" />
            </div>
            <div>
              <strong className="text-on-surface block mb-0.5">Commute &amp; Travel Tip</strong>
              <span className="text-on-surface-variant leading-relaxed">
                {activeDay.travel_tip}
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
