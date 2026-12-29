// The net of the Mesh effect: points on a picture, the outlines that say which part of it shows, and edges drawn by hand.
// The triangles between them are worked out here (a Delaunay triangulation that keeps the outlines, the straight lines of
// mesh-lines.ts and the drawn edges) and never saved. Everything is in the block's own picture space, at rest. Pure: every
// edit returns a new net.
import type { MeshLine, MeshNet, MeshPoint } from './types';

export const NET_MAX = 400;

const round2 = (v: number): number => Math.round(v * 100) / 100;

export function nextPointId(net: { points: readonly MeshPoint[] }): string {
  let n = 0;
  for (const p of net.points) { const m = /^p(\d+)$/.exec(p.id); if (m) n = Math.max(n, Number(m[1])); }
  return `p${n + 1}`;
}

/** The four corners of a box: what a new Mesh starts with, and all of the picture shows. */
export function boxNet(r: { x: number; y: number; w: number; h: number }): MeshNet {
  const at = [[r.x, r.y], [r.x + r.w, r.y], [r.x + r.w, r.y + r.h], [r.x, r.y + r.h]];
  const points = at.map(([x, y], i) => ({ id: `p${i + 1}`, x: round2(x), y: round2(y) }));
  return { points, rings: [points.map((p) => p.id)], whole: true };
}

/** A net from outlines, each a row of places. */
export function ringsNet(rings: ReadonlyArray<ReadonlyArray<readonly [number, number]>>): MeshNet {
  const points: MeshPoint[] = [];
  return { points, rings: rings.filter((r) => r.length > 2).map((r) => r.map(([x, y]) => { const id = `p${points.length + 1}`; points.push({ id, x: round2(x), y: round2(y) }); return id; })) };
}

export function insideRing(ring: ReadonlyArray<{ x: number; y: number }>, x: number, y: number): boolean {
  let on = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i], b = ring[j];
    if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) on = !on;
  }
  return on;
}

const byId = (net: MeshNet): Map<string, MeshPoint> => new Map(net.points.map((p) => [p.id, p]));
/** The outlines as rows of points; an id with no point is left out. */
export function ringsOf(net: MeshNet): MeshPoint[][] {
  const at = byId(net);
  return net.rings.map((r) => r.flatMap((id) => at.get(id) ?? [])).filter((r) => r.length > 2);
}
export const insideNet = (net: MeshNet, x: number, y: number): boolean => ringsOf(net).some((r) => insideRing(r, x, y));

const near = (x: number, y: number, a: MeshPoint, b: MeshPoint): number => {
  const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy, t = l2 ? Math.min(1, Math.max(0, ((x - a.x) * dx + (y - a.y) * dy) / l2)) : 0;
  return Math.hypot(x - a.x - t * dx, y - a.y - t * dy);
};
const cross = (a: MeshPoint, b: MeshPoint, x: number, y: number): number => (b.x - a.x) * (y - a.y) - (b.y - a.y) * (x - a.x);
export const crosses = (a: MeshPoint, b: MeshPoint, c: MeshPoint, d: MeshPoint): boolean => cross(a, b, c.x, c.y) * cross(a, b, d.x, d.y) < 0 && cross(c, d, a.x, a.y) * cross(c, d, b.x, b.y) < 0;

/** How far a point may stand beside a line and still count as on it. */
export const ON_LINE = 0.51;

/** The points a line runs over, along it. */
export function onLine(net: MeshNet, line: MeshLine): MeshPoint[] {
  return net.points.filter((p) => Math.abs((line.up ? p.x : p.y) - line.at) < ON_LINE).sort((p, q) => (line.up ? p.y - q.y : p.x - q.x));
}

/** An edge the triangles keep. `ring`: the outline it is a side of, HAND for one drawn by hand, LINE for a piece of a straight line; `at`: which one there. */
export interface FixedEdge { a: MeshPoint; b: MeshPoint; ring: number; at: number }
export const HAND = -1, LINE = -2;

