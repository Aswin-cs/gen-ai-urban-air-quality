"use client";

import type { KeyboardEvent, RefObject } from "react";
import type { ConnectedStationState, OpenMeteoAirQuality } from "@/hooks/onboardingReducer";
import type { OsmSearchResult } from "@/lib/airQuality";
import AqPreview from "./AqPreview";
import MapPanel from "./MapPanel";
import PlaceSearch from "./PlaceSearch";

interface LocationStepProps {
  locationQuery: string;
  coords: { lat: number; lng: number };
  isDropdownOpen: boolean;
  isDetecting: boolean;
  isSearchingGeocode: boolean;
  osmResults: OsmSearchResult[];
  selectedIndex: number;
  gpsError: string | null;
  connectedStation: ConnectedStationState;
  airQualityData: OpenMeteoAirQuality | null;
  searchContainerRef: RefObject<HTMLDivElement | null>;
  searchInputRef: RefObject<HTMLInputElement | null>;
  onQueryChange: (val: string) => void;
  onFocusInput: () => void;
  onKeyDown: (e: KeyboardEvent<HTMLInputElement>) => void;
  onClearSearch: () => void;
  onDetectLocation: () => void;
  onSelectOsmPlace: (osm: OsmSearchResult) => void;
  onHoverResult: (idx: number) => void;
  onMapLocationChange: (lat: number, lng: number) => void;
}

export default function LocationStep(props: LocationStepProps) {
  const { coords, connectedStation, airQualityData, onMapLocationChange } = props;

  return (
    <section className="space-y-5 animate-fade-in-up">
      <div className="space-y-1">
        <div className="flex items-center gap-2">
          <span
            aria-hidden="true"
            className="w-6 h-6 rounded-full bg-primary-container text-on-primary text-xs font-bold flex items-center justify-center"
          >
            1
          </span>
          <h1 className="text-xl md:text-2xl font-bold text-on-surface tracking-tight">
            Where is your household located?
          </h1>
        </div>
        <p className="text-sm text-on-surface-variant pl-8 leading-relaxed">
          We connect to the nearest real-time CPCB / OpenAQ ground monitoring station across India
          to calibrate your daily plan.
        </p>
      </div>

      <PlaceSearch {...props} />

      <MapPanel
        lat={coords.lat}
        lng={coords.lng}
        stationName={connectedStation.name}
        pm25={
          airQualityData
            ? airQualityData.pm25 !== undefined
              ? `${airQualityData.pm25} µg/m³`
              : "Data unavailable"
            : "Live Sync"
        }
        onLocationChange={onMapLocationChange}
      />

      <AqPreview connectedStation={connectedStation} airQualityData={airQualityData} />
    </section>
  );
}
