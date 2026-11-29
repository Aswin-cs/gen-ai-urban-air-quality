"use client";

/**
 * Floating VayuPulse AI chat assistant widget composing header, quick-action chips,
 * saved-trip picker, embedded Planning Assist modal, message thread, and multimodal composer.
 */
import {
  useRef,
  type ChangeEvent,
  type Dispatch,
  type FormEvent,
  type MutableRefObject,
  type RefObject,
} from "react";
import type { TripPlanPayload } from "@/components/PlanningAssistWizard";
import type { ChatAction, ChatState } from "@/hooks/chatReducer";
import { usePlanningModalFocusTrap, type ChipsDragState } from "@/hooks/useChatKeyboard";
import type { SupportedLanguage } from "@/lib/validation";
import type { AirPlan, UserProfileState } from "@/types/airPlan";
import ChatHeader from "./ChatHeader";
import ChatInput from "./ChatInput";
import ChatLauncherButton from "./ChatLauncherButton";
import ChatMessageList from "./ChatMessageList";
import ChatPlanningModal from "./ChatPlanningModal";
import ChatSavedTripsPicker from "./ChatSavedTripsPicker";
import ChatSuggestionChips from "./ChatSuggestionChips";

interface ChatWidgetProps {
  state: ChatState;
  dispatch: Dispatch<ChatAction>;
  userProfile: UserProfileState;
  aiPlan: AirPlan | null;
  language?: SupportedLanguage;
  isGeneratingTripPlan: boolean;
  chatFileInputRef: RefObject<HTMLInputElement | null>;
  chatLauncherRef: RefObject<HTMLButtonElement | null>;
  chatTextareaRef: RefObject<HTMLTextAreaElement | null>;
  chatChipsRef: RefObject<HTMLDivElement | null>;
  chipsDragStateRef: MutableRefObject<ChipsDragState>;
  onFetchPaginatedTrips: (page?: number) => void;
  onSelectImage: (e: ChangeEvent<HTMLInputElement>) => void;
  onSendChat: (
    e?: FormEvent,
    overrideText?: string,
    overrideTripPlan?: TripPlanPayload | null
  ) => void;
  onSubmitTripPlanFromChat: (plan: TripPlanPayload) => void;
}

function ChatDialogPanel(
  props: ChatWidgetProps & { shortLoc: string; planningDialogRef: RefObject<HTMLDivElement | null> }
) {
  const { state, dispatch, userProfile, aiPlan, shortLoc, planningDialogRef } = props;
  const sizeClass = state.chatExpanded ? "w-[760px] h-[80vh]" : "w-[395px] h-[560px]";
  const visibilityClass = state.chatOpen
    ? "opacity-100 scale-100 translate-y-0 visible pointer-events-auto"
    : "opacity-0 scale-[0.84] translate-y-5 invisible pointer-events-none";

  return (
    <div
      id="vayu-chat-dialog"
      role="dialog"
      aria-modal="false"
      aria-labelledby="vayu-chat-title"
      aria-hidden={!state.chatOpen}
      className={`relative ${sizeClass} max-w-[calc(100vw-2rem)] max-h-[calc(100vh-6rem)] bg-surface-container-lowest border border-outline-variant rounded-[28px] shadow-[0_12px_40px_rgba(11,87,208,0.12),0_4px_12px_rgba(0,0,0,0.06)] flex flex-col overflow-hidden mb-3.5 origin-bottom-right will-change-[transform,opacity,width,height] transition-[opacity,transform,visibility,width,height] duration-[350ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${visibilityClass}`}
    >
      <ChatHeader
        state={state}
        dispatch={dispatch}
        userProfile={userProfile}
        aiPlan={aiPlan}
        shortLoc={shortLoc}
        chatLauncherRef={props.chatLauncherRef}
      />
      <ChatSuggestionChips
        state={state}
        dispatch={dispatch}
        chatChipsRef={props.chatChipsRef}
        chipsDragStateRef={props.chipsDragStateRef}
        onFetchPaginatedTrips={props.onFetchPaginatedTrips}
        onSendChat={props.onSendChat}
      />
      <ChatSavedTripsPicker
        state={state}
        dispatch={dispatch}
        onFetchPaginatedTrips={props.onFetchPaginatedTrips}
      />
      <ChatPlanningModal
        state={state}
        dispatch={dispatch}
        userProfile={userProfile}
        planningDialogRef={planningDialogRef}
        onSubmitTripPlanFromChat={props.onSubmitTripPlanFromChat}
      />
      <ChatMessageList
        messages={state.messages}
        planningAssistMode={state.planningAssistMode}
        onOpenPlanningAssist={() =>
          dispatch({ type: "SET_PLANNING_MODE", enabled: true, showWizard: true, addingTrip: true })
        }
        isAiReplying={state.isReplying}
        isGeneratingTripPlan={props.isGeneratingTripPlan}
        selectedChatTripPlaces={state.selectedChatTrip?.places}
        locationName={userProfile.location}
        language={props.language}
      />
      <ChatInput
        chatInput={state.input}
        onChangeInput={(input) => dispatch({ type: "SET_INPUT", input })}
        chatImage={state.image}
        chatImageError={state.imageError}
        onDismissImageError={() => dispatch({ type: "SET_IMAGE_ERROR", error: null })}
        onRemoveImage={() => dispatch({ type: "SET_IMAGE", image: null })}
        onSelectFile={props.onSelectImage}
        selectedChatTrip={state.selectedChatTrip}
        onClearSelectedTrip={() => dispatch({ type: "SELECT_CHAT_TRIP", trip: null })}
        planningAssistMode={state.planningAssistMode}
        isAiReplying={state.isReplying}
        onSubmit={(e) => props.onSendChat(e)}
        chatFileInputRef={props.chatFileInputRef}
        chatTextareaRef={props.chatTextareaRef}
      />
    </div>
  );
}

/**
 * Top-level chat assistant container. Keeps the Planning Assist focus trap anchored to
 * the modal ref while delegating interactive sections to dedicated subcomponents.
 */
export default function ChatWidget(props: ChatWidgetProps) {
  const { state, dispatch, userProfile, chatLauncherRef } = props;
  const shortLoc = userProfile.location ? userProfile.location.split(",")[0] : "your locality";
  const planningDialogRef = useRef<HTMLDivElement>(null);

  usePlanningModalFocusTrap(
    Boolean(state.chatOpen && state.planningAssistMode && state.showPlanningWizard),
    planningDialogRef
  );

  return (
    // Keep pointer-events-none on wrapper so closed drawer never blocks underlying dashboard taps
    <div
      id="ai-chat-assistant"
      className="fixed bottom-6 right-6 z-50 flex flex-col items-end pointer-events-none"
    >
      <ChatDialogPanel {...props} shortLoc={shortLoc} planningDialogRef={planningDialogRef} />
      <ChatLauncherButton
        chatOpen={state.chatOpen}
        dispatch={dispatch}
        chatLauncherRef={chatLauncherRef}
      />
    </div>
  );
}
