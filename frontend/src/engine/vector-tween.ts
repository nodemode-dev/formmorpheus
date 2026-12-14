// In-betweens of a Vector drawing and the soft falloff of point edits. An in-between is worked out from the drawing
// before and the drawing after: each line of one is matched to the nearest like line of the other, both are resampled
// to the same number of samples along their length, lined up (direction, and the start of a closed ring), and blended.
// Fills and paths blend the same way; anything without a partner fades out or in. Pure; no DOM.
import { uid } from './model';
import { moveAnchor } from './vector-paths';
import { flatten, parsePath, ringsToD, type Ring } from './vector-path';
import type { VecAnchor, VecFill, VecFrame, VecPath, VecStroke, VectorDoc } from './vector-types';

/** How the in-betweens are spaced: evenly, closer to the first drawing, closer to the second, or closer to both. */
export type TweenEase = 'linear' | 'in' | 'out' | 'inout';

export function easeT(t: number, e: TweenEase): number {
  if (e === 'in') return t * t;
  if (e === 'out') return 1 - (1 - t) * (1 - t);
  if (e === 'inout') return t * t * (3 - 2 * t);
  return t;
}

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

function hexRgb(c: string): [number, number, number] | null {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(c.trim());
  if (!m) return null;
  const h = m[1].length === 3 ? m[1].replace(/./g, (x) => x + x) : m[1];
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

export function mixColor(a: string, b: string, t: number): string {
  if (a === b) return a;
  const x = hexRgb(a), y = hexRgb(b);
  if (!x || !y) return t < 0.5 ? a : b;
  const ch = (k: number): string => Math.round(lerp(x[k], y[k], t)).toString(16).padStart(2, '0');
  return `#${ch(0)}${ch(1)}${ch(2)}`;
}

/** Samples (k values each) spaced evenly along the line through `pts`, `n` of them; a closed line wraps to its start. */
function resample(pts: number[], k: number, n: number, closed: boolean): number[] {
  const m = Math.floor(pts.length / k);
  if (m === 0) return [];
  const src = closed && m > 1 ? pts.concat(pts.slice(0, k)) : pts;
  const cnt = Math.floor(src.length / k);
  const acc = [0];
  for (let i = 1; i < cnt; i++) acc.push(acc[i - 1] + Math.hypot(src[i * k] - src[(i - 1) * k], src[i * k + 1] - src[(i - 1) * k + 1]));
  const total = acc[cnt - 1];
  const out: number[] = [];
  let j = 0;
  for (let s = 0; s < n; s++) {
    const want = total * (closed ? s / n : n === 1 ? 0 : s / (n - 1));
    while (j < cnt - 2 && acc[j + 1] < want) j++;
    const seg = cnt > 1 ? acc[j + 1] - acc[j] : 0;
    const u = seg > 0 ? Math.max(0, Math.min(1, (want - acc[j]) / seg)) : 0;
    const b = Math.min(j + 1, cnt - 1);
    for (let q = 0; q < k; q++) out.push(lerp(src[j * k + q], src[b * k + q], u));
  }
  return out;
}

function reversed(pts: number[], k: number): number[] {
  const out: number[] = [];
  for (let i = pts.length / k - 1; i >= 0; i--) for (let q = 0; q < k; q++) out.push(pts[i * k + q]);
  return out;
}

function rotated(pts: number[], k: number, by: number): number[] {
  return by ? pts.slice(by * k).concat(pts.slice(0, by * k)) : pts;
}

function cost(a: number[], b: number[], k: number): number {
  let c = 0;
  for (let i = 0; i < a.length; i += k) c += (a[i] - b[i]) ** 2 + (a[i + 1] - b[i + 1]) ** 2;
  return c;
}

/** `b` lined up with `a` (both n samples): turned round if it was drawn the other way, and for a ring started at the sample nearest a's start. */
function align(a: number[], b: number[], k: number, closed: boolean): { pts: number[]; flipped: boolean } {
  const n = a.length / k;
  const tries = closed ? [b, reversed(b, k)] : [b, reversed(b, k)];
  let best = { pts: b, flipped: false, c: Infinity };
  tries.forEach((t, w) => {
    const step = closed ? Math.max(1, Math.floor(n / 64)) : n;
    for (let r = 0; r < n; r += step) {
      const p = closed ? rotated(t, k, r) : t;
      const c = cost(a, p, k);
      if (c < best.c) best = { pts: p, flipped: w === 1, c };
      if (!closed) break;
    }
  });
  return { pts: best.pts, flipped: best.flipped };
}

function lineLength(pts: number[], k: number): number {
  let l = 0;
  for (let i = k; i < pts.length; i += k) l += Math.hypot(pts[i] - pts[i - k], pts[i + 1] - pts[i - k + 1]);
  return l;
}

function centre(pts: number[], k: number): [number, number] {
  let x = 0, y = 0;
  const n = pts.length / k;
  for (let i = 0; i < pts.length; i += k) { x += pts[i]; y += pts[i + 1]; }
  return n ? [x / n, y / n] : [0, 0];
}

/** Pairs of indices (a into the first list, b into the second) matched greedily by cost, cheapest first; each used once. */
function pairUp<T>(as: T[], bs: T[], c: (a: T, b: T) => number): Array<[number, number]> {
  const all: Array<[number, number, number]> = [];
  as.forEach((a, i) => bs.forEach((b, j) => all.push([c(a, b), i, j])));
  all.sort((x, y) => x[0] - y[0]);
  const ua = new Set<number>(), ub = new Set<number>();
  const out: Array<[number, number]> = [];
  for (const [, i, j] of all) {
    if (ua.has(i) || ub.has(j)) continue;
    ua.add(i); ub.add(j); out.push([i, j]);
  }
  return out.sort((x, y) => x[0] - y[0]);
}

const sampleCount = (la: number, lb: number): number => Math.max(8, Math.min(256, Math.round(Math.max(la, lb) / 4)));

function strokeKey(s: VecStroke): { c: [number, number]; l: number; closed?: boolean } {
  return { c: centre(s.pts, 3), l: lineLength(s.pts, 3), closed: !!s.closed };
}

/** One stroke between a and b at t. */
export function tweenStroke(a: VecStroke, b: VecStroke, t: number): VecStroke {
  const closed = !!a.closed && !!b.closed;
  const n = sampleCount(lineLength(a.pts, 3), lineLength(b.pts, 3));
  const ra = resample(a.pts, 3, n, closed);
  const al = align(ra, resample(b.pts, 3, n, closed), 3, closed);
  const pts = ra.map((v, i) => lerp(v, al.pts[i], t));
  const ta = a.taper ?? [0, 0], tb0 = b.taper ?? [0, 0];
  const tb: [number, number] = al.flipped ? [tb0[1], tb0[0]] : tb0;
  const taper: [number, number] = [lerp(ta[0], tb[0], t), lerp(ta[1], tb[1], t)];
  const alpha = lerp(a.alpha ?? 1, b.alpha ?? 1, t);
  const out: VecStroke = { id: uid('vs'), pts, color: mixColor(a.color, b.color, t), size: lerp(a.size, b.size, t), thin: lerp(a.thin ?? 0.85, b.thin ?? 0.85, t) };
  if (alpha < 1) out.alpha = alpha;
  if (taper[0] > 0 || taper[1] > 0) out.taper = taper;
  if (closed) out.closed = true;
  if (a.guide && b.guide) out.guide = true;
  return out;
}

function signedArea(r: Ring): number {
  let s = 0;
  for (let i = 0; i < r.length; i++) { const [x0, y0] = r[i], [x1, y1] = r[(i + 1) % r.length]; s += x0 * y1 - x1 * y0; }
  return s / 2;
}

function ringsOf(f: VecFill): Ring[] {
  return flatten(parsePath(f.d), 1.5).filter((r) => r.length >= 3).sort((x, y) => Math.abs(signedArea(y)) - Math.abs(signedArea(x)));
}

const flat = (r: Ring): number[] => r.flatMap(([x, y]) => [x, y]);

function ringLength(r: Ring): number { return lineLength(flat(r).concat(flat(r).slice(0, 2)), 2); }

/** One fill between a and b at t, or null when their outlines are not alike enough to blend (a different number of rings). */
export function tweenFill(a: VecFill, b: VecFill, t: number): VecFill | null {
  const ra = ringsOf(a), rb = ringsOf(b);
  if (!ra.length || ra.length !== rb.length) return null;
  const rings: Ring[] = ra.map((ringA, k) => {
    let ringB = rb[k];
    if (Math.sign(signedArea(ringA)) !== Math.sign(signedArea(ringB))) ringB = ringB.slice().reverse();
    const n = sampleCount(ringLength(ringA), ringLength(ringB));
    const sa = resample(flat(ringA), 2, n, true);
    const sb = resample(flat(ringB), 2, n, true);
    // same winding already, so only the start is lined up
    let best = sb, bc = Infinity;
    for (let r = 0; r < n; r += Math.max(1, Math.floor(n / 96))) { const p = rotated(sb, 2, r); const c = cost(sa, p, 2); if (c < bc) { bc = c; best = p; } }
    const out: Ring = [];
    for (let i = 0; i < sa.length; i += 2) out.push([lerp(sa[i], best[i], t), lerp(sa[i + 1], best[i + 1], t)]);
    return out;
  });
  const alpha = lerp(a.alpha ?? 1, b.alpha ?? 1, t);
  const out: VecFill = { id: uid('vp'), d: ringsToD(rings), color: mixColor(a.color, b.color, t) };
  if (alpha < 1) out.alpha = alpha;
  if (a.rule) out.rule = a.rule;
  return out;
}

function fillKey(f: VecFill): { c: [number, number]; l: number } {
  const r = ringsOf(f);
  return r.length ? { c: centre(flat(r[0]), 2), l: ringLength(r[0]) } : { c: [0, 0], l: 0 };
}

const lerpAnchor = (a: VecAnchor, b: VecAnchor, t: number): VecAnchor => ({
  x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), ix: lerp(a.ix, b.ix, t), iy: lerp(a.iy, b.iy, t), ox: lerp(a.ox, b.ox, t), oy: lerp(a.oy, b.oy, t), ...(a.smooth ? { smooth: true } : {}),
});

