// The registry of palette style kinds (VecStyle.kind). A kind says how an item linked to a style is painted: the paint
// of its area (a color, a gradient, a repeating tile), the outline of a brush stroke (a profile), or shapes stamped
// along a stroke. The Stage, the onion skins and every export read the same definition (engine/vector-style-draw.ts,
// engine/vector-style-svg.ts), so a new kind is one call of registerStyleKind and nothing else. Pure, no DOM.
//
// Kinds register from engine/vector-style-fills.ts, vector-style-brushes.ts and vector-style-stamps.ts; import
// engine/vector-styles.ts once to have them all.
import type { VecGradient, VecStroke, VecStyle } from './vector-types';
import type { Ring } from './vector-path';

/** The picker's groups: a plain color, generated fills, vector brushes (stroke profiles) and custom styles (stamps). */
export type StyleGroup = 'color' | 'generated' | 'brush' | 'custom';

/** A setting of a kind, edited in the Style panel: a number with its range, or a second color. */
export interface StyleParam { id: string; label: string; type: 'num' | 'color'; def: number | string; min?: number; max?: number; step?: number }

/** One shape of a repeating tile, in tile pixels: `c` 2 paints it in the second color, 1 in the style's color. */
export type TilePrim = { kind: 'rect'; x: number; y: number; w: number; h: number; c: 1 | 2; a?: number } | { kind: 'circle'; x: number; y: number; r: number; c: 1 | 2; a?: number };

/** A tile repeated over the movie, turned by `angle` degrees: the background, then its shapes. */
export interface Tile { w: number; h: number; angle: number; bg: 1 | 2; prims: TilePrim[] }

/** How an area is painted. A gradient's ends are fractions of the item's box. */
export type Paint = { type: 'color' } | { type: 'grad'; grad: VecGradient } | { type: 'tile'; tile: Tile; color2: string };

/** One stamp: an SVG path in a box of 1 around 0, 0, painted in `color` (absent: the style's color). */
export interface StampArt { d: string; color?: string }

/** Where a stamp goes on the line: its centre, its size in movie pixels and its turn in radians. */
export interface StampPlace { x: number; y: number; s: number; r: number }

export interface StyleKind {
  id: string;
  group: StyleGroup;
  /** English; the interface translates it. */
  label: string;
  params: StyleParam[];
  paint?(s: VecStyle): Paint;
  /** The outline of a brush stroke painted with this style, filled with the nonzero rule. */
  outline?(st: VecStroke, s: VecStyle): Ring[];
  /** The shapes stamped along a brush stroke, in place of its outline. */
  stamps?(st: VecStroke, s: VecStyle): { art: StampArt[]; at: StampPlace[] };
  /** A style turned into this kind: anything it needs besides the defaults of its settings (a gradient's stops). */
  init?(s: VecStyle): VecStyle;
}

const KINDS = new Map<string, StyleKind>();
const ORDER: string[] = [];

/** Adds a kind (once per id). */
export function registerStyleKind(k: StyleKind): void {
  if (KINDS.has(k.id)) return;
  KINDS.set(k.id, k);
  ORDER.push(k.id);
}

export const SOLID: StyleKind = { id: 'solid', group: 'color', label: 'Color', params: [] };
registerStyleKind(SOLID);

/** The kind of a style; an unknown one (a newer file) paints as its plain color. */
export function styleKind(s: VecStyle | undefined): StyleKind {
  return (s?.kind && KINDS.get(s.kind)) || SOLID;
}

export function hasStyleKind(id: unknown): boolean { return typeof id === 'string' && KINDS.has(id); }

/** The kinds in the order they registered, of one group when given. */
export function styleKinds(group?: StyleGroup): StyleKind[] {
  return ORDER.map((id) => KINDS.get(id) as StyleKind).filter((k) => !group || k.group === group);
}

/** A setting of a style: its own value, else the kind's default. */
export function pnum(s: VecStyle, id: string, def: number): number {
  const v = s.p?.[id];
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  const d = styleKind(s).params.find((q) => q.id === id)?.def;
  return typeof d === 'number' ? d : def;
}

export function pcolor(s: VecStyle, id: string, def: string): string {
  const v = s.p?.[id];
  if (typeof v === 'string' && /^#[0-9a-f]{3,8}$/i.test(v)) return v;
  const d = styleKind(s).params.find((q) => q.id === id)?.def;
  return typeof d === 'string' ? d : def;
}

/** A small repeatable random number in 0..1 for an integer `i` and a seed. */
export function hash01(i: number, seed: number): number {
  let h = (Math.imul(i | 0, 0x27d4eb2d) ^ Math.imul(seed | 0, 0x165667b1)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** The colors a style shows: a gradient's first stop is always the style's own color, so editing the swatch (or keying it) moves it. */
export function gradOf(s: VecStyle, g: VecGradient): VecGradient {
  if (!g.stops.length || g.stops[0].color === s.color) return g;
  const stops = g.stops.slice();
  stops[0] = { ...stops[0], color: s.color };
  return { ...g, stops };
}
