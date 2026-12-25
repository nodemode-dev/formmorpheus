// The one-way move of a Vector block from the 0.91.0 shapes (project format 1: strokes, fills and paths per drawing,
// object layers by reference, a numbered palette) to formvector nodes (format 2, engine/vector-doc.ts). Run once
// when a file opens; nothing else reads the old shapes. The mapping is in frontend/HASHOUT_LOG.md. Pure; no DOM.
import { newDoc } from '@formai/vector/engine/doc';
import { parseSvgD } from '@formai/vector/engine/geometry';
import { fill as fillItem, NONE, rgb, stroke as strokeItem } from '@formai/vector/engine/paint';
import type { Anchor, Appearance, Color, Doc, FillItem, Gradient, GradientStop, LayerNode, Paint, PathData, PathNode, Rect, StrokeItem, Swatch, VNode } from '@formai/vector/engine/types';
import { addStyle, applyStyle } from '@formai/vector/extras/styles/store';
import { styleKind, type BrushStyle } from '@formai/vector/extras/styles/kinds';
import { LINE_STYLE } from '@formai/vector/extras/styles/line';
import { makeStroke } from '@formai/vector/extras/vbrush/node';
import { BASE_LAYER, baseLayer, GROUP_LAYER, libraryDoc, POINT_KEYS, sharedFrom, STARTER_BRUSHES, type VecDrawing, type VectorDoc } from './vector-doc';

type Obj = Record<string, unknown>;

interface OldAnchor { x: number; y: number; ix: number; iy: number; ox: number; oy: number; smooth?: boolean }
interface OldGrad { type: 'linear' | 'radial'; x1: number; y1: number; x2: number; y2: number; fx?: number; fy?: number; stops: Array<{ at: number; color: string }> }
interface OldStroke { id: string; pts: number[]; color: string; alpha?: number; size: number; thin?: number; taper?: [number, number]; closed?: true; guide?: true; obj?: string; style?: number }
interface OldFill { id: string; d: string; color: string; alpha?: number; rule?: 'evenodd' | 'nonzero'; obj?: string; style?: number }
interface OldPath {
  id: string; pts: OldAnchor[]; closed: boolean; stroke?: string; width?: number; fill?: string; grad?: OldGrad;
  cap?: 'butt' | 'round' | 'square'; join?: 'miter' | 'round' | 'bevel'; dash?: number[]; align?: 'center' | 'inside' | 'outside';
  alpha?: number; keys?: Array<{ frame: number; pts: OldAnchor[]; ease?: 'linear' | 'smooth' | 'hold' }>; obj?: string; lineStyle?: number; fillStyle?: number;
}
interface OldFrame { id: string; hold: number; fills: OldFill[]; strokes: OldStroke[]; paths?: OldPath[] }
interface OldLayer { id: string; name: string; group?: true; parent?: string; hidden?: true; locked?: true; clip?: true }
interface OldStyle { n: number; name: string; color: string; alpha?: number; kind?: string; p?: Record<string, number | string>; grad?: OldGrad; art?: Array<{ d: string; color: string }> }
interface OldDoc { frames: OldFrame[]; layers?: OldLayer[]; base?: { hidden?: true; locked?: true }; palette?: OldStyle[] }

/** True for a block's `vec` in the 0.91.0 shapes. */
export const isOldVector = (v: unknown): boolean => !!v && typeof v === 'object' && (v as Obj).v !== 2;

/** The swatch id that stands for palette style n, so the Palette lane's channels `s<n>R` keep naming it. */
export const styleSwatchId = (n: number): string => `vs${n}`;

export function swatchNumber(id: string | undefined): number | null {
  const m = id ? /^vs(\d+)$/.exec(id) : null;
  return m ? Number(m[1]) : null;
}

/** A hex color and its alpha digits, if any. */
export function hexColor(h: string): { color: Color; alpha: number } {
  let s = h.replace('#', '');
  if (s.length === 3 || s.length === 4) s = s.split('').map((c) => c + c).join('');
  const v = (k: number): number => { const n = parseInt(s.slice(k, k + 2), 16); return Number.isFinite(n) ? n : 0; };
  return { color: rgb(v(0), v(2), v(4)), alpha: s.length >= 8 ? v(6) / 255 : 1 };
}

