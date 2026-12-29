// The straight lines of a Mesh: level ones from side to side of its outline, upright ones from its top to its bottom. A
// point stands wherever two cross and wherever one meets the outline, so together they cut the picture into boxes. After
// every change of the lines or the outline the points are laid anew; each keeps its id, and with it its keys. Pure: every
// edit returns a new net.
import { LINE, NET_MAX, crosses, fixedEdges, insideRing, nextPointId } from './mesh-net';
import type { Alpha } from './mesh-trace';
import type { MeshLine, MeshNet, MeshPoint } from './types';
import type { Rect } from './warp-draw';

/** How many lines of one kind a Mesh takes. */
export const LINES = 16;
/** Two places closer than this are one. */
const SAME = 0.5;

const round2 = (v: number): number => Math.round(v * 100) / 100;
const by = (l: MeshLine, q: MeshLine): number => l.at - q.at;

/** The box round the outlines, by the points that are their own. */
export function outlineBox(net: MeshNet): Rect {
  const ring = new Set(net.rings.flat()), of = net.points.filter((p) => !p.on && ring.has(p.id)), xs = of.map((p) => p.x), ys = of.map((p) => p.y), x = Math.min(...xs), y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}

/** Where lines of one kind may lie, and how far apart they stay. */
function room(net: MeshNet, up: boolean): { lo: number; hi: number; gap: number } {
  const b = outlineBox(net), lo = up ? b.x : b.y, size = up ? b.w : b.h, gap = Math.max(2, size * 0.004);
  return { lo: lo + gap, hi: lo + size - gap, gap };
}

/** The lines of one kind, in order. */
export const linesOf = (net: MeshNet, up: boolean): MeshLine[] => (net.lines ?? []).filter((l) => !!l.up === up).sort(by);

const nextLineId = (lines: readonly MeshLine[]): string => `l${lines.reduce((n, l) => Math.max(n, Number(/^l(\d+)$/.exec(l.id)?.[1] ?? 0)), 0) + 1}`;

/** A place a line needs a point at. */
interface Spot { on: string[]; x: number; y: number; id: string }

