// Changes to picked items of a Vector drawing as a whole: an affine transform (scale, turn, flip), copy and paste,
// a lasso pick, smoothing, a thicker or thinner line, and a line's width changed at one place. Pure; no DOM.
import { uid } from './model';
import { finishStroke, smoothLine, VEC_THIN } from './vector-brush';
import { flatten, mapSegs, parsePath, segsToD } from './vector-path';
import type { VecAnchor, VecFill, VecFrame, VecPath, VecRef, VecStroke } from './vector-types';

/** A 2D affine matrix [a, b, c, d, e, f]: x' = a x + c y + e, y' = b x + d y + f. */
export type Affine = [number, number, number, number, number, number];

export const apply2 = (m: Affine, x: number, y: number): [number, number] => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];

/** Scale (sx, sy) and turn (radians) about the point (ox, oy). */
export function affineAbout(ox: number, oy: number, sx: number, sy: number, turn: number): Affine {
  const c = Math.cos(turn), s = Math.sin(turn);
  const a = c * sx, b = s * sx, cc = -s * sy, d = c * sy;
  return [a, b, cc, d, ox - a * ox - cc * oy, oy - b * ox - d * oy];
}

const mapAnchor = (m: Affine, p: VecAnchor): VecAnchor => {
  const [x, y] = apply2(m, p.x, p.y), [ix, iy] = apply2(m, p.ix, p.iy), [ox, oy] = apply2(m, p.ox, p.oy);
  return { ...p, x, y, ix, iy, ox, oy };
};

const r2 = (v: number): number => Math.round(v * 100) / 100;

/** The picked items with `m` laid over them; a line's width follows the transform's area scale. */
export function transformItems(f: VecFrame, refs: VecRef[], m: Affine): VecFrame {
  const ids = new Set(refs.map((r) => r.id));
  const k = Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2])) || 1;
  const strokes = f.strokes.map((s) => {
    if (!ids.has(s.id)) return s;
    const pts = s.pts.slice();
    for (let i = 0; i + 2 < pts.length; i += 3) { const [x, y] = apply2(m, pts[i], pts[i + 1]); pts[i] = r2(x); pts[i + 1] = r2(y); }
    return { ...s, pts, size: Math.max(0.1, r2(s.size * k)) };
  });
  const fills = f.fills.map((x) => (ids.has(x.id) ? { ...x, d: segsToD(mapSegs(parsePath(x.d), (px, py) => apply2(m, px, py))) } : x));
  const paths = f.paths?.map((p): VecPath => {
    if (!ids.has(p.id)) return p;
    const pts = p.pts.map((a) => mapAnchor(m, a));
    return { ...p, pts, ...(p.width !== undefined ? { width: r2(p.width * k) } : {}), ...(p.keys ? { keys: p.keys.map((key) => ({ ...key, pts: key.pts.map((a) => mapAnchor(m, a)) })) } : {}) };
  });
  return { ...f, strokes, fills, ...(paths ? { paths } : {}) };
}

/** Whether (x, y) is inside the ring (even-odd). */
function inside(ring: Array<[number, number]>, x: number, y: number): boolean {
  let hit = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi || 1e-9) + xi) hit = !hit;
  }
  return hit;
}

/** The items whose every point lies inside the lasso `ring`. `pathPts` gives a path's points as shown. */
export function lassoPick(f: VecFrame, ring: Array<[number, number]>, pathPts: (p: VecPath) => VecAnchor[]): VecRef[] {
  if (ring.length < 3) return [];
  const out: VecRef[] = [];
  for (const x of f.fills) {
    const pts = flatten(parsePath(x.d), 6).flat();
    if (pts.length && pts.every(([px, py]) => inside(ring, px, py))) out.push({ kind: 'fill', id: x.id });
  }
  for (const p of f.paths ?? []) {
    const pts = pathPts(p);
    if (pts.length && pts.every((a) => inside(ring, a.x, a.y))) out.push({ kind: 'path', id: p.id });
  }
  for (const s of f.strokes) {
    let all = s.pts.length > 0;
    for (let i = 0; all && i + 2 < s.pts.length; i += 3) all = inside(ring, s.pts[i], s.pts[i + 1]);
    if (all) out.push({ kind: 'stroke', id: s.id });
  }
  return out;
}

/** What Copy keeps of a drawing: deep copies of the picked items, in drawing order. */
export interface VecClip { strokes: VecStroke[]; fills: VecFill[]; paths: VecPath[] }

export function copyItems(f: VecFrame, refs: VecRef[]): VecClip | null {
  const ids = new Set(refs.map((r) => r.id));
  const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
  const clip: VecClip = { strokes: f.strokes.filter((s) => ids.has(s.id)).map(clone), fills: f.fills.filter((x) => ids.has(x.id)).map(clone), paths: (f.paths ?? []).filter((p) => ids.has(p.id)).map(clone) };
  return clip.strokes.length + clip.fills.length + clip.paths.length ? clip : null;
}