/** One path between a and b at t, or null when they do not have the same points (count and open or closed). */
export function tweenPath(a: VecPath, b: VecPath, t: number): VecPath | null {
  if (a.pts.length !== b.pts.length || a.closed !== b.closed || !a.pts.length) return null;
  const { keys: _k, ...base } = a;
  const out: VecPath = { ...base, id: uid('vh'), pts: a.pts.map((p, i) => lerpAnchor(p, b.pts[i], t)) };
  if (a.width !== undefined || b.width !== undefined) out.width = lerp(a.width ?? 4, b.width ?? 4, t);
  if (a.stroke && b.stroke) out.stroke = mixColor(a.stroke, b.stroke, t);
  if (a.fill && b.fill) out.fill = mixColor(a.fill, b.fill, t);
  const alpha = lerp(a.alpha ?? 1, b.alpha ?? 1, t);
  if (alpha < 1) out.alpha = alpha; else delete out.alpha;
  return out;
}

const faded = <T extends { alpha?: number }>(x: T, w: number, id: string): T => ({ ...x, id, alpha: (x.alpha ?? 1) * w });

type Key = { c: [number, number]; l: number; closed?: boolean };

/** The middle of all the keys' centres: where the drawing as a whole sits, so a part is matched by where it is within it. */
function middle(ks: Key[]): [number, number] {
  if (!ks.length) return [0, 0];
  let x = 0, y = 0;
  for (const k of ks) { x += k.c[0]; y += k.c[1]; }
  return [x / ks.length, y / ks.length];
}

