// An animated value of a Toonz scene: its keys with the interpolation of the span that leaves each one, its value at any
// frame, and the same curve as this app's keys (exact for holds, straight spans and speed handles; eases that have no
// match are keyed on every frame). Pure; no DOM.
import type { Key } from '../../engine/types';
import { bezierSeg } from '../../engine/keys';
import { child, children, num, nums, words, type TagNode } from './stream';

type Kind = 'hold' | 'linear' | 'speed' | 'ease' | 'easePct' | 'exp';
interface CurveKey { f: number; v: number; kind: Kind; in: [number, number]; out: [number, number]; linked: boolean; step: number }
export interface Curve { def: number; keys: CurveKey[]; cycle: boolean; /** An expression or a data file drives part of it: that part is held. */ lost?: true }

const KINDS: Record<string, Kind> = { C: 'hold', L: 'linear', S: 'speed', E: 'ease', Ep: 'easePct', Exp: 'exp' };

export const constant = (v: number): Curve => ({ def: v, keys: [], cycle: false });

export function readCurve(n: TagNode | undefined, def: number): Curve {
  const out: Curve = { def: num(child(n, 'default'), def), keys: [], cycle: !!child(n, 'cycle') };
  if (!n) return out;
  for (const k of children(child(n, 'keyframes'))) {
    const prev = nums(child(k, 'prev')), v = words(k).map(Number), step = Number(k.at.step) || 1;
    const speedIn: [number, number] = [prev[1] ?? 0, prev[2] ?? 0];
    const kind = KINDS[k.tag];
    if (!kind) {
      // an expression, a similar shape or a file: the value before it stays
      if (k.tag === 'Ex' || k.tag === 'F' || k.tag === 'SimShape') { out.lost = true; out.keys.push({ f: v[0], v: prev[0] ?? (k.tag === 'SimShape' ? v[1] : NaN), kind: 'hold', in: speedIn, out: [0, 0], linked: false, step: 1 }); }
      continue;
    }
    out.keys.push({ f: v[0], v: v[1], kind, in: speedIn, out: [v[2] ?? 0, v[3] ?? 0], linked: k.at.lnk !== 'no', step });
  }
  // the form of Toonz 5 and 6: one tag for each key
  for (const k of children(n, 'k')) {
    const v = nums(k), link = v[6] ?? 0;
    out.keys.push({ f: v[0], v: v[1], in: [v[2] ?? 0, v[3] ?? 0], out: [v[4] ?? 0, v[5] ?? 0], kind: link & 1 ? 'speed' : link & 6 ? 'ease' : 'linear', linked: !!(link & 1), step: 1 });
  }
  out.keys = out.keys.filter((k) => Number.isFinite(k.f)).map((k) => (Number.isFinite(k.v) ? k : { ...k, v: out.def })).sort((a, b) => a.f - b.f);
  return out;
}

const slope = (a: CurveKey, b: CurveKey, atEnd: boolean): number => (a.kind === 'linear' || a.kind === 'exp' ? (b.v - a.v) / (b.f - a.f || 1) : a.kind === 'speed' ? (atEnd ? (b.in[0] ? b.in[1] / b.in[0] : 0) : (a.out[0] ? a.out[1] / a.out[0] : 0)) : 0);

/** The two handles of a speed span, cut to its length as Toonz cuts them. */
function handles(c: Curve, i: number): [[number, number], [number, number]] {
  const a = c.keys[i], b = c.keys[i + 1], d = b.f - a.f, prev = c.keys[i - 1];
  let o = a.out, n = b.in;
  if (a.linked && prev && prev.kind !== 'speed') o = [o[0], o[0] * slope(prev, a, true)];
  if (b.linked && c.keys[i + 2] && b.kind !== 'speed') n = [n[0], n[0] * slope(b, c.keys[i + 2], false)];
  if (o[0] < 0) o = [0, o[1]];
  if (n[0] > 0) n = [0, n[1]];
  if (o[0] > d) o = [d, (o[1] * d) / o[0]];
  if (-n[0] > d) n = [-d, (n[1] * d) / -n[0]];
  return [o, n];
}

function spanValue(c: Curve, i: number, frame: number): number {
  const a = c.keys[i], b = c.keys[i + 1], d = b.f - a.f;
  if (d <= 0) return b.v;
  let f = frame;
  if (a.step > 1) f = a.f + Math.floor(Math.floor(f - a.f) / a.step) * a.step;
  const u = Math.max(0, Math.min(1, (f - a.f) / d));
  switch (a.kind) {
    case 'hold': return u >= 1 ? b.v : a.v;
    case 'exp': if (a.v > 0 && b.v > 0) return a.v * Math.pow(b.v / a.v, u); return a.v + (b.v - a.v) * u;
    case 'speed': { const [o, n] = handles(c, i); return bezierSeg(u, a.v, b.v, o[0] / d, 1 + n[0] / d, a.v + o[1], b.v + n[1]); }
    case 'ease': case 'easePct': {
      const k = a.kind === 'easePct' ? d * 0.01 : 1, x = u * d;
      let e0 = Math.max(a.out[0], 0) * k, e1 = Math.max(-b.in[0], 0) * k;
      if (e0 + e1 >= d) { const m = Math.max(0, Math.min(d, (e0 + d - e1) / 2)); e0 = m; e1 = d - m; }
      const x2 = d - e1, v = 2 / (d + x2 - e0);
      const y = x < e0 ? (0.5 * v * x * x) / e0 : x > x2 ? 1 - (0.5 * v * (d - x) * (d - x)) / e1 : x * v - 0.5 * v * e0;
      return a.v + (b.v - a.v) * y;
    }
    default: return a.v + (b.v - a.v) * u;
  }
}

