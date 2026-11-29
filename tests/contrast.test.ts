import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

type TokenMap = Record<string, string>;

const TEXT_PAIRS: Array<[string, string]> = [
  ["on-surface", "surface"],
  ["on-surface-variant", "surface"],
  ["on-surface-variant", "surface-container-low"],
  ["on-primary", "primary"],
  ["primary", "surface"],
  ["secondary", "surface"],
  ["error", "surface"],
  ["tertiary", "surface"],
  ["on-secondary-container", "secondary-container"],
  ["on-error-container", "error-container"],
  ["on-secondary", "secondary"],
  ["on-error", "error"],
  ["on-tertiary", "tertiary"],
  ["on-tertiary-container", "tertiary-container"],
  ["on-primary-container", "primary-container"],
  ["on-surface", "surface-container-highest"],
  ["on-surface-variant", "surface-container"],
  ["on-primary-fixed", "primary-fixed"],
  ["on-primary-fixed-variant", "primary-fixed"],
  ["on-primary-fixed", "primary-fixed-dim"],
  ["on-primary-fixed-variant", "primary-fixed-dim"],
  ["on-secondary-fixed", "secondary-fixed"],
  ["on-secondary-fixed-variant", "secondary-fixed"],
  ["on-secondary-fixed", "secondary-fixed-dim"],
  ["on-secondary-fixed-variant", "secondary-fixed-dim"],
  ["on-tertiary-fixed", "tertiary-fixed"],
  ["on-tertiary-fixed-variant", "tertiary-fixed"],
  ["on-tertiary-fixed", "tertiary-fixed-dim"],
  ["on-tertiary-fixed-variant", "tertiary-fixed-dim"],
];

const FIXED_OPACITIES = [0.25, 0.4, 0.5, 0.6, 0.7] as const;
const FIXED_BG_TOKENS = [
  "primary-fixed",
  "primary-fixed-dim",
  "secondary-fixed",
  "secondary-fixed-dim",
  "tertiary-fixed",
  "tertiary-fixed-dim",
] as const;
const FIXED_BASE_SURFACES = ["surface", "surface-container-lowest"] as const;

const OPACITY_TEXT_CHECKS: Array<{ fg: string; alpha: number; bg: string }> = [
  { fg: "on-surface-variant", alpha: 0.8, bg: "surface" },
  { fg: "on-surface-variant", alpha: 0.7, bg: "surface" },
];

const UI_COMPONENT_PAIRS: Array<[string, string]> = [["outline", "surface"]];

