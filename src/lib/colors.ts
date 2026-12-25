import { MIN_RPM, MAX_RPM } from "./speedProfile";

export interface RgbColor {
  r: number;
  g: number;
  b: number;
}

export interface WheelSector {
  name: string;
  hex: string;
  rgb: RgbColor;
}

export const MAX_WHITENESS = 0.55;
export const BLUR_COPIES = 8;
export const MAX_BLUR_ARC_DEGREES = 30;
export const SECTOR_COUNT = 7;
export const SECTOR_ANGLE_DEGREES = 360 / SECTOR_COUNT;
export const SECTOR_ANGLE_RADIANS = (Math.PI * 2) / SECTOR_COUNT;

function hexToRgb(hex: string): RgbColor {
  const clean = hex.replace("#", "");
  const r = Number.parseInt(clean.slice(0, 2), 16);
  const g = Number.parseInt(clean.slice(2, 4), 16);
  const b = Number.parseInt(clean.slice(4, 6), 16);
  return { r, g, b };
}

export const WHEEL_SECTORS: readonly WheelSector[] = [
  { name: "Red", hex: "#FF1E1E", rgb: hexToRgb("#FF1E1E") },
  { name: "Orange", hex: "#FF8A00", rgb: hexToRgb("#FF8A00") },
  { name: "Yellow", hex: "#FFE000", rgb: hexToRgb("#FFE000") },
  { name: "Green", hex: "#12B83F", rgb: hexToRgb("#12B83F") },
  { name: "Blue", hex: "#0A7BFF", rgb: hexToRgb("#0A7BFF") },
  { name: "Indigo", hex: "#3B22B8", rgb: hexToRgb("#3B22B8") },
  { name: "Violet", hex: "#9B30D9", rgb: hexToRgb("#9B30D9") },
];

export function getWhiteness(rpm: number): number {
  const raw = (MAX_WHITENESS * (rpm - MIN_RPM)) / (MAX_RPM - MIN_RPM);
  if (!Number.isFinite(raw) || raw <= 0) {
    return 0;
  }
  if (raw >= MAX_WHITENESS) {
    return MAX_WHITENESS;
  }
  return raw;
}

export function blendChannel(base: number, whiteness: number): number {
  return Math.round(base + (255 - base) * whiteness);
}

export function blendTowardWhite(rgb: RgbColor, rpm: number): RgbColor {
  const whiteness = getWhiteness(rpm);
  return {
    r: blendChannel(rgb.r, whiteness),
    g: blendChannel(rgb.g, whiteness),
    b: blendChannel(rgb.b, whiteness),
  };
}

export function rgbToCss(rgb: RgbColor): string {
  return `rgb(${rgb.r}, ${rgb.g}, ${rgb.b})`;
}

export function getBlendedSectorColors(rpm: number): string[] {
  return WHEEL_SECTORS.map((sector) => rgbToCss(blendTowardWhite(sector.rgb, rpm)));
}

export function getBlurArcDegrees(rpm: number): number {
  if (!Number.isFinite(rpm) || rpm <= 0) {
    return 0;
  }
  return Math.min(rpm * 0.1, MAX_BLUR_ARC_DEGREES);
}

export function getCopyAlpha(copyIndex: number): number {
  return 1 / (copyIndex + 1);
}
