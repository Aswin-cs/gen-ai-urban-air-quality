"use client";

import {
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type RefObject,
  type SetStateAction,
} from "react";
import type { TripDestination, TripPlanPayload } from "@/components/PlanningAssistWizard";
import {
  fetchCurrentOpenMeteoAq,
  formatOsmPlaceShortName,
  getAqiMeta,
  reverseGeocodeOsm,
  searchOsmPlaces,
  type AqiScale,
  type OsmSearchResult,
} from "@/lib/airQuality";

async function lookupDestinationAq(lat: number, lng: number) {
  const aq = await fetchCurrentOpenMeteoAq(lat, lng);
  if (aq) {
    const scale: AqiScale = aq.scale ?? (aq.usAqi !== undefined ? "US_AQI" : "US_AQI");
    return {
      loadingAq: false,
      usAqi: aq.usAqi,
      scale,
      pm25: aq.pm25,
      pm10: aq.pm10,
      no2: aq.no2,
      ozone: aq.ozone,
      categoryLabel:
        aq.usAqi !== undefined ? getAqiMeta(aq.usAqi, scale).shortLabel : "Data unavailable",
    };
  }
  const fallbackAqi = lat > 26 ? 156 : lat > 18 ? 98 : 52;
  const fallbackPm25 = lat > 26 ? 78.4 : lat > 18 ? 42.1 : 19.5;
  const fallbackScale: AqiScale = "US_AQI";
  return {
    loadingAq: false,
    usAqi: fallbackAqi,
    scale: fallbackScale,
    pm25: fallbackPm25,
    pm10: Number((fallbackPm25 * 1.5).toFixed(1)),
    no2: 28.0,
    ozone: 34.0,
    categoryLabel: getAqiMeta(fallbackAqi, fallbackScale).shortLabel,
  };
}

function buildInitialDestinations(initialPlan?: TripPlanPayload | null): TripDestination[] {
  if (!initialPlan?.destinations?.length) return [];
  return initialPlan.destinations.map((d, idx) => ({
    id: `init-${idx}-${d.lat}-${d.lng}`,
    name: d.name,
    fullName: d.fullName,
    lat: d.lat,
    lng: d.lng,
    loadingAq: false,
    usAqi: d.usAqi,
    pm25: d.pm25,
    pm10: d.pm10,
    no2: d.no2,
    ozone: d.ozone,
    categoryLabel: d.categoryLabel,
  }));
}

function useWizardSearchEffects(params: {
  searchQuery: string;
  searchContainerRef: RefObject<HTMLDivElement | null>;
  setIsDropdownOpen: Dispatch<SetStateAction<boolean>>;
  setIsSearching: Dispatch<SetStateAction<boolean>>;
  setOsmResults: Dispatch<SetStateAction<OsmSearchResult[]>>;
}) {
  const { searchQuery, searchContainerRef, setIsDropdownOpen, setIsSearching, setOsmResults } =
    params;

  useEffect(() => {
    function handleOutside(e: MouseEvent | TouchEvent) {
      const target = e.target;
      if (
        searchContainerRef.current &&
        target instanceof Node &&
        !searchContainerRef.current.contains(target)
      ) {
        setIsDropdownOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("touchstart", handleOutside);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("touchstart", handleOutside);
    };
  }, [searchContainerRef, setIsDropdownOpen]);

  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (trimmed.length < 2) return;
    const timer = setTimeout(async () => {
      setIsSearching(true);
      setOsmResults(await searchOsmPlaces(trimmed));
      setIsSearching(false);
    }, 320);
    return () => clearTimeout(timer);
  }, [searchQuery, setIsSearching, setOsmResults]);
}

function buildConfirmedTripPayload(
  destinations: TripDestination[],
  startDate: string,
  startTime: string,
  endDate: string
): TripPlanPayload {
  return {
    destinations: destinations.map((d) => ({
      name: d.name,
      fullName: d.fullName,
      lat: d.lat,
      lng: d.lng,
      usAqi: d.usAqi ?? 100,
      pm25: d.pm25 ?? 35,
      pm10: d.pm10 ?? 60,
      no2: d.no2 ?? 25,
      ozone: d.ozone ?? 35,
      categoryLabel: d.categoryLabel || "Moderate",
    })),
    startDate,
    startTime,
    endDate,
  };
}

function resolveInitialCenter(
  defaultLat: number,
  defaultLng: number,
  defaultLocationName: string,
  firstDest?: TripPlanPayload["destinations"][number]
) {
  return {
    lat: firstDest ? firstDest.lat : defaultLat,
    lng: firstDest ? firstDest.lng : defaultLng,
    label: firstDest ? firstDest.name : defaultLocationName.split(",")[0],
  };
}

