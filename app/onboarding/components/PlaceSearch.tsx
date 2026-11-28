"use client";

import type { KeyboardEvent, RefObject } from "react";
import { AlertCircle, Loader2, LocateFixed, Search, X } from "lucide-react";
import type { OsmSearchResult } from "@/lib/airQuality";
import PlaceSearchDropdown from "./PlaceSearchDropdown";

interface PlaceSearchProps {
  locationQuery: string;
  isDropdownOpen: boolean;
  isDetecting: boolean;
  isSearchingGeocode: boolean;
  osmResults: OsmSearchResult[];
  selectedIndex: number;
  gpsError: string | null;
  searchContainerRef: RefObject<HTMLDivElement | null>;
  searchInputRef: RefObject<HTMLInputElement | null>;
  onQueryChange: (val: string) => void;
  onFocusInput: () => void;
  onKeyDown: (e: KeyboardEvent<HTMLInputElement>) => void;
  onClearSearch: () => void;
  onDetectLocation: () => void;
  onSelectOsmPlace: (osm: OsmSearchResult) => void;
  onHoverResult: (idx: number) => void;
}

function SearchInputField(props: {
  locationQuery: string;
  isDropdownOpen: boolean;
  isSearchingGeocode: boolean;
  osmCount: number;
  searchInputRef: RefObject<HTMLInputElement | null>;
  onQueryChange: (val: string) => void;
  onFocusInput: () => void;
  onKeyDown: (e: KeyboardEvent<HTMLInputElement>) => void;
  onClearSearch: () => void;
}) {
  const {
    locationQuery,
    isDropdownOpen,
    isSearchingGeocode,
    osmCount,
    searchInputRef,
    onQueryChange,
    onFocusInput,
    onKeyDown,
    onClearSearch,
  } = props;
  const borderClass = isDropdownOpen
    ? "border-primary"
    : "border-outline-variant hover:border-on-surface-variant";

  return (
    <div
      className={`relative flex items-center rounded-xl bg-surface-container-lowest border transition-all shadow-xs focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/25 ${borderClass}`}
    >
      <Search
        className="w-5 h-5 absolute left-3.5 text-on-surface-variant pointer-events-none"
        aria-hidden="true"
      />
      <input
        ref={searchInputRef}
        type="text"
        role="combobox"
        aria-label="Search Indian city, locality, or 6-digit PIN code"
        aria-expanded={isDropdownOpen && osmCount > 0}
        aria-controls="onboarding-osm-results"
        aria-autocomplete="list"
        value={locationQuery}
        onFocus={onFocusInput}
        onChange={(e) => onQueryChange(e.target.value)}
        onKeyDown={onKeyDown}
        placeholder="Search Indian city, locality, or 6-digit PIN code (e.g. Rohini, BKC, Indiranagar, 110092)"
        className="w-full h-14 pl-11 pr-20 bg-transparent text-sm text-on-surface placeholder:text-on-surface-variant outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:rounded-xl"
        autoComplete="off"
        spellCheck={false}
      />
      <div className="absolute right-3 flex items-center gap-1.5">
        {isSearchingGeocode && (
          <Loader2 className="w-4 h-4 text-primary animate-spin" aria-hidden="true" />
        )}
        {locationQuery && (
          <button
            type="button"
            aria-label="Clear location search"
            onClick={onClearSearch}
            title="Clear search"
            className="p-1 rounded-full text-on-surface-variant hover:text-on-surface hover:bg-surface-container transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
}

export default function PlaceSearch(props: PlaceSearchProps) {
  const { locationQuery, isDropdownOpen, isDetecting, osmResults, gpsError, searchContainerRef } =
    props;

  return (
    <div className="space-y-2 pt-1">
      <div className="flex flex-col sm:flex-row gap-3 relative">
        <div ref={searchContainerRef} className="relative flex-1">
          <SearchInputField
            locationQuery={locationQuery}
            isDropdownOpen={isDropdownOpen}
            isSearchingGeocode={props.isSearchingGeocode}
            osmCount={osmResults.length}
            searchInputRef={props.searchInputRef}
            onQueryChange={props.onQueryChange}
            onFocusInput={props.onFocusInput}
            onKeyDown={props.onKeyDown}
            onClearSearch={props.onClearSearch}
          />
          {isDropdownOpen && (
            <PlaceSearchDropdown
              locationQuery={locationQuery}
              trimmed={locationQuery.trim()}
              isSearchingGeocode={props.isSearchingGeocode}
              osmResults={osmResults}
              selectedIndex={props.selectedIndex}
              onDetectLocation={props.onDetectLocation}
              onSelectOsmPlace={props.onSelectOsmPlace}
              onHoverResult={props.onHoverResult}
            />
          )}
        </div>

        <button
          type="button"
          onClick={props.onDetectLocation}
          disabled={isDetecting}
          className="h-14 px-4 sm:px-5 bg-primary-fixed text-on-primary-fixed hover:bg-primary-fixed-dim active:scale-95 rounded-xl font-medium text-sm flex items-center justify-center gap-2 transition-all shrink-0 border border-primary/25 cursor-pointer"
        >
          {isDetecting ? (
            <Loader2 className="w-5 h-5 text-primary animate-spin" aria-hidden="true" />
          ) : (
            <LocateFixed className="w-5 h-5 text-primary" aria-hidden="true" />
          )}
          <span>{isDetecting ? "Reading GPS..." : "Use my current location"}</span>
        </button>
      </div>
      {gpsError && (
        <p
          role="alert"
          className="text-xs text-error flex items-center gap-1.5 pl-1 animate-fade-in"
        >
          <AlertCircle className="w-4 h-4 text-error shrink-0" aria-hidden="true" />
          <span>{gpsError}</span>
        </p>
      )}
    </div>
  );
}
