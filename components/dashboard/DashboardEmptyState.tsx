"use client";

import Link from "next/link";
import MaterialLoader from "@/components/MaterialLoader";

interface DashboardEmptyStateProps {
  isLoading: boolean;
  isRecalibrating: boolean;
  onRecalibrate: () => void;
}

export default function DashboardEmptyState({
  isLoading,
  isRecalibrating,
  onRecalibrate,
}: DashboardEmptyStateProps) {
  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center py-16 animate-fade-in">
        <MaterialLoader
          title="Calibrating VayuPulse AI"
          subtitle="Checking live atmospheric telemetry and synchronizing your household air protection strategy..."
          steps={[
            { label: "Fetching real-time AQI & PM2.5 telemetry", done: true },
            { label: "Evaluating boundary layer & safe windows", active: true },
            { label: "Loading personalized routine & IAQ checklist" },
          ]}
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center justify-center gap-6 py-24 animate-fade-in">
      <div
        aria-hidden="true"
        className="w-20 h-20 rounded-3xl bg-primary-fixed flex items-center justify-center"
      >
        <span className="material-symbols-outlined text-4xl text-primary">eco</span>
      </div>
      <div className="text-center max-w-md">
        <h1 tabIndex={-1} className="text-xl font-bold text-on-surface">
          Welcome to VayuPulse
        </h1>
        <p className="text-sm text-on-surface-variant mt-2 leading-relaxed">
          Set up your household profile to generate a personalized air quality protection plan
          powered by Gemini AI.
        </p>
      </div>
      <div className="flex items-center gap-3">
        <Link
          href="/onboarding"
          className="h-11 px-6 rounded-full bg-primary text-on-primary text-sm font-semibold flex items-center gap-2 shadow-sm hover:opacity-90 transition-opacity"
        >
          <span aria-hidden="true" className="material-symbols-outlined text-xl">
            tune
          </span>
          Set Up Profile
        </Link>
        <button
          onClick={onRecalibrate}
          disabled={isRecalibrating}
          className="h-11 px-6 rounded-full bg-surface-container hover:bg-surface-container-high text-on-surface text-sm font-semibold flex items-center gap-2 shadow-2xs cursor-pointer disabled:opacity-60"
          type="button"
        >
          <span
            aria-hidden="true"
            className={`material-symbols-outlined text-xl ${isRecalibrating ? "animate-spin" : ""}`}
          >
            refresh
          </span>
          {isRecalibrating ? "Generating..." : "Generate Plan"}
        </button>
      </div>
    </div>
  );
}
