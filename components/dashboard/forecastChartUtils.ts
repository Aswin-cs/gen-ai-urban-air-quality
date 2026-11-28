import { getHeroRiskMeta } from "@/lib/airQuality";
import type { HourlyTimelinePoint, RiskLevel } from "@/types/airPlan";

export interface ForecastChartGeometry {
  width: number;
  height: number;
  padX: number;
  padY: number;
  chartH: number;
  maxVal: number;
  range: number;
  coords: Array<{ x: number; y: number; val: number; pt: HourlyTimelinePoint }>;
  linePath: string;
  areaPath: string;
  activePoint: { x: number; y: number; val: number; pt: HourlyTimelinePoint };
  bestHour: HourlyTimelinePoint;
  peakHour: HourlyTimelinePoint;
  ptRisk: ReturnType<typeof getHeroRiskMeta>;
}

export function getTimelinePointColor(
  aqiVal: number,
  riskLevel: RiskLevel | undefined,
  isNow?: boolean
) {
  return isNow && riskLevel
    ? getHeroRiskMeta(riskLevel, aqiVal).hexColor
    : getHeroRiskMeta(undefined, aqiVal).hexColor;
}

export function computeForecastGeometry(
  hourlyTimeline: HourlyTimelinePoint[],
  timelineMetric: "aqi" | "pm25",
  hoveredHourIdx: number | null,
  riskLevel?: RiskLevel
): ForecastChartGeometry {
  const values = hourlyTimeline.map((pt) => (timelineMetric === "aqi" ? pt.aqi : pt.pm25));
  const maxVal = Math.max(...values, timelineMetric === "aqi" ? 150 : 60);
  const minVal = Math.max(0, Math.min(...values) - maxVal * 0.15);
  const range = Math.max(1, maxVal - minVal);
  const width = 640;
  const height = 160;
  const padX = 24;
  const padY = 20;
  const chartW = width - padX * 2;
  const chartH = height - padY * 2;

  const coords = hourlyTimeline.map((pt, i) => {
    const val = timelineMetric === "aqi" ? pt.aqi : pt.pm25;
    const x = padX + (i / Math.max(1, hourlyTimeline.length - 1)) * chartW;
    const y = padY + chartH - ((val - minVal) / range) * chartH;
    return { x, y, val, pt };
  });

  const linePath = coords.reduce((acc, point, i, arr) => {
    if (i === 0) return `M ${point.x} ${point.y}`;
    const prev = arr[i - 1];
    const cx = (prev.x + point.x) / 2;
    return `${acc} C ${cx} ${prev.y}, ${cx} ${point.y}, ${point.x} ${point.y}`;
  }, "");

  const areaPath = `${linePath} L ${coords[coords.length - 1].x} ${height - padY} L ${coords[0].x} ${height - padY} Z`;
  const activePoint =
    hoveredHourIdx != null && coords[hoveredHourIdx] ? coords[hoveredHourIdx] : coords[0];
  const bestHour = hourlyTimeline.reduce(
    (best, cur) => (cur.aqi < best.aqi ? cur : best),
    hourlyTimeline[0]
  );
  const peakHour = hourlyTimeline.reduce(
    (peak, cur) => (cur.aqi > peak.aqi ? cur : peak),
    hourlyTimeline[0]
  );
  const ptRisk = getHeroRiskMeta(activePoint.pt.isNow ? riskLevel : undefined, activePoint.pt.aqi);

  return {
    width,
    height,
    padX,
    padY,
    chartH,
    maxVal,
    range,
    coords,
    linePath,
    areaPath,
    activePoint,
    bestHour,
    peakHour,
    ptRisk,
  };
}
