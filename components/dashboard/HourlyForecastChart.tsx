"use client";

import { MaterialCircularProgress } from "@/components/MaterialLoader";
import { formatAqiScaleLabel } from "@/lib/airQuality";
import type { HourlyTimelinePoint, RiskLevel } from "@/types/airPlan";
import {
  computeForecastGeometry,
  getTimelinePointColor,
  type ForecastChartGeometry,
} from "./forecastChartUtils";

interface HourlyForecastChartProps {
  locationName?: string;
  riskLevel?: RiskLevel;
  hourlyTimeline: HourlyTimelinePoint[];
  timelineMetric: "aqi" | "pm25";
  onChangeMetric: (metric: "aqi" | "pm25") => void;
  hoveredHourIdx: number | null;
  onHoverHour: (idx: number | null) => void;
  isLoading: boolean;
}

function ForecastSummaryBar({
  geometry,
  riskLevel,
}: {
  geometry: ForecastChartGeometry;
  riskLevel?: RiskLevel;
}) {
  const { activePoint, bestHour, peakHour, ptRisk } = geometry;
  const pt = activePoint.pt;
  const dotBg = getTimelinePointColor(pt.aqi, riskLevel, pt.isNow, pt.scale);
  const summaryMetrics = [
    Number.isFinite(pt.pm25) ? `PM2.5: ${pt.pm25} µg/m³` : null,
    Number.isFinite(pt.pm10) ? `PM10: ${pt.pm10} µg/m³` : null,
  ].filter(Boolean);

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 text-xs px-1">
      <div className="flex flex-wrap items-center gap-2">
        <span
          aria-hidden="true"
          className="w-2.5 h-2.5 rounded-full"
          style={{ backgroundColor: dotBg }}
        />
        <span className="font-bold text-on-surface">{activePoint.pt.label}</span>
        <span
          className={`px-2 py-0.5 rounded-full text-xs font-semibold border ${ptRisk.badgeBg} ${ptRisk.badgeText} ${ptRisk.badgeBorder}`}
        >
          {ptRisk.label}
        </span>
        <span aria-hidden="true" className="text-on-surface-variant">
          •
        </span>
        <span className="font-semibold text-primary">
          {formatAqiScaleLabel(activePoint.pt.scale)} {activePoint.pt.aqi}
        </span>
        {summaryMetrics.map((text) => (
          <span key={text} className="text-on-surface-variant font-medium">
            <span aria-hidden="true" className="mr-2">
              •
            </span>
            {text}
          </span>
        ))}
      </div>
      <div className="flex items-center gap-2 text-xs">
        <span className="px-2 py-0.5 rounded-full bg-secondary-container text-on-secondary-container font-semibold">
          Best: {bestHour.label} ({bestHour.aqi})
        </span>
        <span className="px-2 py-0.5 rounded-full bg-error-container text-on-error-container font-semibold">
          Peak: {peakHour.label} ({peakHour.aqi})
        </span>
      </div>
    </div>
  );
}

function ForecastPointMarker(props: {
  point: ForecastChartGeometry["coords"][number];
  idx: number;
  isHovered: boolean;
  dotColor: string;
  padY: number;
  height: number;
  onHoverHour: (idx: number | null) => void;
}) {
  const { point, idx, isHovered, dotColor, padY, height, onHoverHour } = props;
  return (
    <g
      className="cursor-pointer"
      onMouseEnter={() => onHoverHour(idx)}
      onMouseLeave={() => onHoverHour(null)}
    >
      <circle cx={point.x} cy={point.y} r="14" fill="transparent" />
      {isHovered && (
        <line
          x1={point.x}
          y1={padY}
          x2={point.x}
          y2={height - padY}
          stroke="var(--color-primary)"
          strokeDasharray="2 2"
          strokeWidth="1"
          opacity="0.5"
        />
      )}
      <circle
        cx={point.x}
        cy={point.y}
        r={isHovered ? 5.5 : 3.5}
        fill="var(--color-surface-container-lowest)"
        stroke={dotColor}
        strokeWidth={isHovered ? 3 : 2}
        className="transition-all duration-150"
      />
      <text
        x={point.x}
        y={height - 2}
        textAnchor="middle"
        className={`text-xs ${isHovered ? "fill-primary font-bold" : "fill-on-surface-variant"}`}
      >
        {idx % 2 === 0 || isHovered ? point.pt.label : ""}
      </text>
    </g>
  );
}

