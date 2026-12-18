// Editable Bezier paths of a Vector drawing (VecFrame.paths): geometry, drawing and the point edits the path tools
// make. Pure, no DOM. The Bezier geometry is ported from FormPath (nodemode-dev/formpath, engine/geometry.ts,
// Apache-2.0, the same owner), cut down to what a drawing needs.
import { uid } from './model';
import type { VecAnchor, VecFrame, VecGradient, VecPath, VecStroke } from './vector-types';
import type { Pal } from './vector-palette';
import { drawStyledStroke, fillArea, linked, plainPaint, type Box } from './vector-style-draw';
import { styleKind } from './vector-style-kinds';

export interface P { x: number; y: number }
export type Seg = [P, P, P, P];
const EPS = 1e-9;

export const dist = (a: P, b: P): number => Math.hypot(a.x - b.x, a.y - b.y);
const lerpPt = (a: P, b: P, t: number): P => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });

/** A corner point with no handles. */
export function anchorAt(x: number, y: number): VecAnchor { return { x, y, ix: x, iy: y, ox: x, oy: y }; }
export const hasIn = (a: VecAnchor): boolean => Math.abs(a.ix - a.x) > EPS || Math.abs(a.iy - a.y) > EPS;
export const hasOut = (a: VecAnchor): boolean => Math.abs(a.ox - a.x) > EPS || Math.abs(a.oy - a.y) > EPS;

export function segOf(a: VecAnchor, b: VecAnchor): Seg { return [{ x: a.x, y: a.y }, { x: a.ox, y: a.oy }, { x: b.ix, y: b.iy }, { x: b.x, y: b.y }]; }

/** The path's segments; segment k runs from point k to point k + 1 (to point 0 for the closing one). */
export function segments(pts: VecAnchor[], closed: boolean): Seg[] {
  const out: Seg[] = [], n = pts.length;
  for (let i = 0; i < n - 1; i++) out.push(segOf(pts[i], pts[i + 1]));
  if (closed && n > 1) out.push(segOf(pts[n - 1], pts[0]));
  return out;
}

const isLineSeg = (s: Seg): boolean => dist(s[0], s[1]) < EPS && dist(s[2], s[3]) < EPS;

export function bezPoint(s: Seg, t: number): P {
  const u = 1 - t, a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t;
  return { x: a * s[0].x + b * s[1].x + c * s[2].x + d * s[3].x, y: a * s[0].y + b * s[1].y + c * s[2].y + d * s[3].y };
}

function bezDeriv(s: Seg, t: number): P {
  const u = 1 - t;
  let x = 3 * u * u * (s[1].x - s[0].x) + 6 * u * t * (s[2].x - s[1].x) + 3 * t * t * (s[3].x - s[2].x);
  let y = 3 * u * u * (s[1].y - s[0].y) + 6 * u * t * (s[2].y - s[1].y) + 3 * t * t * (s[3].y - s[2].y);
  if (Math.abs(x) < EPS && Math.abs(y) < EPS) { x = s[3].x - s[0].x; y = s[3].y - s[0].y; }
  return { x, y };
}

export function bezSplit(s: Seg, t: number): [Seg, Seg] {
  const p01 = lerpPt(s[0], s[1], t), p12 = lerpPt(s[1], s[2], t), p23 = lerpPt(s[2], s[3], t);
  const p012 = lerpPt(p01, p12, t), p123 = lerpPt(p12, p23, t), m = lerpPt(p012, p123, t);
  return [[s[0], p01, p012, m], [m, p123, p23, s[3]]];
}

