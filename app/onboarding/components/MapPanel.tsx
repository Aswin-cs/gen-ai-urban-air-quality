"use client";

import dynamic from "next/dynamic";
import { Loader2 } from "lucide-react";

const LeafletMap = dynamic(() => import("./LeafletMap"), {
  ssr: false,
  loading: () => (
    <div className="relative w-full h-[220px] rounded-2xl border border-outline-variant bg-surface-container flex items-center justify-center">
      <div className="flex items-center gap-2 text-sm text-on-surface-variant">
        <Loader2 className="w-5 h-5 text-primary animate-spin" aria-hidden="true" />
        <span>Loading OpenStreetMap &amp; live sensor nodes...</span>
      </div>
    </div>
  ),
});

interface MapPanelProps {
  lat: number;
  lng: number;
  stationName: string;
  pm25: string;
  onLocationChange: (lat: number, lng: number) => void;
}

export default function MapPanel({ lat, lng, stationName, pm25, onLocationChange }: MapPanelProps) {
  return (
    <LeafletMap
      lat={lat}
      lng={lng}
      stationName={stationName}
      pm25={pm25}
      onLocationChange={onLocationChange}
    />
  );
}
