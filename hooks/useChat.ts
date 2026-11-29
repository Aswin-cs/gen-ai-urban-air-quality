"use client";

import { useCallback, useEffect, useReducer, useRef, type Dispatch } from "react";
import type { TripPlanPayload } from "@/components/PlanningAssistWizard";
import { getHeroRiskMeta } from "@/lib/airQuality";
import { fetchTripPlansApi, sendChatMessageApi } from "@/lib/api";
import { playAiResponseSound } from "@/lib/sound";
import type {
  AirPlan,
  ChatMessageItem,
  HourlyTimelinePoint,
  UserProfileState,
} from "@/types/airPlan";
import {
  chatReducer,
  initialChatState,
  type ChatAction,
  type ChatImageAttachment,
  type ChatState,
} from "./chatReducer";
import { useChatEscapeKey } from "./useChatKeyboard";

const MAX_CHAT_IMAGE_BYTES = 5 * 1024 * 1024;

function readSelectedImage(
  file: File,
  onSuccess: (image: ChatImageAttachment) => void,
  onError: (message: string) => void
) {
  if (!file.type.startsWith("image/")) {
    onError("Please select a valid image file (JPG, PNG, WebP).");
    return;
  }
  if (file.size >= MAX_CHAT_IMAGE_BYTES) {
    onError("Image must be under 5 MB.");
    return;
  }
  const reader = new FileReader();
  reader.onload = () => {
    if (typeof reader.result !== "string") {
      onError("Failed to read image file.");
      return;
    }
    onSuccess({
      data: reader.result,
      mimeType: file.type || "image/jpeg",
      name: file.name,
      size: file.size,
    });
  };
  reader.onerror = () => onError("Failed to read image file.");
  reader.readAsDataURL(file);
}

function buildFallbackReply(userProfile: UserProfileState): ChatMessageItem {
  const locName = (userProfile.location || "your locality").split(",")[0];
  const aqiVal = userProfile.aqi ?? 342;
  const isSevere = aqiVal > 250;
  const guidance = isSevere
    ? "Vigorous outdoor activities and unvented exposure are not recommended right now due to ground-level particulate concentration. Wait for the afternoon solar expansion window (~1:30 PM–4:00 PM)."
    : "Outdoor conditions are within moderate limits. Ensure sensitive family members wear N95 masks near busy arterial roads.";
  return {
    sender: "ai",
    text: `Current AQI in ${locName} is ${aqiVal} (${isSevere ? "Elevated / Very Poor" : "Moderate"}). ${guidance}`,
    time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    tag: `${locName} Grounded Telemetry`,
  };
}

function useInitialGreeting(
  messagesLength: number,
  userProfile: UserProfileState,
  aiPlan: AirPlan | null,
  dispatch: Dispatch<ChatAction>
) {
  useEffect(() => {
    if (messagesLength > 0 || !userProfile.location) return undefined;
    const loc = userProfile.location.split(",")[0];
    const aqi = userProfile.aqi ?? 342;
    const pm25 = userProfile.pollutants?.pm25 ?? 178;
    const aqiDesc = getHeroRiskMeta(aiPlan?.status?.risk_level, aqi, userProfile.aqiScale).label;
    const timer = setTimeout(() => {
      dispatch({
        type: "INIT_GREETING",
        message: {
          sender: "ai",
          text: `Namaste! I am VayuPulse AI, calibrated for ${loc}. Current ambient AQI is ${aqi} (${aqiDesc}) with PM2.5 at ${pm25} µg/m³. How can I assist your household's air protection today?`,
          time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
          tag: `${loc} Grounded Live`,
        },
      });
    }, 0);
    return () => clearTimeout(timer);
  }, [
    messagesLength,
    userProfile.location,
    userProfile.aqi,
    userProfile.aqiScale,
    userProfile.pollutants?.pm25,
    aiPlan?.status?.risk_level,
    dispatch,
  ]);
}

function buildChatApiRequest(params: {
  userText: string;
  attachedImage: ChatImageAttachment | null;
  tripContext: TripPlanPayload | null;
  state: ChatState;
  hourlyTimeline: HourlyTimelinePoint[];
  userProfile: UserProfileState;
  aiPlan: AirPlan | null;
}) {
  const { userText, attachedImage, tripContext, state, hourlyTimeline, userProfile, aiPlan } =
    params;
  const history = state.messages
    .slice(-6)
    .map((m) => ({ sender: m.sender, text: m.text, time: m.time }));
  const safeOutdoorWindow = (aiPlan?.safeOutdoorWindow || aiPlan?.safe_outdoor_window) as
    AirPlan["safeOutdoorWindow"] | undefined;

  return {
    message: userText,
    mode: (state.planningAssistMode ? "planning_assist" : "standard") as
      "planning_assist" | "standard",
    hourlyForecast: hourlyTimeline,
    tripPlan: state.planningAssistMode ? tripContext : null,
    selectedTripPlanId: state.selectedChatTrip?._id || null,
    image: attachedImage
      ? { data: attachedImage.data, mimeType: attachedImage.mimeType }
      : undefined,
    history,
    location: userProfile.location || "Delhi NCR, India",
    aqi: userProfile.aqi ?? 342,
    pollutants: userProfile.pollutants,
    householdProfile: userProfile.householdProfile,
    safeOutdoorWindow,
  };
}