/** Matches items of two lists and blends each pair; unmatched or unblendable ones fade out (from a) or in (from b). */
function blendAll<T extends { id: string; alpha?: number }>(as: T[], bs: T[], t: number, key: (x: T) => Key, tween: (a: T, b: T, t: number) => T | null, idp: string): T[] {
  const ka = as.map(key), kb = bs.map(key);
  const ma = middle(ka), mb = middle(kb);
  const scale = Math.max(1, ...ka.map((k) => k.l), ...kb.map((k) => k.l));
  const ia = new Map(ka.map((k, i) => [k, i])), ib = new Map(kb.map((k, j) => [k, j]));
  // where a part sits within its drawing, how long it is, whether it is a loop, and the order it was drawn in
  const pairs = pairUp(ka, kb, (x, y) => {
    const dx = (x.c[0] - ma[0]) - (y.c[0] - mb[0]), dy = (x.c[1] - ma[1]) - (y.c[1] - mb[1]);
    const order = Math.abs((ia.get(x) ?? 0) / Math.max(1, ka.length) - (ib.get(y) ?? 0) / Math.max(1, kb.length));
    return Math.hypot(dx, dy) + 0.5 * Math.abs(x.l - y.l) + (!!x.closed !== !!y.closed ? 2 * scale : 0) + 0.25 * scale * order;
  });
  const usedA = new Set<number>(), usedB = new Set<number>();
  const out: Array<{ at: number; item: T }> = [];
  for (const [i, j] of pairs) {
    const m = tween(as[i], bs[j], t);
    if (!m) continue;
    usedA.add(i); usedB.add(j);
    out.push({ at: i, item: m });
  }
  as.forEach((x, i) => { if (!usedA.has(i) && t < 1) out.push({ at: i, item: faded(x, 1 - t, uid(idp)) }); });
  bs.forEach((x, j) => { if (!usedB.has(j) && t > 0) out.push({ at: as.length + j, item: faded(x, t, uid(idp)) }); });
  return out.sort((x, y) => x.at - y.at).map((x) => x.item);
}

