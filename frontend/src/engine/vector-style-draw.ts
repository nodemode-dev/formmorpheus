// Painting Vector items through their palette styles on a canvas: the area paint of a style kind (a color, a
// gradient fitted to the item's box, a tile laid over the movie inside the item) and the geometry a brush stroke takes
// from its style (a profile outline, or stamps along its line). engine/vector-style-svg.ts writes the same things as
// SVG. Geometry is kept per item while the item and its style's shape settings stay the same. Pure, no DOM.
import type { VecFill, VecGradient, VecStroke, VecStyle } from './vector-types';
import type { Pal } from './vector-palette';
import { styleKind, type Tile } from './vector-style-kinds';
import { strokeRings } from './vector-brush';
import { boundsOfRings, flatten, parsePath, type Ring } from './vector-path';
import { placeStamps } from './vector-style-stamps';
import './vector-styles';

export interface Box { x: number; y: number; w: number; h: number }
type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

/** The style an item's link names: null paints the item's own color, 'none' (style 0) paints nothing. */
export function linked(pal: Pal | undefined, n: number | undefined): VecStyle | null | 'none' {
  if (n === undefined) return null;
  if (n === 0) return 'none';
  return pal?.get(n) ?? null;
}

const ids = new WeakMap<object, number>();
let idSeq = 0;
const idOf = (o: object | undefined): number => { if (!o) return 0; let v = ids.get(o); if (!v) { v = ++idSeq; ids.set(o, v); } return v; };

/** What changes a style's geometry (not its colors): kind, settings and stamp art. */
export function shapeSig(s: VecStyle): string {
  return `${s.kind ?? ''}|${s.p ? JSON.stringify(s.p) : ''}|${idOf(s.art)}|${s.n}`;
}

/** A stroke as its style draws it: outline rings, or stamps along its line; and the box a gradient fits. */
export interface StrokeGeo { rings: Ring[]; stamps: Array<{ d: string; color?: string }> | null; box: Box | null }
const geos = new WeakMap<VecStroke, { sig: string; g: StrokeGeo }>();

export function strokeGeo(st: VecStroke, s: VecStyle | null): StrokeGeo {
  const sig = s ? shapeSig(s) : '';
  const hit = geos.get(st);
  if (hit && hit.sig === sig) return hit.g;
  const k = styleKind(s ?? undefined);
  let g: StrokeGeo;
  if (s && k.stamps) {
    const { art, at } = k.stamps(st, s);
    let box: Box | null = null;
    if (at.length) {
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const p of at) { x0 = Math.min(x0, p.x - p.s / 2); y0 = Math.min(y0, p.y - p.s / 2); x1 = Math.max(x1, p.x + p.s / 2); y1 = Math.max(y1, p.y + p.s / 2); }
      box = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
    }
    g = { rings: [], stamps: placeStamps(art, at), box };
  } else {
    const rings = s && k.outline ? k.outline(st, s) : strokeRings(st);
    g = { rings, stamps: null, box: boundsOfRings(rings) };
  }
  geos.set(st, { sig, g });
  return g;
}

const fillBoxes = new WeakMap<VecFill, Box | null>();
export function fillBox(x: VecFill): Box | null {
  if (fillBoxes.has(x)) return fillBoxes.get(x) ?? null;
  const b = boundsOfRings(flatten(parsePath(x.d), 4));
  fillBoxes.set(x, b);
  return b;
}

/** A gradient's ends from fractions of the box to movie pixels; the radius is the distance from the centre to the edge handle. */
export function gradInBox(g: VecGradient, b: Box): { x1: number; y1: number; x2: number; y2: number; fx: number; fy: number; r: number } {
  const x1 = b.x + g.x1 * b.w, y1 = b.y + g.y1 * b.h, x2 = b.x + g.x2 * b.w, y2 = b.y + g.y2 * b.h;
  return { x1, y1, x2, y2, fx: g.fx !== undefined ? b.x + g.fx * b.w : x1, fy: g.fy !== undefined ? b.y + g.fy * b.h : y1, r: Math.max(0.5, Math.hypot(x2 - x1, y2 - y1)) };
}

export function canvasGrad(ctx: Ctx, g: VecGradient, b: Box): CanvasGradient {
  const p = gradInBox(g, b);
  const out = g.type === 'radial' ? ctx.createRadialGradient(p.fx, p.fy, 0, p.x1, p.y1, p.r) : ctx.createLinearGradient(p.x1, p.y1, p.x2, p.y2);
  for (const s of g.stops) out.addColorStop(Math.max(0, Math.min(1, s.at)), s.color);
  return out;
}

/** The plain paint of a style for a canvas line or area; null for a tile, which is laid inside a clip instead. */
export function plainPaint(ctx: Ctx, s: VecStyle, box: Box | null): string | CanvasGradient | null {
  const p = styleKind(s).paint?.(s);
  if (!p || p.type === 'color') return s.color;
  if (p.type === 'grad') return box ? canvasGrad(ctx, p.grad, box) : s.color;
  return null;
}

const tiles = new WeakMap<object, { key: string; groups: Array<[string, number, Path2D]> }>();

