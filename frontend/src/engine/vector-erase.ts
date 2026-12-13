// The area eraser and the gap lines of a Vector drawing. The eraser cuts what it passes over: a line loses the
// stretch under it and the rest stays as separate lines; a fill loses the area under it. Gap lines are invisible
// lines that close an opening between two line ends, so Fill finds a closed area there. Pure; no DOM.
import * as pcModule from 'polygon-clipping';
import type { MultiPolygon } from 'polygon-clipping';
import { uid } from './model';
import { finishStroke, smoothLine, strokeRings } from './vector-brush';
import { flatten, parsePath, ringsToD, type Ring } from './vector-path';
import type { VecFill, VecFrame, VecStroke } from './vector-types';

const polygonClipping = (pcModule as unknown as { default?: typeof pcModule }).default ?? pcModule;

/** What the eraser cuts: everything, lines only, fills only, or only the picked items. */
export type EraseMode = 'all' | 'lines' | 'fills' | 'picked';

type Box = { x0: number; y0: number; x1: number; y1: number };

function boxOf(xy: number[], step: number, pad: number): Box {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let i = 0; i + 1 < xy.length; i += step) { x0 = Math.min(x0, xy[i]); y0 = Math.min(y0, xy[i + 1]); x1 = Math.max(x1, xy[i]); y1 = Math.max(y1, xy[i + 1]); }
  return { x0: x0 - pad, y0: y0 - pad, x1: x1 + pad, y1: y1 + pad };
}

const meets = (a: Box, b: Box): boolean => a.x0 <= b.x1 && b.x0 <= a.x1 && a.y0 <= b.y1 && b.y0 <= a.y1;

/** The distance from (x, y) to the eraser's trail (x, y pairs). */
function toTrail(trail: number[], x: number, y: number): number {
  if (trail.length < 4) return Math.hypot(x - trail[0], y - trail[1]);
  let best = Infinity;
  for (let i = 0; i + 3 < trail.length; i += 2) {
    const ax = trail[i], ay = trail[i + 1], dx = trail[i + 2] - ax, dy = trail[i + 3] - ay, l2 = dx * dx + dy * dy;
    const u = l2 ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l2)) : 0;
    best = Math.min(best, Math.hypot(x - ax - u * dx, y - ay - u * dy));
  }
  return best;
}

const lengthOf = (pts: number[]): number => { let l = 0; for (let i = 3; i < pts.length; i += 3) l += Math.hypot(pts[i] - pts[i - 3], pts[i + 1] - pts[i - 2]); return l; };

/** A line with the stretches under the eraser taken out: the same line when nothing is hit, else its pieces (perhaps none). */
export function cutStroke(s: VecStroke, trail: number[], radius: number): VecStroke[] | null {
  const raw: Array<[number, number, number]> = [];
  for (let i = 0; i + 2 < s.pts.length; i += 3) raw.push([s.pts[i], s.pts[i + 1], s.pts[i + 2]]);
  if (!raw.length || !meets(boxOf(s.pts, 3, s.size), boxOf(trail, 2, radius))) return null;
  const closed = !!s.closed && raw.length > 2;
  const dense = raw.length > 1 ? smoothLine(raw, Math.max(0.5, s.size * 0.15), closed) : raw;
  // a sample goes when the eraser reaches the line's edge there, so the opening is as wide as the eraser
  const gone = dense.map(([x, y]) => toTrail(trail, x, y) <= radius + s.size * 0.5);
  if (!gone.some(Boolean)) return null;
  if (gone.every(Boolean)) return [];
  // a closed line is read from its first erased sample, so the kept stretches do not wrap around the start
  let order = dense.map((_, i) => i);
  if (closed) { const k = gone.indexOf(true); order = [...order.slice(k), ...order.slice(0, k)]; }
  const runs: number[][] = [];
  let cur: number[] = [];
  for (const i of order) {
    if (gone[i]) { if (cur.length) runs.push(cur); cur = []; } else cur.push(i);
  }
  if (cur.length) runs.push(cur);
  const whole = lengthOf(dense.flat());
  const out: VecStroke[] = [];
  for (const run of runs) {
    if (run.length < 2) continue;
    const pts = run.flatMap((i) => dense[i]);
    const len = lengthOf(pts);
    if (len < s.size * 0.5) continue;
    const kept = finishStroke(pts, s.size, Math.max(0.3, s.size * 0.04), false).pts;
    // a piece that still holds an original end keeps that end's taper (scaled to its own length); a cut end is blunt
    const scale = len > 0 ? whole / len : 1;
    const t0 = !closed && run[0] === 0 && s.taper ? Math.min(0.5, s.taper[0] * scale) : 0;
    const t1 = !closed && run[run.length - 1] === dense.length - 1 && s.taper ? Math.min(0.5, s.taper[1] * scale) : 0;
    const { closed: _c, taper: _t, ...rest } = s;
    out.push({ ...rest, id: uid('vs'), pts: kept.map((v) => Math.round(v * 100) / 100), ...(t0 || t1 ? { taper: [t0, t1] as [number, number] } : {}) });
  }
  return out;
}