function extractCssBlock(css: string, selectorRegex: RegExp): TokenMap {
  const match = css.match(selectorRegex);
  assert.ok(match && match[1], `Missing CSS block matching ${selectorRegex}`);
  const tokens: TokenMap = {};
  const varRegex = /--color-([a-z0-9-]+)\s*:\s*(#[0-9a-fA-F]{3,8})\s*;/g;
  for (const m of match[1].matchAll(varRegex)) {
    tokens[m[1]] = m[2].toLowerCase();
  }
  return tokens;
}

function parseHexRgb(hex: string): [number, number, number] {
  const clean = hex.replace("#", "");
  const full =
    clean.length === 3
      ? clean
          .split("")
          .map((ch) => ch + ch)
          .join("")
      : clean.slice(0, 6);
  const r = Number.parseInt(full.slice(0, 2), 16);
  const g = Number.parseInt(full.slice(2, 4), 16);
  const b = Number.parseInt(full.slice(4, 6), 16);
  return [r, g, b];
}

function linearizeChannel(channel8Bit: number): number {
  const srgb = channel8Bit / 255;
  return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
}

function relativeLuminance(hex: string): number {
  const [r, g, b] = parseHexRgb(hex);
  return 0.2126 * linearizeChannel(r) + 0.7152 * linearizeChannel(g) + 0.0722 * linearizeChannel(b);
}

function contrastRatio(fgHex: string, bgHex: string): number {
  const l1 = relativeLuminance(fgHex);
  const l2 = relativeLuminance(bgHex);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

function compositeOver(fgHex: string, alpha: number, bgHex: string): string {
  const [fr, fg, fb] = parseHexRgb(fgHex);
  const [br, bg, bb] = parseHexRgb(bgHex);
  const blend = (f: number, b: number) =>
    Math.round(f * alpha + b * (1 - alpha))
      .toString(16)
      .padStart(2, "0");
  return `#${blend(fr, br)}${blend(fg, bg)}${blend(fb, bb)}`;
}

function collectFixedOpacityFailures(themeName: string, tokens: TokenMap): string[] {
  const failures: string[] = [];
  for (const fixedBg of FIXED_BG_TOKENS) {
    for (const baseSurface of FIXED_BASE_SURFACES) {
      for (const alpha of FIXED_OPACITIES) {
        const compositedBg = compositeOver(tokens[fixedBg], alpha, tokens[baseSurface]);
        const ratio = contrastRatio(tokens["on-surface-variant"], compositedBg);
        if (ratio < 4.5) {
          failures.push(
            `[${themeName}] on-surface-variant (${tokens["on-surface-variant"]}) on ${fixedBg}/${Math.round(alpha * 100)} over ${baseSurface} (${compositedBg}): ${ratio.toFixed(2)}:1 < 4.5:1`
          );
        }
      }
    }
  }
  return failures;
}

function collectThemeContrastFailures(themeName: string, tokens: TokenMap): string[] {
  const failures: string[] = [];
  for (const [fg, bg] of TEXT_PAIRS) {
    assert.ok(tokens[fg] && tokens[bg], `[${themeName}] Missing token for ${fg}/${bg}`);
    const ratio = contrastRatio(tokens[fg], tokens[bg]);
    if (ratio < 4.5) {
      failures.push(
        `[${themeName}] ${fg} (${tokens[fg]}) on ${bg} (${tokens[bg]}): ${ratio.toFixed(2)}:1 < 4.5:1`
      );
    }
  }
  for (const { fg, alpha, bg } of OPACITY_TEXT_CHECKS) {
    assert.ok(tokens[fg] && tokens[bg], `[${themeName}] Missing token for ${fg}/${bg}`);
    const blended = compositeOver(tokens[fg], alpha, tokens[bg]);
    const ratio = contrastRatio(blended, tokens[bg]);
    if (ratio < 4.5) {
      failures.push(
        `[${themeName}] ${fg}/${Math.round(alpha * 100)} (${blended}) on ${bg} (${tokens[bg]}): ${ratio.toFixed(2)}:1 < 4.5:1`
      );
    }
  }
  for (const [fg, bg] of UI_COMPONENT_PAIRS) {
    assert.ok(tokens[fg] && tokens[bg], `[${themeName}] Missing token for ${fg}/${bg}`);
    const ratio = contrastRatio(tokens[fg], tokens[bg]);
    if (ratio < 3.0) {
      failures.push(
        `[${themeName}] ${fg} (${tokens[fg]}) on ${bg} (${tokens[bg]}): ${ratio.toFixed(2)}:1 < 3:1`
      );
    }
  }
  return [...failures, ...collectFixedOpacityFailures(themeName, tokens)];
}

test("app/globals.css light and dark theme tokens satisfy WCAG AA contrast ratios", () => {
  const cssPath = path.resolve(process.cwd(), "app/globals.css");
  const css = fs.readFileSync(cssPath, "utf8");

  const lightTokens = extractCssBlock(css, /@theme\s*\{([\s\S]*?)\n\}/);
  const darkOverrides = extractCssBlock(css, /html\.dark\s*\{([\s\S]*?)\n\}/);
  const darkTokens: TokenMap = { ...lightTokens, ...darkOverrides };

  const failures = [
    ...collectThemeContrastFailures("light", lightTokens),
    ...collectThemeContrastFailures("dark", darkTokens),
  ];
  assert.equal(failures.length, 0, failures.join("\n"));
});
