// More shape operations of a Vector drawing, for the Frames interface's shape bar: Clip, Merge and Blend over the
// picked strokes and fills, Weld and Split of strokes, and Raise and Lower in the drawing order. Pure; no DOM.
import * as pcModule from 'polygon-clipping';
import type { MultiPolygon } from 'polygon-clipping';
import { uid } from './model';
import { itemArea, removeItems } from './vector';
import type { VecFill, VecFrame, VecRef, VecStroke } from './vector-types';
import { ringsToD, simplify, type Ring } from './vector-path';

const polygonClipping = (pcModule as unknown as { default?: typeof pcModule }).default ?? pcModule;

type Item = VecFill | VecStroke;

function itemOf(f: VecFrame, r: VecRef): Item | undefined {
  return r.kind === 'fill' ? f.fills.find((x) => x.id === r.id) : f.strokes.find((x) => x.id === r.id);
}

/** The picked items that still exist, lowest first (fills under strokes, each in its list's order). */
function ordered(f: VecFrame, refs: VecRef[]): VecRef[] {
  const order = (r: VecRef): number => (r.kind === 'fill' ? f.fills.findIndex((x) => x.id === r.id) : f.fills.length + f.strokes.findIndex((x) => x.id === r.id));
  return refs.filter((r) => !!itemOf(f, r)).sort((a, b) => order(a) - order(b));
}

function ringsOf(area: MultiPolygon): Ring[] {
  return area.flatMap((poly) => poly.map((ring) => simplify(ring as Ring, 0.25, true)));
}

function fillFrom(src: Item | undefined, rings: Ring[], color?: string): VecFill {
  return { id: uid('vp'), d: ringsToD(rings), color: color ?? src?.color ?? '#000000', rule: 'nonzero', ...(src?.alpha !== undefined && src.alpha < 1 ? { alpha: src.alpha } : {}) };
}

/** `fills` placed where the lowest picked fill was among the fills (at the top of the fills when it was a stroke). */
function putFills(f: VecFrame, picked: VecRef[], fills: VecFill[]): VecFrame {
  const without = removeItems(f, picked);
  const low = picked[0];
  const at = low.kind === 'fill' ? Math.min(f.fills.findIndex((x) => x.id === low.id), without.fills.length) : without.fills.length;
  const list = without.fills.slice();
  list.splice(at, 0, ...fills);
  return { ...without, fills: list };
}

export type ShapeResult = { frame: VecFrame; ids: VecRef[] } | null;

/** Clip: the lowest picked shape stays; each shape above it is kept only where it lies inside the lowest one. */
export function clipShapes(f: VecFrame, refs: VecRef[]): ShapeResult {
  const picked = ordered(f, refs);
  if (picked.length < 2) return null;
  const base = itemArea(f, picked[0]);
  if (!base || !base.length) return null;
  const out: VecFill[] = [];
  for (const r of picked.slice(1)) {
    const a = itemArea(f, r);
    if (!a || !a.length) continue;
    const rings = ringsOf(polygonClipping.intersection(a, base));
    if (rings.length) out.push(fillFrom(itemOf(f, r), rings));
  }
  const keep = picked.slice(1);
  const without = removeItems(f, keep);
  const frame = { ...without, fills: [...without.fills, ...out] };
  return { frame, ids: [picked[0], ...out.map((x): VecRef => ({ kind: 'fill', id: x.id }))] };
}

/** Merge: the picked shapes become one shape, each outline kept as it is, in the lowest one's colour. */
export function mergeShapes(f: VecFrame, refs: VecRef[]): ShapeResult {
  const picked = ordered(f, refs);
  if (picked.length < 2) return null;
  const rings = picked.flatMap((r) => { const a = itemArea(f, r); return a ? ringsOf(a) : []; });
  if (!rings.length) return null;
  const fill = fillFrom(itemOf(f, picked[0]), rings);
  return { frame: putFills(f, picked, [fill]), ids: [{ kind: 'fill', id: fill.id }] };
}

const hex = (c: string): [number, number, number] | null => {
  const m = /^#?([0-9a-f]{6})$/i.exec(c.trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

function areaOf(rings: Ring[]): number {
  let sum = 0;
  for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) sum += (r[j][0] + r[i][0]) * (r[j][1] - r[i][1]);
  return Math.abs(sum / 2);
}

/** Rounds the corners of a closed ring (two passes of corner cutting), the soft join of liquid shapes. */
function soften(r: Ring): Ring {
  let pts = r;
  for (let pass = 0; pass < 2; pass++) {
    const out: Ring = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      out.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]);
    }
    pts = out;
  }
  return simplify(pts, 0.2, true);
}