const fixed = new WeakMap<MeshNet, FixedEdge[]>();

/** The edges the triangles keep: every side of the outlines, then the pieces of the lines that lie inside, then those drawn by hand. */
export function fixedEdges(net: MeshNet): FixedEdge[] {
  const have = fixed.get(net);
  if (have) return have;
  const at = byId(net), out: FixedEdge[] = [], sides = new Set<string>(), key = (a: MeshPoint, b: MeshPoint): string => (a.id < b.id ? `${a.id}|${b.id}` : `${b.id}|${a.id}`);
  net.rings.forEach((r, ring) => r.forEach((id, i) => { const a = at.get(id), b = at.get(r[(i + 1) % r.length]); if (a && b && a !== b) { out.push({ a, b, ring, at: i }); sides.add(key(a, b)); } }));
  if (net.lines?.length) {
    const rings = ringsOf(net);
    net.lines.forEach((l, i) => onLine(net, l).forEach((b, k, row) => {
      const a = row[k - 1];
      if (a && !sides.has(key(a, b)) && rings.some((r) => insideRing(r, (a.x + b.x) / 2, (a.y + b.y) / 2))) out.push({ a, b, ring: LINE, at: i });
    }));
  }
  (net.edges ?? []).forEach(([p, q], i) => { const a = at.get(p), b = at.get(q); if (a && b && a !== b) out.push({ a, b, ring: HAND, at: i }); });
  fixed.set(net, out);
  return out;
}

/** The side of an outline, or the edge drawn by hand, nearest to a place within `reach`. */
export function edgeNear(net: MeshNet, x: number, y: number, reach: number): FixedEdge | null {
  let best: FixedEdge | null = null, bd = reach;
  for (const e of fixedEdges(net)) { const d = e.ring === LINE ? Infinity : near(x, y, e.a, e.b); if (d < bd) { bd = d; best = e; } }
  return best;
}

const reshaped = (net: MeshNet): MeshNet => { const { whole: _w, ...rest } = net; return rest; };

/** A point more: on a kept edge within `reach` it splits that edge, inside the outline it stands free, outside the nearest side of the outline goes out to it. */
export function addPoint(net: MeshNet, x: number, y: number, reach: number): { net: MeshNet; id: string } | null {
  if (net.points.length >= NET_MAX) return null;
  const id = nextPointId(net), points = [...net.points, { id, x: round2(x), y: round2(y) }], on = edgeNear(net, x, y, reach);
  const e = on ?? (insideNet(net, x, y) ? null : edgeNear({ ...net, edges: undefined }, x, y, Infinity));
  if (!e) return { net: { ...net, points }, id };
  if (e.ring < 0) return { net: { ...net, points, edges: (net.edges ?? []).flatMap((q, i): Array<[string, string]> => (i === e.at ? [[q[0], id], [id, q[1]]] : [q])) }, id };
  return { net: { ...reshaped(net), points, rings: net.rings.map((r, i) => (i === e.ring ? [...r.slice(0, e.at + 1), id, ...r.slice(e.at + 1)] : r)) }, id };
}

/** The points that stand on no line, which are moved and taken out one by one. */
const free = (net: MeshNet): Set<string> => new Set(net.points.filter((p) => !p.on).map((p) => p.id));

export function movePoints(net: MeshNet, to: ReadonlyMap<string, readonly [number, number]>): MeshNet {
  const own = free(net), ring = net.rings.some((r) => r.some((id) => own.has(id) && to.has(id)));
  return { ...(ring ? reshaped(net) : net), points: net.points.map((p) => { const q = own.has(p.id) ? to.get(p.id) : undefined; return q ? { ...p, x: round2(q[0]), y: round2(q[1]) } : p; }) };
}

