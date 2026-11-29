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

function assertThemeContrast(themeName: string, tokens: TokenMap) {
  for (const [fg, bg] of TEXT_PAIRS) {
    assert.ok(tokens[fg] && tokens[bg], `[${themeName}] Missing token for ${fg}/${bg}`);
    const ratio = contrastRatio(tokens[fg], tokens[bg]);
    assert.ok(
      ratio >= 4.5,
      `[${themeName}] Expected ${fg} (${tokens[fg]}) on ${bg} (${tokens[bg]}) >= 4.5:1, got ${ratio.toFixed(2)}:1`
    );
  }
  for (const [fg, bg] of UI_COMPONENT_PAIRS) {
    assert.ok(tokens[fg] && tokens[bg], `[${themeName}] Missing token for ${fg}/${bg}`);
    const ratio = contrastRatio(tokens[fg], tokens[bg]);
    assert.ok(
      ratio >= 3.0,
      `[${themeName}] Expected ${fg} (${tokens[fg]}) on ${bg} (${tokens[bg]}) >= 3:1, got ${ratio.toFixed(2)}:1`
    );
  }
}

test("app/globals.css light and dark theme tokens satisfy WCAG AA contrast ratios", () => {
  const cssPath = path.resolve(process.cwd(), "app/globals.css");
  const css = fs.readFileSync(cssPath, "utf8");

  const lightTokens = extractCssBlock(css, /@theme\s*\{([\s\S]*?)\n\}/);
  const darkOverrides = extractCssBlock(css, /html\.dark\s*\{([\s\S]*?)\n\}/);
  const darkTokens: TokenMap = { ...lightTokens, ...darkOverrides };

  assertThemeContrast("light", lightTokens);
  assertThemeContrast("dark", darkTokens);
});
