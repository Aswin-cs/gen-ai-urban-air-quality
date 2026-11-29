"use client";

import { CheckCircle2, Loader2, MapPin, RotateCcw } from "lucide-react";
import { formatAqiScaleLabel } from "@/lib/airQuality";
import type { OpenMeteoAirQuality } from "@/hooks/onboardingReducer";

interface AreaTelemetryCardProps {
  locationQuery: string;
  coords: { lat: number; lng: number };
  aqSource: "CPCB" | "Open-Meteo";
  airQualityData: OpenMeteoAirQuality | null;
  isFetchingAirQuality: boolean;
  onRefreshAq: () => void;
  onGoToStep1: () => void;
}

function TelemetryPollutantCards({ airQualityData }: { airQualityData: OpenMeteoAirQuality }) {
  const pm25Note =
    airQualityData.pm25 === undefined
      ? "Reading unavailable"
      : airQualityData.pm25 > 60
        ? "Exceeds standard"
        : "Within safe zone";
  const pm25NoteClass =
    airQualityData.pm25 !== undefined && airQualityData.pm25 > 60
      ? "text-error"
      : airQualityData.pm25 !== undefined
        ? "text-secondary"
        : "text-on-surface-variant";

  const pollutants = [
    {
      label: "PM2.5 Fine Dust",
      value: airQualityData.pm25,
      note: pm25Note,
      noteClass: pm25NoteClass,
    },
    {
      label: "PM10 Coarse Dust",
      value: airQualityData.pm10,
      note: "Road & construction dust",
      noteClass: "text-on-surface-variant",
    },
    {
      label: "NO₂ Nitrogen Dioxide",
      value: airQualityData.no2,
      note: "Vehicular & commute plume",
      noteClass: "text-on-surface-variant",
    },
    {
      label: "O₃ Ground Ozone",
      value: airQualityData.ozone,
      note: "Photochemical afternoon",
      noteClass: "text-on-surface-variant",
    },
  ];

  return (
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
      {pollutants.map((p) => (
        <div
          key={p.label}
          className="bg-surface-container-lowest rounded-xl p-3 border border-outline-variant shadow-2xs"
        >
          <div className="text-xs font-medium text-on-surface-variant">{p.label}</div>
          <div className="text-lg font-bold text-on-surface mt-0.5">
            {p.value !== undefined ? (
              <>
                {p.value} <span className="text-xs font-normal text-on-surface-variant">µg/m³</span>
              </>
            ) : (
              <span className="text-xs font-semibold text-on-surface-variant">
                Data unavailable
              </span>
            )}
          </div>
          <div className={`text-xs font-medium mt-0.5 ${p.noteClass}`}>{p.note}</div>
        </div>
      ))}
    </div>
  );
}

