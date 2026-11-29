import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "vitest-axe";
import AppError from "@/app/error";
import GlobalError from "@/app/global-error";
import NotFoundPage from "@/app/not-found";
import Loading from "@/app/loading";
import GoogleAuthGate from "@/components/GoogleAuthGate";
import AuthProvider from "@/components/AuthProvider";

const mockSignIn = vi.fn();

vi.mock("next-auth/react", () => ({
  signIn: (...args: unknown[]) => mockSignIn(...args),
  SessionProvider: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="session-provider">{children}</div>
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

describe("Step 5: App error boundaries, loading, and Auth components", () => {
  beforeEach(() => {
    mockSignIn.mockReset();
  });

  it("AppError renders error UI, calls reset, and passes axe", async () => {
    const reset = vi.fn();
    const user = userEvent.setup();
    const { container } = render(<AppError error={new Error("Route boom")} reset={reset} />);

    expect(screen.getByRole("heading", { name: /Something went wrong/i })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Try Again/i }));
    expect(reset).toHaveBeenCalledTimes(1);
    expect((await axe(container)).violations).toEqual([]);
  });

  it("GlobalError renders critical fallback and calls reset", async () => {
    const reset = vi.fn();
    const user = userEvent.setup();
    render(<GlobalError error={new Error("Global boom")} reset={reset} />);

    expect(screen.getByRole("heading", { name: /Application Error/i })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Reload App/i }));
    expect(reset).toHaveBeenCalledTimes(1);
  });

  it("NotFoundPage and Loading render cleanly and pass axe", async () => {
    const nf = render(<NotFoundPage />);
    expect(screen.getByRole("heading", { name: /Page Not Found/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Back to Dashboard/i })).toHaveAttribute("href", "/");
    expect((await axe(nf.container)).violations).toEqual([]);

    const ld = render(<Loading />);
    expect(screen.getByText(/Syncing the latest air-quality data/i)).toBeInTheDocument();
    expect((await axe(ld.container)).violations).toEqual([]);
  });

  it("GoogleAuthGate triggers Google signIn and passes axe", async () => {
    const user = userEvent.setup();
    const { container } = render(<GoogleAuthGate />);

    expect(
      screen.getByRole("heading", { name: /Personal Air-Quality Health Coach/i })
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Continue with Google/i }));
    expect(mockSignIn).toHaveBeenCalledWith("google", { callbackUrl: "/auth-check" });
    expect((await axe(container)).violations).toEqual([]);
  });

  it("AuthProvider wraps children in SessionProvider", () => {
    render(
      <AuthProvider>
        <span>Inside App</span>
      </AuthProvider>
    );
    expect(screen.getByTestId("session-provider")).toHaveTextContent("Inside App");
  });
});
