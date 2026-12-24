// The filled areas of a Toonz vector drawing. The file does not hold their outlines: it holds every crossing of its
// lines, the branches at each one in turning order, and the color of the side each branch leads. Walking from branch to
// branch, always taking the next one round, gives each area. Pure; no DOM.
import type { PliImage, PliStroke } from './pli';

/** Part of line `stroke` from `a` to `b` (0 to 1, backward when a > b); `line` stands in for a line that only closes a gap. */
export interface RegionEdge { stroke: number; a: number; b: number; line?: [number, number, number, number] }
export interface Region { style: number; edges: RegionEdge[]; holes: Region[]; poly: number[]; area: number; box: [number, number, number, number] }

const quad = (p: number[], i: number, t: number, k: number): number => {
  const u = 1 - t;
  return u * u * p[i + k] + 2 * u * t * p[i + 3 + k] + t * t * p[i + 6 + k];
};

/** Which quadratic of the line `w` falls in, and where in it: every quadratic takes an equal share. */
export function chunkAt(s: PliStroke, w: number): { i: number; t: number } {
  const n = (s.pts.length / 3 - 1) / 2, x = Math.max(0, Math.min(1, w)) * n, i = Math.min(n - 1, Math.floor(x));
  return { i, t: x - i };
}

export function pointAt(s: PliStroke, w: number): [number, number] {
  if (s.pts.length < 9) return [s.pts[0], s.pts[1]];
  const { i, t } = chunkAt(s, w);
  return [quad(s.pts, i * 6, t, 0), quad(s.pts, i * 6, t, 1)];
}

interface Node { stroke: number; w: number; out: boolean; style: number; at: number; next: Node | null; seen: boolean; line?: [number, number, number, number] }

/** Points along an edge, its first one left out. */
function sample(img: PliImage, e: RegionEdge, into: number[]): void {
  if (e.line) { into.push(e.line[2], e.line[3]); return; }
  const s = img.strokes[e.stroke], n = (s.pts.length / 3 - 1) / 2, steps = Math.max(2, Math.ceil(Math.abs(e.b - e.a) * n * 4));
  for (let k = 1; k <= steps; k++) { const [x, y] = pointAt(s, e.a + ((e.b - e.a) * k) / steps); into.push(x, y); }
}

function areaOf(p: number[]): number {
  let a = 0;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) a += (p[i + 1] + p[j + 1]) * (p[j] - p[i]);
  return a / 2;
}