/** The nearest point of a segment to `p`: its parameter, the distance and the point. */
export function nearestOnSeg(s: Seg, p: P): { t: number; d: number; pt: P } {
  let best = { t: 0, d: Infinity, pt: s[0] };
  const N = isLineSeg(s) ? 16 : 24;
  for (let i = 0; i <= N; i++) {
    const t = i / N, q = bezPoint(s, t), d = dist(q, p);
    if (d < best.d) best = { t, d, pt: q };
  }
  let t = best.t;
  for (let i = 0; i < 6; i++) {
    const q = bezPoint(s, t), d1 = bezDeriv(s, t);
    const h = 1e-4, q2 = bezDeriv(s, Math.min(1, t + h)), dd = { x: (q2.x - d1.x) / h, y: (q2.y - d1.y) / h };
    const f = (q.x - p.x) * d1.x + (q.y - p.y) * d1.y, fp = d1.x * d1.x + d1.y * d1.y + (q.x - p.x) * dd.x + (q.y - p.y) * dd.y;
    if (Math.abs(fp) < EPS) break;
    t = Math.max(0, Math.min(1, t - f / fp));
  }
  const q = bezPoint(s, t), d = dist(q, p);
  return d < best.d ? { t, d, pt: q } : best;
}

/** The segment of a path nearest to `p`. */
export function nearestOnPath(pts: VecAnchor[], closed: boolean, p: P): { seg: number; t: number; d: number; pt: P } | null {
  let best: { seg: number; t: number; d: number; pt: P } | null = null;
  segments(pts, closed).forEach((s, seg) => { const r = nearestOnSeg(s, p); if (!best || r.d < best.d) best = { seg, ...r }; });
  return best;
}

/** Points along the path, about `tol` pixels from the curve. */
export function flattenPath(pts: VecAnchor[], closed: boolean, tol = 0.5): P[] {
  const out: P[] = [];
  const segs = segments(pts, closed);
  if (!segs.length) return pts.map((a) => ({ x: a.x, y: a.y }));
  segs.forEach((s, i) => {
    if (i === 0) out.push(s[0]);
    if (isLineSeg(s)) { out.push(s[3]); return; }
    const dd = dist(s[0], s[1]) + dist(s[1], s[2]) + dist(s[2], s[3]);
    const n = Math.max(2, Math.min(256, Math.ceil(Math.sqrt(dd / Math.max(tol, 1e-4)) * 1.2)));
    for (let k = 1; k <= n; k++) out.push(bezPoint(s, k / n));
  });
  if (closed && out.length > 1 && dist(out[0], out[out.length - 1]) < EPS) out.pop();
  return out;
}

/** Draws the path's outline into a canvas path. */
export function tracePath(ctx: Path2D | CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, pts: VecAnchor[], closed: boolean): void {
  const n = pts.length;
  if (!n) return;
  ctx.moveTo(pts[0].x, pts[0].y);
  const seg = (a: VecAnchor, b: VecAnchor): void => {
    if (hasOut(a) || hasIn(b)) ctx.bezierCurveTo(a.ox, a.oy, b.ix, b.iy, b.x, b.y);
    else ctx.lineTo(b.x, b.y);
  };
  for (let i = 0; i < n - 1; i++) seg(pts[i], pts[i + 1]);
  if (closed) { if (n > 1) seg(pts[n - 1], pts[0]); ctx.closePath(); }
}

const fmt = (v: number): string => { const s = v.toFixed(2); return s.includes('.') ? s.replace(/0+$/, '').replace(/\.$/, '') : s; };

/** The path as SVG path data. */
export function pathD(pts: VecAnchor[], closed: boolean): string {
  const n = pts.length;
  if (!n) return '';
  const out = [`M${fmt(pts[0].x)} ${fmt(pts[0].y)}`];
  const seg = (a: VecAnchor, b: VecAnchor): void => {
    if (hasOut(a) || hasIn(b)) out.push(`C${fmt(a.ox)} ${fmt(a.oy)} ${fmt(b.ix)} ${fmt(b.iy)} ${fmt(b.x)} ${fmt(b.y)}`);
    else out.push(`L${fmt(b.x)} ${fmt(b.y)}`);
  };
  for (let i = 0; i < n - 1; i++) seg(pts[i], pts[i + 1]);
  if (closed) { if (n > 1) seg(pts[n - 1], pts[0]); out.push('Z'); }
  return out.join('');
}