async function sendChatPayload(
  params: Parameters<typeof buildChatApiRequest>[0]
): Promise<ChatMessageItem> {
  const data = await sendChatMessageApi(buildChatApiRequest(params));
  const fallbackLoc = (params.userProfile.location || "Local").split(",")[0];
  return {
    sender: "ai",
    text: data.reply || "Analysis complete based on local air telemetry.",
    time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    tag: data.tag || `${fallbackLoc} • AQI ${params.userProfile.aqi ?? 342}`,
    suggestPlanningMode: Boolean(data.suggestPlanningMode),
  };
}

function useTripPickerFetch(dispatch: Dispatch<ChatAction>) {
  return useCallback(
    async (page = 1) => {
      dispatch({ type: "START_LOADING_TRIP_PICKER" });
      try {
        const data = await fetchTripPlansApi({ page, limit: 3 });
        dispatch({
          type: "SET_TRIP_PICKER_DATA",
          trips: Array.isArray(data.tripPlans) ? data.tripPlans : [],
          page: data.page || 1,
          totalPages: data.totalPages || 1,
          total: data.total || 0,
        });
      } catch {
        // Non-critical picker fetch error
      } finally {
        dispatch({ type: "FINISH_LOADING_TRIP_PICKER" });
      }
    },
    [dispatch]
  );
}

function useChatImageSelect(dispatch: Dispatch<ChatAction>) {
  return useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      dispatch({ type: "SET_IMAGE_ERROR", error: null });
      const file = e.target.files?.[0];
      e.target.value = "";
      if (!file) return;
      readSelectedImage(
        file,
        (image) => dispatch({ type: "SET_IMAGE", image }),
        (error) => dispatch({ type: "SET_IMAGE_ERROR", error })
      );
    },
    [dispatch]
  );
}

function createUserMessage(
  userText: string,
  attachedImage: ChatImageAttachment | null
): ChatMessageItem {
  return {
    sender: "user",
    text: userText || "Analyze this image",
    time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    imageUrl: attachedImage?.data,
  };
}

function useSendChatHandler(params: {
  state: ChatState;
  dispatch: Dispatch<ChatAction>;
  chatTextareaRef: React.RefObject<HTMLTextAreaElement | null>;
  hourlyTimeline: HourlyTimelinePoint[];
  userProfile: UserProfileState;
  aiPlan: AirPlan | null;
  activeTripPlan: TripPlanPayload | null;
}) {
  const { state, dispatch, chatTextareaRef, hourlyTimeline, userProfile, aiPlan, activeTripPlan } =
    params;

  return useCallback(
    async (
      e?: React.FormEvent,
      overrideText?: string,
      overrideTripPlan?: TripPlanPayload | null
    ) => {
      if (e) e.preventDefault();
      const userText = (overrideText || state.input).trim();
      const attachedImage = overrideText ? null : state.image;
      // Use explicit !== undefined check because null intentionally suppresses activeTripPlan
      const tripContext = overrideTripPlan !== undefined ? overrideTripPlan : activeTripPlan;
      if ((!userText && !attachedImage && !tripContext) || state.isReplying) return;

      dispatch({ type: "APPEND_MESSAGE", message: createUserMessage(userText, attachedImage) });
      if (!overrideText && chatTextareaRef.current) {
        chatTextareaRef.current.style.height = "auto";
      }
      dispatch({ type: "START_REPLY", clearDraft: !overrideText });

      try {
        const reply = await sendChatPayload({
          userText,
          attachedImage,
          tripContext,
          state,
          hourlyTimeline,
          userProfile,
          aiPlan,
        });
        playAiResponseSound();
        dispatch({ type: "FINISH_REPLY", reply });
      } catch {
        dispatch({ type: "FINISH_REPLY", reply: buildFallbackReply(userProfile) });
      }
    },
    [state, activeTripPlan, chatTextareaRef, dispatch, hourlyTimeline, userProfile, aiPlan]
  );
}

/**
 * Manages client state, image attachment validation, Escape-key focus restoration,
 * paginated saved-trip loading, and chat API submission for VayuPulse AI.
 */
export function useChat(params: {
  userProfile: UserProfileState;
  aiPlan: AirPlan | null;
  hourlyTimeline: HourlyTimelinePoint[];
  activeTripPlan: TripPlanPayload | null;
}) {
  const { userProfile, aiPlan, hourlyTimeline, activeTripPlan } = params;
  const [state, dispatch] = useReducer(chatReducer, initialChatState);
  const chatFileInputRef = useRef<HTMLInputElement>(null);
  const chatLauncherRef = useRef<HTMLButtonElement>(null);
  const chatTextareaRef = useRef<HTMLTextAreaElement>(null);
  const chatChipsRef = useRef<HTMLDivElement>(null);
  const chipsDragStateRef = useRef({ isDown: false, startX: 0, scrollLeft: 0, didDrag: false });

  useChatEscapeKey(state, dispatch, chatLauncherRef);
  useInitialGreeting(state.messages.length, userProfile, aiPlan, dispatch);

  const fetchPaginatedTrips = useTripPickerFetch(dispatch);
  const handleChatImageSelect = useChatImageSelect(dispatch);
  const handleSendChat = useSendChatHandler({
    state,
    dispatch,
    chatTextareaRef,
    hourlyTimeline,
    userProfile,
    aiPlan,
    activeTripPlan,
  });

  return {
    state,
    dispatch,
    chatFileInputRef,
    chatLauncherRef,
    chatTextareaRef,
    chatChipsRef,
    chipsDragStateRef,
    fetchPaginatedTrips,
    handleChatImageSelect,
    handleSendChat,
  };
}
