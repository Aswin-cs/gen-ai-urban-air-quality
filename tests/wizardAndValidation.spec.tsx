import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, renderHook, act, waitFor, screen, fireEvent } from "@testing-library/react";
import TripDestinationStep from "@/components/trip/TripDestinationStep";
import { useTripWizardState } from "@/hooks/useTripWizardState";
import { useAirQuality } from "@/hooks/useAirQuality";
import {
  MAX_CHAT_HISTORY_ENTRIES,
  MAX_CHAT_HISTORY_ENTRY_LENGTH,
  isAllowedImageMime,
  sanitizeHouseholdProfile,
  validateChatHistoryInput,
  validateKnownProgressIds,
  validateProgressBooleanMap,
} from "@/lib/validation";

describe("useTripWizardState", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("initializes with defaults, transitions steps, adds destinations (live + fallback), deduplicates, caps at 3, and confirms", async () => {
    const onSubmitPlan = vi.fn();
    let fetchCount = 0;
    vi.spyOn(globalThis, "fetch").mockImplementation(async () => {
      fetchCount += 1;
      if (fetchCount === 1) {
        return new Response(
          JSON.stringify({
            current: { us_aqi: 140, pm2_5: 55, pm10: 95, nitrogen_dioxide: 22, ozone: 30 },
          }),
          { status: 200 }
        );
      }
      return new Response("err", { status: 500 });
    });

    const { result } = renderHook(() =>
      useTripWizardState({
        defaultLat: 28.61,
        defaultLng: 77.21,
        defaultLocationName: "Delhi, India",
        onSubmitPlan,
      })
    );

    expect(result.current.step).toBe(1);
    expect(result.current.canProceedStep1).toBe(false);

    // Confirm blocked when no destinations
    act(() => result.current.handleConfirmPlan());
    expect(onSubmitPlan).not.toHaveBeenCalled();

    // Add 1st destination (Open-Meteo succeeds)
    act(() => result.current.addDestination("Agra", "Agra, UP", 27.17, 78.0));
    await waitFor(() => expect(result.current.canProceedStep1).toBe(true));
    expect(result.current.destinations[0].usAqi).toBe(140);

    // Duplicate near-identical coordinates -> ignored, just recenters
    act(() => result.current.addDestination("Agra Dup", "Agra Dup", 27.1705, 78.0005));
    expect(result.current.destinations).toHaveLength(1);

    // Add 2nd & 3rd destinations (Open-Meteo fails -> fallback AQ)
    act(() => result.current.addDestination("Jaipur", "Jaipur, RJ", 26.91, 75.78));
    act(() => result.current.addDestination("Kochi", "Kochi, KL", 9.93, 76.26));
    await waitFor(() => expect(result.current.canProceedStep1).toBe(true));
    expect(result.current.destinations).toHaveLength(3);

    // 4th destination capped at 3
    act(() => result.current.addDestination("Pune", "Pune, MH", 18.52, 73.85));
    expect(result.current.destinations).toHaveLength(3);

    // Step transitions 1 -> 2 -> 1 -> 2
    act(() => result.current.setStep(2));
    expect(result.current.step).toBe(2);
    act(() => result.current.setStep(1));
    expect(result.current.step).toBe(1);
    act(() => result.current.setStep(2));

    // Confirm submits payload
    act(() => result.current.handleConfirmPlan());
    expect(onSubmitPlan).toHaveBeenCalledTimes(1);
    expect(onSubmitPlan.mock.calls[0][0].destinations).toHaveLength(3);
  });

  it("handles initialPlan hydration, map pin reverse-geocoding, search debounce, and outside click", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes("reverse")) {
        return new Response(
          JSON.stringify({
            display_name: "Connaught Place, New Delhi",
            address: { suburb: "Connaught Place", city: "New Delhi" },
          }),
          { status: 200 }
        );
      }
      return new Response(
        JSON.stringify([{ place_id: 1, display_name: "Shimla, HP", lat: "31.10", lon: "77.17" }]),
        { status: 200 }
      );
    });

    const { result } = renderHook(() =>
      useTripWizardState({
        defaultLat: 28.61,
        defaultLng: 77.21,
        defaultLocationName: "Delhi",
        initialPlan: {
          destinations: [
            {
              name: "Shimla",
              fullName: "Shimla, HP",
              lat: 31.1,
              lng: 77.17,
              usAqi: 60,
              pm25: 18,
              pm10: 30,
              no2: 12,
              ozone: 24,
              categoryLabel: "Satisfactory",
            },
          ],
          startDate: "2026-12-10",
          startTime: "08:00",
          endDate: "2026-12-12",
        },
        onSubmitPlan: vi.fn(),
      })
    );

    expect(result.current.destinations).toHaveLength(1);
    expect(result.current.mapCenter.label).toBe("Shimla");

    await act(async () => {
      await result.current.handleMapLocationChange(28.631, 77.219);
    });
    expect(result.current.hasCustomPin).toBe(true);
    expect(result.current.mapCenter.label).toContain("Connaught Place");

    act(() => {
      result.current.setIsDropdownOpen(true);
      document.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    });
    expect(result.current.isDropdownOpen).toBe(true); // ref is null in hook-only test

    act(() => result.current.setSearchQuery("Shimla"));
    await waitFor(() => expect(result.current.osmResults.length).toBeGreaterThan(0), {
      timeout: 1500,
    });
  });
});

