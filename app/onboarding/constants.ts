import {
  Activity,
  AppWindow,
  Baby,
  Bike,
  Car,
  Fan,
  Footprints,
  HeartPulse,
  Laptop,
  Train,
  User,
} from "lucide-react";
import type { CommuteKey, IndoorSetupKey, VulnerabilityKey } from "@/hooks/onboardingReducer";

export const VULNERABILITY_CARDS: Array<{
  key: VulnerabilityKey;
  title: string;
  description: string;
  icon: typeof Baby;
}> = [
  {
    key: "children",
    title: "Young Children / School-Goers",
    description: "Safe outdoor play windows, school bus exposure & pediatric mask thresholds.",
    icon: Baby,
  },
  {
    key: "seniors",
    title: "Senior Citizens (60+)",
    description: "Morning walk rescheduling, indoor cold drafts & cardiopulmonary vigilance.",
    icon: HeartPulse,
  },
  {
    key: "respiratory",
    title: "Asthma / Respiratory Sensitivity",
    description: "Strict PM2.5 spike pre-warnings, humidification advice & N95 fit alerts.",
    icon: Activity,
  },
  {
    key: "adult",
    title: "Working Adult / Wellness",
    description: "Commute exposure minimization & evening exercise window optimization.",
    icon: User,
  },
];

export const VULNERABILITY_LABELS: Record<VulnerabilityKey, string> = {
  children: "Young Children",
  seniors: "Senior Citizens",
  respiratory: "Asthma / Respiratory",
  adult: "Working Adults",
};

export const COMMUTE_OPTIONS: Array<{ key: CommuteKey; label: string; icon: typeof Bike }> = [
  { key: "two_wheeler", label: "Two-Wheeler", icon: Bike },
  { key: "car", label: "Personal Car", icon: Car },
  { key: "metro", label: "Metro / Bus", icon: Train },
  { key: "walk", label: "Walk / Cycle", icon: Footprints },
  { key: "wfh", label: "Work From Home", icon: Laptop },
];

export const INDOOR_SETUP_OPTIONS: Array<{
  key: IndoorSetupKey;
  title: string;
  description: string;
  icon: typeof Fan;
}> = [
  {
    key: "purifier",
    title: "Have HEPA Air Purifier",
    description: "We optimize CADR fan schedules, night bedroom mode & filter life economics.",
    icon: Fan,
  },
  {
    key: "natural",
    title: "Natural Ventilation Only",
    description: "Zero-cost timed cross-ventilation, wet microfiber mopping & window draft seals.",
    icon: AppWindow,
  },
];

export const OUTDOOR_WINDOW_OPTIONS: Array<{
  key: "morning" | "commute" | "evening";
  label: string;
}> = [
  { key: "morning", label: "Morning School Run / Walk (6:30 AM – 9:00 AM)" },
  { key: "commute", label: "Daytime Work Commute & Transit" },
  { key: "evening", label: "Evening Park Play / Errands (5:30 PM – 7:30 PM)" },
];