/** The points of the lines, laid over the outline and the free points as they are now. Null when the net has no room for them all. */
export function layLines(net: MeshNet): MeshNet | null {
  const had = net.points.filter((p) => p.on);
  if (!net.lines && !had.length) return net;
  const laid = new Set(had.map((p) => p.id)), points = net.points.filter((p) => !p.on), at = new Map(points.map((p) => [p.id, p]));
  const rings = net.rings.map((r) => r.filter((id) => !laid.has(id))), bare = rings.map((r) => r.flatMap((id) => at.get(id) ?? []));
  const own: MeshNet = { points, rings }, lines = [false, true].flatMap((up) => { const { lo, hi } = room(own, up); return linesOf(net, up).filter((l) => l.at >= lo && l.at <= hi); });
  const near = (list: ReadonlyArray<{ x: number; y: number }>, x: number, y: number): boolean => list.some((p) => Math.hypot(p.x - x, p.y - y) < SAME);
  const spots: Spot[] = [];
  // where a line meets a side of the outline, unless a corner stands there
  const ringed = bare.map((r) => r.map((a, i) => {
    const b = r[(i + 1) % r.length], found: Array<{ t: number; s: Spot }> = [];
    for (const l of lines) {
      const p = l.up ? a.x : a.y, q = l.up ? b.x : b.y;
      if ((p - l.at) * (q - l.at) >= 0) continue;
      const t = (l.at - p) / (q - p), x = l.up ? l.at : round2(a.x + t * (b.x - a.x)), y = l.up ? round2(a.y + t * (b.y - a.y)) : l.at;
      if (near([a, b], x, y)) continue;
      const one = found.find(({ s }) => Math.hypot(s.x - x, s.y - y) < SAME);
      if (one) one.s.on.push(l.id); else found.push({ t, s: { on: [l.id], x, y, id: '' } });
    }
    found.sort((f, g) => f.t - g.t);
    spots.push(...found.map(({ s }) => s));
    return { id: a.id, then: found.map(({ s }) => s) };
  }));
  const taken = [...points, ...spots];
  for (const l of lines) if (!l.up) for (const u of lines) if (u.up && bare.some((r) => insideRing(r, u.at, l.at)) && !near(taken, u.at, l.at)) spots.push({ on: [l.id, u.id], x: u.at, y: l.at, id: '' });
  if (points.length + spots.length > NET_MAX) return null;

  // a point goes on as the one that stood between the same lines before, and the ends of a line as those next in order
  const name = (on: readonly string[]): string => [...on].sort().join('|'), were = new Map<string, MeshPoint[]>();
  for (const p of had) { const k = name(p.on as string[]); were.set(k, [...(were.get(k) ?? []), p]); }
  const along = (p: { x: number; y: number }, q: { x: number; y: number }): number => p.x - q.x || p.y - q.y;
  const now = new Map<string, Spot[]>();
  for (const s of spots) { const k = name(s.on); now.set(k, [...(now.get(k) ?? []), s]); }
  let n = Number(nextPointId(net).slice(1));
  for (const [k, list] of now) {
    const old = (were.get(k) ?? []).sort(along);
    list.sort(along);
    for (const s of list) {
      const i = old.length === list.length ? list.indexOf(s) : old.reduce((best, p, q) => (p && (best < 0 || Math.hypot(p.x - s.x, p.y - s.y) < Math.hypot(old[best].x - s.x, old[best].y - s.y)) ? q : best), -1);
      s.id = old[i]?.id ?? `p${n++}`;
      if (old.length !== list.length && i >= 0) old.splice(i, 1);
    }
  }
  const { lines: _l, edges: drawn, ...rest } = net, made: MeshNet = { ...rest, points: [...points, ...spots.map(({ on, x, y, id }) => ({ id, x, y, on }))], rings: ringed.map((r) => r.flatMap((c) => [c.id, ...c.then.map((s) => s.id)])), ...(lines.length ? { lines } : {}) };
  if (!drawn) return made;
  // an edge drawn by hand goes when a line crosses it, or has taken the point it went to
  const is = new Map(made.points.map((p) => [p.id, p])), pieces = fixedEdges(made).filter((e) => e.ring === LINE);
  const edges = drawn.filter(([p, q]) => { const a = is.get(p), b = is.get(q); return !!a && !!b && !pieces.some((e) => crosses(a, b, e.a, e.b)); });
  return edges.length ? { ...made, edges } : made;
}

/** A line more, in the middle of the widest gap there is; null when there is no room for one. */
export function addLine(net: MeshNet, up: boolean): { net: MeshNet; id: string } | null {
  const { lo, hi, gap } = room(net, up), row = linesOf(net, up), at = [lo - gap, ...row.map((l) => l.at), hi + gap];
  let best = 0;
  for (let i = 1; i < at.length - 1; i++) if (at[i + 1] - at[i] > at[best + 1] - at[best] + 0.01) best = i;
  if (row.length >= LINES || at[best + 1] - at[best] < 2 * gap) return null;
  const id = nextLineId(net.lines ?? []);
  return { net: { ...net, lines: [...(net.lines ?? []), { id, at: round2((at[best] + at[best + 1]) / 2), ...(up ? { up: true as const } : {}) }] }, id };
}

export function dropLines(net: MeshNet, ids: ReadonlySet<string>): MeshNet {
  return { ...net, lines: (net.lines ?? []).filter((l) => !ids.has(l.id)) };
}

/** Lines moved, upright ones by `dx` and level ones by `dy`; none goes past a line that stays, or past the outline. */
export function moveLines(net: MeshNet, ids: ReadonlySet<string>, dx: number, dy: number): MeshNet {
  const by2 = [false, true].map((up) => {
    const { lo, hi, gap } = room(net, up), row = linesOf(net, up);
    let d = up ? dx : dy;
    row.forEach((l, i) => {
      if (!ids.has(l.id)) return;
      const before = row.slice(0, i).reverse().find((q) => !ids.has(q.id)), after = row.slice(i + 1).find((q) => !ids.has(q.id));
      d = Math.max(d, (before ? before.at + gap : lo) - l.at);
      d = Math.min(d, (after ? after.at - gap : hi) - l.at);
    });
    return d;
  });
  return { ...net, lines: (net.lines ?? []).map((l) => (ids.has(l.id) ? { ...l, at: round2(l.at + by2[l.up ? 1 : 0]) } : l)) };
}

