export type AqiScale = "NAQI" | "US_AQI";

export function formatAqiScaleLabel(scale: AqiScale = "US_AQI"): string {
  return scale === "NAQI" ? "NAQI" : "US AQI";
}

export interface AqiMeta {
  label: string;
  shortLabel: string;
  description: string;
  badgeBg: string;
  badgeText: string;
  badgeBorder: string;
  barColor: string;
  riskReductionEstimate: string;
}

export interface HeroRiskMeta {
  level: "low" | "moderate" | "high" | "severe";
  label: string;
  badgeBg: string;
  badgeText: string;
  badgeBorder: string;
  dotBg: string;
  hexColor: string;
}

export const AQI_BANDS: Array<{ maxAqi: number; meta: AqiMeta }> = [
  {
    maxAqi: 50,
    meta: {
      label: "Good (Satisfactory)",
      shortLabel: "Good",
      description: "Air quality is satisfactory and poses little or no risk to health.",
      badgeBg: "bg-aqi-good-bg",
      badgeText: "text-aqi-good-text",
      badgeBorder: "border-aqi-good-border",
      barColor: "bg-aqi-good-bar",
      riskReductionEstimate: "Low baseline vulnerability",
    },
  },
  {
    maxAqi: 100,
    meta: {
      label: "Moderate",
      shortLabel: "Moderate",
      description:
        "Air quality is acceptable; unusually sensitive individuals may notice mild respiratory irritation.",
      badgeBg: "bg-aqi-moderate-bg",
      badgeText: "text-aqi-moderate-text",
      badgeBorder: "border-aqi-moderate-border",
      barColor: "bg-aqi-moderate-bar",
      riskReductionEstimate: "Moderate exposure risk",
    },
  },
  {
    maxAqi: 150,
    meta: {
      label: "Unhealthy for Sensitive Groups",
      shortLabel: "Sensitive",
      description:
        "Members of sensitive groups (children, seniors, asthma sufferers) may experience health effects.",
      badgeBg: "bg-aqi-sensitive-bg",
      badgeText: "text-aqi-sensitive-text",
      badgeBorder: "border-aqi-sensitive-border",
      barColor: "bg-aqi-sensitive-bar",
      riskReductionEstimate: "Elevated pediatric & senior risk",
    },
  },
  {
    maxAqi: 200,
    meta: {
      label: "Unhealthy (Poor)",
      shortLabel: "Unhealthy",
      description:
        "Everyone may begin to experience adverse effects; prolonged outdoor exposure should be limited.",
      badgeBg: "bg-aqi-unhealthy-bg",
      badgeText: "text-aqi-unhealthy-text",
      badgeBorder: "border-aqi-unhealthy-border",
      barColor: "bg-aqi-unhealthy-bar",
      riskReductionEstimate: "High exposure — N95 and air purifier recommended",
    },
  },
  {
    maxAqi: 300,
    meta: {
      label: "Very Unhealthy (Severe)",
      shortLabel: "Very Poor",
      description:
        "Health alert: risk of health effects is increased for everyone. Strenuous outdoor play should be avoided.",
      badgeBg: "bg-aqi-very-poor-bg",
      badgeText: "text-aqi-very-poor-text",
      badgeBorder: "border-aqi-very-poor-border",
      barColor: "bg-aqi-very-poor-bar",
      riskReductionEstimate: "Severe smog inversion — restrict outdoor morning windows",
    },
  },
];

export const LOADING_AQI_META: AqiMeta = {
  label: "Loading...",
  shortLabel: "Loading...",
  description: "Fetching live air quality telemetry.",
  badgeBg: "bg-aqi-neutral-bg",
  badgeText: "text-aqi-neutral-text",
  badgeBorder: "border-aqi-neutral-border",
  barColor: "bg-aqi-neutral-bar",
  riskReductionEstimate: "Calculating exposure baseline",
};

export const HAZARDOUS_AQI_META: AqiMeta = {
  label: "Hazardous (Emergency)",
  shortLabel: "Hazardous",
  description:
    "Health warning of emergency conditions. Everyone is more likely to be affected; remain indoors with air filtration.",
  badgeBg: "bg-aqi-hazardous-bg",
  badgeText: "text-aqi-hazardous-text",
  badgeBorder: "border-aqi-hazardous-border",
  barColor: "bg-aqi-hazardous-bar",
  riskReductionEstimate: "Critical exposure — strict indoor sealing required",
};

export const NAQI_BANDS: Array<{ maxAqi: number; meta: AqiMeta }> = [
  { maxAqi: 50, meta: { ...AQI_BANDS[0].meta, label: "Good", shortLabel: "Good" } },
  {
    maxAqi: 100,
    meta: {
      ...AQI_BANDS[1].meta,
      label: "Satisfactory",
      shortLabel: "Satisfactory",
      description: "Air quality is satisfactory; minor breathing discomfort to sensitive people.",
    },
  },
  {
    maxAqi: 200,
    meta: {
      ...AQI_BANDS[1].meta,
      label: "Moderate",
      shortLabel: "Moderate",
      description:
        "Breathing discomfort to people with lung disease, asthma, heart disease, children and older adults.",
    },
  },
  {
    maxAqi: 300,
    meta: {
      ...AQI_BANDS[3].meta,
      label: "Poor",
      shortLabel: "Poor",
      description: "Breathing discomfort to people on prolonged exposure.",
    },
  },
  {
    maxAqi: 400,
    meta: {
      ...AQI_BANDS[4].meta,
      label: "Very Poor",
      shortLabel: "Very Poor",
      description: "Respiratory illness to the people on prolonged exposure.",
    },
  },
];

export const SEVERE_NAQI_META: AqiMeta = {
  ...HAZARDOUS_AQI_META,
  label: "Severe",
  shortLabel: "Severe",
  description: "Affects healthy people and seriously impacts those with existing diseases.",
};

export const HERO_RISK_META: Record<HeroRiskMeta["level"], HeroRiskMeta> = {
  low: {
    level: "low",
    label: "Low Risk",
    badgeBg: "bg-aqi-good-bg",
    badgeText: "text-aqi-good-text",
    badgeBorder: "border-aqi-good-border",
    dotBg: "bg-aqi-good-bar",
    hexColor: "#156D2F",
  },
  moderate: {
    level: "moderate",
    label: "Moderate Risk",
    badgeBg: "bg-aqi-moderate-bg",
    badgeText: "text-aqi-moderate-text",
    badgeBorder: "border-aqi-moderate-border",
    dotBg: "bg-aqi-moderate-dot",
    hexColor: "#B45309",
  },
  high: {
    level: "high",
    label: "High Risk",
    badgeBg: "bg-aqi-high-bg",
    badgeText: "text-aqi-high-text",
    badgeBorder: "border-aqi-high-border",
    dotBg: "bg-aqi-high-dot",
    hexColor: "#E65100",
  },
  severe: {
    level: "severe",
    label: "Severe Risk",
    badgeBg: "bg-aqi-severe-bg",
    badgeText: "text-aqi-severe-text",
    badgeBorder: "border-aqi-severe-border",
    dotBg: "bg-aqi-severe-dot",
    hexColor: "#BA1A1A",
  },
};
