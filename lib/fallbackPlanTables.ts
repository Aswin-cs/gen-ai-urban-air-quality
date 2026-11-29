import type { RiskLevel } from "@/types/airPlan";

export type MemberKey =
  "young_children" | "senior_citizens" | "asthma_respiratory" | "working_adult";

export const RISK_META: Record<
  RiskLevel,
  { headline: string; explanation: string; action: string; reason: string; safetyNote: string }
> = {
  low: {
    headline: "Air quality is generally safe for normal routines",
    explanation: "Particulate levels are low today. Standard outdoor activity is fine.",
    action: "Enjoy normal outdoor activity and ventilate rooms during midday.",
    reason: "Current AQI is within the low-risk band.",
    safetyNote: "If anyone feels throat or eye irritation near traffic, move indoors.",
  },
  moderate: {
    headline: "Moderate pollution: time outdoor errands for cleaner hours",
    explanation: "Sensitive groups may notice mild irritation during peak traffic hours.",
    action: "Shift outdoor exercise to the cleanest window and avoid busy roads.",
    reason: "Moderate particulate levels increase dose during heavy exertion.",
    safetyNote: "Sensitive members should carry rescue inhalers and watch for coughing.",
  },
  high: {
    headline: "High pollution: move vigorous activity indoors and mask up",
    explanation: "Elevated PM2.5 can irritate airways, especially for children and seniors.",
    action: "Wear a fitted N95 mask outdoors and keep windows closed during peaks.",
    reason: "High PM2.5 concentrations raise respiratory strain.",
    safetyNote: "Seek medical care if wheezing, chest tightness, or breathlessness occurs.",
  },
  severe: {
    headline: "Severe air quality: stay indoors and filter indoor air",
    explanation: "Hazardous particulate levels pose acute risk to all household members.",
    action: "Cancel non-essential outdoor trips and run indoor filtration continuously.",
    reason: "Severe PM2.5 levels cause rapid respiratory and cardiovascular stress.",
    safetyNote: "Anyone with asthma, heart disease, or shortness of breath needs prompt care.",
  },
};

export const MEMBER_GUIDANCE_TABLE: Record<
  MemberKey,
  Record<RiskLevel, { limit: string; mask: string; tips: string[]; signs: string[] }>
> = {
  young_children: {
    low: {
      limit: "Normal outdoor play",
      mask: "Not required",
      tips: ["Prefer parks away from traffic"],
      signs: ["Unusual cough"],
    },
    moderate: {
      limit: "Up to 45 min in cleanest window",
      mask: "Child N95 near busy roads",
      tips: ["Choose indoor games during rush hour"],
      signs: ["Frequent coughing or fatigue"],
    },
    high: {
      limit: "Indoor play only; brief transit",
      mask: "Fitted N95/KF94 outdoors",
      tips: ["Keep school/play indoors"],
      signs: ["Fast breathing or wheezing"],
    },
    severe: {
      limit: "Stay indoors",
      mask: "Fitted N95 if transit is unavoidable",
      tips: ["Seal door gaps and run purifier"],
      signs: ["Wheezing, chest retractions, lethargy"],
    },
  },
  senior_citizens: {
    low: {
      limit: "Normal morning/afternoon walks",
      mask: "Optional near traffic",
      tips: ["Stay hydrated"],
      signs: ["Mild breathlessness"],
    },
    moderate: {
      limit: "30 min light walk in cleanest window",
      mask: "N95 along main roads",
      tips: ["Avoid early morning smog"],
      signs: ["Shortness of breath or dizziness"],
    },
    high: {
      limit: "Indoor stretching only",
      mask: "N95 for essential errands",
      tips: ["Monitor blood pressure and breathing"],
      signs: ["Chest discomfort or persistent cough"],
    },
    severe: {
      limit: "Stay strictly indoors",
      mask: "N95 for urgent medical trips",
      tips: ["Keep medications within reach"],
      signs: ["Chest pain, dizziness, labored breathing"],
    },
  },
  asthma_respiratory: {
    low: {
      limit: "Normal activity with inhaler on hand",
      mask: "Optional in dusty areas",
      tips: ["Carry reliever inhaler"],
      signs: ["Mild wheeze"],
    },
    moderate: {
      limit: "20-30 min light activity in clean window",
      mask: "Fitted N95 outdoors",
      tips: ["Pre-check symptoms before going out"],
      signs: ["Tight chest or needing reliever"],
    },
    high: {
      limit: "Indoors only",
      mask: "Fitted N95 for any outdoor exposure",
      tips: ["Follow written asthma action plan"],
      signs: ["Wheezing, coughing fits, low peak flow"],
    },
    severe: {
      limit: "Strict indoor shelter",
      mask: "N95 even for brief outdoor steps",
      tips: ["Keep HEPA purifier in bedroom"],
      signs: ["Severe breathlessness or blue lips"],
    },
  },
  working_adult: {
    low: {
      limit: "Normal commute and exercise",
      mask: "Optional on highways",
      tips: ["Prefer shaded, low-traffic routes"],
      signs: ["Eye irritation"],
    },
    moderate: {
      limit: "Shift runs to cleanest window",
      mask: "N95 on two-wheeler or open transit",
      tips: ["Close car vents in heavy traffic"],
      signs: ["Throat scratchiness"],
    },
    high: {
      limit: "Indoors for workouts; N95 commute",
      mask: "Fitted N95 throughout commute",
      tips: ["Use metro or carpool with recirculate"],
      signs: ["Headache, cough, fatigue"],
    },
    severe: {
      limit: "Work from home if possible",
      mask: "Fitted N95 for essential travel",
      tips: ["Avoid outdoor exertion completely"],
      signs: ["Persistent cough or chest tightness"],
    },
  },
};
