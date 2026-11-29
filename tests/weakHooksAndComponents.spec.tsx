import React, { useRef } from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, act } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "vitest-axe";
import { useTheme } from "@/hooks/useTheme";
import { useChatChipsScroll, usePlanningModalFocusTrap } from "@/hooks/useChatKeyboard";
import OnboardingHeader from "@/app/onboarding/components/OnboardingHeader";
import RecalibratingOverlay from "@/components/dashboard/RecalibratingOverlay";
import DashboardEmptyState from "@/components/dashboard/DashboardEmptyState";
import DeleteAccountDialog from "@/components/dashboard/DeleteAccountDialog";
import { STORAGE_KEYS } from "@/lib/constants";

const mockSignIn = vi.fn();
const mockSignOut = vi.fn();

vi.mock("next-auth/react", () => ({
  signIn: (...args: unknown[]) => mockSignIn(...args),
  signOut: (...args: unknown[]) => mockSignOut(...args),
}));

vi.mock("next/image", () => ({
  default: (props: React.ImgHTMLAttributes<HTMLImageElement>) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img {...props} alt={props.alt ?? ""} />
  ),
}));

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...rest
  }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

function ThemeProbe() {
  const { isDark, toggleTheme } = useTheme();
  return (
    <button type="button" onClick={toggleTheme}>
      {isDark ? "dark" : "light"}
    </button>
  );
}

function ChipsAndTrapProbe({ active }: { active: boolean }) {
  const chipsRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef({ isDown: false, startX: 0, scrollLeft: 0, didDrag: false });
  const trapRef = useRef<HTMLDivElement | null>(null);
  const handlers = useChatChipsScroll(chipsRef, dragRef);
  usePlanningModalFocusTrap(active, trapRef);

  return (
    <div>
      <div
        data-testid="chips"
        ref={(el) => {
          chipsRef.current = el;
          if (el) el.scrollBy = vi.fn();
        }}
        {...handlers}
      >
        <button type="button" onClick={() => {}}>
          Chip 1
        </button>
      </div>
      <div ref={trapRef}>
        <button type="button">First</button>
        <button type="button">Last</button>
      </div>
    </div>
  );
}

describe("Step 4: weak hook and component branches", () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.classList.remove("dark");
    mockSignIn.mockReset();
    mockSignOut.mockReset();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("useTheme respects prefers-color-scheme when localStorage is empty and toggles cleanly", async () => {
    vi.spyOn(window, "matchMedia").mockImplementation(
      (query: string) =>
        ({
          matches: query.includes("dark"),
          media: query,
          onchange: null,
          addListener: vi.fn(),
          removeListener: vi.fn(),
          addEventListener: vi.fn(),
          removeEventListener: vi.fn(),
          dispatchEvent: vi.fn(),
        }) as unknown as MediaQueryList
    );

    const user = userEvent.setup();
    render(<ThemeProbe />);
    expect(screen.getByRole("button")).toHaveTextContent("dark");
    expect(document.documentElement.classList.contains("dark")).toBe(true);

    await user.click(screen.getByRole("button"));
    expect(screen.getByRole("button")).toHaveTextContent("light");
    expect(localStorage.getItem(STORAGE_KEYS.theme)).toBe("light");
    expect(document.documentElement.classList.contains("dark")).toBe(false);
  });

  it("useChatChipsScroll and useDialogFocusTrap handle keyboard, drag, wheel, and Tab wrapping", () => {
    render(<ChipsAndTrapProbe active />);
    const chips = screen.getByTestId("chips");

    fireEvent.keyDown(chips, { key: "ArrowRight" });
    fireEvent.keyDown(chips, { key: "ArrowLeft" });
    fireEvent.mouseDown(chips, { pageX: 10 });
    fireEvent.mouseMove(chips, { pageX: 30 });
    fireEvent.click(screen.getByText("Chip 1"));
    fireEvent.mouseUp(chips);
    fireEvent.mouseLeave(chips);
    fireEvent.wheel(chips, { deltaY: 50, deltaX: 0 });

    const first = screen.getByText("First");
    const last = screen.getByText("Last");
    last.focus();
    fireEvent.keyDown(window, { key: "Tab" });
    expect(document.activeElement).toBe(first);

    first.focus();
    fireEvent.keyDown(window, { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(last);
  });

  it("OnboardingHeader renders guest, avatar, fallback initial, and step labels cleanly", async () => {
    const user = userEvent.setup();
    const { rerender, container } = render(
      <OnboardingHeader isSubmitting={false} currentStep={1} session={null} />
    );
    expect(screen.getByText(/Step 1 of 2/i)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Sign in/i }));
    expect(mockSignIn).toHaveBeenCalledWith("google", { callbackUrl: "/auth-check" });

    rerender(
      <OnboardingHeader
        isSubmitting
        currentStep={2}
        session={{
          expires: "2099-01-01",
          user: { name: "Asha Rao", email: "asha@example.com", image: null },
        }}
      />
    );
    expect(screen.getByText(/Calibrating Air Guidance/i)).toBeInTheDocument();
    expect(screen.getByText("A")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Sign out/i }));
    expect(mockSignOut).toHaveBeenCalledWith({ callbackUrl: "/" });
    expect((await axe(container)).violations).toEqual([]);
  });

  it("RecalibratingOverlay and DashboardEmptyState cover all loading and empty states", async () => {
    const onRecalibrate = vi.fn();
    const { rerender, container } = render(
      <RecalibratingOverlay
        isRecalibrating={false}
        isGeneratingTripPlan={false}
        isPlanningTab={false}
      />
    );
    expect(container.firstChild).toBeNull();

    rerender(
      <RecalibratingOverlay
        isRecalibrating={false}
        isGeneratingTripPlan
        isPlanningTab
        locationName="Bengaluru, India"
      />
    );
    expect(screen.getByText(/Building Trip & Outdoor Plan/i)).toBeInTheDocument();

    rerender(
      <RecalibratingOverlay
        isRecalibrating
        isGeneratingTripPlan={false}
        isPlanningTab={false}
        locationName="Bengaluru, India"
      />
    );
    expect(screen.getByText(/Recalibrating Air Quality Plan/i)).toBeInTheDocument();
    expect((await axe(container)).violations).toEqual([]);

    const empty = render(
      <DashboardEmptyState isLoading={false} isRecalibrating onRecalibrate={onRecalibrate} />
    );
    const genBtn = screen.getByRole("button", { name: /Generating/i });
    expect(genBtn).toBeDisabled();
    expect((await axe(empty.container)).violations).toEqual([]);
  });

  it("DeleteAccountDialog ignores Escape while deleting and disables buttons", async () => {
    const onClose = vi.fn();
    const triggerRef = { current: null };
    vi.spyOn(globalThis, "fetch").mockImplementation(() => new Promise(() => {}));
    const user = userEvent.setup();
    const { container } = render(
      <DeleteAccountDialog open onClose={onClose} triggerRef={triggerRef} />
    );

    await user.click(screen.getByRole("button", { name: /Delete my data/i }));

    await act(async () => {
      fireEvent.keyDown(window, { key: "Escape" });
    });
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: /^Cancel$/i })).toBeDisabled();
    expect(screen.getByRole("button", { name: /Deleting/i })).toBeDisabled();
    expect((await axe(container)).violations).toEqual([]);
  });
});