/** Points less; an outline keeps three of its own, so taking more leaves those, and a point of a line goes only with its line. Null when nothing can go. */
export function dropPoints(net: MeshNet, ids: ReadonlySet<string>): MeshNet | null {
  const kept = new Set<string>(), own = free(net), goes = (id: string): boolean => own.has(id) && ids.has(id);
  const rings = net.rings.map((r) => { const left = r.filter((id) => !goes(id)); if (left.filter((id) => own.has(id)).length >= 3) return left; r.forEach((id) => kept.add(id)); return r; });
  const gone = new Set([...own].filter((id) => ids.has(id) && !kept.has(id)));
  if (!gone.size) return null;
  const edges = net.edges?.filter(([a, b]) => !gone.has(a) && !gone.has(b));
  return { ...(rings.some((r, i) => r.length !== net.rings[i].length) ? reshaped(net) : net), rings, points: net.points.filter((p) => !gone.has(p.id)), ...(edges ? { edges } : {}) };
}

/** An edge the triangles must keep. Null when it is there already, or would cross one that is kept. */
export function addEdge(net: MeshNet, a: string, b: string): MeshNet | null {
  const at = byId(net), p = at.get(a), q = at.get(b);
  if (!p || !q || a === b) return null;
  for (const e of fixedEdges(net)) if ((e.a === p && e.b === q) || (e.a === q && e.b === p) || crosses(p, q, e.a, e.b)) return null;
  return { ...net, edges: [...(net.edges ?? []), [a, b]] };
}

export function dropEdge(net: MeshNet, a: string, b: string): MeshNet {
  const edges = (net.edges ?? []).filter(([p, q]) => !((p === a && q === b) || (p === b && q === a)));
  const { edges: _e, ...rest } = net;
  return edges.length ? { ...rest, edges } : rest;
}

const areaOf = (r: ReadonlyArray<{ x: number; y: number }>): number => { let s = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) s += r[j].x * r[i].y - r[i].x * r[j].y; return Math.abs(s) / 2; };

/** More points inside the outlines, evenly spread and clear of what is there; every call about doubles them. */
export function fillNet(net: MeshNet): MeshNet {
  const rings = ringsOf(net), area = rings.reduce((s, r) => s + areaOf(r), 0), onRing = new Set(net.rings.flat());
  if (!(area > 0)) return net;
  const had = net.points.length - onRing.size, want = Math.min(NET_MAX - net.points.length, had + 5), edges = fixedEdges(net), h = Math.sqrt(area / (had + want + onRing.size / 2)), step = h / 3;
  // places on a fine grid, each with how clear it is of the points and the kept edges; the clearest gets a point, again and again
  const spots: Array<{ x: number; y: number; d: number }> = [];
  for (const r of rings) {
    const xs = r.map((p) => p.x), ys = r.map((p) => p.y), x0 = Math.min(...xs), y0 = Math.min(...ys), x1 = Math.max(...xs), y1 = Math.max(...ys);
    for (let y = y0 + ((y1 - y0) % step) / 2; y < y1; y += step) for (let x = x0 + ((x1 - x0) % step) / 2; x < x1; x += step) {
      if (!insideRing(r, x, y)) continue;
      let d = Infinity;
      for (const p of net.points) d = Math.min(d, Math.hypot(p.x - x, p.y - y));
      for (const e of edges) d = Math.min(d, 1.8 * near(x, y, e.a, e.b));
      spots.push({ x, y, d });
    }
  }
  const points = [...net.points];
  let n = Number(nextPointId(net).slice(1));
  for (let i = 0; i < want; i++) {
    let best = null as (typeof spots)[number] | null;
    for (const s of spots) if (s.d > (best?.d ?? h * 0.45)) best = s;
    if (!best) break;
    const { x, y } = best;
    points.push({ id: `p${n++}`, x: round2(x), y: round2(y) });
    for (const s of spots) s.d = Math.min(s.d, Math.hypot(s.x - x, s.y - y));
  }
  return points.length > net.points.length ? { ...net, points } : net;
}