export function valueAt(c: Curve, frame: number): number {
  const k = c.keys, n = k.length;
  if (!n) return c.def;
  if (n === 1) return k[0].v;
  const f0 = k[0].f, f1 = k[n - 1].f;
  let f = Math.max(f0, frame), plus = 0;
  if (c.cycle && f1 > f0) { const t = Math.floor((f - f0) / (f1 - f0)); f -= t * (f1 - f0); plus = t * (k[n - 1].v - k[0].v); }
  else if (f >= f1) return k[n - 1].v;
  let i = 0;
  while (i < n - 2 && k[i + 1].f <= f) i++;
  return spanValue(c, i, f) + plus;
}

export const moves = (c: Curve): boolean => c.keys.some((k) => Math.abs(k.v - c.keys[0].v) > 1e-9 || (k.kind === 'speed' && (k.out[1] !== 0 || k.in[1] !== 0)));

const r = (n: number): number => Math.round(n * 1e4) / 1e4;

/** The curve as this app's keys, each value through `map` (a scale and a shift: `map` must be linear). Frames before 0 and after `last` are left out. */
export function toKeys(c: Curve, map: (v: number) => number, last: number): Key[] {
  if (!c.keys.length) return [{ frame: 0, value: r(map(c.def)), ease: 'linear' }];
  const out: Key[] = [], put = (k: Key): void => { const e = out[out.length - 1]; if (e && e.frame === k.frame) out[out.length - 1] = k; else out.push(k); };
  const every = (from: number, to: number): void => { for (let f = Math.max(0, Math.ceil(from)); f < Math.min(to, last + 1); f++) put({ frame: f, value: r(map(valueAt(c, f))), ease: 'linear' }); };
  const whole = c.keys.every((k) => Number.isInteger(k.f));
  if (c.cycle || !whole) { every(0, last + 1); return out; }
  for (let i = 0; i < c.keys.length; i++) {
    const a = c.keys[i], b = c.keys[i + 1];
    if (!b) { put({ frame: Math.max(0, a.f), value: r(map(a.v)), ease: 'linear' }); break; }
    if (b.f <= 0) continue;
    const d = b.v - a.v;
    if (a.f < 0 || a.f > last) { every(a.f, b.f); continue; }
    const key: Key = { frame: a.f, value: r(map(a.v)), ease: 'linear' };
    if (a.step > 1 || a.kind === 'ease' || a.kind === 'easePct' || a.kind === 'exp') { if (Math.abs(d) < 1e-9) put({ ...key, ease: 'hold' }); else every(a.f, b.f); continue; }
    if (a.kind === 'hold') key.ease = 'hold';
    else if (a.kind === 'speed') {
      const [o, n] = handles(c, i), len = b.f - a.f;
      if (Math.abs(d) < 1e-9) { if (Math.abs(o[1]) > 1e-9 || Math.abs(n[1]) > 1e-9) { every(a.f, b.f); continue; } key.ease = 'hold'; }
      else { key.ease = 'custom'; key.out = [r(o[0] / len), r(o[1] / d)]; key.in = [r(1 + n[0] / len), r(1 + n[1] / d)]; }
    }
    put(key);
  }
  return out;
}

/** Keys that hold the same value the whole way are one value. */
export const still = (k: Key[]): boolean => k.every((x) => x.value === k[0].value);

/** Takes out keys a straight line already gives, within `tol`. */
export function thin(keys: Key[], tol: number): Key[] {
  if (keys.length < 3) return keys;
  const keep = new Array<boolean>(keys.length).fill(false);
  keep[0] = keep[keys.length - 1] = true;
  const go = (a: number, b: number): void => {
    let worst = 0, at = -1;
    for (let i = a + 1; i < b; i++) {
      const u = (keys[i].frame - keys[a].frame) / (keys[b].frame - keys[a].frame), e = Math.abs(keys[a].value + (keys[b].value - keys[a].value) * u - keys[i].value);
      if (e > worst) { worst = e; at = i; }
    }
    if (worst > tol && at > 0) { keep[at] = true; go(a, at); go(at, b); }
  };
  go(0, keys.length - 1);
  return keys.filter((_, i) => keep[i]);
}
