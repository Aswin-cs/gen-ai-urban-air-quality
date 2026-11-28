import type { SavedTripPlanRecord } from "@/lib/api";
import type { ChatMessageItem } from "@/types/airPlan";

export interface ChatImageAttachment {
  data: string;
  mimeType: string;
  name: string;
  size: number;
}

export interface SelectedChatTrip {
  _id: string;
  title: string;
  places: string;
  dates: string;
}

export interface ChatState {
  chatOpen: boolean;
  chatExpanded: boolean;
  messages: ChatMessageItem[];
  input: string;
  image: ChatImageAttachment | null;
  imageError: string | null;
  isReplying: boolean;
  planningAssistMode: boolean;
  showPlanningWizard: boolean;
  isAddingNewTrip: boolean;
  showSavedTripsPicker: boolean;
  paginatedTrips: SavedTripPlanRecord[];
  tripPickerPage: number;
  tripPickerTotalPages: number;
  tripPickerTotal: number;
  isLoadingTripPicker: boolean;
  selectedChatTrip: SelectedChatTrip | null;
}

export type ChatAction =
  | { type: "SET_OPEN"; open: boolean }
  | { type: "TOGGLE_OPEN" }
  | { type: "TOGGLE_EXPANDED" }
  | { type: "SET_INPUT"; input: string }
  | { type: "SET_IMAGE"; image: ChatImageAttachment | null }
  | { type: "SET_IMAGE_ERROR"; error: string | null }
  | { type: "APPEND_MESSAGE"; message: ChatMessageItem }
  | { type: "INIT_GREETING"; message: ChatMessageItem }
  | { type: "START_REPLY"; clearDraft: boolean }
  | { type: "FINISH_REPLY"; reply?: ChatMessageItem }
  | { type: "SET_PLANNING_MODE"; enabled: boolean; showWizard?: boolean; addingTrip?: boolean }
  | { type: "SET_SHOW_WIZARD"; show: boolean }
  | { type: "SET_ADDING_TRIP"; adding: boolean }
  | { type: "SET_SAVED_TRIPS_PICKER_OPEN"; open: boolean }
  | { type: "START_LOADING_TRIP_PICKER" }
  | {
      type: "SET_TRIP_PICKER_DATA";
      trips: SavedTripPlanRecord[];
      page: number;
      totalPages: number;
      total: number;
    }
  | { type: "FINISH_LOADING_TRIP_PICKER" }
  | { type: "SELECT_CHAT_TRIP"; trip: SelectedChatTrip | null };

export const initialChatState: ChatState = {
  chatOpen: false,
  chatExpanded: false,
  messages: [],
  input: "",
  image: null,
  imageError: null,
  isReplying: false,
  planningAssistMode: false,
  showPlanningWizard: false,
  isAddingNewTrip: false,
  showSavedTripsPicker: false,
  paginatedTrips: [],
  tripPickerPage: 1,
  tripPickerTotalPages: 1,
  tripPickerTotal: 0,
  isLoadingTripPicker: false,
  selectedChatTrip: null,
};

const SIMPLE_CHAT_HANDLERS: Partial<
  Record<ChatAction["type"], (state: ChatState, action: ChatAction) => ChatState>
> = {
  SET_OPEN: (s, a) => ({ ...s, chatOpen: (a as { open: boolean }).open }),
  TOGGLE_OPEN: (s) => ({ ...s, chatOpen: !s.chatOpen }),
  TOGGLE_EXPANDED: (s) => ({ ...s, chatExpanded: !s.chatExpanded }),
  SET_INPUT: (s, a) => ({ ...s, input: (a as { input: string }).input }),
  SET_IMAGE: (s, a) => ({
    ...s,
    image: (a as { image: ChatImageAttachment | null }).image,
    imageError: null,
  }),
  SET_IMAGE_ERROR: (s, a) => ({ ...s, imageError: (a as { error: string | null }).error }),
  APPEND_MESSAGE: (s, a) => ({
    ...s,
    messages: [...s.messages, (a as { message: ChatMessageItem }).message],
  }),
  INIT_GREETING: (s, a) =>
    s.messages.length > 0 ? s : { ...s, messages: [(a as { message: ChatMessageItem }).message] },
  SET_SHOW_WIZARD: (s, a) => ({ ...s, showPlanningWizard: (a as { show: boolean }).show }),
  SET_ADDING_TRIP: (s, a) => ({ ...s, isAddingNewTrip: (a as { adding: boolean }).adding }),
  SET_SAVED_TRIPS_PICKER_OPEN: (s, a) => ({
    ...s,
    showSavedTripsPicker: (a as { open: boolean }).open,
  }),
  START_LOADING_TRIP_PICKER: (s) => ({ ...s, isLoadingTripPicker: true }),
  FINISH_LOADING_TRIP_PICKER: (s) => ({ ...s, isLoadingTripPicker: false }),
  SELECT_CHAT_TRIP: (s, a) => ({
    ...s,
    selectedChatTrip: (a as { trip: SelectedChatTrip | null }).trip,
    showSavedTripsPicker: false,
  }),
};

export function chatReducer(state: ChatState, action: ChatAction): ChatState {
  const simple = SIMPLE_CHAT_HANDLERS[action.type];
  if (simple) return simple(state, action);

  switch (action.type) {
    case "START_REPLY":
      return {
        ...state,
        isReplying: true,
        input: action.clearDraft ? "" : state.input,
        image: action.clearDraft ? null : state.image,
        imageError: action.clearDraft ? null : state.imageError,
      };
    case "FINISH_REPLY":
      return {
        ...state,
        isReplying: false,
        messages: action.reply ? [...state.messages, action.reply] : state.messages,
      };
    case "SET_PLANNING_MODE":
      return {
        ...state,
        planningAssistMode: action.enabled,
        showPlanningWizard: action.showWizard ?? state.showPlanningWizard,
        isAddingNewTrip: action.addingTrip ?? state.isAddingNewTrip,
      };
    case "SET_TRIP_PICKER_DATA":
      return {
        ...state,
        paginatedTrips: action.trips,
        tripPickerPage: action.page,
        tripPickerTotalPages: action.totalPages,
        tripPickerTotal: action.total,
      };
    default:
      return state;
  }
}
