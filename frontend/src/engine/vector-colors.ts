// Keyed palette colors of a Vector block. A global swatch `vs<n>` of the block (a 0.91.0 palette style n, or one
// made since) can have its color keyed on the block's Palette lane (KeyKind 'palette'), one red, green and blue
// channel each, `s<n>R`, `s<n>G`, `s<n>B` (0 to 1). At a frame every item linked to a keyed swatch takes the keyed
// color. Pure; no DOM.
import { rgb, toRgb } from '@formai/vector/engine/paint';
import type { LayerNode, Paint, Swatch, VNode } from '@formai/vector/engine/types';
import { evalChannel, laneOf } from './keys';
import type { Content } from './types';
import { swatchNumber } from './vector-migrate';

export const PALETTE_KIND = 'palette' as const;

export const colorChannels = (n: number): [string, string, string] => [`s${n}R`, `s${n}G`, `s${n}B`];

export function hexRgb(hex: string): [number, number, number] {
  let h = hex.replace('#', '');
  if (h.length === 3 || h.length === 4) h = h.slice(0, 3).split('').map((c) => c + c).join('');
  const v = parseInt(h.slice(0, 6), 16);
  return Number.isFinite(v) ? [((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255] : [0, 0, 0];
}

export function rgbHex(r: number, g: number, b: number): string {
  const c = (v: number): string => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, '0');
  return `#${c(r)}${c(g)}${c(b)}`;
}

/** Whether swatch number n has keys on the block's Palette lane. */
export function colorKeyed(c: Content, n: number): boolean {
  const lane = laneOf(c, PALETTE_KIND);
  return !!lane && colorChannels(n).some((id) => lane.channels[id]?.length);
}

/** The swatches of a block at a block frame, each keyed color as the lane has it there; the same list when none is keyed. */
export function swatchesAt(c: Content, local: number): Swatch[] {
  const list = c.vec?.swatches ?? [];
  const lane = laneOf(c, PALETTE_KIND);
  if (!lane || !Object.keys(lane.channels).length) return list;
  let out: Swatch[] | null = null;
  list.forEach((s, k) => {
    const n = swatchNumber(s.id);
    if (n === null || s.paint.type !== 'color') return;
    const [r, g, b] = colorChannels(n);
    if (!lane.channels[r]?.length && !lane.channels[g]?.length && !lane.channels[b]?.length) return;
    const now = toRgb(s.paint.color);
    const v = (id: string, d: number): number => { const keys = lane.channels[id]; return keys?.length ? evalChannel(keys, local) ?? d : d; };
    const color = rgb(Math.round(v(r, now.r / 255) * 255), Math.round(v(g, now.g / 255) * 255), Math.round(v(b, now.b / 255) * 255));
    out ??= list.slice();
    out[k] = { ...s, paint: { ...s.paint, color } };
  });
  return out ?? list;
}

/** The layers with every paint linked to a swatch of `now` that differs from `base` repainted in it. */
export function recolorLayers(layers: LayerNode[], base: Swatch[], now: Swatch[]): LayerNode[] {
  if (base === now) return layers;
  const changed = new Map<string, Paint>();
  now.forEach((s, k) => { if (s !== base[k] && s.paint.type === 'color') changed.set(s.id, s.paint); });
  if (!changed.size) return layers;
  const paint = (p: Paint): Paint => {
    if (p.type !== 'color' || !p.swatch) return p;
    const to = changed.get(p.swatch);
    return to && to.type === 'color' ? { ...p, color: to.color } : p;
  };
  const walk = (list: VNode[]): VNode[] => {
    let any = false;
    const next = list.map((n) => {
      let m: VNode = n;
      if (n.ap.items.some((i) => paint(i.paint) !== i.paint)) m = { ...n, ap: { ...n.ap, items: n.ap.items.map((i) => ({ ...i, paint: paint(i.paint) })) } } as VNode;
      if ('children' in m && Array.isArray(m.children)) { const kids = walk(m.children as VNode[]); if (kids !== m.children) m = { ...m, children: kids } as VNode; }
      if (m !== n) any = true;
      return m;
    });
    return any ? next : list;
  };
  return walk(layers) as LayerNode[];
}

/** The Palette lane's channels of swatch number n dropped (its swatch was deleted). */
export function dropColorKeys(c: Content, n: number): Content {
  const lane = laneOf(c, PALETTE_KIND);
  if (!lane) return c;
  const ids = colorChannels(n);
  if (!ids.some((id) => id in lane.channels)) return c;
  const channels = { ...lane.channels };
  for (const id of ids) delete channels[id];
  const keys = Object.keys(channels).length ? c.keys.map((l) => (l === lane ? { ...lane, channels } : l)) : c.keys.filter((l) => l !== lane);
  return { ...c, keys };
}