/** The points that stand free inside, on no line and with no edge drawn to them. */
export const freePoints = (net: MeshNet): string[] => { const held = new Set([...net.rings.flat(), ...(net.edges ?? []).flat()]); return net.points.filter((p) => !p.on && !held.has(p.id)).map((p) => p.id); };

const boxes = new WeakMap<MeshNet, string[][]>();

/** The boxes between the lines and the sides of the outline: the four corners of each with nothing in it, clockwise from the top left. */
export function boxesOf(net: MeshNet): string[][] {
  if (!net.lines?.length) return [];
  const have = boxes.get(net);
  if (have) return have;
  const right = new Map<string, MeshPoint>(), down = new Map<string, MeshPoint>(), rings = ringsOf(net), drawn = new Set((net.edges ?? []).flatMap(([a, b]) => [`${a}|${b}`, `${b}|${a}`]));
  for (const { a, b, ring } of fixedEdges(net)) {
    if (ring === HAND) continue;
    if (Math.abs(a.y - b.y) < ON_LINE) { if (a.x < b.x) right.set(a.id, b); else right.set(b.id, a); }
    if (Math.abs(a.x - b.x) < ON_LINE) { if (a.y < b.y) down.set(a.id, b); else down.set(b.id, a); }
  }
  const out: string[][] = [];
  for (const p of net.points) {
    const q = right.get(p.id), s = down.get(p.id), r = q && down.get(q.id);
    if (!q || !s || !r || right.get(s.id) !== r || drawn.has(`${p.id}|${r.id}`) || drawn.has(`${q.id}|${s.id}`)) continue;
    if (!rings.some((o) => insideRing(o, (p.x + r.x) / 2, (p.y + r.y) / 2)) || net.points.some((o) => o.x > p.x + ON_LINE && o.x < r.x - ON_LINE && o.y > p.y + ON_LINE && o.y < r.y - ON_LINE)) continue;
    out.push([p.id, q.id, r.id, s.id]);
  }
  boxes.set(net, out);
  return out;
}

// ---- Triangles -------------------------------------------------------------------

export interface NetShape {
  /** Every corner's place at rest: the net's points in their order, the middles of its boxes, then, with what lies outside shown, the corners round it all. */
  x: Float64Array; y: Float64Array;
  /** How many of them are the net's own points. */
  own: number;
  /** The four points round each middle, which goes along with them: a box then bends alike from every corner, whichever way it would have been cut in two. */
  mid: number[][];
  /** Three corners each: what lies outside first, so that what is inside is laid over it. */
  tris: Uint32Array;
  /** How many triangles lie outside. */
  rim: number;
  /** The corners each corner shares an edge with. */
  kin: number[][];
}

const EPS = 1e-11;

/** Delaunay triangles of points (scaled into a unit box), with `fixed` edges kept; an edge that crosses one already kept is left out. */
class Weave {
  readonly T: number[] = [];
  private readonly H: number[] = [];
  private readonly kept = new Set<number>();
  private readonly n: number;
  constructor(private readonly X: Float64Array, private readonly Y: Float64Array, count: number) {
    this.n = count + 3;
    this.T.push(count, count + 1, count + 2);
    this.H.push(-1, -1, -1);
    for (let i = 0; i < count; i++) this.insert(i);
  }

