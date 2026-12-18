// A Vector drawing's palette (VectorDoc.palette): numbered styles that strokes, fills and paths link to by number, so
// editing a style repaints everything linked to it across every drawing of the block in one step. Style 0 is none
// (nothing is drawn). A style's color can be keyed over time on the block's Palette lane (KeyKind 'palette'), one red,
// green and blue channel per style. Pure, no DOM.
import type { Content } from './types';
import type { VecFrame, VecRef, VecStyle, VectorDoc } from './vector-types';
import { evalChannel, laneOf } from './keys';
import { hasStyleKind, styleKind } from './vector-style-kinds';
import './vector-styles';

export type Pal = ReadonlyMap<number, VecStyle>;

export const NONE_STYLE = 0;

/** The palette a drawing starts with: none, an ink and a paint color. */
export function defaultPalette(ink = '#1b1b1f', paint = '#5b7cfa'): VecStyle[] {
  return [{ n: 0, name: '', color: '#ffffff', alpha: 0 }, { n: 1, name: '', color: ink }, { n: 2, name: '', color: paint }];
}

export function paletteOf(doc: VectorDoc | undefined): VecStyle[] { return doc?.palette ?? []; }

/** The doc with a palette, the default one when it had none. */
export function ensurePalette(doc: VectorDoc, ink?: string, paint?: string): VectorDoc {
  return doc.palette?.length ? doc : { ...doc, palette: defaultPalette(ink, paint) };
}

const maps = new WeakMap<VecStyle[], Map<number, VecStyle>>();

/** The styles by number (kept while the palette is the same array). */
export function styleMap(doc: VectorDoc | undefined): Pal | undefined {
  const list = doc?.palette;
  if (!list?.length) return undefined;
  let m = maps.get(list);
  if (!m) { m = new Map(list.map((s) => [s.n, s])); maps.set(list, m); }
  return m;
}

export function nextStyleNumber(doc: VectorDoc): number {
  return paletteOf(doc).reduce((m, s) => Math.max(m, s.n), 0) + 1;
}

/** A new style after `after` (or at the end), a copy of `from` when given. */
export function addStyle(doc: VectorDoc, from?: Partial<VecStyle>, after?: number): { doc: VectorDoc; n: number } {
  const base = ensurePalette(doc);
  const n = nextStyleNumber(base);
  const s: VecStyle = { name: '', color: '#5b7cfa', ...from, n };
  if (s.alpha === 0 || (s.alpha !== undefined && s.alpha >= 1)) delete s.alpha;
  const list = base.palette!.slice();
  const at = after === undefined ? -1 : list.findIndex((x) => x.n === after);
  list.splice(at < 0 ? list.length : at + 1, 0, s);
  return { doc: { ...base, palette: list }, n };
}

export function duplicateStyle(doc: VectorDoc, n: number): { doc: VectorDoc; n: number } | null {
  const s = styleMap(doc)?.get(n);
  if (!s || n === NONE_STYLE) return null;
  const { n: _n, ...rest } = s;
  return addStyle(doc, structuredClone(rest), n);
}

/** One style changed; turning it into another kind gives it what that kind needs. */
export function patchStyle(doc: VectorDoc, n: number, patch: Partial<Omit<VecStyle, 'n'>>): VectorDoc {
  if (n === NONE_STYLE) return doc;
  const list = paletteOf(doc);
  const at = list.findIndex((s) => s.n === n);
  if (at < 0) return doc;
  let next: VecStyle = { ...list[at], ...patch };
  if (patch.kind !== undefined) {
    if (patch.kind === 'solid' || !hasStyleKind(patch.kind)) delete next.kind;
    const k = styleKind(next);
    if (k.init) next = k.init(next);
  }
  if (next.alpha !== undefined && next.alpha >= 1) delete next.alpha;
  const out = list.slice();
  out[at] = next;
  return { ...doc, palette: out };
}

/** The style moved to place `to` in the panel's order (its number stays; none stays first). */
export function moveStyle(doc: VectorDoc, n: number, to: number): VectorDoc {
  const was = paletteOf(doc), list = was.slice();
  const at = list.findIndex((s) => s.n === n);
  if (at < 0 || n === NONE_STYLE) return doc;
  const [s] = list.splice(at, 1);
  list.splice(Math.max(1, Math.min(list.length, to)), 0, s);
  return list.every((x, i) => x === was[i]) ? doc : { ...doc, palette: list };
}

type Linked = { style?: number; lineStyle?: number; fillStyle?: number };