/** The clip laid onto a drawing in place, with new ids; returns the drawing and refs to what was pasted. */
export function pasteItems(f: VecFrame, clip: VecClip): { frame: VecFrame; refs: VecRef[] } {
  const strokes = clip.strokes.map((s) => ({ ...JSON.parse(JSON.stringify(s)) as VecStroke, id: uid('vs') }));
  const fills = clip.fills.map((x) => ({ ...JSON.parse(JSON.stringify(x)) as VecFill, id: uid('vp') }));
  const paths = clip.paths.map((p) => ({ ...JSON.parse(JSON.stringify(p)) as VecPath, id: uid('vh') }));
  const refs: VecRef[] = [...fills.map((x): VecRef => ({ kind: 'fill', id: x.id })), ...paths.map((p): VecRef => ({ kind: 'path', id: p.id })), ...strokes.map((s): VecRef => ({ kind: 'stroke', id: s.id }))];
  return { frame: { ...f, strokes: [...f.strokes, ...strokes], fills: [...f.fills, ...fills], ...(paths.length || f.paths ? { paths: [...(f.paths ?? []), ...paths] } : {}) }, refs };
}

/** The picked lines with their wobble taken out: re-fitted through their smoothed centre with a looser point drop. */
export function smoothStrokes(f: VecFrame, ids: Set<string>, amount: number): VecFrame {
  return {
    ...f,
    strokes: f.strokes.map((s) => {
      if (!ids.has(s.id) || s.pts.length < 9) return s;
      const raw: Array<[number, number, number]> = [];
      for (let i = 0; i + 2 < s.pts.length; i += 3) raw.push([s.pts[i], s.pts[i + 1], s.pts[i + 2]]);
      // a moving average along the line, then the point drop at a tolerance that grows with the amount
      const win = Math.max(1, Math.round(amount * 3));
      const avg = raw.map((_, i) => {
        let x = 0, y = 0, p = 0, n = 0;
        for (let j = Math.max(0, i - win); j <= Math.min(raw.length - 1, i + win); j++) { x += raw[j][0]; y += raw[j][1]; p += raw[j][2]; n++; }
        return [x / n, y / n, p / n] as [number, number, number];
      });
      if (!s.closed) { avg[0] = raw[0]; avg[avg.length - 1] = raw[raw.length - 1]; }
      const done = finishStroke(avg.flat(), s.size, Math.max(0.5, s.size * 0.08 * amount), false);
      return { ...s, pts: done.pts.map(r2) };
    }),
  };
}

/** The picked lines `factor` times as wide. */
export function scaleWidth(f: VecFrame, ids: Set<string>, factor: number): VecFrame {
  return {
    ...f,
    strokes: f.strokes.map((s) => (ids.has(s.id) ? { ...s, size: Math.max(0.2, r2(s.size * factor)) } : s)),
    ...(f.paths ? { paths: f.paths.map((p) => (ids.has(p.id) && p.stroke ? { ...p, width: Math.max(0.2, r2((p.width ?? 4) * factor)) } : p)) } : {}),
  };
}

/**
 * A line ready for the width tool: samples no further apart than half its width, and pressure that carries the
 * width alone (thin 1), so a sample's pressure is its width and the line looks as it did.
 */
export function widthReady(s: VecStroke): VecStroke {
  const thin = s.thin ?? VEC_THIN;
  const raw: Array<[number, number, number]> = [];
  for (let i = 0; i + 2 < s.pts.length; i += 3) raw.push([s.pts[i], s.pts[i + 1], s.pts[i + 2]]);
  let gaps = false;
  for (let i = 1; i < raw.length; i++) if (Math.hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1]) > s.size * 0.5) { gaps = true; break; }
  const pts = gaps && raw.length > 1 ? smoothLine(raw, Math.max(0.5, s.size * 0.5), !!s.closed) : raw;
  // a closed line's smoothed samples end where they began: the last repeats the first and is dropped
  return { ...s, thin: 1, pts: pts.flatMap(([x, y, p]) => [r2(x), r2(y), Math.round((1 - thin + thin * Math.max(0, Math.min(1, p))) * 1000) / 1000]) };
}

/** The width tool: the line wider (positive `delta`) or narrower near sample `at`, fading over `reach` along the line. */
export function bendWidth(s: VecStroke, at: number, delta: number, reach: number): VecStroke {
  const n = Math.floor(s.pts.length / 3);
  const cum: number[] = [0];
  for (let i = 1; i < n; i++) cum.push(cum[i - 1] + Math.hypot(s.pts[i * 3] - s.pts[i * 3 - 3], s.pts[i * 3 + 1] - s.pts[i * 3 - 2]));
  const pts = s.pts.slice();
  for (let i = 0; i < n; i++) {
    const d = Math.abs(cum[i] - cum[at]);
    if (d > reach) continue;
    const w = 0.5 + 0.5 * Math.cos((d / reach) * Math.PI);
    pts[i * 3 + 2] = Math.round(Math.max(0.02, Math.min(4, pts[i * 3 + 2] + delta * w)) * 1000) / 1000;
  }
  return { ...s, pts };
}