/** The box around the path's points and handles. */
export function pathBox(pts: VecAnchor[], closed: boolean): { x: number; y: number; w: number; h: number } | null {
  const f = flattenPath(pts, closed, 1);
  if (!f.length) return null;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of f) { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y); }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

// ---- edits of the points (each returns new points; the input is never changed) ----

/** A point added on segment `seg` at `t`, keeping the curve exactly as it was (the handles are split with it). */
export function splitAt(pts: VecAnchor[], closed: boolean, seg: number, t: number): { pts: VecAnchor[]; index: number } {
  const n = pts.length;
  const a = pts[seg], bi = (seg + 1) % n, b = pts[bi];
  if (!hasOut(a) && !hasIn(b)) {
    const m = lerpPt(a, b, t);
    const out = pts.slice();
    out.splice(seg + 1, 0, anchorAt(m.x, m.y));
    return { pts: out, index: seg + 1 };
  }
  const [l, r] = bezSplit(segOf(a, b), t);
  const na: VecAnchor = { ...a, ox: l[1].x, oy: l[1].y };
  const mid: VecAnchor = { x: l[3].x, y: l[3].y, ix: l[2].x, iy: l[2].y, ox: r[1].x, oy: r[1].y, smooth: true };
  const nb: VecAnchor = { ...b, ix: r[2].x, iy: r[2].y };
  const out = pts.slice();
  out[seg] = na;
  out[bi] = nb;
  out.splice(seg + 1, 0, mid);
  void closed;
  return { pts: out, index: seg + 1 };
}

/** Moves point `i` by dx, dy with its handles. */
export function moveAnchor(a: VecAnchor, dx: number, dy: number): VecAnchor {
  return { ...a, x: a.x + dx, y: a.y + dy, ix: a.ix + dx, iy: a.iy + dy, ox: a.ox + dx, oy: a.oy + dy };
}

/** Moves one handle to (x, y); a smooth point turns its other handle to match, keeping that handle's length, unless `free`. */
export function moveHandle(a: VecAnchor, which: 'in' | 'out', x: number, y: number, free: boolean): VecAnchor {
  if (which === 'out') {
    if (free || !a.smooth) return { ...a, ox: x, oy: y, ...(free ? { smooth: false } : {}) };
    const len = Math.hypot(a.ix - a.x, a.iy - a.y), d = Math.hypot(x - a.x, y - a.y) || 1;
    return { ...a, ox: x, oy: y, ix: a.x - ((x - a.x) / d) * len, iy: a.y - ((y - a.y) / d) * len };
  }
  if (free || !a.smooth) return { ...a, ix: x, iy: y, ...(free ? { smooth: false } : {}) };
  const len = Math.hypot(a.ox - a.x, a.oy - a.y), d = Math.hypot(x - a.x, y - a.y) || 1;
  return { ...a, ix: x, iy: y, ox: a.x - ((x - a.x) / d) * len, oy: a.y - ((y - a.y) / d) * len };
}

/** Pulls the out handle to (x, y) and the in handle opposite it (a smooth point), or only the out one (`broken`). */
export function pullHandles(a: VecAnchor, x: number, y: number, broken: boolean): VecAnchor {
  return broken ? { ...a, ox: x, oy: y, smooth: false } : { ...a, ox: x, oy: y, ix: 2 * a.x - x, iy: 2 * a.y - y, smooth: true };
}

/** Handles that make a smooth curve through point `i` from its neighbours (a third of the way to each). */
export function autoSmooth(pts: VecAnchor[], closed: boolean, i: number, k = 1 / 6): VecAnchor {
  const n = pts.length, a = pts[i];
  const prev = i > 0 ? pts[i - 1] : closed && n > 2 ? pts[n - 1] : null;
  const next = i < n - 1 ? pts[i + 1] : closed && n > 2 ? pts[0] : null;
  if (!prev && !next) return { ...a, ix: a.x, iy: a.y, ox: a.x, oy: a.y };
  const from = prev ?? a, to = next ?? a;
  const tx = (to.x - from.x) * k * (prev && next ? 1 : 2), ty = (to.y - from.y) * k * (prev && next ? 1 : 2);
  return { ...a, ix: a.x - tx, iy: a.y - ty, ox: a.x + tx, oy: a.y + ty, smooth: true };
}