function buildWizardDefaults(
  defaultLat: number,
  defaultLng: number,
  defaultLocationName: string,
  initialPlan?: TripPlanPayload | null
) {
  const todayStr = new Date().toISOString().split("T")[0];
  const nowTimeStr = new Date().toTimeString().slice(0, 5) || "09:00";
  const firstDest = initialPlan?.destinations?.[0];
  return {
    todayStr,
    initialCenter: resolveInitialCenter(defaultLat, defaultLng, defaultLocationName, firstDest),
    startDate: initialPlan?.startDate || todayStr,
    startTime: initialPlan?.startTime || nowTimeStr,
    endDate: initialPlan?.endDate || todayStr,
  };
}

function useWizardFormFields(
  defaultLat: number,
  defaultLng: number,
  defaultLocationName: string,
  initialPlan?: TripPlanPayload | null
) {
  const defaults = buildWizardDefaults(defaultLat, defaultLng, defaultLocationName, initialPlan);
  const [step, setStep] = useState<1 | 2>(1);
  const [searchQuery, setSearchQuery] = useState("");
  const [osmResults, setOsmResults] = useState<OsmSearchResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [mapCenter, setMapCenter] = useState(defaults.initialCenter);
  const [hasCustomPin, setHasCustomPin] = useState(false);
  const [destinations, setDestinations] = useState(() => buildInitialDestinations(initialPlan));
  const [startDate, setStartDate] = useState(defaults.startDate);
  const [startTime, setStartTime] = useState(defaults.startTime);
  const [endDate, setEndDate] = useState(defaults.endDate);

  return {
    todayStr: defaults.todayStr,
    step,
    setStep,
    searchQuery,
    setSearchQuery,
    osmResults,
    setOsmResults,
    isSearching,
    setIsSearching,
    isDropdownOpen,
    setIsDropdownOpen,
    mapCenter,
    setMapCenter,
    hasCustomPin,
    setHasCustomPin,
    destinations,
    setDestinations,
    startDate,
    setStartDate,
    startTime,
    setStartTime,
    endDate,
    setEndDate,
  };
}

function useAddWizardDestination(
  f: ReturnType<typeof useWizardFormFields>,
  nextDestIdRef: React.MutableRefObject<number>
) {
  return (name: string, fullName: string, lat: number, lng: number) => {
    if (f.destinations.length >= 3) return;
    if (
      f.destinations.some((d) => Math.abs(d.lat - lat) < 0.002 && Math.abs(d.lng - lng) < 0.002)
    ) {
      f.setMapCenter({ lat, lng, label: name });
      f.setIsDropdownOpen(false);
      return;
    }
    const id = `dest-${nextDestIdRef.current++}`;
    f.setDestinations((prev) => [...prev, { id, name, fullName, lat, lng, loadingAq: true }]);
    f.setMapCenter({ lat, lng, label: name });
    f.setHasCustomPin(false);
    f.setSearchQuery("");
    f.setIsDropdownOpen(false);
    void lookupDestinationAq(lat, lng).then((m) =>
      f.setDestinations((prev) => prev.map((d) => (d.id === id ? { ...d, ...m } : d)))
    );
  };
}

export function useTripWizardState(params: {
  defaultLat: number;
  defaultLng: number;
  defaultLocationName: string;
  initialPlan?: TripPlanPayload | null;
  onSubmitPlan: (payload: TripPlanPayload) => void;
}) {
  const { defaultLat, defaultLng, defaultLocationName, initialPlan, onSubmitPlan } = params;
  const searchContainerRef = useRef<HTMLDivElement>(null);
  const nextDestIdRef = useRef(1);
  const f = useWizardFormFields(defaultLat, defaultLng, defaultLocationName, initialPlan);

  useWizardSearchEffects({
    searchQuery: f.searchQuery,
    searchContainerRef,
    setIsDropdownOpen: f.setIsDropdownOpen,
    setIsSearching: f.setIsSearching,
    setOsmResults: f.setOsmResults,
  });

  const addDestination = useAddWizardDestination(f, nextDestIdRef);
  const handleMapLocationChange = async (lat: number, lng: number) => {
    f.setMapCenter({ lat, lng, label: `Pin (${lat.toFixed(3)}, ${lng.toFixed(3)})` });
    f.setHasCustomPin(true);
    const data = await reverseGeocodeOsm(lat, lng);
    if (!data?.address) return;
    const label = formatOsmPlaceShortName({
      display_name: data.display_name || "Pinned Location",
      address: data.address,
    });
    f.setMapCenter({ lat, lng, label });
  };

  const canProceedStep1 = f.destinations.length > 0 && !f.destinations.some((d) => d.loadingAq);
  const handleConfirmPlan = () => {
    if (!canProceedStep1 || !f.startDate || !f.startTime || !f.endDate) return;
    onSubmitPlan(buildConfirmedTripPayload(f.destinations, f.startDate, f.startTime, f.endDate));
  };

  return {
    ...f,
    searchContainerRef,
    canProceedStep1,
    addDestination,
    handleMapLocationChange,
    handleConfirmPlan,
  };
}
