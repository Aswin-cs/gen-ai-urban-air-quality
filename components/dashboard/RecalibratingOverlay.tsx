"use client";

import MaterialLoader from "@/components/MaterialLoader";

interface RecalibratingOverlayProps {
  isRecalibrating: boolean;
  isGeneratingTripPlan: boolean;
  isPlanningTab: boolean;
  locationName?: string;
}

export default function RecalibratingOverlay({
  isRecalibrating,
  isGeneratingTripPlan,
  isPlanningTab,
  locationName,
}: RecalibratingOverlayProps) {
  const showTripLoader = isGeneratingTripPlan && isPlanningTab;
  if (!isRecalibrating && !showTripLoader) return null;

  const shortLocation = locationName ? locationName.split(",")[0] : "your location";

  return (
    <div
      role="status"
      aria-live="assertive"
      aria-busy="true"
      className="fixed inset-0 bg-surface-bright/80 backdrop-blur-md z-[100] flex items-center justify-center p-6 animate-fade-in select-none"
    >
      {showTripLoader ? (
        <MaterialLoader
          title="Building Trip & Outdoor Plan"
          subtitle="Checking multi-day Open-Meteo air quality forecasts for your destinations and personalizing your Gemini AI exposure plan..."
          steps={[
            { label: "Fetching hourly air quality for destinations", done: true },
            { label: "Evaluating household exposure windows", active: true },
            { label: "Generating packing list & cleaner alternatives" },
          ]}
        />
      ) : (
        <MaterialLoader
          title="Recalibrating Air Quality Plan"
          subtitle={`Rechecking live Open-Meteo telemetry for ${shortLocation} and generating your updated Gemini AI strategy...`}
          compact
        />
      )}
    </div>
  );
}
