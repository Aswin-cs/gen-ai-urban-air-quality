import { expect, test } from "@playwright/test";
import { installApiMocks, runAxeInLightAndDark, settle } from "./fixtures";

test("guest try-it, onboarding validation, dashboard flows, and light/dark axe scans", async ({
  page,
}) => {
  const cspViolations: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error" && /content security policy/i.test(msg.text())) {
      cspViolations.push(msg.text());
    }
  });

  await installApiMocks(page, { authenticated: false });

  await page.goto("/");
  await expect(page.getByRole("link", { name: /Try it without signing in/i })).toBeVisible();
  await runAxeInLightAndDark(page, "sign-in gate");

  await page.getByRole("link", { name: /Try it without signing in/i }).click();
  await expect(page).toHaveURL(/\/onboarding/);
  await runAxeInLightAndDark(page, "onboarding step 1");

  const searchBox = page.getByRole("combobox");
  await searchBox.fill("New Delhi");
  await page.getByRole("option").first().click();
  await page.getByRole("button", { name: /Next/i }).click();
  await page.getByRole("button", { name: /Generate/i }).click();

  await expect(page).toHaveURL("/");
  await expect(page.getByRole("region", { name: /Guest mode notice/i })).toBeVisible();
  await expect(page.getByText("Rule-based guidance: AI is unavailable")).toBeVisible();
  await runAxeInLightAndDark(page, "guest dashboard");

  await page.getByRole("button", { name: /Swaps & Impact/i }).click();
  await expect(page.getByRole("heading", { name: /Sustainable Lifestyle Swaps/i })).toBeFocused();
  await page.getByRole("switch", { name: /run purifier at night/i }).click();
  await page.getByRole("button", { name: /Copy Community Note/i }).click();

  await page.getByRole("button", { name: /Switch to Night mode/i }).click();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await page.getByLabel("Select preferred language").selectOption("hi");
  await expect(page.locator("html")).toHaveAttribute("lang", "hi");

  expect(cspViolations).toEqual([]);
});

test("authenticated chat send, delete-my-data dialog, keyboard navigation, and axe scans", async ({
  page,
}) => {
  const cspViolations: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error" && /content security policy/i.test(msg.text())) {
      cspViolations.push(msg.text());
    }
  });

  await installApiMocks(page, { authenticated: true });
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await runAxeInLightAndDark(page, "authenticated dashboard");

  await page.getByRole("button", { name: /Action Roadmap/i }).focus();
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("heading", { name: /Your Personalized Air Protection Roadmap/i })
  ).toBeFocused();

  await page.getByRole("button", { name: /Ask VayuPulse AI chat/i }).click();
  await settle(page);
  await runAxeInLightAndDark(page, "open chat");
  await page.getByRole("textbox", { name: /Ask VayuPulse AI a question/i }).fill("Safe to walk?");
  await page.getByRole("button", { name: /Send message/i }).click();
  await expect(page.getByText(/Use the 13:00-14:00 window/i)).toBeVisible();
  await settle(page);

  await page.getByRole("button", { name: /Close VayuPulse AI chat/i }).click();
  await settle(page);
  await expect(page.locator("#vayu-chat-dialog")).not.toBeVisible();

  const accountMenuBtn = page.getByRole("button", { name: /Account menu/i });
  await accountMenuBtn.click();
  await page.getByRole("menuitem", { name: /Delete my data/i }).click();
  const deleteDialog = page.getByRole("dialog", { name: /Delete your account/i });
  await expect(deleteDialog).toBeVisible();
  await settle(page);
  await runAxeInLightAndDark(page, "delete account dialog");
  await expect(page.getByRole("button", { name: /^Cancel$/ })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(deleteDialog).not.toBeVisible();
  await expect(accountMenuBtn).toBeFocused();

  expect(cspViolations).toEqual([]);
});