  private area(a: number, b: number, c: number): number { const { X, Y } = this; return (X[b] - X[a]) * (Y[c] - Y[a]) - (Y[b] - Y[a]) * (X[c] - X[a]); }
  private inCircle(a: number, b: number, c: number, d: number): boolean {
    const { X, Y } = this, ax = X[a] - X[d], ay = Y[a] - Y[d], bx = X[b] - X[d], by = Y[b] - Y[d], cx = X[c] - X[d], cy = Y[c] - Y[d];
    const al = ax * ax + ay * ay, bl = bx * bx + by * by, cl = cx * cx + cy * cy;
    return al * (bx * cy - by * cx) - bl * (ax * cy - ay * cx) + cl * (ax * by - ay * bx) > 1e-13;
  }
  private key(a: number, b: number): number { return a < b ? a * this.n + b : b * this.n + a; }
  private link(e: number, o: number): void { this.H[e] = o; if (o >= 0) this.H[o] = e; }
  private set(t: number, a: number, b: number, c: number): void { this.T[t * 3] = a; this.T[t * 3 + 1] = b; this.T[t * 3 + 2] = c; }
  private grow(): number { const t = this.T.length / 3; this.T.push(0, 0, 0); this.H.push(-1, -1, -1); return t; }

  private insert(p: number): void {
    const { T, H } = this;
    let at = 0, best = -Infinity, side = 0;
    for (let t = 0; t < T.length; t += 3) {
      const full = this.area(T[t], T[t + 1], T[t + 2]);
      if (full <= 0) continue;
      const u = this.area(T[t], T[t + 1], p) / full, v = this.area(T[t + 1], T[t + 2], p) / full, w = this.area(T[t + 2], T[t], p) / full, m = Math.min(u, v, w);
      if (m > best) { best = m; at = t / 3; side = m === u ? 0 : m === v ? 1 : 2; if (m > 1e-6) break; }
    }
    // two points in one place: the first stands for both
    for (let k = 0; k < 3; k++) if (Math.abs(this.X[T[at * 3 + k]] - this.X[p]) + Math.abs(this.Y[T[at * 3 + k]] - this.Y[p]) < 1e-7) return;
    if (best < 1e-9 && H[at * 3 + side] >= 0) {
      const e = at * 3 + side, o = H[e], u = Math.floor(o / 3), nx = (k: number): number => (k % 3 === 2 ? k - 2 : k + 1), pv = (k: number): number => (k % 3 === 0 ? k + 2 : k - 1);
      const a = T[e], b = T[nx(e)], c = T[pv(e)], d = T[pv(o)], hbc = H[nx(e)], hca = H[pv(e)], had = H[nx(o)], hdb = H[pv(o)], t2 = this.grow(), u2 = this.grow();
      this.set(at, c, a, p); this.set(t2, b, c, p); this.set(u, d, b, p); this.set(u2, a, d, p);
      this.link(at * 3, hca); this.link(t2 * 3, hbc); this.link(u * 3, hdb); this.link(u2 * 3, had);
      this.link(at * 3 + 1, u2 * 3 + 2); this.link(at * 3 + 2, t2 * 3 + 1); this.link(t2 * 3 + 2, u * 3 + 1); this.link(u * 3 + 2, u2 * 3 + 1);
      this.settle([at * 3, t2 * 3, u * 3, u2 * 3]);
      return;
    }
    const a = T[at * 3], b = T[at * 3 + 1], c = T[at * 3 + 2], hb = H[at * 3 + 1], hc = H[at * 3 + 2], t1 = this.grow(), t2 = this.grow();
    this.set(at, a, b, p); this.set(t1, b, c, p); this.set(t2, c, a, p);
    this.link(t1 * 3, hb); this.link(t2 * 3, hc);
    this.link(at * 3 + 1, t1 * 3 + 2); this.link(at * 3 + 2, t2 * 3 + 1); this.link(t1 * 3 + 1, t2 * 3 + 2);
    this.settle([at * 3, t1 * 3, t2 * 3]);
  }

  /** The four corners round an edge: its ends a, b, the corner c of its own triangle and d of the other. */
  private quad(e: number): [number, number, number, number] {
    const { T, H } = this, t = e - (e % 3), o = H[e], u = o - (o % 3);
    return [T[e], T[t + ((e + 1) % 3)], T[t + ((e + 2) % 3)], T[u + ((o + 2) % 3)]];
  }