/** Blend: the picked shapes flow into one with rounded joins, in the colours mixed by how much of each there is. */
export function blendShapes(f: VecFrame, refs: VecRef[]): ShapeResult {
  const picked = ordered(f, refs);
  if (picked.length < 2) return null;
  const areas = picked.map((r) => itemArea(f, r)).filter((a): a is MultiPolygon => !!a && a.length > 0);
  if (areas.length < 2) return null;
  const [first, ...rest] = areas;
  const rings = ringsOf(polygonClipping.union(first, ...rest)).map(soften).filter((r) => r.length >= 3);
  if (!rings.length) return null;
  let w = 0;
  const mix = [0, 0, 0];
  picked.forEach((r) => {
    const rgb = hex(itemOf(f, r)?.color ?? '');
    const a = itemArea(f, r);
    if (!rgb || !a) return;
    const k = Math.max(1, areaOf(ringsOf(a)));
    w += k;
    for (let i = 0; i < 3; i++) mix[i] += rgb[i] * k;
  });
  const color = w ? `#${mix.map((v) => Math.round(v / w).toString(16).padStart(2, '0')).join('')}` : undefined;
  const fill = fillFrom(itemOf(f, picked[0]), rings, color);
  return { frame: putFills(f, picked, [fill]), ids: [{ kind: 'fill', id: fill.id }] };
}

const sample = (s: VecStroke, i: number): [number, number] => [s.pts[i * 3], s.pts[i * 3 + 1]];

function reversed(s: VecStroke): number[] {
  const out: number[] = [];
  for (let i = s.pts.length - 3; i >= 0; i -= 3) out.push(s.pts[i], s.pts[i + 1], s.pts[i + 2]);
  return out;
}

/** Weld: two picked strokes become one line, joined at their nearest ends, with the lower one's brush and colour. */
export function weldStrokes(f: VecFrame, refs: VecRef[]): ShapeResult {
  const picked = ordered(f, refs).filter((r) => r.kind === 'stroke');
  if (picked.length !== 2) return null;
  const a = itemOf(f, picked[0]) as VecStroke, b = itemOf(f, picked[1]) as VecStroke;
  const na = a.pts.length / 3, nb = b.pts.length / 3;
  if (na < 1 || nb < 1) return null;
  const ends: Array<[boolean, boolean]> = [[false, false], [false, true], [true, false], [true, true]];
  let best = ends[0], bestD = Infinity;
  for (const e of ends) {
    const pa = sample(a, e[0] ? 0 : na - 1), pb = sample(b, e[1] ? nb - 1 : 0);
    const d = Math.hypot(pa[0] - pb[0], pa[1] - pb[1]);
    if (d < bestD) { bestD = d; best = e; }
  }
  // the first stroke runs toward the joint, the second runs away from it
  const pts = [...(best[0] ? reversed(a) : a.pts), ...(best[1] ? reversed(b) : b.pts)];
  const welded: VecStroke = { ...a, id: uid('vs'), pts };
  const strokes = f.strokes.filter((x) => x.id !== b.id).map((x) => (x.id === a.id ? welded : x));
  return { frame: { ...f, strokes }, ids: [{ kind: 'stroke', id: welded.id }] };
}

/** Split: a stroke becomes two at pen sample `at` (both keep the sample, so the line looks the same). */
export function splitStroke(f: VecFrame, id: string, at: number): ShapeResult {
  const s = f.strokes.find((x) => x.id === id);
  if (!s) return null;
  const n = s.pts.length / 3;
  if (at <= 0 || at >= n - 1) return null;
  const one: VecStroke = { ...s, id: uid('vs'), pts: s.pts.slice(0, (at + 1) * 3) };
  const two: VecStroke = { ...s, id: uid('vs'), pts: s.pts.slice(at * 3) };
  const i = f.strokes.findIndex((x) => x.id === id);
  const strokes = f.strokes.slice();
  strokes.splice(i, 1, one, two);
  return { frame: { ...f, strokes }, ids: [{ kind: 'stroke', id: one.id }, { kind: 'stroke', id: two.id }] };
}

function step<T extends { id: string }>(list: T[], ids: Set<string>, dir: 1 | -1): T[] {
  const out = list.slice();
  if (dir === 1) {
    for (let i = out.length - 2; i >= 0; i--) if (ids.has(out[i].id) && !ids.has(out[i + 1].id)) [out[i], out[i + 1]] = [out[i + 1], out[i]];
  } else {
    for (let i = 1; i < out.length; i++) if (ids.has(out[i].id) && !ids.has(out[i - 1].id)) [out[i], out[i - 1]] = [out[i - 1], out[i]];
  }
  return out;
}

/** Raise (1) or Lower (-1): the picked shapes move one step up or down among the fills, or among the strokes. */
export function restack(f: VecFrame, refs: VecRef[], dir: 1 | -1): VecFrame {
  const ids = new Set(refs.map((r) => r.id));
  return { ...f, fills: step(f.fills, ids, dir), strokes: step(f.strokes, ids, dir) };
}