const anchorOf = (a: OldAnchor): Anchor => ({ x: a.x, y: a.y, ix: a.ix, iy: a.iy, ox: a.ox, oy: a.oy, ...(a.smooth !== undefined ? { smooth: a.smooth } : {}) });

function boxOf(d: PathData): Rect | null {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const sp of d) for (const a of sp.pts) for (const [x, y] of [[a.x, a.y], [a.ix, a.iy], [a.ox, a.oy]]) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  return Number.isFinite(x0) ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : null;
}

function gradient(g: OldGrad, box: Rect | null, first?: string): Gradient {
  const stops: GradientStop[] = g.stops.map((s, i) => { const c = hexColor(i === 0 && first ? first : s.color); return { offset: Math.max(0, Math.min(1, s.at)), color: c.color, opacity: c.alpha, mid: 0.5 }; });
  const px = (fx: number, fy: number): [number, number] => (box ? [box.x + fx * box.w, box.y + fy * box.h] : [fx, fy]);
  const [x1, y1] = px(g.x1, g.y1), [x2, y2] = px(g.x2, g.y2);
  const geom = { x1, y1, x2, y2, ...(g.fx !== undefined && g.fy !== undefined ? (() => { const [fx, fy] = px(g.fx, g.fy); return { fx, fy }; })() : {}) };
  return { kind: g.type, stops, angle: 0, aspect: 1, geom };
}

const isGradKind = (k: string | undefined): k is 'linear' | 'radial' => k === 'linear' || k === 'radial';

interface Palette { styles: Map<number, OldStyle>; brush: Map<number, string>; tile: Map<number, string> }

/** The paint of an item linked to style n (or its own color when unlinked), with the style's alpha. */
function linkedPaint(pal: Palette, n: number | undefined, own: string, box: Rect | null): { paint: Paint; alpha: number } {
  const s = n === undefined ? undefined : pal.styles.get(n);
  if (n === 0) return { paint: NONE, alpha: 1 };
  if (!s) { const c = hexColor(own); return { paint: { type: 'color', color: c.color }, alpha: c.alpha }; }
  const a = s.alpha ?? 1;
  if (isGradKind(s.kind)) {
    const g = s.grad && s.grad.type === s.kind ? s.grad : defaultGrad(s.kind, s.color);
    return { paint: { type: 'gradient', gradient: gradient(g, box, s.color), swatch: styleSwatchId(s.n) }, alpha: a };
  }
  const c = hexColor(s.color);
  return { paint: { type: 'color', color: c.color, swatch: styleSwatchId(s.n) }, alpha: a * c.alpha };
}

function defaultGrad(type: 'linear' | 'radial', from: string): OldGrad {
  return type === 'radial'
    ? { type, x1: 0.5, y1: 0.5, x2: 1, y2: 0.5, stops: [{ at: 0, color: from }, { at: 1, color: '#ffffff' }] }
    : { type, x1: 0, y1: 0.5, x2: 1, y2: 0.5, stops: [{ at: 0, color: from }, { at: 1, color: '#ffffff' }] };
}

const appearance = (items: Array<FillItem | StrokeItem>): Appearance => ({ items, effects: [] });

function fillNode(x: OldFill, pal: Palette): PathNode {
  const d = parseSvgD(x.d);
  const { paint, alpha } = linkedPaint(pal, x.style, x.color, boxOf(d));
  return { id: x.id, kind: 'path', d, rule: x.rule ?? 'evenodd', opacity: (x.alpha ?? 1), blend: 'normal', ap: appearance([fillItem(paint, alpha)]) };
}