describe("lib/validation edge cases", () => {
  it("covers validateKnownProgressIds, isAllowedImageMime, validateChatHistoryInput, and sanitizeHouseholdProfile", () => {
    expect(validateKnownProgressIds(undefined)).toEqual({ ok: true, ids: [] });
    expect(validateKnownProgressIds("bad").ok).toBe(false);
    expect(validateKnownProgressIds([123]).ok).toBe(false);
    expect(
      validateKnownProgressIds(
        ["step-1", "step-1", "unknown", " ", "x".repeat(301)],
        new Set(["step-1"])
      )
    ).toEqual({ ok: true, ids: ["step-1"] });

    expect(isAllowedImageMime(null)).toBe(false);
    expect(isAllowedImageMime("")).toBe(false);
    expect(isAllowedImageMime("image/svg+xml")).toBe(false);
    expect(isAllowedImageMime("image/webp")).toBe(true);

    expect(validateChatHistoryInput(undefined)).toEqual({ ok: true });
    expect(validateChatHistoryInput("not-arr").ok).toBe(false);
    expect(
      validateChatHistoryInput(
        Array.from({ length: MAX_CHAT_HISTORY_ENTRIES + 1 }, () => ({ text: "a" }))
      ).ok
    ).toBe(false);
    expect(validateChatHistoryInput(["bad-entry"]).ok).toBe(false);
    expect(
      validateChatHistoryInput([{ text: "a".repeat(MAX_CHAT_HISTORY_ENTRY_LENGTH + 1) }]).ok
    ).toBe(false);
    expect(validateChatHistoryInput([{ text: "hello" }])).toEqual({ ok: true });

    expect(sanitizeHouseholdProfile("not-obj")).toBeUndefined();
    const prof = sanitizeHouseholdProfile({
      vulnerabilities: [123, "children", "  ", "seniors"],
      commute: "metro",
      indoorSetup: "hepa_purifier",
      windows: { morning: true, commute: false, evening: true },
    });
    expect(prof?.vulnerabilities).toEqual(["children", "seniors"]);
    expect(prof?.windows).toEqual({ morning: true, commute: false, evening: true });

    expect(validateProgressBooleanMap(undefined)).toEqual({ ok: true, value: undefined });
    expect(validateProgressBooleanMap("bad").ok).toBe(false);
    expect(validateProgressBooleanMap({ a: "not-bool" }).ok).toBe(false);
    expect(
      validateProgressBooleanMap({ "step-1": true, "bad-key": false }, new Set(["step-1"]))
    ).toEqual({ ok: true, value: { "step-1": true } });
  });

  it("useAirQuality merges live telemetry into userProfile when updater is invoked", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          success: true,
          source: "CPCB",
          current: { usAqi: 175, scale: "NAQI", pm25: 82, pm10: 145, no2: 33 },
          hourly: {
            time: ["2026-12-01T10:00"],
            us_aqi: [175],
            pm2_5: [82],
            pm10: [145],
          },
        }),
        { status: 200 }
      )
    );
    let updatedAqi = 0;
    const onSync = vi.fn(
      (
        updater: (prev: {
          aqi: number;
          pollutants: { pm25: number; pm10: number; no2: number };
        }) => { aqi: number }
      ) => {
        const next = updater({ aqi: 100, pollutants: { pm25: 20, pm10: 40, no2: 10 } });
        updatedAqi = next.aqi;
      }
    );
    renderHook(() => useAirQuality({ lat: 28.61, lng: 77.21 }, onSync as never));
    await waitFor(() => expect(onSync).toHaveBeenCalled());
    expect(updatedAqi).toBe(175);
  });

  it("TripDestinationStep triggers focus, clear search, and destination select handlers", () => {
    const onSetDropdownOpen = vi.fn();
    const onClearSearch = vi.fn();
    const onSelectOsmResult = vi.fn();
    render(
      <TripDestinationStep
        searchContainerRef={{ current: null }}
        searchQuery="Shimla"
        osmResults={[{ place_id: 1, display_name: "Shimla, HP", lat: "31.1", lon: "77.17" }]}
        isSearching={false}
        isDropdownOpen={true}
        mapCenter={{ lat: 28.61, lng: 77.21, label: "Delhi" }}
        hasCustomPin={false}
        destinations={[]}
        canProceedStep1={false}
        onSearchQueryChange={vi.fn()}
        onSetDropdownOpen={onSetDropdownOpen}
        onClearSearch={onClearSearch}
        onSelectOsmResult={onSelectOsmResult}
        onAddPinnedPlace={vi.fn()}
        onCenterMap={vi.fn()}
        onRemoveDestination={vi.fn()}
        onMapLocationChange={vi.fn()}
        onNextStep={vi.fn()}
      />
    );

    fireEvent.focus(screen.getByRole("combobox", { name: /search destination/i }));
    expect(onSetDropdownOpen).toHaveBeenCalledWith(true);

    fireEvent.click(screen.getByRole("button", { name: /clear destination search/i }));
    expect(onClearSearch).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("option", { name: /shimla/i }));
    expect(onSelectOsmResult).toHaveBeenCalledTimes(1);
  });
});
