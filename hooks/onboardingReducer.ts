import type { AqiMeta, OsmSearchResult } from "@/lib/airQuality";
import { DEFAULT_COORDS } from "@/lib/constants";

export type VulnerabilityKey = "children" | "seniors" | "respiratory" | "adult";
export type CommuteKey = "two_wheeler" | "car" | "metro" | "walk" | "wfh";
export type IndoorSetupKey = "purifier" | "natural";

export interface OpenMeteoAirQuality {
  usAqi: number;
  europeanAqi: number;
  pm25: number;
  pm10: number;
  no2: number;
  ozone: number;
  co: number;
  so2: number;
  time: string;
  category: AqiMeta;
}

export interface OnboardingWindows {
  morning: boolean;
  commute: boolean;
  evening: boolean;
  custom: string;
  customList: string[];
}

export interface ConnectedStationState {
  name: string;
  pm25: string;
  temp: string;
  distance: string;
}

export interface OnboardingFormState {
  isExistingUser: boolean;
  isEditingProfile: boolean;
  isCheckingUserStatus: boolean;
  currentStep: 1 | 2;
  locationQuery: string;
  coords: { lat: number; lng: number };
  vulnerabilities: VulnerabilityKey[];
  commute: CommuteKey;
  indoorSetup: IndoorSetupKey;
  windows: OnboardingWindows;
  customWindowInput: string;
  isDropdownOpen: boolean;
  isDetecting: boolean;
  isSearchingGeocode: boolean;
  osmResults: OsmSearchResult[];
  selectedIndex: number;
  gpsError: string | null;
  connectedStation: ConnectedStationState;
  airQualityData: OpenMeteoAirQuality | null;
  aqSource: "CPCB" | "Open-Meteo";
  isFetchingAirQuality: boolean;
  isOnboardingSaved: boolean;
  isSubmitting: boolean;
}

export type OnboardingAction =
  | { type: "SET_CHECKING_STATUS"; checking: boolean }
  | {
      type: "HYDRATE_EXISTING_USER";
      locationQuery?: string;
      coords?: { lat: number; lng: number };
      vulnerabilities?: VulnerabilityKey[];
      commute?: CommuteKey;
      indoorSetup?: IndoorSetupKey;
      windows?: OnboardingWindows;
    }
  | { type: "SET_EDITING_PROFILE"; editing: boolean; step?: 1 | 2 }
  | { type: "SET_STEP"; step: 1 | 2 }
  | { type: "SET_LOCATION_QUERY"; query: string; clearResults?: boolean }
  | { type: "SET_COORDS"; coords: { lat: number; lng: number } }
  | { type: "SET_STATION"; station: ConnectedStationState }
  | { type: "SET_DROPDOWN_OPEN"; open: boolean }
  | { type: "SET_SELECTED_INDEX"; index: number }
  | { type: "SET_DETECTING"; detecting: boolean }
  | { type: "SET_SEARCHING_GEOCODE"; searching: boolean }
  | { type: "SET_OSM_RESULTS"; results: OsmSearchResult[] }
  | { type: "SET_GPS_ERROR"; error: string | null }
  | { type: "SET_FETCHING_AQ"; fetching: boolean }
  | {
      type: "SET_AIR_QUALITY";
      data: OpenMeteoAirQuality;
      source: "CPCB" | "Open-Meteo";
      station?: ConnectedStationState;
    }
  | { type: "TOGGLE_VULNERABILITY"; key: VulnerabilityKey }
  | { type: "SET_COMMUTE"; commute: CommuteKey }
  | { type: "SET_INDOOR_SETUP"; setup: IndoorSetupKey }
  | { type: "SET_WINDOWS"; windows: OnboardingWindows }
  | { type: "SET_CUSTOM_WINDOW_INPUT"; value: string }
  | { type: "ADD_CUSTOM_WINDOW" }
  | { type: "REMOVE_CUSTOM_WINDOW"; index: number }
  | { type: "SET_SUBMITTING"; submitting: boolean }
  | { type: "SET_ONBOARDING_SAVED"; saved: boolean };

export const initialOnboardingState: OnboardingFormState = {
  isExistingUser: false,
  isEditingProfile: false,
  isCheckingUserStatus: true,
  currentStep: 1,
  locationQuery: DEFAULT_COORDS.label,
  coords: { lat: DEFAULT_COORDS.lat, lng: DEFAULT_COORDS.lng },
  vulnerabilities: ["children", "seniors"],
  commute: "two_wheeler",
  indoorSetup: "purifier",
  windows: { morning: true, commute: true, evening: true, custom: "", customList: [] },
  customWindowInput: "",
  isDropdownOpen: false,
  isDetecting: false,
  isSearchingGeocode: false,
  osmResults: [],
  selectedIndex: -1,
  gpsError: null,
  connectedStation: {
    name: "Air Telemetry Node (New Delhi)",
    pm25: "Live Sync",
    temp: "Live",
    distance: "0.5 km from pin",
  },
  airQualityData: null,
  aqSource: "Open-Meteo",
  isFetchingAirQuality: false,
  isOnboardingSaved: false,
  isSubmitting: false,
};

function hydrateExistingUser(
  state: OnboardingFormState,
  action: Extract<OnboardingAction, { type: "HYDRATE_EXISTING_USER" }>
): OnboardingFormState {
  const stationName = action.locationQuery
    ? `Air Telemetry Node (${action.locationQuery.split(",")[0]})`
    : state.connectedStation.name;
  return {
    ...state,
    isExistingUser: true,
    locationQuery: action.locationQuery ?? state.locationQuery,
    coords: action.coords ?? state.coords,
    vulnerabilities: action.vulnerabilities?.length
      ? action.vulnerabilities
      : state.vulnerabilities,
    commute: action.commute ?? state.commute,
    indoorSetup: action.indoorSetup ?? state.indoorSetup,
    windows: action.windows ?? state.windows,
    connectedStation: { ...state.connectedStation, name: stationName },
  };
}

