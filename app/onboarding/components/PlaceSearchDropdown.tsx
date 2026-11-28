"use client";

import { Building2, Loader2, LocateFixed, Navigation, Search } from "lucide-react";
import type { OsmSearchResult } from "@/lib/airQuality";

interface PlaceSearchDropdownProps {
  locationQuery: string;
  trimmed: string;
  isSearchingGeocode: boolean;
  osmResults: OsmSearchResult[];
  selectedIndex: number;
  onDetectLocation: () => void;
  onSelectOsmPlace: (osm: OsmSearchResult) => void;
  onHoverResult: (idx: number) => void;
}

export default function PlaceSearchDropdown({
  locationQuery,
  trimmed,
  isSearchingGeocode,
  osmResults,
  selectedIndex,
  onDetectLocation,
  onSelectOsmPlace,
  onHoverResult,
}: PlaceSearchDropdownProps) {
  return (
    <div className="absolute left-0 right-0 top-16 mt-1.5 bg-surface-container-lowest border border-outline-variant rounded-2xl shadow-xl z-50 overflow-hidden max-h-84 overflow-y-auto divide-y divide-surface-container animate-scale-in">
      {(!trimmed || trimmed.length < 2) && (
        <div className="p-3 space-y-2">
          <button
            type="button"
            onClick={onDetectLocation}
            className="w-full px-3.5 py-3 hover:bg-surface-container rounded-xl cursor-pointer flex items-center gap-3 transition-colors text-left group"
          >
            <div
              aria-hidden="true"
              className="w-9 h-9 rounded-xl bg-primary-fixed text-primary flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform"
            >
              <LocateFixed className="w-5 h-5" />
            </div>
            <div>
              <div className="text-sm font-semibold text-on-primary-fixed">Use Live Device GPS</div>
              <div className="text-xs text-on-surface-variant">
                Pin your current coordinates and query local air quality
              </div>
            </div>
          </button>
          <div className="px-3.5 py-2 text-xs text-on-surface-variant border-t border-surface-container flex items-center gap-2">
            <Search className="w-3.5 h-3.5 text-on-surface-variant" aria-hidden="true" />
            <span>
              Type 2 or more characters to search any Indian city, area, or PIN code live.
            </span>
          </div>
        </div>
      )}

      {trimmed.length >= 2 && isSearchingGeocode && (
        <div className="p-6 flex items-center justify-center gap-2.5 text-sm text-on-surface-variant">
          <Loader2 className="w-5 h-5 text-primary animate-spin" aria-hidden="true" />
          <span>Searching live locations via OpenStreetMap...</span>
        </div>
      )}

      {osmResults.length > 0 && (
        <OsmResultsList
          osmResults={osmResults}
          selectedIndex={selectedIndex}
          onSelectOsmPlace={onSelectOsmPlace}
          onHoverResult={onHoverResult}
        />
      )}

      {trimmed.length >= 2 && osmResults.length === 0 && !isSearchingGeocode && (
        <div className="p-6 text-center text-on-surface-variant space-y-1">
          <p className="text-xs font-semibold text-on-surface">
            No live locations found for &ldquo;{locationQuery}&rdquo;
          </p>
          <p className="text-xs text-on-surface-variant max-w-sm mx-auto">
            Try searching by city name, major colony, or 6-digit Indian PIN code.
          </p>
        </div>
      )}
    </div>
  );
}

function OsmResultsList({
  osmResults,
  selectedIndex,
  onSelectOsmPlace,
  onHoverResult,
}: {
  osmResults: OsmSearchResult[];
  selectedIndex: number;
  onSelectOsmPlace: (osm: OsmSearchResult) => void;
  onHoverResult: (idx: number) => void;
}) {
  return (
    <div>
      <div className="px-4 py-2 bg-surface-container-low flex items-center justify-between text-xs font-semibold text-on-surface-variant uppercase tracking-wider sticky top-0 z-10 border-b border-outline-variant">
        <span className="flex items-center gap-1.5">
          <Building2 className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
          <span>Live OpenStreetMap Locations</span>
        </span>
        <span className="text-primary font-medium lowercase">{osmResults.length} matches</span>
      </div>
      <div
        id="onboarding-osm-results"
        role="listbox"
        aria-label="OpenStreetMap location suggestions"
        className="divide-y divide-surface-container"
      >
        {osmResults.map((osm, idx) => {
          const isHighlighted = selectedIndex === idx;
          const parts = osm.display_name.split(",");
          const mainTitle = parts[0]?.trim();
          const subTitle = parts.slice(1, 4).join(",").trim();

          return (
            <div
              key={osm.place_id}
              role="option"
              tabIndex={-1}
              aria-selected={isHighlighted}
              onClick={() => onSelectOsmPlace(osm)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onSelectOsmPlace(osm);
                }
              }}
              onMouseEnter={() => onHoverResult(idx)}
              className={`px-4 py-3 cursor-pointer flex items-center justify-between gap-3 transition-colors ${
                isHighlighted ? "bg-primary-fixed/40" : "hover:bg-surface-container-low"
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <div
                  aria-hidden="true"
                  className="w-9 h-9 rounded-xl bg-surface-container text-primary flex items-center justify-center shrink-0"
                >
                  <Navigation className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-on-surface truncate">{mainTitle}</div>
                  <div className="text-xs text-on-surface-variant truncate mt-0.5">
                    {subTitle || osm.display_name}
                  </div>
                </div>
              </div>
              <span className="text-xs font-medium text-primary bg-primary-fixed/60 border border-primary/25 px-2.5 py-1 rounded-full shrink-0">
                Pin onto Map
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