/** The eraser's swept area: its trail as an even-width line `radius` wide on each side. */
function trailArea(trail: number[], radius: number): MultiPolygon {
  const pts: number[] = [];
  for (let i = 0; i + 1 < trail.length; i += 2) pts.push(trail[i], trail[i + 1], 1);
  const rings = strokeRings({ id: 'eraser', pts, color: '#000', size: radius * 2, thin: 0 });
  return rings.length && rings[0].length >= 3 ? polygonClipping.union([[rings[0]]]) : [];
}

function fillArea(fl: VecFill): MultiPolygon {
  const rings = flatten(parsePath(fl.d), 1);
  if (!rings.length) return [];
  const polys: MultiPolygon = rings.map((r) => [r]);
  return fl.rule === 'nonzero' ? polygonClipping.union(polys[0], ...polys.slice(1)) : polygonClipping.xor(polys[0], ...polys.slice(1));
}

/** A fill with the eraser's area taken out: the same fill when nothing is hit, null when nothing is left. */
export function cutFill(fl: VecFill, cut: MultiPolygon, cutBox: Box): VecFill | null | 'same' {
  const area = fillArea(fl);
  if (!area.length) return 'same';
  const fb = boxOf(area.flat(2).flat(), 2, 0);
  if (!meets(fb, cutBox)) return 'same';
  const left = polygonClipping.difference(area, cut);
  if (!left.length) return null;
  const rings: Ring[] = left.flatMap((poly) => poly.map((r) => r.map(([x, y]): [number, number] => [Math.round(x * 100) / 100, Math.round(y * 100) / 100])));
  const { rule: _r, ...rest } = fl;
  return { ...rest, d: ringsToD(rings) };
}

/** The drawing after the eraser passed along `trail` (x, y pairs) with a reach of `radius`. */
export function eraseFrame(f: VecFrame, trail: number[], radius: number, mode: EraseMode, picked: Set<string>): VecFrame {
  if (trail.length < 2) return f;
  const lines = mode === 'all' || mode === 'lines' || mode === 'picked';
  const fills = mode === 'all' || mode === 'fills' || mode === 'picked';
  const take = (id: string): boolean => mode !== 'picked' || picked.has(id);
  let changed = false;
  const strokes: VecStroke[] = [];
  for (const s of f.strokes) {
    const cut = lines && take(s.id) ? cutStroke(s, trail, radius) : null;
    if (cut === null) { strokes.push(s); continue; }
    changed = true;
    strokes.push(...cut);
  }
  let fillsOut = f.fills;
  if (fills && f.fills.some((x) => take(x.id))) {
    const area = trailArea(trail, radius);
    const box = boxOf(trail, 2, radius);
    fillsOut = [];
    for (const fl of f.fills) {
      const r = take(fl.id) && area.length ? cutFill(fl, area, box) : 'same';
      if (r === 'same') { fillsOut.push(fl); continue; }
      changed = true;
      if (r) fillsOut.push(r);
    }
  }
  return changed ? { ...f, strokes, fills: fillsOut } : f;
}

/** The ends of the drawing's open lines (gap lines left out), as [x, y, stroke id]. */
function lineEnds(f: VecFrame): Array<[number, number, string]> {
  const out: Array<[number, number, string]> = [];
  for (const s of f.strokes) {
    if (s.closed || s.guide || s.pts.length < 6) continue;
    out.push([s.pts[0], s.pts[1], s.id], [s.pts[s.pts.length - 3], s.pts[s.pts.length - 2], s.id]);
  }
  return out;
}

/**
 * A gap line for the opening nearest the line drawn from `a` to `b`: of the line ends within `reach` of it, the two
 * closest to each other (not the two ends of one short line) are joined. Null when fewer than two ends are near.
 */
export function gapLine(f: VecFrame, a: [number, number], b: [number, number], reach: number, size: number): VecStroke | null {
  const seg = [a[0], a[1], b[0], b[1]];
  const near = lineEnds(f).filter(([x, y]) => toTrail(seg, x, y) <= reach);
  let best: [number, number] | null = null, bestD = Infinity;
  for (let i = 0; i < near.length; i++) for (let j = i + 1; j < near.length; j++) {
    const d = Math.hypot(near[i][0] - near[j][0], near[i][1] - near[j][1]);
    if (d < 0.5 || (near[i][2] === near[j][2] && d < reach * 0.5)) continue;
    if (d < bestD) { bestD = d; best = [i, j]; }
  }
  if (!best) return null;
  const p = near[best[0]], q = near[best[1]];
  return { id: uid('vs'), pts: [p[0], p[1], 1, q[0], q[1], 1], color: '#000000', size: Math.max(1, size), thin: 0, guide: true };
}
