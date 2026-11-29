"use client";

import { CheckCircle2, Info } from "lucide-react";
import { formatAqiScaleLabel } from "@/lib/airQuality";
import type { ConnectedStationState, OpenMeteoAirQuality } from "@/hooks/onboardingReducer";

interface AqPreviewProps {
  connectedStation: ConnectedStationState;
  airQualityData: OpenMeteoAirQuality | null;
}

export default function AqPreview({ connectedStation, airQualityData }: AqPreviewProps) {
  return (
    <>
      <div className="bg-secondary-container/40 border border-secondary/25 rounded-xl p-3.5 flex items-start sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <CheckCircle2 className="w-5 h-5 text-secondary shrink-0" aria-hidden="true" />
          <div>
            <div className="text-xs font-semibold text-secondary">
              Nearest Live Feed Connected: {connectedStation.name}
            </div>
            <div className="text-xs text-on-secondary-fixed-variant flex flex-wrap items-center gap-2 mt-0.5">
              <span>
                Current PM2.5:{" "}
                <strong className="font-semibold text-on-surface">
                  {airQualityData
                    ? airQualityData.pm25 !== undefined
                      ? `${airQualityData.pm25} µg/m³`
                      : "Data unavailable"
                    : "Measuring..."}
                </strong>
              </span>
              <span aria-hidden="true">•</span>
              <span>
                Air Index:{" "}
                <strong className="font-semibold text-on-surface">
                  {airQualityData
                    ? airQualityData.usAqi !== undefined
                      ? `${airQualityData.usAqi} ${formatAqiScaleLabel(airQualityData.scale)} (${airQualityData.category.label.split(" ")[0]})`
                      : "Data unavailable"
                    : "Calculating..."}
                </strong>
              </span>
              <span aria-hidden="true">•</span>
              <span className="text-xs bg-surface-container-lowest/70 px-1.5 py-0.5 rounded text-secondary">
                Open-Meteo live sync
              </span>
            </div>
          </div>
        </div>
        <span className="text-xs font-medium text-secondary bg-surface-container-lowest border border-secondary/25 px-2.5 py-1 rounded-full shrink-0 hidden sm:inline-block">
          {connectedStation.distance}
        </span>
      </div>

      <p className="text-xs text-on-surface-variant flex items-center gap-1.5 pl-1">
        <Info className="w-4 h-4 text-on-surface-variant shrink-0" aria-hidden="true" />
        <span>
          Evaluators and team members can switch cities or stations anytime from the live dashboard
          header.
        </span>
      </p>
    </>
  );
}