  private flip(e: number): [number, number] {
    const { H } = this, o = H[e], t = Math.floor(e / 3), u = Math.floor(o / 3), [a, b, c, d] = this.quad(e);
    const hbc = H[t * 3 + ((e + 1) % 3)], hca = H[t * 3 + ((e + 2) % 3)], had = H[u * 3 + ((o + 1) % 3)], hdb = H[u * 3 + ((o + 2) % 3)];
    this.set(t, c, a, d); this.set(u, d, b, c);
    this.link(t * 3, hca); this.link(t * 3 + 1, had); this.link(u * 3, hdb); this.link(u * 3 + 1, hbc); this.link(t * 3 + 2, u * 3 + 2);
    return [t, u];
  }

  private convex(a: number, b: number, c: number, d: number): boolean { return this.area(c, a, d) > EPS && this.area(d, b, c) > EPS; }

  private settle(stack: number[]): void {
    for (let guard = 0; stack.length && guard < 20000; guard++) {
      const e = stack.pop() as number;
      if (this.H[e] < 0) continue;
      const [a, b, c, d] = this.quad(e);
      if (this.kept.has(this.key(a, b)) || !this.inCircle(a, b, c, d) || !this.convex(a, b, c, d)) continue;
      const [t, u] = this.flip(e);
      stack.push(t * 3, t * 3 + 1, u * 3, u * 3 + 1);
    }
  }

  private edge(a: number, b: number): number {
    const { T } = this;
    for (let e = 0; e < T.length; e++) if (T[e] === a && T[e - (e % 3) + ((e + 1) % 3)] === b) return e;
    return -1;
  }

  keep(a: number, b: number, depth = 0): void {
    const { T, H, X, Y } = this;
    if (a === b || depth > 40) return;
    if (this.edge(a, b) >= 0 || this.edge(b, a) >= 0) { this.kept.add(this.key(a, b)); return; }
    const past = (v: number): boolean => { if (Math.abs(this.area(a, b, v)) > EPS) return false; const s = (X[v] - X[a]) * (X[b] - X[a]) + (Y[v] - Y[a]) * (Y[b] - Y[a]); return s > 0; };
    let e = -1;
    for (let k = 0; k < T.length && e < 0; k++) {
      if (T[k] !== a) continue;
      const t = k - (k % 3), q = T[t + ((k + 1) % 3)], r = T[t + ((k + 2) % 3)];
      if (past(q)) { this.keep(a, q, depth + 1); this.keep(q, b, depth + 1); return; }
      if (this.area(a, b, q) < 0 && this.area(a, b, r) > 0 && this.area(q, r, b) < 0) e = t + ((k + 1) % 3);
    }
    if (e < 0) return;
    const over: Array<[number, number]> = [];
    for (let guard = 0; guard < 4000; guard++) {
      const q = T[e], r = T[e - (e % 3) + ((e + 1) % 3)], o = H[e];
      if (this.kept.has(this.key(q, r)) || o < 0) return;
      over.push([q, r]);
      const u = o - (o % 3), d = T[u + ((o + 2) % 3)];
      if (d === b) break;
      if (past(d)) { this.keep(a, d, depth + 1); this.keep(d, b, depth + 1); return; }
      // the far triangle is r, q, d: the line leaves it over the side that has d and the end beyond the line
      e = this.area(a, b, d) > 0 ? u + ((o + 1) % 3) : u + ((o + 2) % 3);
    }
    const made: Array<[number, number]> = [];
    for (let guard = 0; over.length && guard < 20000; guard++) {
      const [q, r] = over.shift() as [number, number];
      let k = this.edge(q, r);
      if (k < 0) k = this.edge(r, q);
      if (k < 0 || H[k] < 0) continue;
      const [p0, p1, c, d] = this.quad(k);
      if (!this.convex(p0, p1, c, d)) { over.push([q, r]); continue; }
      this.flip(k);
      const own = c === a || c === b || d === a || d === b;
      if (!own && this.area(a, b, c) * this.area(a, b, d) < 0) over.push([c, d]); else made.push([c, d]);
    }
    this.kept.add(this.key(a, b));
    for (const [c, d] of made) { const k = this.edge(c, d); if (k >= 0) this.settle([k]); }
  }
}

