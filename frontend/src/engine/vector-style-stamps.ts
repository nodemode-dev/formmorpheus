// Custom styles: a shape stamped again and again along a brush stroke, sized by the pen's pressure. The built-in
// shapes are drawn here as SVG paths in a box of 1 around 0, 0 (cubic curves and lines only, so they move and scale
// as path data); a style can also carry a stamp copied from any vector drawing (VecStyle.art). Pure, no DOM.
import type { VecFrame, VecStyle } from './vector-types';
import { flatten, mapSegs, parsePath, segsToD, boundsOfRings, type Ring } from './vector-path';
import { radiusAt, strokeRings } from './vector-brush';
import { centreOf, dirsOf, resample } from './vector-style-brushes';
import { flattenPath } from './vector-paths';
import { hash01, pnum, registerStyleKind, type StampArt, type StampPlace } from './vector-style-kinds';

const f = (v: number): string => String(Math.round(v * 1000) / 1000);

/** A closed shape through points with smooth (Catmull-Rom) curves. */
function smoothClosed(p: Array<[number, number]>): string {
  const n = p.length;
  let d = `M${f(p[0][0])} ${f(p[0][1])}`;
  for (let i = 0; i < n; i++) {
    const a = p[(i - 1 + n) % n], b = p[i], c = p[(i + 1) % n], e = p[(i + 2) % n];
    d += `C${f(b[0] + (c[0] - a[0]) / 6)} ${f(b[1] + (c[1] - a[1]) / 6)} ${f(c[0] - (e[0] - b[0]) / 6)} ${f(c[1] - (e[1] - b[1]) / 6)} ${f(c[0])} ${f(c[1])}`;
  }
  return `${d}Z`;
}

function starD(points: number, inner: number): string {
  const out: string[] = [];
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 ? 0.5 * inner : 0.5, a = (i * Math.PI) / points - Math.PI / 2;
    out.push(`${i ? 'L' : 'M'}${f(Math.cos(a) * r)} ${f(Math.sin(a) * r)}`);
  }
  return `${out.join('')}Z`;
}

const K = 0.5523 * 0.5;
const CIRCLE = `M0.5 0C0.5 ${K} ${K} 0.5 0 0.5C${-K} 0.5 -0.5 ${K} -0.5 0C-0.5 ${-K} ${-K} -0.5 0 -0.5C${K} -0.5 0.5 ${-K} 0.5 0Z`;

function flowerD(): string {
  const pts: Array<[number, number]> = [];
  for (let i = 0; i < 12; i++) { const a = (i * Math.PI) / 6 - Math.PI / 2, r = i % 2 ? 0.2 : 0.5; pts.push([Math.cos(a) * r, Math.sin(a) * r]); }
  return smoothClosed(pts);
}

/** The built-in stamps: [id, English label, path data]. Leaves and drops point along the line. */
export const STAMP_SHAPES: Array<[string, string, string]> = [
  ['circle', 'Dots along', CIRCLE],
  ['star', 'Stars', starD(5, 0.45)],
  ['sparkle', 'Sparkles', smoothClosed([[0, -0.5], [0.07, -0.07], [0.5, 0], [0.07, 0.07], [0, 0.5], [-0.07, 0.07], [-0.5, 0], [-0.07, -0.07]])],
  ['heart', 'Hearts', 'M0 0.42C-0.52 0.08 -0.5 -0.34 -0.24 -0.42C-0.1 -0.46 0 -0.36 0 -0.26C0 -0.36 0.1 -0.46 0.24 -0.42C0.5 -0.34 0.52 0.08 0 0.42Z'],
  ['leaf', 'Leaves', 'M-0.5 0C-0.3 -0.3 0.2 -0.32 0.5 0C0.2 0.32 -0.3 0.3 -0.5 0Z'],
  ['diamond', 'Diamonds', 'M0 -0.5L0.32 0L0 0.5L-0.32 0Z'],
  ['flower', 'Flowers', flowerD()],
  ['drop', 'Drops', 'M0.5 0C0.2 -0.12 -0.08 -0.3 -0.3 -0.3C-0.46 -0.3 -0.5 -0.14 -0.5 0C-0.5 0.14 -0.46 0.3 -0.3 0.3C-0.08 0.3 0.2 0.12 0.5 0Z'],
];

