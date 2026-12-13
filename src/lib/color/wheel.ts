import { clampChroma, converter, formatHex, type Oklch } from "culori";
import { harmonyHueOffsets } from "./variations";

export const HUE_TURN = 360;
export const WHEEL_HARMONIES = ["complementary", "analogous", "triadic", "monochromatic"] as const;
export type WheelHarmony = (typeof WHEEL_HARMONIES)[number];

export const toOklch = converter("oklch");

type WheelColor = { hex: string; locked: boolean };

function normalizeHue(angle: number): number {
  return ((angle % HUE_TURN) + HUE_TURN) % HUE_TURN;
}

function withHue(hex: string, color: Oklch, hue: number): string {
  const turned = formatHex(clampChroma({ ...color, h: normalizeHue(hue) }, "oklch"));
  // Rounding to 8-bit channels can drop a near-neutral color's hue, which would leave it gray for good.
  return toOklch(turned)?.h === undefined ? hex : turned;
}

/** Turn the unlocked, chromatic colors together, reducing chroma only as needed for sRGB. */
export function rotatePaletteHues(colors: readonly WheelColor[], deltaAngle: number): string[] {
  const delta = Number.isFinite(deltaAngle) ? normalizeHue(deltaAngle) : 0;
  return colors.map(({ hex, locked }) => {
    if (locked || delta === 0) return hex;
    const color = toOklch(hex);
    return color?.h === undefined ? hex : withHue(hex, color, color.h + delta);
  });
}

/** Cycle the harmony offsets from the anchor through the other editable slots in palette order. */
export function setPaletteHarmony(
  colors: readonly WheelColor[],
  anchorIndex: number,
  deltaAngle: number,
  harmony: WheelHarmony,
): string[] {
  const result = colors.map(({ hex }) => hex);
  const anchor = colors[anchorIndex];
  if (!anchor || anchor.locked || !Number.isFinite(deltaAngle)) return result;
  const base = toOklch(anchor.hex);
  if (base?.h === undefined) return result;

  const hue = base.h + normalizeHue(deltaAngle);
  result[anchorIndex] = withHue(anchor.hex, base, hue);
  const offsets = harmonyHueOffsets(harmony);
  let slot = 0;
  for (let distance = 1; distance < colors.length; distance++) {
    const index = (anchorIndex + distance) % colors.length;
    const { hex, locked } = colors[index];
    if (locked) continue;
    const color = toOklch(hex);
    if (color?.h === undefined) continue;
    result[index] = withHue(hex, color, hue + offsets[slot % offsets.length]);
    slot++;
  }
  return result;
}
