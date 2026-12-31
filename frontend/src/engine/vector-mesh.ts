// A Mesh, a Warp or a Distort on a Vector drawing. The points and handles of its paths are bent, and the lines are drawn along them afterwards,
// so an outline stays one curve with the width it has, at any size. A picture of the drawing bent in small triangles
// would stretch the line along with the rest. Text, pictures and live groups have no points to bend: a drawing with one
// of those bends as a picture (mesh-draw.ts).
import { cornered } from '@formai/vector/engine/corners';
import { bezSub, isLineSeg, pathBounds, segLength, segments } from '@formai/vector/engine/geometry';
import type { Anchor, LayerNode, PathData, PathNode, Rect, StrokeNode, VNode } from '@formai/vector/engine/types';
import type { Carry } from './mesh-draw';
import type { Content } from './types';
import { bends, opens, paintsBy } from './vector-bones';

const plains = new WeakMap<LayerNode[], boolean>();
const plain = (n: VNode): boolean => !!n.hidden || ((bends(n) || (opens(n) && n.children.every(plain))) && (!n.mask || plain(n.mask.art)));

/** Whether all that a Vector block shows, on every one of its drawings, is paths and lines. */
export const bendsPaths = (c: Content): boolean => c.kind === 'vector' && !!c.vec && c.vec.frames.every(({ layers }) => {
  let all = plains.get(layers);
  if (all === undefined) { all = layers.every(plain); plains.set(layers, all); }
  return all;
});

/** One side of a path is never cut into more parts than this. */
const PARTS = 64;

function pathOn(d: PathData, by: Carry): PathData {
  const q = [0, 0, 0, 0, 0, 0];
  return cornered(d).map((sub) => {
    const own: Anchor[] = sub.pts.map((a) => ({ ix: a.ix, iy: a.iy, x: a.x, y: a.y, ox: a.ox, oy: a.oy, ...(a.smooth ? { smooth: true } : {}) })), added: Anchor[][] = own.map(() => []);
    segments(sub).forEach((s, i) => {
      const n = Math.max(1, Math.min(PARTS, Math.ceil(segLength(s) / by.piece))), next = own[(i + 1) % own.length], straight = isLineSeg(s);
      // a straight side gets handles of its own, so that it can bow
      const on = (t: number): { x: number; y: number } => ({ x: s[0].x + (s[3].x - s[0].x) * t, y: s[0].y + (s[3].y - s[0].y) * t });
      let last = own[i];
      for (let k = 0; k < n; k++) {
        const [, h0, h1, end] = straight ? [s[0], on((k + 1 / 3) / n), on((k + 2 / 3) / n), on((k + 1) / n)] : bezSub(s, k / n, (k + 1) / n);
        last.ox = h0.x; last.oy = h0.y;
        if (k === n - 1) { next.ix = h1.x; next.iy = h1.y; break; }
        last = { ix: h1.x, iy: h1.y, x: end.x, y: end.y, ox: end.x, oy: end.y, smooth: true };
        added[i].push(last);
      }
    });
    // the handles go as the picture is turned and stretched at their point, so what is smooth stays smooth
    const pts = own.flatMap((a, i) => [a, ...added[i]]);
    for (const a of pts) {
      by.to(a.x, a.y, q);
      const ix = a.ix - a.x, iy = a.iy - a.y, ox = a.ox - a.x, oy = a.oy - a.y;
      a.x = q[0]; a.y = q[1];
      a.ix = q[0] + q[2] * ix + q[4] * iy; a.iy = q[1] + q[3] * ix + q[5] * iy;
      a.ox = q[0] + q[2] * ox + q[4] * oy; a.oy = q[1] + q[3] * ox + q[5] * oy;
    }
    return { pts, closed: sub.closed };
  });
}

function lineOn(n: StrokeNode, by: Carry): number[] {
  const src = n.pts, m = Math.floor(src.length / 3), out: number[] = [], q = [0, 0, 0, 0, 0, 0];
  for (let i = 0; i < m; i++) {
    const a = i * 3, b = ((i + 1) % m) * 3, last = i === m - 1 && !n.closed, dx = src[b] - src[a], dy = src[b + 1] - src[a + 1], cuts = last ? 1 : Math.max(1, Math.min(PARTS, Math.ceil(Math.hypot(dx, dy) / by.piece)));
    for (let k = 0; k < cuts; k++) { const t = k / cuts; by.to(src[a] + dx * t, src[a + 1] + dy * t, q); out.push(q[0], q[1], src[a + 2] + (src[b + 2] - src[a + 2]) * t); }
  }
  return out;
}

const shownAs = new WeakMap<LayerNode[], { sig: string; out: LayerNode[] }>();

/** The layers of a drawing as its Mesh, or a Warp or Distort, bends them. `box`: what a shape takes up at rest. */
export function meshLayers(layers: LayerNode[], by: Carry, box: (n: VNode) => Rect): LayerNode[] {
  const was = shownAs.get(layers), sig = by.only ? `${by.sig}!` : by.sig;
  if (was && was.sig === sig) return was.out;
  // gradients and patterns go with the middle of their shape
  const mid = (b: () => Rect) => (): [number, number, number, number, number, number] => { const { x, y, w, h } = b(), q = [0, 0, 0, 0, 0, 0], u = x + w / 2, v = y + h / 2; by.to(u, v, q); return [q[2], q[3], q[4], q[5], q[0] - q[2] * u - q[4] * v, q[1] - q[3] * u - q[5] * v]; };
  // whether a shape is bent at all goes by its path, not by how wide the line on it is
  const lies = (n: VNode): Rect => {
    if (n.kind === 'path') return pathBounds(n.d);
    if (n.kind === 'compound') return pathBounds(n.children.flatMap((p) => p.d));
    if (n.kind !== 'stroke') return box(n);
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let i = 0; i < n.pts.length; i += 3) { x0 = Math.min(x0, n.pts[i]); x1 = Math.max(x1, n.pts[i]); y0 = Math.min(y0, n.pts[i + 1]); y1 = Math.max(y1, n.pts[i + 1]); }
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  };
  const bend = (n: VNode, within = false): VNode => {
    if (n.hidden) return n;
    if (by.on && !within && !opens(n) && !by.on(lies(n))) return by.only ? { ...n, hidden: true } : n;
    let m = n;
    if (opens(n)) m = { ...n, children: n.children.map((x) => bend(x, within)) };
    else if (n.kind === 'path') { const { live: _live, ...rest } = n, b = (): Rect => pathBounds(n.d); m = { ...rest, d: pathOn(n.d, by), ap: paintsBy(n.ap, b, mid(b)) }; }
    else if (n.kind === 'stroke') { const { ids: _ids, ...rest } = n, b = (): Rect => box(n); m = { ...rest, pts: lineOn(n, by), ap: paintsBy(n.ap, b, mid(b)) }; }
    else if (n.kind === 'compound') { const b = (): Rect => pathBounds(n.children.flatMap((p) => p.d)); m = { ...n, ap: paintsBy(n.ap, b, mid(b)), children: n.children.map((x) => bend(x, true) as PathNode) }; }
    return n.mask?.linked ? { ...m, mask: { ...n.mask, art: bend(n.mask.art, true) } } as VNode : m;
  };
  const out = layers.map((l) => bend(l) as LayerNode);
  shownAs.set(layers, { sig, out });
  return out;
}
