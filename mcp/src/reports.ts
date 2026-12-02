import {
  apcaLc,
  CONTRAST_THRESHOLDS,
  contrastTier,
  contrastValue,
  formatContrast,
  formatThreshold,
  nearMissTarget,
  pairContrast,
  readableOn,
  wcagRatio,
  type ContrastMode,
} from "../../src/lib/color/contrast";
import { analyzePairs, largestSafeSet } from "../../src/lib/color/difference";
import { colorFamily } from "../../src/lib/color/family";
import { fixConfusablePair, fixContrast } from "../../src/lib/color/fix";
import { colorFormats } from "../../src/lib/color/formats";
import { sanitizeName } from "../../src/lib/color/hex";
import { loadColorNames, suggestName } from "../../src/lib/color/naming";
import { suggestRoles } from "../../src/lib/color/roles";
import { classifyTemperature, temperatureBalance } from "../../src/lib/color/temperature";
import { serializePalette } from "../../src/lib/color/url";
import { harmonies, shades, tints, tones } from "../../src/lib/color/variations";
import { simulate, VISION_TYPES } from "../../src/lib/color/vision";
import { LIVE_SITE_URL } from "../../src/lib/site";

export const CONTRAST_METHODS = ["wcag", "apca"] as const satisfies readonly ContrastMode[];
/** Names of the contrast tiers 0–3: the number of thresholds in `CONTRAST_THRESHOLDS` a pair meets. */
export const LEVELS = ["fail", "large-text", "body-text", "enhanced"] as const;
export const TARGET_LEVELS = ["large-text", "body-text", "enhanced"] as const;
export type TargetLevel = (typeof TARGET_LEVELS)[number];

/** Rounding of reported values, enough to compare them and not more. */
const LIGHTNESS_DECIMALS = 3;
const DIFFERENCE_DECIMALS = 1;
const SHARE_DECIMALS = 2;

export interface PaletteInput {
  hex: string;
  name?: string;
  /** Fixes never adjust a locked color. */
  locked?: boolean;
}

function round(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  // `+ 0` turns -0 into 0.
  return Math.round(value * factor) / factor + 0;
}

function thresholdOf(mode: ContrastMode, level: TargetLevel): number {
  return CONTRAST_THRESHOLDS[mode][TARGET_LEVELS.indexOf(level)];
}

function levelOf(mode: ContrastMode, value: number) {
  return LEVELS[contrastTier(mode, value)];
}

/** "large-text 3:1, body-text 4.5:1, enhanced 7:1" for the tool descriptions. */
export function describeLevels(mode: ContrastMode): string {
  return TARGET_LEVELS.map((level) => `${level} ${formatThreshold(mode, thresholdOf(mode, level))}`).join(", ");
}

export function paletteLink(colors: { hex: string; name: string }[]): string {
  return `${LIVE_SITE_URL}/#${serializePalette(colors)}`;
}

function contrastFixReport(
  mode: ContrastMode,
  text: string,
  background: string,
  target: number,
  adjust: "text" | "background",
) {
  const fix = fixContrast(mode, text, background, target, adjust);
  if (!fix) return null;
  const fixed = adjust === "text" ? contrastValue(mode, fix.hex, background) : contrastValue(mode, text, fix.hex);
  return { hex: fix.hex, lightnessChange: round(fix.deltaL, LIGHTNESS_DECIMALS), contrast: formatContrast(mode, fixed) };
}

function methodReport(mode: ContrastMode, text: string, background: string) {
  const value = contrastValue(mode, text, background);
  const target = nearMissTarget(mode, value);
  const report = { contrast: formatContrast(mode, value), level: levelOf(mode, value) };
  if (target === null) return report;
  return {
    ...report,
    nearMiss: {
      level: levelOf(mode, target),
      threshold: formatThreshold(mode, target),
      adjustText: contrastFixReport(mode, text, background, target, "text"),
      adjustBackground: contrastFixReport(mode, text, background, target, "background"),
    },
  };
}