function TelemetryMetricsGrid({
  airQualityData,
  aqSource,
  coords,
  onGoToStep1,
}: {
  airQualityData: OpenMeteoAirQuality;
  aqSource: "CPCB" | "Open-Meteo";
  coords: { lat: number; lng: number };
  onGoToStep1: () => void;
}) {
  return (
    <div className="space-y-3.5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-surface-container rounded-xl p-3.5 border border-outline-variant">
        <div className="flex items-center gap-4">
          <div className="flex flex-col">
            <span className="text-xs font-semibold text-on-surface-variant uppercase tracking-wide">
              Real-Time Air Index
            </span>
            <div className="flex items-baseline gap-1.5">
              <span className="text-3xl font-extrabold text-on-surface leading-none">
                {airQualityData.usAqi ?? "Data unavailable"}
              </span>
              {airQualityData.usAqi !== undefined && (
                <span className="text-xs font-semibold text-on-surface-variant">
                  {formatAqiScaleLabel(
                    airQualityData.scale ?? (aqSource === "CPCB" ? "NAQI" : "US_AQI")
                  )}
                </span>
              )}
            </div>
          </div>
          <div className="h-10 w-[1px] bg-outline-variant hidden sm:block" aria-hidden="true" />
          <div>
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border ${airQualityData.category.badgeBg} ${airQualityData.category.badgeText} ${airQualityData.category.badgeBorder}`}
            >
              <span
                className={`w-2 h-2 rounded-full ${airQualityData.category.barColor}`}
                aria-hidden="true"
              />
              {airQualityData.category.label}
            </span>
            <p className="text-xs text-on-surface-variant mt-1 leading-snug">
              {airQualityData.category.description}
            </p>
          </div>
        </div>
        <div className="text-right shrink-0 hidden md:block">
          <span className="text-xs text-on-surface-variant block">GPS Pin</span>
          <span className="text-xs font-mono text-on-surface">
            {coords.lat.toFixed(4)}°N, {coords.lng.toFixed(4)}°E
          </span>
        </div>
      </div>

      <TelemetryPollutantCards airQualityData={airQualityData} />

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-on-surface-variant pt-1">
        <span className="flex items-center gap-1.5">
          <CheckCircle2 className="w-3.5 h-3.5 text-secondary" aria-hidden="true" />
          <span>
            Real-time values calibrated for selected OpenStreetMap area • Sync {airQualityData.time}
          </span>
        </span>
        <button
          type="button"
          onClick={onGoToStep1}
          className="text-primary hover:underline font-semibold cursor-pointer"
        >
          Adjust Map Pin in Step 1
        </button>
      </div>
    </div>
  );
}

export default function AreaTelemetryCard({
  locationQuery,
  coords,
  aqSource,
  airQualityData,
  isFetchingAirQuality,
  onRefreshAq,
  onGoToStep1,
}: AreaTelemetryCardProps) {
  return (
    <div className="bg-surface-container-lowest rounded-2xl border-2 border-primary/25 p-5 shadow-xs space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border-b border-outline-variant/70 pb-3">
        <div className="flex items-center gap-3">
          <div
            aria-hidden="true"
            className="w-10 h-10 rounded-xl bg-primary-container text-on-primary flex items-center justify-center shrink-0 shadow-xs"
          >
            <MapPin className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-primary uppercase tracking-wider">
                OpenStreetMap Area Telemetry
              </span>
              <span className="inline-flex items-center gap-1 text-xs font-medium text-secondary bg-secondary-container/60 border border-secondary/25 px-2 py-0.5 rounded-full">
                <span
                  className="w-1.5 h-1.5 rounded-full bg-secondary animate-pulse"
                  aria-hidden="true"
                />
                Live Sync
              </span>
            </div>
            <div className="text-sm font-bold text-on-surface truncate mt-0.5">{locationQuery}</div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className="text-xs font-medium text-on-surface-variant bg-surface-container px-2.5 py-1 rounded-full border border-outline-variant">
            {aqSource === "CPCB" ? "CPCB India (data.gov.in)" : "Open-Meteo Air Quality API"}
          </span>
          <button
            type="button"
            onClick={onRefreshAq}
            disabled={isFetchingAirQuality}
            aria-label="Refresh live air quality metrics"
            title="Refresh live metrics"
            className="p-1.5 rounded-lg text-on-surface-variant hover:text-primary hover:bg-surface-container transition-colors cursor-pointer"
          >
            <RotateCcw
              className={`w-4 h-4 ${isFetchingAirQuality ? "animate-spin text-primary" : ""}`}
              aria-hidden="true"
            />
          </button>
        </div>
      </div>

      {airQualityData ? (
        <TelemetryMetricsGrid
          airQualityData={airQualityData}
          aqSource={aqSource}
          coords={coords}
          onGoToStep1={onGoToStep1}
        />
      ) : (
        <div className="p-6 flex items-center justify-center gap-2 text-sm text-on-surface-variant">
          <Loader2 className="w-5 h-5 text-primary animate-spin" aria-hidden="true" />
          <span>Fetching live air quality from Open-Meteo API for your OpenStreetMap area...</span>
        </div>
      )}
    </div>
  );
}
