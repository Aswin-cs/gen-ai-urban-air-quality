"use client";

import { useEffect, type Dispatch, type MutableRefObject, type RefObject } from "react";
import type { ChatAction, ChatState } from "./chatReducer";

export interface ChipsDragState {
  isDown: boolean;
  startX: number;
  scrollLeft: number;
  didDrag: boolean;
}

export function useChatEscapeKey(
  state: Pick<ChatState, "chatOpen" | "planningAssistMode" | "showPlanningWizard">,
  dispatch: Dispatch<ChatAction>,
  chatLauncherRef: RefObject<HTMLButtonElement | null>
) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;
      dispatch({ type: "SET_SAVED_TRIPS_PICKER_OPEN", open: false });
      if (!state.chatOpen) return;
      if (state.planningAssistMode && state.showPlanningWizard) {
        dispatch({ type: "SET_SHOW_WIZARD", show: false });
      } else {
        dispatch({ type: "SET_OPEN", open: false });
        chatLauncherRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    state.chatOpen,
    state.planningAssistMode,
    state.showPlanningWizard,
    dispatch,
    chatLauncherRef,
  ]);
}

export function usePlanningModalFocusTrap(
  active: boolean,
  containerRef: RefObject<HTMLDivElement | null>
) {
  useEffect(() => {
    if (!active) return;
    const container = containerRef.current;
    if (!container) return;

    const getFocusable = () =>
      Array.from(
        container.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )
      );

    getFocusable()[0]?.focus();
    const handleTabTrap = (e: globalThis.KeyboardEvent) => {
      if (e.key !== "Tab") return;
      const nodes = getFocusable();
      if (nodes.length === 0) return;
      const first = nodes[0];
      const last = nodes[nodes.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", handleTabTrap);
    return () => window.removeEventListener("keydown", handleTabTrap);
  }, [active, containerRef]);
}

export function useChatChipsScroll(
  chatChipsRef: RefObject<HTMLDivElement | null>,
  chipsDragStateRef: MutableRefObject<ChipsDragState>
) {
  return {
    onKeyDown: (e: React.KeyboardEvent<HTMLDivElement>) => {
      const el = chatChipsRef.current;
      if (!el) return;
      if (e.key === "ArrowRight") el.scrollBy({ left: 140, behavior: "smooth" });
      if (e.key === "ArrowLeft") el.scrollBy({ left: -140, behavior: "smooth" });
    },
    onMouseDown: (e: React.MouseEvent<HTMLDivElement>) => {
      const el = chatChipsRef.current;
      if (!el) return;
      chipsDragStateRef.current = {
        isDown: true,
        startX: e.pageX - el.offsetLeft,
        scrollLeft: el.scrollLeft,
        didDrag: false,
      };
    },
    onMouseMove: (e: React.MouseEvent<HTMLDivElement>) => {
      const st = chipsDragStateRef.current;
      const el = chatChipsRef.current;
      if (!st.isDown || !el) return;
      const walk = e.pageX - el.offsetLeft - st.startX;
      if (Math.abs(walk) > 4) st.didDrag = true;
      if (st.didDrag) {
        e.preventDefault();
        el.scrollLeft = st.scrollLeft - walk;
      }
    },
    onMouseUp: () => {
      chipsDragStateRef.current.isDown = false;
      setTimeout(() => {
        chipsDragStateRef.current.didDrag = false;
      }, 0);
    },
    onMouseLeave: () => {
      chipsDragStateRef.current.isDown = false;
      chipsDragStateRef.current.didDrag = false;
    },
    onClickCapture: (e: React.MouseEvent<HTMLDivElement>) => {
      if (chipsDragStateRef.current.didDrag) {
        e.preventDefault();
        e.stopPropagation();
        chipsDragStateRef.current.didDrag = false;
      }
    },
    onWheel: (e: React.WheelEvent<HTMLDivElement>) => {
      const el = chatChipsRef.current;
      if (!el || Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
      el.scrollLeft += e.deltaY;
    },
  };
}