const shapes = new WeakMap<MeshNet, Map<string, NetShape>>();

/** The triangles of a net, kept while the net stays the same object. `outer`: the picture's rectangle, for a net that shows what lies outside it. */
export function netShape(net: MeshNet, outer: { x: number; y: number; w: number; h: number } | null = null, all = false): NetShape {
  const around = net.outside || all ? outer : null, key = around ? `${around.x},${around.y},${around.w},${around.h}` : '';
  let kept = shapes.get(net);
  const have = kept?.get(key);
  if (have) return have;
  const own = net.points.length, px = net.points.map((p) => p.x), py = net.points.map((p) => p.y), at = new Map(net.points.map((p, i) => [p.id, i])), mid = boxesOf(net).map((b) => b.map((id) => at.get(id) as number));
  for (const b of mid) { px.push(b.reduce((s, i) => s + px[i], 0) / 4); py.push(b.reduce((s, i) => s + py[i], 0) / 4); }
  if (around && own) {
    const x0 = Math.min(around.x, ...px), y0 = Math.min(around.y, ...py), x1 = Math.max(around.x + around.w, ...px), y1 = Math.max(around.y + around.h, ...py);
    for (const [x, y] of [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]) if (!px.some((q, i) => Math.hypot(q - x, py[i] - y) < 0.5)) { px.push(x); py.push(y); }
  }
  const n = px.length, x = Float64Array.from(px), y = Float64Array.from(py), kin: number[][] = px.map(() => []), rings = ringsOf(net);
  let tris: number[] = [], rim = 0;
  if (n > 2 && rings.length) {
    const lx = Math.min(...px), ly = Math.min(...py), span = Math.max(Math.max(...px) - lx, Math.max(...py) - ly) || 1;
    const X = new Float64Array(n + 3), Y = new Float64Array(n + 3);
    for (let i = 0; i < n; i++) { X[i] = (x[i] - lx) / span; Y[i] = (y[i] - ly) / span; }
    X.set([-60, 60, 0.5], n); Y.set([-40, -40, 80], n);
    const w = new Weave(X, Y, n);
    for (const e of fixedEdges(net)) w.keep(at.get(e.a.id) as number, at.get(e.b.id) as number);
    const inn: number[] = [], out: number[] = [];
    for (let t = 0; t < w.T.length; t += 3) {
      const a = w.T[t], b = w.T[t + 1], c = w.T[t + 2];
      if (a >= n || b >= n || c >= n || (X[b] - X[a]) * (Y[c] - Y[a]) - (Y[b] - Y[a]) * (X[c] - X[a]) < 1e-10) continue;
      const cx = (x[a] + x[b] + x[c]) / 3, cy = (y[a] + y[b] + y[c]) / 3;
      if (rings.some((r) => insideRing(r, cx, cy))) inn.push(a, b, c); else if (around) out.push(a, b, c);
    }
    rim = out.length / 3;
    tris = [...out, ...inn];
    for (let t = 0; t < tris.length; t += 3) for (let i = 0; i < 3; i++) for (const j of [tris[t + ((i + 1) % 3)], tris[t + ((i + 2) % 3)]]) if (!kin[tris[t + i]].includes(j)) kin[tris[t + i]].push(j);
  }
  const shape: NetShape = { x, y, own, mid, tris: Uint32Array.from(tris), rim, kin };
  if (!kept) { kept = new Map(); shapes.set(net, kept); }
  kept.set(key, shape);
  return shape;
}
