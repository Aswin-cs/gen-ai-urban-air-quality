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
  isNow?: boolean,
  scale?: HourlyTimelinePoint["scale"]
) {
  return isNow && riskLevel
    ? getHeroRiskMeta(riskLevel, aqiVal, scale).hexColor
    : getHeroRiskMeta(undefined, aqiVal, scale).hexColor;
}

function buildForecastLinePath(
  coords: Array<{ x: number; y: number; val: number; pt: HourlyTimelinePoint }>
): string {
  return coords.reduce((acc, point, i, arr) => {
    if (i === 0) return `M ${point.x} ${point.y}`;
    const prev = arr[i - 1];
    const cx = (prev.x + point.x) / 2;
    return `${acc} C ${cx} ${prev.y}, ${cx} ${point.y}, ${point.x} ${point.y}`;
  }, "");
}

function pickExtremeHours(timeline: HourlyTimelinePoint[]) {
  const bestHour = timeline.reduce((best, cur) => (cur.aqi < best.aqi ? cur : best), timeline[0]);
  const peakHour = timeline.reduce((peak, cur) => (cur.aqi > peak.aqi ? cur : peak), timeline[0]);
  return { bestHour, peakHour };
}

export function computeForecastGeometry(
  hourlyTimeline: HourlyTimelinePoint[],
  timelineMetric: "aqi" | "pm25",
  hoveredHourIdx: number | null,
  riskLevel?: RiskLevel
): ForecastChartGeometry | null {
  const validTimeline = hourlyTimeline.filter((pt) => {
    const val = timelineMetric === "aqi" ? pt.aqi : pt.pm25;
    return typeof val === "number" && Number.isFinite(val);
  });
  if (validTimeline.length === 0) return null;

  const values = validTimeline.map((pt) => (timelineMetric === "aqi" ? pt.aqi : pt.pm25));
  const maxVal = Math.max(...values, timelineMetric === "aqi" ? 150 : 60);
  const minVal = Math.max(0, Math.min(...values) - maxVal * 0.15);
  const range = Math.max(1, maxVal - minVal);
  const [width, height, padX, padY] = [640, 160, 24, 20];
  const [chartW, chartH] = [width - padX * 2, height - padY * 2];

  const coords = validTimeline.map((pt, i) => {
    const val = timelineMetric === "aqi" ? pt.aqi : pt.pm25;
    const x = padX + (i / Math.max(1, validTimeline.length - 1)) * chartW;
    const y = padY + chartH - ((val - minVal) / range) * chartH;
    return { x, y, val, pt };
  });

  const linePath = buildForecastLinePath(coords);
  const areaPath = `${linePath} L ${coords[coords.length - 1].x} ${height - padY} L ${coords[0].x} ${height - padY} Z`;
  const activePoint =
    hoveredHourIdx != null && coords[hoveredHourIdx] ? coords[hoveredHourIdx] : coords[0];
  const { bestHour, peakHour } = pickExtremeHours(validTimeline);
  const ptRisk = getHeroRiskMeta(
    activePoint.pt.isNow ? riskLevel : undefined,
    activePoint.pt.aqi,
    activePoint.pt.scale
  );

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