/** The lines of a net set anew at the given places. A line goes on as the one that had its place in the order. */
export function setLines(net: MeshNet, level: readonly number[], upright: readonly number[]): MeshNet {
  const old = net.lines ?? [], lines: MeshLine[] = [];
  for (const [up, places] of [[false, level], [true, upright]] as const) {
    const row = linesOf(net, up);
    [...places].sort((a, b) => a - b).forEach((at, i) => lines.push({ id: row[i]?.id ?? nextLineId([...old, ...lines]), at: round2(at), ...(up ? { up: true as const } : {}) }));
  }
  return { ...net, lines };
}

// ---- Lines laid by themselves ---------------------------------------------------------

/** `n` lines at even steps from `lo` over `size`. */
export const evenly = (lo: number, size: number, n: number): number[] => Array.from({ length: n }, (_, i) => lo + (size * (i + 1)) / (n + 1));

/** Lines at steps as long as `step` over `size`, the same rest at both ends; a rest shorter than a third of a step joins the box beside it. */
export function squarely(lo: number, size: number, step: number): number[] {
  const n = Math.max(1, Math.floor(size / step + 1e-6)), rest = (size - n * step) / 2, out: number[] = [];
  for (let i = 0; i <= n && out.length < LINES; i++) { const at = rest + i * step; if (at > step / 3 && size - at > step / 3) out.push(lo + at); }
  return out;
}

/**
 * `n` lines where a picture changes most from one side of them to the other: at a chin, at the shoulders, where the arms
 * end. Places that are left are filled by the middles of the widest gaps.
 */
export function byShape(src: Alpha, box: Rect, n: number, up: boolean): number[] {
  const lo = up ? box.x : box.y, size = up ? box.w : box.h, long = up ? src.w : src.h, wide = up ? src.h : src.w, from = up ? src.x : src.y;
  // how much is drawn in each row, added up from the first
  const sum = new Float64Array(long + 1);
  for (let i = 0; i < long; i++) { let c = 0; for (let k = 0; k < wide; k++) if (src.a[up ? k * src.w + i : i * src.w + k] > 25) c++; sum[i + 1] = sum[i] + c; }
  const span = Math.max(2, Math.round(size * src.scale * 0.04)), mean = (a: number, b: number): number => { const p = Math.max(0, a), q = Math.min(long, b); return q > p ? (sum[q] - sum[p]) / (b - a) : 0; };
  const places = Array.from({ length: long + 1 }, (_, i) => ({ at: from + i / src.scale, by: Math.abs(mean(i, i + span) - mean(i - span, i)) })).sort((p, q) => q.by - p.by);
  const out: number[] = [], apart = (size / (n + 1)) * 0.6, clear = (at: number): boolean => at - lo > apart && lo + size - at > apart * 0.6 && out.every((q) => Math.abs(q - at) > apart);
  // the largest change of those that can have a line is the measure: what is far less is no border of anything
  let most = 0;
  for (const p of places) if (out.length < n && p.by > 0 && p.by >= most * 0.3 && clear(p.at)) { out.push(p.at); most = Math.max(most, p.by); }
  while (out.length < n) {
    // of gaps nearly alike the one nearest the middle
    const row = [lo, ...out.sort((a, b) => a - b), lo + size], wide2 = (i: number): number => row[i + 1] - row[i] - 0.1 * Math.abs((row[i] + row[i + 1]) / 2 - lo - size / 2);
    let best = 0;
    for (let i = 1; i < row.length - 1; i++) if (wide2(i) > wide2(best)) best = i;
    out.push((row[best] + row[best + 1]) / 2);
  }
  return out;
}