function ForecastSvgCanvas(props: {
  geometry: ForecastChartGeometry;
  shortLocation: string;
  riskLevel?: RiskLevel;
  hoveredHourIdx: number | null;
  onHoverHour: (idx: number | null) => void;
}) {
  const { geometry, shortLocation, riskLevel, hoveredHourIdx, onHoverHour } = props;
  const { width, height, padX, padY, chartH, maxVal, range, coords, bestHour, peakHour } = geometry;

  return (
    <div className="w-full overflow-hidden">
      <svg
        role="img"
        aria-label={`12-hour air quality forecast for ${shortLocation}. Best hour is ${bestHour.label} at AQI ${bestHour.aqi}, and peak hour is ${peakHour.label} at AQI ${peakHour.aqi}.`}
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-40 overflow-visible select-none"
      >
        <defs>
          <linearGradient id="aqTimelineGradient" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--color-primary)" stopOpacity="0.28" />
            <stop offset="100%" stopColor="var(--color-primary)" stopOpacity="0.02" />
          </linearGradient>
        </defs>

        {[0, 0.5, 1].map((ratio, gIdx) => {
          const gy = padY + ratio * chartH;
          return (
            <g key={gIdx}>
              <line
                x1={padX}
                y1={gy}
                x2={width - padX}
                y2={gy}
                stroke="var(--color-outline-variant)"
                strokeDasharray="3 3"
                strokeWidth="1"
              />
              <text
                x={padX - 6}
                y={gy + 3}
                textAnchor="end"
                className="fill-on-surface-variant text-xs"
              >
                {Math.round(maxVal - ratio * range)}
              </text>
            </g>
          );
        })}

        <path d={geometry.areaPath} fill="url(#aqTimelineGradient)" />
        <path
          d={geometry.linePath}
          fill="none"
          stroke="var(--color-primary)"
          strokeWidth="2.5"
          strokeLinecap="round"
        />

        {coords.map((c, idx) => (
          <ForecastPointMarker
            key={idx}
            point={c}
            idx={idx}
            isHovered={hoveredHourIdx === idx}
            dotColor={getTimelinePointColor(c.pt.aqi, riskLevel, c.pt.isNow, c.pt.scale)}
            padY={padY}
            height={height}
            onHoverHour={onHoverHour}
          />
        ))}
      </svg>

      <table className="sr-only">
        <caption>Hourly air quality forecast for {shortLocation}</caption>
        <thead>
          <tr>
            <th scope="col">Time</th>
            <th scope="col">AQI</th>
            <th scope="col">PM2.5</th>
          </tr>
        </thead>
        <tbody>
          {coords.map(({ pt }, idx) => (
            <tr key={`${pt.time}-${idx}`}>
              <td>{pt.label}</td>
              <td>
                {Number.isFinite(pt.aqi)
                  ? `${formatAqiScaleLabel(pt.scale)} ${pt.aqi}`
                  : "Data unavailable"}
              </td>
              <td>{Number.isFinite(pt.pm25) ? `${pt.pm25} µg/m³` : "Data unavailable"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function HourlyForecastChart(props: HourlyForecastChartProps) {
  const shortLocation = props.locationName ? props.locationName.split(",")[0] : "your location";

  return (
    <div className="flex flex-col gap-3 pt-2 border-t border-outline-variant">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span aria-hidden="true" className="material-symbols-outlined text-primary text-lg">
            show_chart
          </span>
          <div>
            <h3 className="text-xs font-bold text-on-surface">12-Hour Air Quality Timeline</h3>
            <p className="text-xs text-on-surface-variant">
              Hourly forecast for {shortLocation} (Open-Meteo modelled estimate)
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 p-0.5 bg-surface-container rounded-full">
          {(["aqi", "pm25"] as const).map((metric) => (
            <button
              key={metric}
              type="button"
              aria-pressed={props.timelineMetric === metric}
              onClick={() => props.onChangeMetric(metric)}
              className={`px-3 py-1 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                props.timelineMetric === metric
                  ? "bg-surface-container-lowest text-primary shadow-2xs"
                  : "text-on-surface-variant hover:text-on-surface"
              }`}
            >
              {metric === "aqi" ? "US AQI" : "PM2.5 (µg/m³)"}
            </button>
          ))}
        </div>
      </div>

      {props.isLoading && props.hourlyTimeline.length === 0 ? (
        <div className="h-44 rounded-2xl bg-surface-container-low flex items-center justify-center gap-2 text-xs text-on-surface-variant">
          <MaterialCircularProgress size={18} strokeWidth={5} />
          <span>Loading 12-hour forecast...</span>
        </div>
      ) : (
        (() => {
          const geometry = computeForecastGeometry(
            props.hourlyTimeline,
            props.timelineMetric,
            props.hoveredHourIdx,
            props.riskLevel
          );
          if (!geometry) {
            return (
              <div className="h-32 rounded-2xl bg-surface-container-low flex items-center justify-center text-xs text-on-surface-variant">
                12-hour forecast unavailable right now.
              </div>
            );
          }
          return (
            <div className="bg-surface-container-low rounded-2xl p-3.5 border border-outline-variant/70 flex flex-col gap-2">
              <ForecastSummaryBar geometry={geometry} riskLevel={props.riskLevel} />
              <ForecastSvgCanvas
                geometry={geometry}
                shortLocation={shortLocation}
                riskLevel={props.riskLevel}
                hoveredHourIdx={props.hoveredHourIdx}
                onHoverHour={props.onHoverHour}
              />
            </div>
          );
        })()
      )}
    </div>
  );
}
