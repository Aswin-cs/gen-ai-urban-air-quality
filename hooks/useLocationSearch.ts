"use client";

import { useCallback, useEffect, useRef, type Dispatch, type RefObject } from "react";
import { reverseGeocodeOsm, searchOsmPlaces, type OsmSearchResult } from "@/lib/airQuality";
import type { OnboardingAction } from "./onboardingReducer";

type OsmAddress = OsmSearchResult["address"];

function pickFirstNonEmpty(values: Array<string | undefined>): string {
  return values.find(Boolean) || "";
}

function formatOsmSelectionName(osm: OsmSearchResult): string {
  const a = osm.address;
  const parts = [
    pickFirstNonEmpty([a?.suburb, a?.neighbourhood, a?.locality]),
    pickFirstNonEmpty([a?.city, a?.town, a?.state_district]),
    a?.state,
    a?.postcode ? `PIN ${a.postcode}` : "",
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(", ") : osm.display_name.split(",").slice(0, 3).join(", ");
}

function formatReverseGeocodeName(
  data: { display_name?: string; address?: OsmAddress } | null,
  fallback: string
): string {
  if (!data) return fallback;
  const addr = data.address ?? {};
  const parts = [
    pickFirstNonEmpty([
      addr.suburb,
      addr.neighbourhood,
      addr.residential,
      addr.subdistrict,
      addr.locality,
    ]),
    pickFirstNonEmpty([addr.city, addr.town, addr.village, addr.county, addr.state_district]),
    addr.state,
    addr.postcode ? `PIN ${addr.postcode}` : "",
  ].filter(Boolean);
  if (parts.length > 0) return parts.join(", ");
  return data.display_name ? data.display_name.split(",").slice(0, 3).join(", ") : fallback;
}

function getGpsErrorMessage(error: GeolocationPositionError): string {
  if (error.code === error.PERMISSION_DENIED) {
    return "Location permission denied. Please allow location access in your browser.";
  }
  if (error.code === error.POSITION_UNAVAILABLE) {
    return "GPS position is unavailable. Please search for a city or locality above.";
  }
  if (error.code === error.TIMEOUT) {
    return "GPS request timed out. Please try again.";
  }
  return "Unable to retrieve device GPS location.";
}

function useDropdownSearchEffects(
  locationQuery: string,
  searchContainerRef: RefObject<HTMLDivElement | null>,
  dispatch: Dispatch<OnboardingAction>
) {
  useEffect(() => {
    function handleClickOutside(event: MouseEvent | TouchEvent) {
      const target = event.target;
      if (
        searchContainerRef.current &&
        target instanceof Node &&
        !searchContainerRef.current.contains(target)
      ) {
        dispatch({ type: "SET_DROPDOWN_OPEN", open: false });
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("touchstart", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("touchstart", handleClickOutside);
    };
  }, [searchContainerRef, dispatch]);

  const trimmed = locationQuery.trim();
  useEffect(() => {
    if (!trimmed || trimmed.length < 2) return;
    const timer = setTimeout(async () => {
      dispatch({ type: "SET_SEARCHING_GEOCODE", searching: true });
      const data = await searchOsmPlaces(trimmed, "in");
      dispatch({ type: "SET_OSM_RESULTS", results: data });
      dispatch({ type: "SET_SEARCHING_GEOCODE", searching: false });
    }, 320);
    return () => clearTimeout(timer);
  }, [trimmed, dispatch]);
}

function applyPinUpdate(
  dispatch: Dispatch<OnboardingAction>,
  lat: number,
  lng: number,
  addr: OsmAddress
) {
  const parts = addr
    ? [
        addr.suburb ||
          addr.neighbourhood ||
          addr.residential ||
          addr.subdistrict ||
          addr.locality ||
          "",
        addr.city || addr.town || addr.village || "",
      ].filter(Boolean)
    : [];
  const query =
    parts.length > 0
      ? `${parts.join(", ")} (${lat.toFixed(3)}°N, ${lng.toFixed(3)}°E)`
      : `Custom Pin (${lat.toFixed(4)}, ${lng.toFixed(4)})`;
  const nodeLabel = parts.length > 0 ? parts[0] : `Pin ${lat.toFixed(2)}°N, ${lng.toFixed(2)}°E`;
  dispatch({ type: "SET_LOCATION_QUERY", query });
  dispatch({
    type: "SET_STATION",
    station: {
      name: `Air Telemetry Node (${nodeLabel})`,
      pm25: "Live Sync",
      temp: "Live",
      distance: "Calibrated to map pin",
    },
  });
}

function useOsmPlaceSelectHandler(dispatch: Dispatch<OnboardingAction>) {
  return useCallback(
    (osm: OsmSearchResult) => {
      dispatch({ type: "SET_GPS_ERROR", error: null });
      const lat = parseFloat(osm.lat);
      const lng = parseFloat(osm.lon);
      const placeName = formatOsmSelectionName(osm);
      dispatch({ type: "SET_LOCATION_QUERY", query: placeName, clearResults: true });
      dispatch({ type: "SET_COORDS", coords: { lat, lng } });
      dispatch({
        type: "SET_STATION",
        station: {
          name: `Air Monitoring Node (${placeName.split(",")[0].trim()})`,
          pm25: "Syncing...",
          temp: "Live",
          distance: "Calibrated to search pin",
        },
      });
      dispatch({ type: "SET_DROPDOWN_OPEN", open: false });
    },
    [dispatch]
  );
}

function useGpsDetectHandler(dispatch: Dispatch<OnboardingAction>) {
  return useCallback(() => {
    dispatch({ type: "SET_GPS_ERROR", error: null });
    dispatch({ type: "SET_DROPDOWN_OPEN", open: false });
    if (typeof window === "undefined" || !navigator.geolocation) {
      dispatch({ type: "SET_GPS_ERROR", error: "Geolocation is not supported by your browser" });
      return;
    }
    dispatch({ type: "SET_DETECTING", detecting: true });
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude, longitude } = pos.coords;
        dispatch({ type: "SET_COORDS", coords: { lat: latitude, lng: longitude } });
        const fallback = `Live GPS (${latitude.toFixed(4)}, ${longitude.toFixed(4)})`;
        const placeName = formatReverseGeocodeName(
          await reverseGeocodeOsm(latitude, longitude),
          fallback
        );
        dispatch({ type: "SET_LOCATION_QUERY", query: placeName });
        dispatch({
          type: "SET_STATION",
          station: {
            name: `GPS Telemetry Node (${placeName.split(",")[0].trim()})`,
            pm25: "Live Sync",
            temp: "Live",
            distance: "0.2 km from GPS pin",
          },
        });
        dispatch({ type: "SET_DETECTING", detecting: false });
      },
      (err) => {
        dispatch({ type: "SET_DETECTING", detecting: false });
        dispatch({ type: "SET_GPS_ERROR", error: getGpsErrorMessage(err) });
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 30000 }
    );
  }, [dispatch]);
}

export function useLocationSearch(locationQuery: string, dispatch: Dispatch<OnboardingAction>) {
  const searchContainerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useDropdownSearchEffects(locationQuery, searchContainerRef, dispatch);
  const handleSelectOsmPlace = useOsmPlaceSelectHandler(dispatch);
  const handleDetectLocation = useGpsDetectHandler(dispatch);
  const handleMapLocationChange = useCallback(
    async (newLat: number, newLng: number) => {
      dispatch({ type: "SET_GPS_ERROR", error: null });
      dispatch({ type: "SET_COORDS", coords: { lat: newLat, lng: newLng } });
      const data = await reverseGeocodeOsm(newLat, newLng);
      applyPinUpdate(dispatch, newLat, newLng, data?.address);
    },
    [dispatch]
  );

  return {
    searchContainerRef,
    searchInputRef,
    handleSelectOsmPlace,
    handleDetectLocation,
    handleMapLocationChange,
  };
}
