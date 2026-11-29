import "./testAlias";
import test from "node:test";
import assert from "node:assert/strict";
import { chatReducer, initialChatState } from "../hooks/chatReducer";
import { initialOnboardingState, onboardingReducer } from "../hooks/onboardingReducer";

test("chatReducer handles greeting, reply lifecycle, image clearing, and planning mode", () => {
  let state = chatReducer(initialChatState, { type: "SET_OPEN", open: true });
  assert.equal(state.chatOpen, true);

  const greeting = { sender: "ai" as const, text: "Hello", time: "Now" };
  state = chatReducer(state, { type: "INIT_GREETING", message: greeting });
  assert.equal(state.messages.length, 1);
  // INIT_GREETING is idempotent once messages exist
  state = chatReducer(state, { type: "INIT_GREETING", message: greeting });
  assert.equal(state.messages.length, 1);

  state = chatReducer(state, { type: "SET_INPUT", input: "Can I run?" });
  state = chatReducer(state, { type: "START_REPLY", clearDraft: true });
  assert.equal(state.isReplying, true);
  assert.equal(state.input, "");

  state = chatReducer(state, {
    type: "FINISH_REPLY",
    reply: { sender: "ai", text: "Wait until 2 PM.", time: "Now" },
  });
  assert.equal(state.isReplying, false);
  assert.equal(state.messages.length, 2);

  state = chatReducer(state, {
    type: "SET_PLANNING_MODE",
    enabled: true,
    showWizard: true,
    addingTrip: true,
  });
  assert.equal(state.planningAssistMode, true);
  assert.equal(state.showPlanningWizard, true);
  assert.equal(state.isAddingNewTrip, true);
});

test("onboardingReducer manages hydration, vulnerabilities, and custom windows", () => {
  let state = onboardingReducer(initialOnboardingState, {
    type: "HYDRATE_EXISTING_USER",
    locationQuery: "Indiranagar, Bengaluru",
    coords: { lat: 12.97, lng: 77.64 },
    vulnerabilities: ["children"],
    commute: "metro",
    indoorSetup: "natural",
  });
  assert.equal(state.isExistingUser, true);
  assert.equal(state.locationQuery, "Indiranagar, Bengaluru");
  assert.equal(state.commute, "metro");

  state = onboardingReducer(state, { type: "TOGGLE_VULNERABILITY", key: "seniors" });
  assert.deepEqual(state.vulnerabilities, ["children", "seniors"]);
  state = onboardingReducer(state, { type: "TOGGLE_VULNERABILITY", key: "children" });
  assert.deepEqual(state.vulnerabilities, ["seniors"]);

  state = onboardingReducer(state, {
    type: "SET_CUSTOM_WINDOW_INPUT",
    value: "Evening gym (6-7 PM)",
  });
  state = onboardingReducer(state, { type: "ADD_CUSTOM_WINDOW" });
  assert.deepEqual(state.windows.customList, ["Evening gym (6-7 PM)"]);
  assert.equal(state.customWindowInput, "");

  state = onboardingReducer(state, { type: "REMOVE_CUSTOM_WINDOW", index: 0 });
  assert.deepEqual(state.windows.customList, []);
});

test("chatReducer covers all remaining actions and unknown action fallback", () => {
  let state = chatReducer(initialChatState, { type: "TOGGLE_OPEN" });
  assert.equal(state.chatOpen, true);
  state = chatReducer(state, { type: "TOGGLE_OPEN" });
  assert.equal(state.chatOpen, false);

  state = chatReducer(state, { type: "TOGGLE_EXPANDED" });
  assert.equal(state.chatExpanded, true);
  state = chatReducer(state, { type: "TOGGLE_EXPANDED" });
  assert.equal(state.chatExpanded, false);

  state = chatReducer(state, {
    type: "SET_IMAGE",
    image: { data: "abc", mimeType: "image/png", name: "a.png", size: 3 },
  });
  assert.equal(state.image?.name, "a.png");
  state = chatReducer(state, { type: "SET_IMAGE_ERROR", error: "Too big" });
  assert.equal(state.imageError, "Too big");

  state = chatReducer(state, { type: "START_REPLY", clearDraft: false });
  assert.equal(state.isReplying, true);
  assert.equal(state.imageError, "Too big");
  state = chatReducer(state, { type: "FINISH_REPLY" });
  assert.equal(state.isReplying, false);

  state = chatReducer(state, {
    type: "APPEND_MESSAGE",
    message: { sender: "user", text: "Hi", time: "Now" },
  });
  assert.equal(state.messages.length, 1);

  state = chatReducer(state, { type: "SET_SHOW_WIZARD", show: true });
  state = chatReducer(state, { type: "SET_ADDING_TRIP", adding: true });
  state = chatReducer(state, { type: "SET_PLANNING_MODE", enabled: false });
  assert.equal(state.showPlanningWizard, true);
  assert.equal(state.isAddingNewTrip, true);

  state = chatReducer(state, { type: "SET_SAVED_TRIPS_PICKER_OPEN", open: true });
  state = chatReducer(state, { type: "START_LOADING_TRIP_PICKER" });
  assert.equal(state.isLoadingTripPicker, true);
  state = chatReducer(state, {
    type: "SET_TRIP_PICKER_DATA",
    trips: [],
    page: 2,
    totalPages: 3,
    total: 5,
  });
  assert.equal(state.tripPickerPage, 2);
  state = chatReducer(state, { type: "FINISH_LOADING_TRIP_PICKER" });
  assert.equal(state.isLoadingTripPicker, false);

  state = chatReducer(state, {
    type: "SELECT_CHAT_TRIP",
    trip: { _id: "1", title: "Goa", places: "Goa", dates: "Dec 1" },
  });
  assert.equal(state.showSavedTripsPicker, false);
  assert.equal(state.selectedChatTrip?._id, "1");

  const same = chatReducer(state, { type: "UNKNOWN_ACTION" } as never);
  assert.equal(same, state);
});

