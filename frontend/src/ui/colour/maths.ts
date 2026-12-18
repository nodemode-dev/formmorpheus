// Colour maths of the shared picker, from FormVis (ui/panels/color-picker.ts, ui/colour-views.ts, engine/lab.ts).

export interface RGB { r: number; g: number; b: number }
export type HSV = [number, number, number];

export const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);
export const byte = (v: number): number => Math.round(clamp(Number.isFinite(v) ? v : 0, 0, 255));

/** RGB to HSV; a gray has no hue of its own, so `hue` is carried over and a drag through gray keeps its place. */
export function toHsv(c: RGB, hue: number): HSV {
  const r = c.r / 255, g = c.g / 255, b = c.b / 255, mx = Math.max(r, g, b), d = mx - Math.min(r, g, b);
  if (d === 0) return [hue, 0, mx];
  let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h *= 60;
  if (h < 0) h += 360;
  return [h, d / mx, mx];
}

export function fromHsv(h: number, s: number, v: number): RGB {
  const f = (n: number): number => { const k = (n + h / 60) % 6; return byte(255 * (v - v * s * Math.max(0, Math.min(k, 4 - k, 1)))); };
  return { r: f(5), g: f(3), b: f(1) };
}

const two = (n: number): string => byte(n).toString(16).padStart(2, '0');
export const hexOf = (c: RGB): string => `#${two(c.r)}${two(c.g)}${two(c.b)}`;
/** '#rrggbb', or '#rrggbbaa' when `alpha` is below one and kept. */
export const hexaOf = (c: RGB, a: number, withAlpha: boolean): string => (withAlpha && a < 1 ? `${hexOf(c)}${two(a * 255)}` : hexOf(c));
export const cssOf = (c: RGB, a = 1): string => (a < 1 ? `rgba(${c.r},${c.g},${c.b},${Math.round(a * 1000) / 1000})` : `rgb(${c.r},${c.g},${c.b})`);

/** '#rgb', '#rgba', '#rrggbb' or '#rrggbbaa' (the hash may be left out); null when it is none of them. */
export function parseHex(text: string): { c: RGB; a: number } | null {
  let t = text.trim().replace(/^#/, '');
  if (t.length === 3 || t.length === 4) t = t.replace(/./g, (ch) => ch + ch);
  if (!/^[0-9a-f]{6}([0-9a-f]{2})?$/i.test(t)) return null;
  const n = (i: number): number => parseInt(t.slice(i, i + 2), 16);
  return { c: { r: n(0), g: n(2), b: n(4) }, a: t.length === 8 ? n(6) / 255 : 1 };
}

// CIE L*a*b* with the D50 white, through the Bradford-adapted sRGB matrix (FormVis engine/lab.ts).
const toLinear = (v: number): number => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const toGamma = (v: number): number => (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);
const M = [0.4360747, 0.3850649, 0.1430804, 0.2225045, 0.7168786, 0.0606169, 0.0139322, 0.0971045, 0.7141733];
const MI = [3.1338561, -1.6168667, -0.4906146, -0.9787684, 1.9161415, 0.033454, 0.0719453, -0.2289914, 1.4052427];
const WX = 0.9642, WY = 1, WZ = 0.8249, E = 6 / 29;
const f = (t: number): number => (t > E * E * E ? Math.cbrt(t) : t / (3 * E * E) + 4 / 29);
const finv = (t: number): number => (t > E ? t * t * t : 3 * E * E * (t - 4 / 29));

/** sRGB levels to L* (0 to 100), a* and b* (about -128 to 127). */
export function toLab(c: RGB): [number, number, number] {
  const R = toLinear(c.r / 255), G = toLinear(c.g / 255), B = toLinear(c.b / 255);
  const x = (M[0] * R + M[1] * G + M[2] * B) / WX, y = (M[3] * R + M[4] * G + M[5] * B) / WY, z = (M[6] * R + M[7] * G + M[8] * B) / WZ;
  const fx = f(x), fy = f(y), fz = f(z);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

/** The sRGB encoding as a 16,384-step table, so painting a Lab field costs a lookup per channel instead of a power. */
const GN = 16384;
let gammaTable: Uint8ClampedArray | null = null;
const gammaByte = (v: number): number => {
  if (!gammaTable) { gammaTable = new Uint8ClampedArray(GN + 1); for (let i = 0; i <= GN; i++) gammaTable[i] = Math.round(toGamma(i / GN) * 255); }
  return gammaTable[Math.round(clamp(v, 0, 1) * GN)];
};

/** L*, a*, b* to sRGB levels, clipped to the sRGB gamut; `fast` (for painting) encodes through the table. */
export function fromLab(L: number, a: number, b: number, fast = false): RGB {
  const fy = (L + 16) / 116, x = finv(fy + a / 500) * WX, y = finv(fy) * WY, z = finv(fy - b / 200) * WZ;
  const o = [0, 0, 0];
  for (let k = 0; k < 3; k++) {
    const v = Math.max(0, MI[k * 3] * x + MI[k * 3 + 1] * y + MI[k * 3 + 2] * z);
    o[k] = fast ? gammaByte(v) : Math.round(clamp(toGamma(v), 0, 1) * 255);
  }
  return { r: o[0], g: o[1], b: o[2] };
}

/** HSV (h in degrees) written as bytes at `o`, with nothing allocated: for painting fields pixel by pixel. */
export function hsvInto(h: number, s: number, v: number, d: Uint8ClampedArray, o: number): void {
  const k5 = (5 + h / 60) % 6, k3 = (3 + h / 60) % 6, k1 = (1 + h / 60) % 6, vs = v * s;
  d[o] = 255 * (v - vs * Math.max(0, Math.min(k5, 4 - k5, 1)));
  d[o + 1] = 255 * (v - vs * Math.max(0, Math.min(k3, 4 - k3, 1)));
  d[o + 2] = 255 * (v - vs * Math.max(0, Math.min(k1, 4 - k1, 1)));
}

/** L*, a*, b* written as sRGB bytes at `o` through the table, with nothing allocated. */
export function labInto(L: number, a: number, b: number, d: Uint8ClampedArray, o: number): void {
  const fy = (L + 16) / 116, x = finv(fy + a / 500) * WX, y = finv(fy) * WY, z = finv(fy - b / 200) * WZ;
  d[o] = gammaByte(MI[0] * x + MI[1] * y + MI[2] * z);
  d[o + 1] = gammaByte(MI[3] * x + MI[4] * y + MI[5] * z);
  d[o + 2] = gammaByte(MI[6] * x + MI[7] * y + MI[8] * z);
}

export const same = (a: RGB, b: RGB): boolean => a.r === b.r && a.g === b.g && a.b === b.b;