function inside(p: number[], x: number, y: number): boolean {
  let hit = false;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
    if ((p[i + 1] > y) !== (p[j + 1] > y) && x < ((p[j] - p[i]) * (y - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) hit = !hit;
  }
  return hit;
}

function contains(a: Region, b: Region): boolean {
  if (b.area >= a.area || b.box[0] < a.box[0] - 0.5 || b.box[1] < a.box[1] - 0.5 || b.box[2] > a.box[2] + 0.5 || b.box[3] > a.box[3] + 0.5) return false;
  let on = 0, n = 0;
  // points shared with the outer outline fall on either side of it, so most of them decide
  for (let i = 0; i < b.poly.length; i += 2) { n++; if (inside(a.poly, b.poly[i], b.poly[i + 1])) on++; }
  return on * 2 > n;
}

/** Every area of the drawing, each with the areas right inside it as `holes`; only the outermost are listed. */
export function regionsOf(img: PliImage): Region[] {
  const { branches: v, strokes } = img;
  if (!v.length) return [];
  const all: Node[] = v.map((b) => ({ stroke: b.stroke, w: b.w, out: b.out, style: b.style, at: b.inter, next: null, seen: false }));
  v.forEach((b, i) => { if (b.next < v.length && b.next !== i) { all[i].next = all[b.next]; all[b.next].next = all[i]; } });

  // a line with a negative number closes a gap: straight between the two crossings that name it at its ends
  const place = new Map<number, [number, number]>();
  for (const b of all) if (b.stroke >= 0 && strokes[b.stroke] && !place.has(b.at)) place.set(b.at, pointAt(strokes[b.stroke], b.w));
  const gaps = new Map<number, Node[]>();
  for (const b of all) if (b.stroke < 0) { const l = gaps.get(b.stroke) ?? []; l.push(b); gaps.set(b.stroke, l); }
  for (const l of gaps.values()) {
    const s = l.find((b) => b.w === 0), e = l.find((b) => b.w === 1), p = s && place.get(s.at), q = e && place.get(e.at);
    for (const b of l) if (p && q) b.line = [p[0], p[1], q[0], q[1]]; else { if (b.next) b.next.next = null; b.next = null; }
  }
  for (const b of all) if (b.stroke >= strokes.length) { if (b.next) b.next.next = null; b.next = null; }

  // a branch whose far end was not written goes to the nearest crossing of the same line, the other way round
  const byStroke = new Map<number, Node[]>();
  for (const b of all) { const l = byStroke.get(b.stroke) ?? []; l.push(b); byStroke.set(b.stroke, l); }
  for (const b of all) {
    if (b.next || (b.stroke < 0 && !b.line) || b.stroke >= strokes.length) continue;
    let best: Node | null = null, d = Infinity;
    for (const o of byStroke.get(b.stroke) ?? []) {
      const gap = (b.out ? 1 : -1) * (o.w - b.w);
      if (o !== b && !o.next && o.out !== b.out && gap > 0 && gap < d) { d = gap; best = o; }
    }
    if (best) { b.next = best; best.next = b; }
  }

  const ring = new Map<number, Node[]>();
  for (const b of all) { const l = ring.get(b.at) ?? []; l.push(b); ring.set(b.at, l); }
  // dead ends enclose nothing: a crossing with one way on is cut off, and so on back along the line
  const live = new Map<number, number>();
  for (const [at, l] of ring) live.set(at, l.filter((b) => b.next).length);
  const ends = [...ring.keys()].filter((at) => live.get(at) === 1);
  while (ends.length) {
    const at = ends.pop()!, b = ring.get(at)!.find((x) => x.next);
    if (!b?.next || live.get(at) !== 1) continue;
    const far = b.next;
    b.next = far.next = null;
    live.set(at, 0);
    live.set(far.at, (live.get(far.at) ?? 1) - 1);
    if (live.get(far.at) === 1) ends.push(far.at);
  }

  const place2 = new Map<Node, number>();
  for (const l of ring.values()) l.forEach((b, i) => place2.set(b, i));
  const found: Region[] = [];
  for (const start of all) {
    if (!start.next || start.seen) continue;
    const edges: RegionEdge[] = [];
    let style = 0, b = start, closed = false;
    while (!b.seen) {
      b.seen = true;
      const l = ring.get(b.at)!;
      let i = place2.get(b)!;
      do i = (i + 1) % l.length; while (!l[i].next);
      const go = l[i], far = go.next!;
      if (go.style) style = go.style;
      edges.push({ stroke: go.stroke, a: go.w, b: far.w, ...(go.line ? { line: go.w === 0 ? go.line : [go.line[2], go.line[3], go.line[0], go.line[1]] as [number, number, number, number] } : {}) });
      if (far === start) { closed = true; break; }
      b = far;
    }
    if (!closed) continue;
    const poly: number[] = [];
    for (const e of edges) sample(img, e, poly);
    const area = areaOf(poly);
    if (area <= 0.05) continue;   // the outside of the drawing runs the other way
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let i = 0; i < poly.length; i += 2) { x0 = Math.min(x0, poly[i]); x1 = Math.max(x1, poly[i]); y0 = Math.min(y0, poly[i + 1]); y1 = Math.max(y1, poly[i + 1]); }
    found.push({ style, edges, holes: [], poly, area, box: [x0, y0, x1, y1] });
  }

  // each area goes into the smallest one of its own group that holds it
  found.sort((a, b) => b.area - a.area);
  const top: Region[] = [];
  const own = (r: Region): string => { const e = r.edges.find((x) => x.stroke >= 0); return e ? strokes[e.stroke].group.join('.') : ''; };
  const names = found.map(own);
  found.forEach((r, i) => {
    let into: Region | null = null;
    for (let k = i - 1; k >= 0; k--) if (names[k] === names[i] && contains(found[k], r)) { into = found[k]; break; }
    (into ? into.holes : top).push(r);
  });
  return top;
}