test("onboardingReducer covers all remaining actions, edge cases, and unknown action fallback", () => {
  let state = onboardingReducer(initialOnboardingState, {
    type: "HYDRATE_EXISTING_USER",
    vulnerabilities: [],
  });
  assert.deepEqual(state.vulnerabilities, initialOnboardingState.vulnerabilities);

  state = onboardingReducer(state, { type: "SET_CHECKING_STATUS", checking: false });
  state = onboardingReducer(state, { type: "SET_EDITING_PROFILE", editing: true, step: 2 });
  assert.equal(state.currentStep, 2);
  state = onboardingReducer(state, { type: "SET_EDITING_PROFILE", editing: false });
  assert.equal(state.currentStep, 2);
  state = onboardingReducer(state, { type: "SET_STEP", step: 1 });
  state = onboardingReducer(state, { type: "SET_SUBMITTING", submitting: true });
  state = onboardingReducer(state, { type: "SET_ONBOARDING_SAVED", saved: true });
  assert.equal(state.isOnboardingSaved, true);

  state = onboardingReducer(state, {
    type: "SET_LOCATION_QUERY",
    query: "Pune",
    clearResults: true,
  });
  assert.deepEqual(state.osmResults, []);
  state = onboardingReducer(state, { type: "SET_LOCATION_QUERY", query: "Mumbai" });
  state = onboardingReducer(state, { type: "SET_COORDS", coords: { lat: 19.07, lng: 72.87 } });
  state = onboardingReducer(state, {
    type: "SET_STATION",
    station: { name: "S1", pm25: "40", temp: "28", distance: "1 km" },
  });
  state = onboardingReducer(state, { type: "SET_DROPDOWN_OPEN", open: true });
  state = onboardingReducer(state, { type: "SET_SELECTED_INDEX", index: 1 });
  state = onboardingReducer(state, { type: "SET_OSM_RESULTS", results: [] });
  state = onboardingReducer(state, { type: "SET_DETECTING", detecting: true });
  state = onboardingReducer(state, { type: "SET_SEARCHING_GEOCODE", searching: true });
  state = onboardingReducer(state, { type: "SET_GPS_ERROR", error: "Denied" });
  state = onboardingReducer(state, { type: "SET_FETCHING_AQ", fetching: true });
  state = onboardingReducer(state, {
    type: "SET_AIR_QUALITY",
    data: {
      time: "10:00",
      category: { label: "Poor", shortLabel: "Poor", color: "red", bg: "", border: "", text: "" },
    } as never,
    source: "CPCB",
  });
  assert.equal(state.aqSource, "CPCB");

  state = onboardingReducer(state, { type: "SET_COMMUTE", commute: "car" });
  state = onboardingReducer(state, { type: "SET_INDOOR_SETUP", setup: "natural" });
  state = onboardingReducer(state, {
    type: "SET_WINDOWS",
    windows: { morning: false, commute: true, evening: false, custom: "", customList: ["A"] },
  });
  state = onboardingReducer(state, { type: "SET_CUSTOM_WINDOW_INPUT", value: "   " });
  assert.equal(onboardingReducer(state, { type: "ADD_CUSTOM_WINDOW" }), state);
  state = onboardingReducer(state, { type: "SET_CUSTOM_WINDOW_INPUT", value: "A" });
  state = onboardingReducer(state, { type: "ADD_CUSTOM_WINDOW" });
  assert.deepEqual(state.windows.customList, ["A"]);

  const same = onboardingReducer(state, { type: "UNKNOWN_ACTION" } as never);
  assert.equal(same, state);
});