/** A corner point stays a corner; a smooth one (or one with handles) loses them. Used by Convert Point. */
export function toggleCorner(pts: VecAnchor[], closed: boolean, i: number): VecAnchor[] {
  const a = pts[i];
  const out = pts.slice();
  out[i] = hasIn(a) || hasOut(a) ? { x: a.x, y: a.y, ix: a.x, iy: a.y, ox: a.x, oy: a.y } : autoSmooth(pts, closed, i);
  return out;
}

/** The points of a smooth curve through `pts`: each point's handles from its neighbours (corners stay corners). */
export function smoothThrough(pts: VecAnchor[], closed: boolean): VecAnchor[] {
  return pts.map((a, i) => (a.smooth === false && !hasIn(a) && !hasOut(a) && i !== 0 ? a : autoSmooth(pts, closed, i)));
}

/** Point `i` taken out; an open path of one point, or a closed one of two, is no path. */
export function removeAnchor(pts: VecAnchor[], i: number): VecAnchor[] {
  return pts.filter((_, k) => k !== i);
}

// ---- the frame's paths ----

export function newPath(pts: VecAnchor[], closed: boolean, style: { stroke?: string; width?: number; fill?: string }): VecPath {
  const p: VecPath = { id: uid('vh'), pts, closed };
  if (style.stroke) p.stroke = style.stroke;
  if (style.width !== undefined) p.width = style.width;
  if (style.fill) p.fill = style.fill;
  return p;
}

export function pathsOf(f: VecFrame): VecPath[] { return f.paths ?? []; }

export function addPath(f: VecFrame, p: VecPath): VecFrame { return { ...f, paths: [...pathsOf(f), p] }; }

export function updatePath(f: VecFrame, id: string, fn: (p: VecPath) => VecPath | null): VecFrame {
  const list = pathsOf(f);
  const at = list.findIndex((p) => p.id === id);
  if (at < 0) return f;
  const next = fn(list[at]);
  const paths = list.slice();
  if (next) paths[at] = next; else paths.splice(at, 1);
  return { ...f, paths };
}

/** Moves the whole of every listed path (its keys too). */
export function movePaths(f: VecFrame, ids: Set<string>, dx: number, dy: number): VecFrame {
  if (!ids.size || (!dx && !dy) || !f.paths) return f;
  const shift = (pts: VecAnchor[]): VecAnchor[] => pts.map((a) => moveAnchor(a, dx, dy));
  return { ...f, paths: f.paths.map((p) => (ids.has(p.id) ? { ...p, pts: shift(p.pts), ...(p.keys ? { keys: p.keys.map((k) => ({ ...k, pts: shift(k.pts) })) } : {}) } : p)) };
}

/** A canvas gradient for a path's gradient fill. */
export function gradientOf(ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, g: VecGradient): CanvasGradient {
  const out = g.type === 'radial'
    ? ctx.createRadialGradient(g.fx ?? g.x1, g.fy ?? g.y1, 0, g.x1, g.y1, Math.max(1, Math.hypot(g.x2 - g.x1, g.y2 - g.y1)))
    : ctx.createLinearGradient(g.x1, g.y1, g.x2, g.y2);
  for (const s of g.stops) out.addColorStop(Math.max(0, Math.min(1, s.at)), s.color);
  return out;
}

/**
 * The traced outline of a path, kept while its points are the same array: a drawing is painted every frame and on
 * every pointer move, and a still path need not be traced again each time.
 */
const traced = new WeakMap<VecAnchor[], { closed: boolean; p: Path2D }>();
export function pathCache(p: VecPath, pts: VecAnchor[]): Path2D {
  const hit = traced.get(pts);
  if (hit && hit.closed === p.closed) return hit.p;
  const path = new Path2D();
  tracePath(path, pts, p.closed);
  traced.set(pts, { closed: p.closed, p: path });
  return path;
}