function addCustomWindow(state: OnboardingFormState): OnboardingFormState {
  const trimmed = state.customWindowInput.trim();
  if (!trimmed) return state;
  const customList = state.windows.customList.includes(trimmed)
    ? state.windows.customList
    : [...state.windows.customList, trimmed];
  return {
    ...state,
    windows: { ...state.windows, customList, custom: trimmed },
    customWindowInput: "",
  };
}

function removeCustomWindow(state: OnboardingFormState, index: number): OnboardingFormState {
  const updated = state.windows.customList.filter((_, idx) => idx !== index);
  return {
    ...state,
    windows: {
      ...state.windows,
      customList: updated,
      custom: updated.length > 0 ? updated[updated.length - 1] : "",
    },
  };
}

const SIMPLE_FIELD_REDUCERS: Partial<
  Record<
    OnboardingAction["type"],
    (state: OnboardingFormState, action: OnboardingAction) => OnboardingFormState
  >
> = {
  SET_CHECKING_STATUS: (s, a) => ({
    ...s,
    isCheckingUserStatus: (a as { checking: boolean }).checking,
  }),
  SET_STEP: (s, a) => ({ ...s, currentStep: (a as { step: 1 | 2 }).step }),
  SET_COORDS: (s, a) => ({ ...s, coords: (a as { coords: { lat: number; lng: number } }).coords }),
  SET_STATION: (s, a) => ({
    ...s,
    connectedStation: (a as { station: ConnectedStationState }).station,
  }),
  SET_DROPDOWN_OPEN: (s, a) => ({ ...s, isDropdownOpen: (a as { open: boolean }).open }),
  SET_SELECTED_INDEX: (s, a) => ({ ...s, selectedIndex: (a as { index: number }).index }),
  SET_DETECTING: (s, a) => ({ ...s, isDetecting: (a as { detecting: boolean }).detecting }),
  SET_SEARCHING_GEOCODE: (s, a) => ({
    ...s,
    isSearchingGeocode: (a as { searching: boolean }).searching,
  }),
  SET_OSM_RESULTS: (s, a) => ({ ...s, osmResults: (a as { results: OsmSearchResult[] }).results }),
  SET_GPS_ERROR: (s, a) => ({ ...s, gpsError: (a as { error: string | null }).error }),
  SET_FETCHING_AQ: (s, a) => ({
    ...s,
    isFetchingAirQuality: (a as { fetching: boolean }).fetching,
  }),
  SET_COMMUTE: (s, a) => ({ ...s, commute: (a as { commute: CommuteKey }).commute }),
  SET_INDOOR_SETUP: (s, a) => ({ ...s, indoorSetup: (a as { setup: IndoorSetupKey }).setup }),
  SET_WINDOWS: (s, a) => ({ ...s, windows: (a as { windows: OnboardingWindows }).windows }),
  SET_CUSTOM_WINDOW_INPUT: (s, a) => ({ ...s, customWindowInput: (a as { value: string }).value }),
  SET_SUBMITTING: (s, a) => ({ ...s, isSubmitting: (a as { submitting: boolean }).submitting }),
  SET_ONBOARDING_SAVED: (s, a) => ({ ...s, isOnboardingSaved: (a as { saved: boolean }).saved }),
  HYDRATE_EXISTING_USER: (s, a) =>
    hydrateExistingUser(s, a as Extract<OnboardingAction, { type: "HYDRATE_EXISTING_USER" }>),
  SET_EDITING_PROFILE: (s, a) => {
    const act = a as Extract<OnboardingAction, { type: "SET_EDITING_PROFILE" }>;
    return { ...s, isEditingProfile: act.editing, currentStep: act.step ?? s.currentStep };
  },
  SET_LOCATION_QUERY: (s, a) => {
    const act = a as Extract<OnboardingAction, { type: "SET_LOCATION_QUERY" }>;
    return {
      ...s,
      locationQuery: act.query,
      osmResults: act.clearResults ? [] : s.osmResults,
      isSearchingGeocode: act.clearResults ? false : s.isSearchingGeocode,
    };
  },
  SET_AIR_QUALITY: (s, a) => {
    const act = a as Extract<OnboardingAction, { type: "SET_AIR_QUALITY" }>;
    return {
      ...s,
      airQualityData: act.data,
      aqSource: act.source,
      connectedStation: act.station ?? s.connectedStation,
    };
  },
  TOGGLE_VULNERABILITY: (s, a) => {
    const { key } = a as Extract<OnboardingAction, { type: "TOGGLE_VULNERABILITY" }>;
    const exists = s.vulnerabilities.includes(key);
    return {
      ...s,
      vulnerabilities: exists
        ? s.vulnerabilities.filter((v) => v !== key)
        : [...s.vulnerabilities, key],
    };
  },
  ADD_CUSTOM_WINDOW: (s) => addCustomWindow(s),
  REMOVE_CUSTOM_WINDOW: (s, a) =>
    removeCustomWindow(s, (a as Extract<OnboardingAction, { type: "REMOVE_CUSTOM_WINDOW" }>).index),
};

export function onboardingReducer(
  state: OnboardingFormState,
  action: OnboardingAction
): OnboardingFormState {
  const handler = SIMPLE_FIELD_REDUCERS[action.type];
  return handler ? handler(state, action) : state;
}