function relinkFrame(f: VecFrame, n: number, to: number | 'unlink', color: string): VecFrame {
  let changed = false;
  const fix = <T extends Linked>(x: T, key: 'style' | 'lineStyle' | 'fillStyle', field: 'color' | 'stroke' | 'fill'): T => {
    if (x[key] !== n) return x;
    changed = true;
    const out: Record<string, unknown> = { ...x };
    if (to === 'unlink') { delete out[key]; out[field] = color; } else out[key] = to;
    return out as T;
  };
  const strokes = f.strokes.map((s) => fix(s, 'style', 'color'));
  const fills = f.fills.map((x) => fix(x, 'style', 'color'));
  const paths = f.paths?.map((p) => fix(fix(p, 'lineStyle', 'stroke'), 'fillStyle', 'fill'));
  return changed ? { ...f, strokes, fills, ...(paths ? { paths } : {}) } : f;
}

/**
 * Style `n` taken out of the palette. What was linked to it becomes style `to` (0 hides it), or keeps the style's
 * color as its own (`unlink`).
 */
export function deleteStyle(doc: VectorDoc, n: number, to: number | 'unlink'): VectorDoc {
  const s = styleMap(doc)?.get(n);
  if (!s || n === NONE_STYLE) return doc;
  const frames = doc.frames.map((f) => relinkFrame(f, n, to, s.color));
  return { ...doc, frames, palette: paletteOf(doc).filter((x) => x.n !== n) };
}

/** The strokes, fills and paths of one drawing linked to style `n` (a path by its line or its fill). */
export function refsUsing(f: VecFrame, n: number): VecRef[] {
  const out: VecRef[] = [];
  for (const s of f.strokes) if (s.style === n) out.push({ kind: 'stroke', id: s.id });
  for (const x of f.fills) if (x.style === n) out.push({ kind: 'fill', id: x.id });
  for (const p of f.paths ?? []) if (p.lineStyle === n || p.fillStyle === n) out.push({ kind: 'path', id: p.id });
  return out;
}

/** How many items of the whole block use each style. */
export function styleUse(doc: VectorDoc): Map<number, number> {
  const out = new Map<number, number>();
  const add = (n: number | undefined): void => { if (n !== undefined) out.set(n, (out.get(n) ?? 0) + 1); };
  for (const f of doc.frames) {
    for (const s of f.strokes) add(s.style);
    for (const x of f.fills) add(x.style);
    for (const p of f.paths ?? []) { add(p.lineStyle); if (p.fillStyle !== p.lineStyle) add(p.fillStyle); }
  }
  return out;
}

/**
 * The picked items of a drawing linked to style `n`, whatever kind each is: a brush stroke and a bucket fill take it
 * whole (a stroke's body is its area, so a gradient or a pattern fills it); a path takes it for its line (`line`),
 * its inside (`fill`, an open path's too, closed by a straight edge as SVG does), or both.
 */
export function linkItems(f: VecFrame, refs: VecRef[], n: number, color: string, role: 'line' | 'fill' | 'both' = 'both'): VecFrame {
  const ids = new Set(refs.map((r) => r.id));
  if (!ids.size) return f;
  return {
    ...f,
    strokes: f.strokes.map((s) => (ids.has(s.id) ? { ...s, style: n, color } : s)),
    fills: f.fills.map((x) => (ids.has(x.id) ? { ...x, style: n, color } : x)),
    ...(f.paths ? {
      paths: f.paths.map((p) => {
        if (!ids.has(p.id)) return p;
        const out = { ...p };
        if (role !== 'fill') { out.lineStyle = n; out.stroke = color; }
        if (role !== 'line') { out.fillStyle = n; out.fill = color; delete out.grad; }
        return out;
      }),
    } : {}),
  };
}

// ---- keyed colors ----------------------------------------------------------

export const PALETTE_KIND = 'palette' as const;

/** The three channels of style `n`'s color on the Palette lane. */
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

/** Whether style `n`'s color has keys on the block's Palette lane. */
export function colorKeyed(c: Content, n: number): boolean {
  const lane = laneOf(c, PALETTE_KIND);
  return !!lane && colorChannels(n).some((id) => lane.channels[id]?.length);
}

/** The block's styles at a block frame: each keyed color as the lane has it there. Undefined without a palette. */
export function paletteAt(c: Content, local: number): Pal | undefined {
  const base = styleMap(c.vec);
  const lane = laneOf(c, PALETTE_KIND);
  if (!base || !lane || !Object.keys(lane.channels).length) return base;
  let out: Map<number, VecStyle> | null = null;
  for (const s of base.values()) {
    const [r, g, b] = colorChannels(s.n);
    if (!lane.channels[r]?.length && !lane.channels[g]?.length && !lane.channels[b]?.length) continue;
    const now = hexRgb(s.color);
    const v = (id: string, d: number): number => { const k = lane.channels[id]; return k?.length ? evalChannel(k, local) ?? d : d; };
    const color = rgbHex(v(r, now[0]), v(g, now[1]), v(b, now[2]));
    if (color === s.color) continue;
    out ??= new Map(base);
    out.set(s.n, { ...s, color });
  }
  return out ?? base;
}

/** The Palette lane's channels for style `n` dropped (the style was deleted). */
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