export function contrastReport(pairs: { text: string; background: string }[]) {
  return {
    pairs: pairs.map(({ text, background }) => ({
      text,
      background,
      wcag: methodReport("wcag", text, background),
      apca: methodReport("apca", text, background),
    })),
  };
}

export function contrastFix(mode: ContrastMode, text: string, background: string, level: TargetLevel) {
  const target = thresholdOf(mode, level);
  const value = contrastValue(mode, text, background);
  const passes = value >= target;
  return {
    text,
    background,
    method: mode,
    level,
    threshold: formatThreshold(mode, target),
    contrast: formatContrast(mode, value),
    passes,
    adjustText: passes ? null : contrastFixReport(mode, text, background, target, "text"),
    adjustBackground: passes ? null : contrastFixReport(mode, text, background, target, "background"),
  };
}

function confusableFixes(colors: PaletteInput[], a: number, b: number) {
  const hexes = colors.map((color) => color.hex);
  return [
    [a, b],
    [b, a],
  ].flatMap(([adjust, partner]) => {
    if (colors[adjust].locked) return [];
    const fix = fixConfusablePair(hexes, adjust, partner);
    return fix ? [{ adjust, hex: fix.hex, lightnessChange: round(fix.deltaL, LIGHTNESS_DECIMALS) }] : [];
  });
}

export async function paletteReport(colors: PaletteInput[]) {
  await loadColorNames();
  const hexes = colors.map((color) => color.hex);
  const names = colors.map((color) => sanitizeName(color.name ?? ""));
  const differences = analyzePairs(hexes);

  const contrast = differences.map(({ a, b }) => {
    const wcag = pairContrast("wcag", hexes[a], hexes[b]);
    const apca = pairContrast("apca", hexes[a], hexes[b]);
    return {
      a,
      b,
      wcag: { contrast: formatContrast("wcag", wcag), level: levelOf("wcag", wcag) },
      apca: { contrast: formatContrast("apca", apca), level: levelOf("apca", apca) },
    };
  });

  const visionPairs = differences
    .filter((pair) => pair.category !== "distinct")
    .map(({ a, b, category, worst, worstVision }) => ({
      a,
      b,
      category,
      difference: round(worst, DIFFERENCE_DECIMALS),
      worstVision,
      ...(category === "confusable" && { fixes: confusableFixes(colors, a, b) }),
    }));

  const balance = temperatureBalance(hexes);
  const roles = suggestRoles(hexes);

  return {
    link: paletteLink(hexes.map((hex, index) => ({ hex, name: names[index] }))),
    colors: hexes.map((hex, index) => ({
      index,
      hex,
      name: names[index] || suggestName(hex),
      temperature: classifyTemperature(hex),
    })),
    contrast,
    colorVision: {
      pairs: visionPairs,
      largestSafeSet: largestSafeSet(hexes.length, differences),
    },
    temperature: {
      warm: round(balance.warm, SHARE_DECIMALS),
      neutral: round(balance.neutral, SHARE_DECIMALS),
      cool: round(balance.cool, SHARE_DECIMALS),
    },
    roles,
  };
}

export function visionReport(hexes: string[]) {
  return {
    visions: VISION_TYPES.map(({ id, group }) => ({
      vision: id,
      group,
      colors: hexes.map((hex) => simulate(hex, id)),
    })),
  };
}

export async function colorReport(hex: string) {
  await loadColorNames();
  const text = readableOn(hex);
  return {
    hex,
    name: suggestName(hex),
    family: colorFamily(hex),
    temperature: classifyTemperature(hex),
    formats: colorFormats(hex).map(({ id, plain, css }) => ({ id, plain, css })),
    readableText: {
      hex: text,
      wcag: formatContrast("wcag", wcagRatio(text, hex)),
      apca: formatContrast("apca", apcaLc(text, hex)),
    },
    shades: shades(hex),
    tints: tints(hex),
    tones: tones(hex),
    harmonies: Object.fromEntries(harmonies(hex).map((harmony) => [harmony.id, harmony.colors])),
  };
}