function pathNode(p: OldPath, pal: Palette): PathNode {
  const d: PathData = [{ closed: p.closed, pts: p.pts.map(anchorOf) }];
  const box = boxOf(d);
  const items: Array<FillItem | StrokeItem> = [];
  if (p.closed && (p.fill !== undefined || p.fillStyle !== undefined)) {
    if (p.fillStyle !== undefined) { const l = linkedPaint(pal, p.fillStyle, p.fill ?? '#000000', box); items.push(fillItem(l.paint, l.alpha)); }
    else if (p.grad && p.grad.stops.length >= 2) items.push(fillItem({ type: 'gradient', gradient: gradient(p.grad, null) }));
    else { const c = hexColor(p.fill as string); items.push(fillItem({ type: 'color', color: c.color }, c.alpha)); }
  }
  if (p.stroke !== undefined || p.lineStyle !== undefined) {
    const l = linkedPaint(pal, p.lineStyle, p.stroke ?? '#000000', box);
    items.push(strokeItem(l.paint, p.width ?? 4, { cap: p.cap ?? 'round', join: p.join ?? 'round', align: p.closed ? p.align ?? 'center' : 'center', dash: p.dash?.length ? p.dash.slice() : [], opacity: l.alpha }));
  }
  const keys = p.keys?.length ? p.keys.map((k) => ({ frame: k.frame, d: [{ closed: p.closed, pts: k.pts.map(anchorOf) }], ...(k.ease && k.ease !== 'linear' ? { ease: k.ease } : {}) })) : null;
  const brush = p.lineStyle !== undefined ? pal.brush.get(p.lineStyle) : undefined;
  return {
    id: p.id, kind: 'path', d, rule: 'nonzero', opacity: p.alpha ?? 1, blend: 'normal', ap: appearance(items),
    ...(keys || brush ? { ext: { ...(keys ? { [POINT_KEYS]: keys } : {}), ...(brush ? { [LINE_STYLE]: brush } : {}) } } : {}),
  };
}

function strokeNode(s: OldStroke, pal: Palette, doc: Doc): VNode {
  const { paint, alpha } = linkedPaint(pal, s.style, s.color, null);
  const bstyle = s.style !== undefined ? pal.brush.get(s.style) : undefined;
  const base = { id: s.id, opacity: s.alpha ?? 1, blend: 'normal' as const, ap: appearance([fillItem(paint, alpha)]), ...(s.guide ? { guide: true } : {}) };
  return makeStroke({ pts: s.pts.slice(), size: s.size, ...(s.thin !== undefined ? { thin: s.thin } : {}), ...(s.taper ? { taper: s.taper } : {}), ...(s.closed ? { closed: true } : {}), ...(bstyle ? { bstyle } : {}) }, base);
}

/** The layer tree of the block, bottom first: the base layer, then the object layers, groups as sublayers. */
function layerTree(doc: OldDoc): LayerNode[] {
  const list = doc.layers ?? [];
  const byParent = (parent: string | undefined, seen: Set<string>): LayerNode[] => list.filter((l) => (l.parent ?? undefined) === parent && !seen.has(l.id)).map((l) => {
    const next = new Set(seen).add(l.id);
    return {
      id: l.id, kind: 'layer', name: l.name, children: l.group ? byParent(l.id, next) : [], color: '#4f80ff', opacity: 1, blend: 'normal', ap: appearance([]), printable: true,
      ...(l.hidden ? { hidden: true } : {}), ...(l.locked ? { locked: true } : {}), ...(l.clip ? { clipBelow: true } : {}), ...(l.group ? { ext: { [GROUP_LAYER]: true } } : {}),
    } as LayerNode;
  });
  const base: LayerNode = { ...baseLayer(), ...(doc.base?.hidden ? { hidden: true } : {}), ...(doc.base?.locked ? { locked: true } : {}) };
  return [base, ...byParent(undefined, new Set())];
}

function place(layers: LayerNode[], items: Map<string, VNode[]>): LayerNode[] {
  return layers.map((l) => ({ ...l, children: [...(items.get(l.id) ?? []), ...place(l.children.filter((c): c is LayerNode => c.kind === 'layer'), items)] }));
}