/** Where the stamps go along a stroke: one every gap, sized by the pressure, turned with the line when asked. */
function placesOf(st: import('./vector-types').VecStroke, s: VecStyle): StampPlace[] {
  const c = centreOf(st);
  const scale = pnum(s, 'scale', 100) / 100, gap = Math.max(0.1, pnum(s, 'gap', 120) / 100), turn = pnum(s, 'turn', 1) > 0, jitter = pnum(s, 'jitter', 0) / 100;
  if (!c) { const [x, y, p] = [st.pts[0], st.pts[1], st.pts[2]]; return [{ x, y, s: radiusAt(st, p) * 2 * scale, r: 0 }]; }
  const step = Math.max(1, st.size * scale * gap);
  const pts = resample(c.pts, step, c.closed);
  const dirs = dirsOf(pts, c.closed);
  return pts.slice(0, 4000).map((p, i) => {
    const j = jitter ? (hash01(i, s.n * 31 + 7) - 0.5) * 2 * jitter : 0;
    return { x: p[0], y: p[1], s: Math.max(0.5, radiusAt(st, p[2]) * 2 * scale * (1 + j * 0.5)), r: (turn ? Math.atan2(dirs[i][1], dirs[i][0]) : 0) + j * Math.PI * 0.5 };
  });
}

const stampParams = [
  { id: 'scale', label: 'Stamp size', type: 'num' as const, def: 100, min: 10, max: 500, step: 1 },
  { id: 'gap', label: 'Spacing', type: 'num' as const, def: 120, min: 10, max: 1000, step: 1 },
  { id: 'turn', label: 'Follow the line', type: 'num' as const, def: 1, min: 0, max: 1, step: 1 },
  { id: 'jitter', label: 'Scatter', type: 'num' as const, def: 0, min: 0, max: 100, step: 1 },
];

for (const [id, label, d] of STAMP_SHAPES) {
  registerStyleKind({ id: `stamp-${id}`, group: 'custom', label, params: stampParams, stamps: (st, s) => ({ art: [{ d }], at: placesOf(st, s) }) });
}

/** A drawing's own shapes as a stamp: its fills, closed paths and strokes, fitted in a box of 1 around 0, 0. */
registerStyleKind({
  id: 'stamp-art', group: 'custom', label: 'Drawing stamp', params: stampParams,
  stamps: (st, s) => ({ art: s.art?.length ? s.art : [{ d: CIRCLE }], at: placesOf(st, s) }),
});

/** A stamp copied from a drawing: every shape in it as path data and its color, scaled into a box of 1. Null when it is empty. */
export function artOf(fr: VecFrame): Array<{ d: string; color: string }> | null {
  const items: Array<{ rings: Ring[]; color: string }> = [];
  for (const x of fr.fills) items.push({ rings: flatten(parsePath(x.d), 1), color: x.color });
  for (const p of fr.paths ?? []) if (p.closed && p.pts.length > 2) items.push({ rings: [flattenPath(p.pts, true, 1).map((q): [number, number] => [q.x, q.y])], color: p.fill ?? p.stroke ?? '#000000' });
  for (const sk of fr.strokes) if (!sk.guide) items.push({ rings: strokeRings(sk), color: sk.color });
  const b = boundsOfRings(items.flatMap((x) => x.rings));
  if (!b || (!b.w && !b.h)) return null;
  const k = 1 / Math.max(b.w, b.h), cx = b.x + b.w / 2, cy = b.y + b.h / 2;
  return items.slice(0, 200).map((x) => ({ color: x.color, d: x.rings.filter((r) => r.length >= 3).map((r) => `M${r.map(([px, py]) => `${f((px - cx) * k)} ${f((py - cy) * k)}`).join('L')}Z`).join('') }));
}

/** The stamps of a stroke as path data in movie pixels, one entry per shape of the art (a drawing stamp has several colors). */
export function placeStamps(art: StampArt[], at: StampPlace[]): Array<{ d: string; color?: string }> {
  return art.map((a) => {
    const segs = parsePath(a.d);
    const parts: string[] = [];
    for (const p of at) {
      const c = Math.cos(p.r) * p.s, sn = Math.sin(p.r) * p.s;
      parts.push(segsToD(mapSegs(segs, (x, y) => [Math.round((p.x + c * x - sn * y) * 100) / 100, Math.round((p.y + sn * x + c * y) * 100) / 100])));
    }
    return { d: parts.join(''), color: a.color };
  });
}