/** The drawing between a and b at t (0 is a, 1 is b), holding `hold` frames. */
export function tweenFrame(a: VecFrame, b: VecFrame, t: number, hold: number): VecFrame {
  const strokes = blendAll(a.strokes, b.strokes, t, strokeKey, tweenStroke, 'vs');
  const fills = blendAll(a.fills, b.fills, t, fillKey, tweenFill, 'vp');
  const pa = a.paths ?? [], pb = b.paths ?? [];
  const pathKey = (p: VecPath): { c: [number, number]; l: number } => ({ c: centre(p.pts.flatMap((q) => [q.x, q.y]), 2), l: p.pts.length * 20 });
  const paths = pa.length || pb.length ? blendAll(pa, pb, t, pathKey, tweenPath, 'vh') : undefined;
  return { id: uid('vf'), hold, fills, strokes, ...(paths ? { paths } : {}) };
}

/**
 * `count` in-betweens put after drawing i, blending towards drawing i + 1 with the easing. When drawing i holds long
 * enough, its frames are shared out among it and the in-betweens so the timing stays; otherwise each in-between holds
 * one frame and the drawings after move along. Null when there is no next drawing.
 */
export function insertInbetweens(doc: VectorDoc, i: number, count: number, ease: TweenEase): VectorDoc | null {
  const a = doc.frames[i], b = doc.frames[i + 1];
  if (!a || !b || count < 1) return null;
  const parts = count + 1;
  const holds = a.hold >= parts
    ? Array.from({ length: parts }, (_, k) => Math.floor(a.hold / parts) + (k < a.hold % parts ? 1 : 0))
    : [a.hold, ...Array.from({ length: count }, () => 1)];
  const mids = Array.from({ length: count }, (_, k) => tweenFrame(a, b, easeT((k + 1) / parts, ease), holds[k + 1]));
  const frames = doc.frames.slice();
  frames.splice(i, 1, { ...a, hold: holds[0] }, ...mids);
  return { ...doc, frames };
}

/**
 * The anchors moved by dx, dy: the picked ones all the way, the others by a smooth falloff of their distance to the
 * nearest picked one, out to `radius` (0: only the picked ones move).
 */
export function softMoveAnchors(base: VecAnchor[], picked: Set<number>, dx: number, dy: number, radius: number): VecAnchor[] {
  const src = base.filter((_, k) => picked.has(k));
  return base.map((a, k) => {
    if (picked.has(k)) return moveAnchor(a, dx, dy);
    if (radius <= 0 || !src.length) return a;
    let d = Infinity;
    for (const p of src) d = Math.min(d, Math.hypot(a.x - p.x, a.y - p.y));
    const w = Math.max(0, 1 - d / radius);
    if (!w) return a;
    const s = w * w * (3 - 2 * w);
    return moveAnchor(a, dx * s, dy * s);
  });
}