/** The palette as global swatches (one per style, `vs<n>`), and the brush, stamp and tile kinds as custom styles. */
function paletteOf(doc: OldDoc, lib: Doc): { lib: Doc; pal: Palette } {
  const pal: Palette = { styles: new Map(), brush: new Map(), tile: new Map() };
  let out = lib;
  const swatches: Swatch[] = [];
  for (const s of doc.palette ?? []) {
    pal.styles.set(s.n, s);
    if (s.n === 0) continue;
    const name = s.name || `Style ${s.n}`;
    const paint: Paint = isGradKind(s.kind) ? { type: 'gradient', gradient: gradient(s.grad && s.grad.type === s.kind ? s.grad : defaultGrad(s.kind, s.color), null, s.color) } : { type: 'color', color: hexColor(s.color).color };
    swatches.push({ id: styleSwatchId(s.n), name, paint, global: true, spot: false, group: 'Palette' });
    const k = s.kind && !isGradKind(s.kind) ? styleKind(s.kind) : undefined;
    if (!k) continue;
    const from: Partial<BrushStyle> = { ...(s.p ? { p: { ...s.p, ...(k.tile ? { color: s.p.color ?? s.color } : {}) } } : k.tile ? { p: { color: s.color } } : {}), ...(s.kind === 'stamp-art' && s.art?.length ? { art: s.art.map((a) => a.d).join(' '), parts: s.art.map((a) => ({ d: a.d, color: a.color })) } : {}) };
    const made = addStyle(out, s.kind as string, name, from);
    out = made.doc;
    (k.tile ? pal.tile : pal.brush).set(s.n, made.id);
  }
  return { lib: { ...out, swatches: [...out.swatches, ...swatches] }, pal };
}

function drawingOf(f: OldFrame, doc: OldDoc, tree: LayerNode[], pal: Palette, lib: Doc): { drawing: VecDrawing; tiles: Array<{ id: string; style: string }> } {
  const layerIds = new Set<string>();
  const walk = (ls: LayerNode[]): void => { for (const l of ls) { if (!doc.layers?.find((x) => x.id === l.id)?.group) layerIds.add(l.id); walk(l.children.filter((c): c is LayerNode => c.kind === 'layer')); } };
  walk(tree);
  const on = (x: { obj?: string }): string => (x.obj && layerIds.has(x.obj) ? x.obj : BASE_LAYER);
  const items = new Map<string, VNode[]>();
  const put = (k: string, n: VNode): void => { const l = items.get(k); if (l) l.push(n); else items.set(k, [n]); };
  const tiles: Array<{ id: string; style: string }> = [];
  for (const x of f.fills) { put(on(x), fillNode(x, pal)); const t = x.style !== undefined ? pal.tile.get(x.style) : undefined; if (t) tiles.push({ id: x.id, style: t }); }
  for (const p of f.paths ?? []) { put(on(p), pathNode(p, pal)); const t = p.fillStyle !== undefined ? pal.tile.get(p.fillStyle) : undefined; if (t) tiles.push({ id: p.id, style: t }); }
  for (const s of f.strokes) { put(on(s), strokeNode(s, pal, lib)); const t = s.style !== undefined ? pal.tile.get(s.style) : undefined; if (t) tiles.push({ id: s.id, style: t }); }
  return { drawing: { id: f.id, hold: Math.max(1, f.hold), layers: place(tree, items) }, tiles };
}

/** A 0.91.0 Vector block's drawings as formvector nodes, with nothing left out. */
export function migrateVector(raw: unknown, width = 1920, height = 1080): VectorDoc {
  const doc = raw as OldDoc;
  const seed = newDoc(1, 1).swatches.filter((s) => s.name === '[None]' || s.name === '[Registration]');
  const { lib, pal } = paletteOf(doc, { ...newDoc(width, height), swatches: seed, brushes: STARTER_BRUSHES });
  const tree = layerTree(doc);
  let vec: VectorDoc = { v: 2, frames: [], swatches: lib.swatches, patterns: lib.patterns, styles: [] };
  vec = sharedFrom(vec, lib);
  const frames: VecDrawing[] = [];
  for (const f of doc.frames) {
    const { drawing, tiles } = drawingOf(f, doc, tree, pal, lib);
    if (!tiles.length) { frames.push(drawing); continue; }
    let d = libraryDoc(vec, drawing.layers, width, height);
    for (const t of tiles) d = applyStyle(d, [t.id], t.style);
    frames.push({ ...drawing, layers: d.layers });
  }
  return { ...vec, frames: frames.length ? frames : [{ id: 'vf-0', hold: 1, layers: tree }] };
}

/** A board panel's 0.91.0 sketch (one drawing, no layers, no palette) as one drawing of nodes. */
export function migrateSketch(raw: unknown): VecDrawing {
  const f = raw as OldFrame;
  return migrateVector({ frames: [f] }).frames[0];
}