/** The tile's shapes over the box, as one canvas path per color and strength (kept per item while the same). */
function tileGroups(owner: object, tile: Tile, c1: string, c2: string, b: Box, sig: string): Array<[string, number, Path2D]> {
  const key = `${sig}|${Math.round(b.x)},${Math.round(b.y)},${Math.round(b.w)},${Math.round(b.h)}`;
  const hit = tiles.get(owner);
  if (hit && hit.key === key) return hit.groups.map(([c, a, p]) => [c === '1' ? c1 : c2, a, p]);
  const a = (-tile.angle * Math.PI) / 180, cos = Math.cos(a), sin = Math.sin(a);
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [px, py] of [[b.x, b.y], [b.x + b.w, b.y], [b.x, b.y + b.h], [b.x + b.w, b.y + b.h]]) {
    const rx = px * cos - py * sin, ry = px * sin + py * cos;
    x0 = Math.min(x0, rx); y0 = Math.min(y0, ry); x1 = Math.max(x1, rx); y1 = Math.max(y1, ry);
  }
  const i0 = Math.floor(x0 / tile.w), i1 = Math.ceil(x1 / tile.w), j0 = Math.floor(y0 / tile.h), j1 = Math.ceil(y1 / tile.h);
  const groups = new Map<string, Path2D>();
  if ((i1 - i0) * (j1 - j0) * tile.prims.length <= 60000) {
    for (let j = j0; j < j1; j++) {
      for (let i = i0; i < i1; i++) {
        const ox = i * tile.w, oy = j * tile.h;
        for (const p of tile.prims) {
          const g = `${p.c}|${p.a ?? 1}`;
          let path = groups.get(g);
          if (!path) { path = new Path2D(); groups.set(g, path); }
          if (p.kind === 'rect') path.rect(ox + p.x, oy + p.y, p.w, p.h);
          else { path.moveTo(ox + p.x + p.r, oy + p.y); path.arc(ox + p.x, oy + p.y, p.r, 0, Math.PI * 2); }
        }
      }
    }
  }
  const list = Array.from(groups, ([g, p]): [string, number, Path2D] => { const [c, al] = g.split('|'); return [c, Number(al), p]; });
  tiles.set(owner, { key, groups: list });
  return list.map(([c, al, p]) => [c === '1' ? c1 : c2, al, p]);
}

/** An area (`path`, with its rule) painted with style `s`, or with its own color; `tint` paints it in one color. */
export function fillArea(ctx: Ctx, path: Path2D, rule: CanvasFillRule, s: VecStyle | null, color: string, box: () => Box | null, tint?: string): void {
  if (tint || !s) { ctx.fillStyle = tint ?? color; ctx.fill(path, rule); return; }
  const p = styleKind(s).paint?.(s);
  if (!p || p.type !== 'tile') { ctx.fillStyle = plainPaint(ctx, s, p && p.type === 'grad' ? box() : null) ?? s.color; ctx.fill(path, rule); return; }
  const b = box();
  if (!b) return;
  ctx.save();
  ctx.clip(path, rule);
  ctx.fillStyle = p.tile.bg === 1 ? s.color : p.color2;
  ctx.fillRect(b.x, b.y, b.w, b.h);
  const base = ctx.globalAlpha;
  ctx.rotate((p.tile.angle * Math.PI) / 180);
  for (const [c, a, gp] of tileGroups(path, p.tile, s.color, p.color2, b, shapeSig(s))) {
    ctx.globalAlpha = base * a;
    ctx.fillStyle = c;
    ctx.fill(gp);
  }
  ctx.restore();
}

const ringPaths = new WeakMap<StrokeGeo, Path2D[]>();

function geoPaths(g: StrokeGeo): Path2D[] {
  let out = ringPaths.get(g);
  if (out) return out;
  if (g.stamps) out = g.stamps.map((x) => new Path2D(x.d));
  else {
    const p = new Path2D();
    for (const r of g.rings) {
      if (r.length < 2) continue;
      p.moveTo(r[0][0], r[0][1]);
      for (let k = 1; k < r.length; k++) p.lineTo(r[k][0], r[k][1]);
      p.closePath();
    }
    out = [p];
  }
  ringPaths.set(g, out);
  return out;
}

/** A brush stroke painted through its style: its own outline (`own`) for a plain kind, else the kind's geometry. */
export function drawStyledStroke(ctx: Ctx, st: VecStroke, s: VecStyle | null, own: () => Path2D, tint?: string): void {
  const k = styleKind(s ?? undefined);
  if (!s || (!k.outline && !k.stamps && (!k.paint || k.paint(s).type === 'color'))) { ctx.fillStyle = tint ?? s?.color ?? st.color; ctx.fill(own(), 'nonzero'); return; }
  const g = strokeGeo(st, s);
  if (g.stamps) {
    const paths = geoPaths(g);
    g.stamps.forEach((x, i) => { ctx.fillStyle = tint ?? x.color ?? s.color; ctx.fill(paths[i], 'nonzero'); });
    return;
  }
  fillArea(ctx, k.outline ? geoPaths(g)[0] : own(), 'nonzero', s, st.color, () => g.box, tint);
}