const boxes = new WeakMap<VecAnchor[], { closed: boolean; b: Box | null }>();
/** The box of a path's points as drawn (kept while the points are the same array), for a style's gradient. */
export function pathBoxOf(p: VecPath, pts: VecAnchor[]): Box | null {
  const hit = boxes.get(pts);
  if (hit && hit.closed === p.closed) return hit.b;
  const b = pathBox(pts, p.closed);
  boxes.set(pts, { closed: p.closed, b });
  return b;
}

const lines = new WeakMap<VecAnchor[], { key: string; st: VecStroke }>();
/** A path's line as an even brush stroke along it, for a style that gives lines a profile or stamps. */
export function pathAsStroke(p: VecPath, pts: VecAnchor[]): VecStroke {
  const w = p.width ?? 4, key = `${w}|${p.closed}|${p.id}`;
  const hit = lines.get(pts);
  if (hit && hit.key === key) return hit.st;
  const flat = flattenPath(pts, p.closed, 0.5);
  const st: VecStroke = { id: p.id, pts: flat.flatMap((q) => [q.x, q.y, 1]), color: p.stroke ?? '#000000', size: w, thin: 0, ...(p.closed && flat.length > 2 ? { closed: true as const } : {}) };
  lines.set(pts, { key, st });
  return st;
}

/**
 * Draws a frame's paths: the fill, then the line. `tint` paints both in one colour. A path linked to palette styles
 * (`pal`) takes them: a fill style fills its inside (an open path's too, closed by a straight edge as SVG does), and a
 * line style with a profile or stamps draws its line as a brush stroke would.
 */
export function drawPaths(ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, paths: VecPath[], tint?: string, at?: (p: VecPath) => VecAnchor[], pal?: Pal): void {
  const base = ctx.globalAlpha;
  for (const p of paths) {
    const pts = at ? at(p) : p.pts;
    if (pts.length < 2) continue;
    const path = pathCache(p, pts);
    ctx.globalAlpha = base * (p.alpha ?? 1);
    const fs = linked(pal, p.fillStyle), ls = linked(pal, p.lineStyle);
    if (fs && fs !== 'none') {
      ctx.globalAlpha = base * (p.alpha ?? 1) * (fs.alpha ?? 1);
      fillArea(ctx, path, 'nonzero', fs, fs.color, () => pathBoxOf(p, pts), tint);
      ctx.globalAlpha = base * (p.alpha ?? 1);
    } else if (!fs && p.closed && p.fill) { ctx.fillStyle = tint ?? (p.grad ? gradientOf(ctx, p.grad) : p.fill); ctx.fill(path, 'nonzero'); }
    if (ls === 'none') continue;
    if (ls) {
      const k = styleKind(ls);
      ctx.globalAlpha = base * (p.alpha ?? 1) * (ls.alpha ?? 1);
      if (k.outline || k.stamps) { drawStyledStroke(ctx, pathAsStroke(p, pts), ls, () => path, tint); continue; }
    }
    if (ls || p.stroke) {
      ctx.strokeStyle = tint ?? (ls ? plainPaint(ctx, ls, pathBoxOf(p, pts)) ?? ls.color : p.stroke as string);
      const w = p.width ?? 4;
      ctx.lineCap = p.cap ?? 'round';
      ctx.lineJoin = p.join ?? 'round';
      ctx.setLineDash(p.dash?.length ? p.dash : []);
      // inside or outside a closed path's edge: a line twice as wide, kept to one side of the edge by a clip
      const side = p.closed && p.align && p.align !== 'center' ? p.align : null;
      if (side) {
        ctx.save();
        if (side === 'inside') ctx.clip(path, 'nonzero');
        else { const out = new Path2D(); out.rect(-1e6, -1e6, 2e6, 2e6); out.addPath(path); ctx.clip(out, 'evenodd'); }
        ctx.lineWidth = w * 2;
        ctx.stroke(path);
        ctx.restore();
      } else { ctx.lineWidth = w; ctx.stroke(path); }
      ctx.setLineDash([]);
    }
  }
  ctx.globalAlpha = base;
}
