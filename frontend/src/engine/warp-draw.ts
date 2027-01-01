// Warp mesh and Distort drawing for a content's surface. A content is drawn flat (in its own space, the
// movie's pixels) and then re-projected: a Distort moves the 4 corners (a projective map), a Warp moves a
// grid of control points (a Catmull-Rom surface through them). Both become a triangle list, drawn as
// affine-textured triangles on a 2D canvas; `warpQuads` hands the same list to any other drawer (the GPU path).
// Offsets are in content-space pixels, applied before the content's move / scale / rotation. Pure, no DOM.
import type { Animated } from './keys';
import { canvasOf } from './canvas';
import type { Content, Movie } from './types';
import { layoutText } from './text-layout';

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export const WARP_MIN = 2;
export const WARP_MAX = 6;
export const WARP_DEFAULT = 4;

/** Channel id of a Warp node's offset ('x' or 'y'); rows and columns count from 0. */
export const warpId = (row: number, col: number, axis: 'x' | 'y'): string => `n${row}${col}${axis}`;
export const DISTORT_IDS = ['tlx', 'tly', 'trx', 'try', 'brx', 'bry', 'blx', 'bly'];

export function warpActive(a: Animated): boolean {
  return !!a.warp || !!a.distort;
}

/** Mesh lines on a Warp or Distort: their colour ('#rrggbb') and how many cells fit across the box's longer side. */
export interface MeshLines { color: string; count: number }

export const MESH_LINES_DEFAULT = 32;

/** A lane's Mesh lines (options `lines`, the colour, and `lineCount`), or null when they are off. */
export function meshLinesOf(lane: { options: Record<string, string | number | boolean> } | null | undefined): MeshLines | null {
  const c = lane?.options.lines;
  if (typeof c !== 'string' || !/^#[0-9a-f]{6}$/i.test(c)) return null;
  const n = lane?.options.lineCount;
  return { color: c, count: typeof n === 'number' && n >= 4 && n <= 128 ? Math.round(n) : MESH_LINES_DEFAULT };
}

/** The box a Warp or Distort lane was made on (options bx, by, bw, bh, content-space px); null for an older lane, which covers the whole rectangle. */
export function laneBox(lane: { options: Record<string, string | number | boolean> } | null | undefined): Rect | null {
  const o = lane?.options;
  if (!o) return null;
  const x = o.bx, y = o.by, w = o.bw, h = o.bh;
  if (typeof x !== 'number' || typeof y !== 'number' || typeof w !== 'number' || typeof h !== 'number') return null;
  return Number.isFinite(x) && Number.isFinite(y) && w >= 1 && h >= 1 ? { x, y, w, h } : null;
}

/** A block without its Warp and Distort: the drawing they find. */
export const unwarped = (c: Content): Content => (c.keys?.some((l) => l.kind === 'warp' || l.kind === 'distort') ? { ...c, keys: c.keys.filter((l) => l.kind !== 'warp' && l.kind !== 'distort') } : c);

/** The lane options that hold a box. */
export function boxOptions(r: Rect): { bx: number; by: number; bw: number; bh: number } {
  return { bx: r.x, by: r.y, bw: r.w, bh: r.h };
}

const sameRect = (a: Rect, b: Rect): boolean => a === b || (a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h);

/** The part of `outer` the Warp or Distort bends: the lane's box clipped to it, else all of it. */
export function bentRect(a: Animated, outer: Rect): Rect {
  const b = a.wbox;
  if (!b || sameRect(b, outer)) return outer;
  const x0 = Math.max(b.x, outer.x), y0 = Math.max(b.y, outer.y);
  const x1 = Math.min(b.x + b.w, outer.x + outer.w), y1 = Math.min(b.y + b.h, outer.y + outer.h);
  return x1 - x0 >= 1 && y1 - y0 >= 1 ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : outer;
}

/** Catmull-Rom weights of the 4 neighbours at fraction t. */
function cr(t: number, w: number[]): void {
  const t2 = t * t, t3 = t2 * t;
  w[0] = -0.5 * t3 + t2 - 0.5 * t;
  w[1] = 1.5 * t3 - 2.5 * t2 + 1;
  w[2] = -1.5 * t3 + 2 * t2 + 0.5 * t;
  w[3] = 0.5 * t3 - 0.5 * t2;
}

const WU = [0, 0, 0, 0];
const WV = [0, 0, 0, 0];

/** Offset of the Warp mesh at (u, v) in 0..1 across the content; n nodes across, `rows` down (default n). */
export function meshOffset(n: number, dx: number[], dy: number[], u: number, v: number, out: number[], linear = false, rows = n): void {
  const gu = Math.min(Math.max(u, 0), 1) * (n - 1), gv = Math.min(Math.max(v, 0), 1) * (rows - 1);
  const i = Math.min(Math.floor(gu), n - 2), j = Math.min(Math.floor(gv), rows - 2);
  if (linear) {
    const fu = gu - i, fv = gv - j, k = j * n + i;
    const w00 = (1 - fu) * (1 - fv), w10 = fu * (1 - fv), w01 = (1 - fu) * fv, w11 = fu * fv;
    out[0] = w00 * dx[k] + w10 * dx[k + 1] + w01 * dx[k + n] + w11 * dx[k + n + 1];
    out[1] = w00 * dy[k] + w10 * dy[k + 1] + w01 * dy[k + n] + w11 * dy[k + n + 1];
    return;
  }
  cr(gu - i, WU);
  cr(gv - j, WV);
  let ox = 0, oy = 0;
  for (let b = 0; b < 4; b++) {
    const r = Math.min(rows - 1, Math.max(0, j - 1 + b));
    for (let a = 0; a < 4; a++) {
      const col = Math.min(n - 1, Math.max(0, i - 1 + a));
      const k = r * n + col, wt = WU[a] * WV[b];
      ox += wt * dx[k];
      oy += wt * dy[k];
    }
  }
  out[0] = ox;
  out[1] = oy;
}

/** Projective map of the unit square onto the corner quad tl, tr, br, bl. Returns a function of (u, v). */
function homography(p: number[]): (u: number, v: number, out: number[]) => void {
  const [x0, y0, x1, y1, x2, y2, x3, y3] = p;
  const dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3;
  const dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3;
  let g = 0, h = 0;
  const den = dx1 * dy2 - dy1 * dx2;
  if ((dx3 !== 0 || dy3 !== 0) && Math.abs(den) > 1e-9) {
    g = (dx3 * dy2 - dy3 * dx2) / den;
    h = (dx1 * dy3 - dy1 * dx3) / den;
  }
  const a = x1 - x0 + g * x1, b = x3 - x0 + h * x3, d = y1 - y0 + g * y1, e = y3 - y0 + h * y3;
  return (u, v, out) => {
    const w = g * u + h * v + 1;
    const k = Math.abs(w) < 1e-9 ? 1e-9 : w;
    out[0] = (a * u + b * v + x0) / k;
    out[1] = (d * u + e * v + y0) / k;
  };
}

/** Content-space point at (u, v) once the Distort or Warp is applied. */
export function warpPoint(a: Animated, r: Rect, u: number, v: number, out: number[]): void {
  const b = bentRect(a, r);
  if (b !== r) {
    // (u, v) are shares of `r`: taken to the lane's box, and a point outside that box stays where it is
    const px = r.x + u * r.w, py = r.y + v * r.h;
    const e = 1e-6;
    if (px < b.x - e || py < b.y - e || px > b.x + b.w + e || py > b.y + b.h + e) { out[0] = px; out[1] = py; return; }
    u = (px - b.x) / b.w;
    v = (py - b.y) / b.h;
    r = b;
  }
  if (a.distort) {
    const o = a.distort;
    if (a.bilinear) {
      // straight edges, no perspective: the four corners blended bilinearly
      const x0 = r.x + o[0], y0 = r.y + o[1], x1 = r.x + r.w + o[2], y1 = r.y + o[3], x2 = r.x + r.w + o[4], y2 = r.y + r.h + o[5], x3 = r.x + o[6], y3 = r.y + r.h + o[7];
      out[0] = (1 - v) * ((1 - u) * x0 + u * x1) + v * ((1 - u) * x3 + u * x2);
      out[1] = (1 - v) * ((1 - u) * y0 + u * y1) + v * ((1 - u) * y3 + u * y2);
      return;
    }
    homography([r.x + o[0], r.y + o[1], r.x + r.w + o[2], r.y + o[3], r.x + r.w + o[4], r.y + r.h + o[5], r.x + o[6], r.y + r.h + o[7]])(u, v, out);
    return;
  }
  if (a.warp) {
    meshOffset(a.warp.n, a.warp.dx, a.warp.dy, u, v, out, a.bilinear === true, a.warp.rows ?? a.warp.n);
    out[0] += r.x + u * r.w;
    out[1] += r.y + v * r.h;
    return;
  }
  out[0] = r.x + u * r.w;
  out[1] = r.y + v * r.h;
}

/** The part of content space a Warp or Distort may cover: the picture's own rectangle, else the drawing's canvas (a lane's own box sits inside it, bentRect). */
export interface Rect { x: number; y: number; w: number; h: number }

export function contentRect(c: Content, movie: Movie): Rect {
  const asset = (c.kind === 'image' || c.kind === 'video') && c.asset ? movie.assets[c.asset] : undefined;
  if (asset) return { x: (movie.width - asset.width) / 2, y: (movie.height - asset.height) / 2, w: asset.width, h: asset.height };
  if (c.kind === 'text' && c.text) {
    // the measured box the renderer draws text into (Renderer.textBox: same font, alignment anchors and padding),
    // so the mesh covers every glyph instead of a width guessed from the character count
    return layoutText(c.text, movie).box;
  }
  return canvasOf(c, movie);
}

/** A matrix applied after the content's own transform (its parents and the camera, set by the renderer around a draw, engine/transform.ts). */
let stagePost: [number, number, number, number, number, number] | null = null;
let stagePostInv: [number, number, number, number, number, number] | null = null;

export function setStagePost(m: [number, number, number, number, number, number] | null): void {
  stagePost = m;
  stagePostInv = null;
  if (!m) return;
  const det = m[0] * m[3] - m[1] * m[2];
  if (Math.abs(det) < 1e-12) return;
  const a = m[3] / det, b = -m[1] / det, c = -m[2] / det, d = m[0] / det;
  stagePostInv = [a, b, c, d, -(a * m[4] + c * m[5]), -(b * m[4] + d * m[5])];
}

/** Content space to Stage space (movie pixels): the content's move, scale, flip and rotation around the movie centre. */
export function localToStage(a: Animated, w: number, h: number, x: number, y: number, out: number[]): void {
  const sx = a.scaleX * (a.flipH ? -1 : 1), sy = a.scaleY * (a.flipV ? -1 : 1);
  const r = (a.rotation * Math.PI) / 180, cos = Math.cos(r), sin = Math.sin(r);
  const cx = w / 2 + (a.px ?? 0), cy = h / 2 + (a.py ?? 0);
  // scale, then skew, then turn, as ownMatrix does (engine/transform.ts)
  const kx = a.skewX ? Math.tan((a.skewX * Math.PI) / 180) : 0, ky = a.skewY ? Math.tan((a.skewY * Math.PI) / 180) : 0;
  const ux = (x - cx) * sx, uy = (y - cy) * sy;
  const px = ux + kx * uy, py = uy + ky * ux;
  out[0] = cx + a.x + px * cos - py * sin;
  out[1] = cy + a.y + px * sin + py * cos;
  const m = stagePost;
  if (m) { const ox = out[0], oy = out[1]; out[0] = m[0] * ox + m[2] * oy + m[4]; out[1] = m[1] * ox + m[3] * oy + m[5]; }
}

/** Stage space back to content space (before the Distort or Warp). */
export function stageToLocal(a: Animated, w: number, h: number, x: number, y: number, out: number[]): void {
  const sx = a.scaleX * (a.flipH ? -1 : 1) || 1e-6, sy = a.scaleY * (a.flipV ? -1 : 1) || 1e-6;
  const r = (a.rotation * Math.PI) / 180, cos = Math.cos(r), sin = Math.sin(r);
  const cx = w / 2 + (a.px ?? 0), cy = h / 2 + (a.py ?? 0);
  const iv = stagePostInv;
  if (iv) { const ix = x, iy = y; x = iv[0] * ix + iv[2] * iy + iv[4]; y = iv[1] * ix + iv[3] * iy + iv[5]; }
  const qx = x - cx - a.x, qy = y - cy - a.y;
  const kx = a.skewX ? Math.tan((a.skewX * Math.PI) / 180) : 0, ky = a.skewY ? Math.tan((a.skewY * Math.PI) / 180) : 0;
  // turn back, take the skew off, then the scale
  const rx = qx * cos + qy * sin, ry = -qx * sin + qy * cos;
  const det = 1 - kx * ky || 1e-6;
  out[0] = cx + (rx - kx * ry) / det / sx;
  out[1] = cy + (ry - ky * rx) / det / sy;
}

const scratch = new Map<string, Float32Array>();

/** A reused Float32Array of at least `n` numbers, returned as a view of exactly `n` (the list is consumed before the next call). */
export function grab(slot: string, n: number): Float32Array {
  let b = scratch.get(slot);
  if (!b || b.length < n) { b = new Float32Array(Math.max(n, 1024)); scratch.set(slot, b); }
  return b.subarray(0, n);
}

/** How finely a bend is cut: `off`, how far a flat piece may lie off it, in pixels of the movie, and `most`, how many triangles it takes for that. */
export interface Care { off: number; most: number }
const FINEST: Care = { off: 0.3, most: 5200 };
/** For a movie shown `seen` times its size. `quick`: on a 2D canvas that has to keep up with a hand, where every triangle is drawn by itself. */
export const careFor = (seen: number, quick: boolean): Care => ({ off: Math.min(3, Math.max(FINEST.off, 0.35 / (seen || 1))), most: quick ? 3600 : FINEST.most });

/** Grid steps per side for a bend that is nearly straight, and how many of them go together so that a step ends on every line of nodes. */
function steps(a: Animated): { g: number; of: number } {
  if (a.distort) return { g: 12, of: 1 };
  const p = (a.warp?.n ?? 2) - 1, q = (a.warp?.rows ?? a.warp?.n ?? 2) - 1;
  let of = Math.max(p, q);
  while (of % p || of % q) of += Math.max(p, q);
  return { g: of * Math.max(of > 8 ? 1 : 2, Math.round(16 / of)), of };
}

/** Where the corners of a grid over the lane's box go on the Stage, x and y for each; `past`: how far the box now reaches out over what lies beside it. */
interface Laid { g: number; pts: Float32Array; past: number }

function layGrid(a: Animated, w: number, h: number, rect: Rect, g: number): Laid {
  const pts = grab('pts', (g + 1) * (g + 1) * 2), o = [0, 0], s = [0, 0];
  let past = 0;
  for (let j = 0, k = 0; j <= g; j++) {
    for (let i = 0; i <= g; i++) {
      warpPoint(a, rect, i / g, j / g, o);
      past = Math.max(past, rect.x - o[0], rect.y - o[1], o[0] - rect.x - rect.w, o[1] - rect.y - rect.h);
      localToStage(a, w, h, o[0], o[1], s);
      pts[k++] = s[0];
      pts[k++] = s[1];
    }
  }
  return { g, pts, past };
}

/** How far the flat pieces of a grid lie off the bend between its corners. A bilinear Warp is broken at its lines of nodes: that is no bend. */
function bowOf(a: Animated, { g, pts }: Laid): number {
  const m = (g + 1) * 2, up = a.bilinear && a.warp ? g / (a.warp.n - 1) : 0, down = a.bilinear && a.warp ? g / ((a.warp.rows ?? a.warp.n) - 1) : 0;
  const apart = (p: number, q: number, r: number, s: number): number => Math.hypot(pts[p] - pts[q] - pts[r] + pts[s], pts[p + 1] - pts[q + 1] - pts[r + 1] + pts[s + 1]);
  let most = 0;
  for (let j = 0; j <= g; j++) {
    for (let i = 0; i <= g; i++) {
      const k = j * m + i * 2;
      if (i && i < g && !(up && i % up === 0)) most = Math.max(most, apart(k - 2, k, k, k + 2) / 8);
      if (j && j < g && !(down && j % down === 0)) most = Math.max(most, apart(k - m, k, k, k + m) / 8);
      if (i < g && j < g) most = Math.max(most, apart(k, k + 2, k + m, k + m + 2) / 4);
    }
  }
  return most;
}

/** The grid a Warp or Distort is drawn with: as many steps as it is sharp, so that an outline it bends shows no corners. */
export function bentGrid(a: Animated, w: number, h: number, rect: Rect, { off, most }: Care = FINEST): Laid {
  const { g, of } = steps(a), first = layGrid(a, w, h, rect, g), bow = bowOf(a, first);
  const need = bow > off ? Math.min(Math.ceil((g * Math.sqrt(bow / off)) / of), Math.floor(Math.sqrt(most / 2) / of)) * of : g;
  return need > g ? layGrid(a, w, h, rect, need) : first;
}

/** Whether a shape with this box belongs to what is bent: more of it lies in the box of the bend than beside it, or it fills most of that. One drawn next to the box may reach into it. */
export function liesIn(r: Rect, box: Rect): boolean {
  // a line that runs level or upright has no width or height
  const w = Math.max(r.w, 1e-3), h = Math.max(r.h, 1e-3), x = Math.min(r.x + w, box.x + box.w) - Math.max(r.x, box.x), y = Math.min(r.y + h, box.y + box.h) - Math.max(r.y, box.y);
  return x > 0 && y > 0 && x * y > 0.5 * Math.min(w * h, box.w * box.h);
}

/** The parts of `outer` around a rectangle that lies in it: above, below, left and right. */
export function bandsOf(rect: Rect, outer: Rect): Rect[] {
  const ox1 = outer.x + outer.w, oy1 = outer.y + outer.h, rx1 = rect.x + rect.w, ry1 = rect.y + rect.h;
  return [
    { x: outer.x, y: outer.y, w: outer.w, h: rect.y - outer.y },
    { x: outer.x, y: ry1, w: outer.w, h: oy1 - ry1 },
    { x: outer.x, y: rect.y, w: rect.x - outer.x, h: rect.h },
    { x: rx1, y: rect.y, w: ox1 - rx1, h: rect.h },
  ].filter((b) => b.w > 0 && b.h > 0);
}

/**
 * The triangles of the warped content: 12 numbers each, the source corners (x, y) x3 in content space
 * of `outer` (default the whole w x h movie frame; contentRect gives a picture's own) and then the destination
 * corners x3 in Stage space (movie pixels, the content's move / scale / rotation already applied). The mesh
 * covers the lane's box (bentRect); the rest of `outer` comes first, unbent, and in a sheet of its own where the box now
 * reaches out over it. Empty when neither warped nor distorted.
 */
export function warpQuads(a: Animated, w: number, h: number, outer: Rect = { x: 0, y: 0, w, h }, care: Care = FINEST): Quads {
  if (!warpActive(a)) return new Float32Array(0);
  const rect = bentRect(a, outer);
  const { g, pts: ptsD, past } = bentGrid(a, w, h, rect, care), s = [0, 0];
  if (a.spill && rect !== outer && past > 0.01) return spillQuads(a, w, h, outer, rect, g);
  // the parts of `outer` around the lane's box, drawn as they are: 4 bands of 2 triangles
  const bands = bandsOf(rect, outer);
  const out: Quads = grab('quads', (g * g + bands.length) * 2 * 12);
  if (bands.length && past > 0.01) out.sheets = [0, bands.length * 2];
  let p = 0;
  for (const b of bands) {
    const cs = [[b.x, b.y], [b.x + b.w, b.y], [b.x + b.w, b.y + b.h], [b.x, b.y + b.h]];
    const ds = cs.map(([x, y]) => { localToStage(a, w, h, x, y, s); return [s[0], s[1]]; });
    for (const [i0, i1, i2] of [[0, 1, 3], [1, 2, 3]]) {
      for (const i of [i0, i1, i2]) { out[p++] = cs[i][0]; out[p++] = cs[i][1]; }
      for (const i of [i0, i1, i2]) { out[p++] = ds[i][0]; out[p++] = ds[i][1]; }
    }
  }
  const corner = (i: number, j: number): void => { out[p++] = rect.x + (i / g) * rect.w; out[p++] = rect.y + (j / g) * rect.h; };
  const dest = (i: number, j: number): void => { const k = (j * (g + 1) + i) * 2; out[p++] = ptsD[k]; out[p++] = ptsD[k + 1]; };
  const tri = (i0: number, j0: number, i1: number, j1: number, i2: number, j2: number): void => {
    corner(i0, j0); corner(i1, j1); corner(i2, j2);
    dest(i0, j0); dest(i1, j1); dest(i2, j2);
  };
  for (let j = 0; j < g; j++) {
    for (let i = 0; i < g; i++) {
      tri(i, j, i + 1, j, i, j + 1);
      tri(i + 1, j, i + 1, j + 1, i, j + 1);
    }
  }
  return out;
}

/** Into how many steps the picture beside a box is cut where it goes along with its edge. */
const BESIDE = 11;

/**
 * The triangles of a picture that is drawn on across the edge of the lane's box. Cut off there, what lies on the edge would be
 * torn in two: here what is beside the box goes along with the nearest place of its edge, the less the farther off it lies.
 */
function spillQuads(a: Animated, w: number, h: number, outer: Rect, rect: Rect, g: number): Quads {
  const o = [0, 0], q = [0, 0], s = [0, 0], x1 = rect.x + rect.w, y1 = rect.y + rect.h, size = Math.max(rect.w, rect.h), inset = size * 1e-3;
  const moved = (x: number, y: number, out: number[]): void => { warpPoint(a, rect, (x - rect.x) / rect.w, (y - rect.y) / rect.h, out); out[0] -= x; out[1] -= y; };
  let far = 0;
  for (let i = 0; i <= g; i++) for (const [x, y] of [[rect.x + (rect.w * i) / g, rect.y], [rect.x + (rect.w * i) / g, y1], [rect.x, rect.y + (rect.h * i) / g], [x1, rect.y + (rect.h * i) / g]]) { moved(x, y, o); far = Math.max(far, Math.hypot(o[0], o[1])); }
  const reach = Math.max(size / 4, 3 * far);
  // the lines of the grid: those of the box, some on both sides of it as far as it takes anything along, and the rim
  const lines = (lo: number, long: number, from: number, all: number): number[] => {
    const out: number[] = [], hi = lo + long, end = from + all;
    if (lo > from) { out.push(from); for (let i = BESIDE; i > 0; i--) { const v = lo - reach * (i / BESIDE) ** 1.5; if (v > from + 0.5) out.push(v); } }
    for (let i = 0; i <= g; i++) out.push(lo + (long * i) / g);
    if (hi < end) { for (let i = 1; i <= BESIDE; i++) { const v = hi + reach * (i / BESIDE) ** 1.5; if (v < end - 0.5) out.push(v); } out.push(end); }
    return out;
  };
  const xs = lines(rect.x, rect.w, outer.x, outer.w), ys = lines(rect.y, rect.h, outer.y, outer.h), n = xs.length, pts = new Float32Array(n * ys.length * 2);
  ys.forEach((y, j) => xs.forEach((x, i) => {
    const ex = Math.min(x1, Math.max(rect.x, x)), ey = Math.min(y1, Math.max(rect.y, y)), dx = x - ex, dy = y - ey, d = Math.hypot(dx, dy);
    moved(ex, ey, o);
    if (d > 0) {
      // it sets out as the bend does at the edge
      moved(ex - (dx / d) * inset, ey - (dy / d) * inset, q);
      const u = Math.min(1, d / reach), fade = 1 - u * u * (3 - 2 * u), on = d / (1 + (8 * d) / size) / inset;
      o[0] = (o[0] + (o[0] - q[0]) * on) * fade; o[1] = (o[1] + (o[1] - q[1]) * on) * fade;
    }
    localToStage(a, w, h, x + o[0], y + o[1], s);
    pts[(j * n + i) * 2] = s[0]; pts[(j * n + i) * 2 + 1] = s[1];
  }));
  const out: Quads = grab('quads', (n - 1) * (ys.length - 1) * 24), at = (i: number, j: number): boolean => xs[i] >= rect.x - 1e-6 && xs[i + 1] <= x1 + 1e-6 && ys[j] >= rect.y - 1e-6 && ys[j + 1] <= y1 + 1e-6;
  let p = 0;
  // what is beside the box first, so that it lies under what the box reaches out over
  for (const inside of [false, true]) for (let j = 0; j + 1 < ys.length; j++) for (let i = 0; i + 1 < n; i++) {
    if (at(i, j) !== inside) continue;
    for (const t of [[0, 0, 1, 0, 0, 1], [1, 0, 1, 1, 0, 1]]) {
      for (let k = 0; k < 6; k += 2) { out[p++] = xs[i + t[k]]; out[p++] = ys[j + t[k + 1]]; }
      for (let k = 0; k < 6; k += 2) { const e = ((j + t[k + 1]) * n + i + t[k]) * 2; out[p++] = pts[e]; out[p++] = pts[e + 1]; }
    }
  }
  return out;
}

/**
 * How much denser than the Stage a picture is drawn before these triangles bend it: as much as a part worth speaking of is
 * drawn larger, in two steps, so that the surface seldom changes its size. `seen`: how large the Stage is shown itself.
 */
export function sharpFor(t: Float32Array, seen: number, most: number): number {
  let all = 0, half = 0, full = 0;
  for (let p = 0; p + 11 < t.length; p += 12) {
    const ux = t[p + 2] - t[p], uy = t[p + 3] - t[p + 1], vx = t[p + 4] - t[p], vy = t[p + 5] - t[p + 1], det = ux * vy - uy * vx;
    if (Math.abs(det) < 1e-9) continue;
    const px = t[p + 8] - t[p + 6], py = t[p + 9] - t[p + 7], qx = t[p + 10] - t[p + 6], qy = t[p + 11] - t[p + 7];
    const a = (px * vy - qx * uy) / det, c = (qx * ux - px * vx) / det, b = (py * vy - qy * uy) / det, d = (qy * ux - py * vx) / det, sum = a * a + b * b + c * c + d * d, turn = a * d - b * c;
    const size = Math.abs(px * qy - py * qx), long = seen * Math.sqrt((sum + Math.sqrt(Math.max(0, sum * sum - 4 * turn * turn))) / 2);
    all += size;
    if (long > 1.3) half += size;
    if (long > 1.8) full += size;
  }
  return Math.min(most, full > 0.03 * all ? 2 : half > 0.03 * all ? 1.5 : 1);
}

/** A triangle list; `sheets`, on one that folds over itself, says at which triangle each layer of it starts, the lowest first. */
export type Quads = Float32Array & { sheets?: number[] };

/** `srcScale`: pixels per content pixel of the flat source when it was drawn below the view's scale (capped surfaces); default `scale`. `fx`, `fy`: the place in content space at its corner, (0, 0) unless given. */
export interface WarpView { scale: number; ox: number; oy: number; srcScale?: number; fx?: number; fy?: number; resample?: 'nearest' | 'high' }

/** The part of a block's own space that is drawn flat before it is bent: the movie's frame, and farther where its picture or what bends it (`reach`) lies past that. */
export function flatRect(c: Content, movie: Movie, a: Animated, reach: Rect | null = null): Rect {
  const { width: w, height: h } = movie;
  let x0 = 0, y0 = 0, x1 = w, y1 = h;
  for (const r of [contentRect(c, movie), a.wbox, reach]) if (r) { x0 = Math.min(x0, r.x); y0 = Math.min(y0, r.y); x1 = Math.max(x1, r.x + r.w); y1 = Math.max(y1, r.y + r.h); }
  // no farther than three frames on any side: past that all of it would lose too much detail
  x0 = Math.max(-3 * w, Math.floor(x0)); y0 = Math.max(-3 * h, Math.floor(y0)); x1 = Math.min(4 * w, Math.ceil(x1)); y1 = Math.min(4 * h, Math.ceil(y1));
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

/**
 * Draws `src` (the content rendered flat at `view.scale`, content space (fx, fy) at the surface's origin) warped
 * onto `ctx`. Each triangle is clipped a half pixel wider than itself so neighbours do not leave hairlines.
 * `quads` gives the triangles (mesh-draw.ts bentQuads knows the Mesh effect too).
 */
export function drawWarped(ctx: Ctx, src: CanvasImageSource, a: Animated, view: WarpView, w: number, h: number, rect?: Rect, quads: (a: Animated, w: number, h: number, outer?: Rect) => Quads = warpQuads): void {
  const lined = a.lines ? withMeshLines(src, a, view.srcScale ?? view.scale, rect ?? { x: 0, y: 0, w, h }, view.fx, view.fy) : src, t = quads(a, w, h, rect);
  drawTriangles(ctx, lined, t, a.resample && !view.resample ? { ...view, resample: a.resample } : view, t.sheets ?? null);
}

let linesCv: OffscreenCanvas | null = null;

/** The flat picture with the Mesh lines' square grid over the lane's box, kept to the picture's own pixels
 *  ('source-atop'), so the bend that follows carries the lines with it, on the Stage and in every export alike. */
export function withMeshLines(src: CanvasImageSource, a: Animated, ks: number, outer: Rect, fx = 0, fy = 0): CanvasImageSource {
  const ml = a.lines;
  const sw = (src as { width?: number }).width ?? 0, sh = (src as { height?: number }).height ?? 0;
  if (!ml || typeof OffscreenCanvas === 'undefined' || sw <= 0 || sh <= 0) return src;
  if (!linesCv) linesCv = new OffscreenCanvas(sw, sh);
  if (linesCv.width !== sw || linesCv.height !== sh) { linesCv.width = sw; linesCv.height = sh; }
  const lc = linesCv.getContext('2d') as OffscreenCanvasRenderingContext2D;
  lc.setTransform(1, 0, 0, 1, 0, 0);
  lc.globalAlpha = 1;
  lc.globalCompositeOperation = 'copy';
  lc.drawImage(src, 0, 0);
  const b = bentRect(a, outer);
  const step = Math.max(b.w, b.h) / ml.count;
  if (!(step > 0)) return linesCv;
  lc.globalCompositeOperation = 'source-atop';
  lc.strokeStyle = ml.color;
  lc.lineWidth = Math.max(1, 1.5 * ks);
  lc.setTransform(1, 0, 0, 1, -fx * ks, -fy * ks);
  lc.beginPath();
  const x0 = b.x * ks, y0 = b.y * ks, x1 = (b.x + b.w) * ks, y1 = (b.y + b.h) * ks;
  for (let x = b.x; x <= b.x + b.w + 1e-6; x += step) { lc.moveTo(x * ks, y0); lc.lineTo(x * ks, y1); }
  for (let y = b.y; y <= b.y + b.h + 1e-6; y += step) { lc.moveTo(x0, y * ks); lc.lineTo(x1, y * ks); }
  lc.stroke();
  lc.globalCompositeOperation = 'source-over';
  return linesCv;
}

/** How far (pixels) each triangle edge is pushed out when drawn. */
const GROW = 0.75;

/** Draws a triangle list in warpQuads's layout (source corners in content px, destination corners in Stage px); bones.ts uses it too. */
export function drawTriangles(ctx: Ctx, src: CanvasImageSource, t: Float32Array, view: WarpView, sheets: number[] | null = null): void {
  const k = view.scale, ks = view.srcScale ?? view.scale;
  if (!view.resample) { drawEach(ctx, src, t, view, k, ks, sheets); return; }
  const smoothed = ctx.imageSmoothingEnabled, quality = ctx.imageSmoothingQuality;
  if (view.resample === 'nearest') ctx.imageSmoothingEnabled = false;
  else { ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'; }
  try { drawEach(ctx, src, t, view, k, ks, sheets); } finally { ctx.imageSmoothingEnabled = smoothed; ctx.imageSmoothingQuality = quality; }
}

/** Edge usage across one triangle list: how many triangles share each edge (by destination endpoints). */
const edgeUse = new Map<number, number>();
const vq = (x: number, y: number): number => (Math.imul(Math.round(x * 16), 73856093) ^ Math.imul(Math.round(y * 16), 19349663)) >>> 6;
const edgeKey = (ax: number, ay: number, bx: number, by: number): number => {
  const a = vq(ax, ay), b = vq(bx, by);
  return a < b ? a * 67108864 + b : b * 67108864 + a;
};

let seamCv: OffscreenCanvas | null = null;

function drawEach(ctx: Ctx, src: CanvasImageSource, t: Float32Array, view: WarpView, k: number, ks: number, sheets: number[] | null): void {
  // Only edges two triangles share are pushed out (the mesh outline stays where it is). The pushed strips would blend
  // twice on a translucent source, so the triangles go onto a scratch with 'copy' (a later one overwrites, never blends)
  // and the scratch is laid onto the target once. With `sheets`, each run of triangles that starts at one of them is
  // laid on by itself: where a mesh folds over itself, its clear parts then wipe nothing out.
  edgeUse.clear();
  for (let p = 0; p + 11 < t.length; p += 12) {
    for (let i = 0; i < 3; i++) {
      const j = (i + 1) % 3;
      const key = edgeKey(view.ox + t[p + 6 + i * 2] * k, view.oy + t[p + 7 + i * 2] * k, view.ox + t[p + 6 + j * 2] * k, view.oy + t[p + 7 + j * 2] * k);
      edgeUse.set(key, (edgeUse.get(key) ?? 0) + 1);
    }
  }
  if (!sheets) drawSheet(ctx, src, t, view, k, ks);
  else sheets.forEach((from, i) => drawSheet(ctx, src, t.subarray(from * 12, i + 1 < sheets.length ? sheets[i + 1] * 12 : t.length), view, k, ks));
}

/** One run of triangles, laid onto the target once. */
function drawSheet(ctx: Ctx, src: CanvasImageSource, t: Float32Array, view: WarpView, k: number, ks: number): void {
  let lx = Infinity, ly = Infinity, hx = -Infinity, hy = -Infinity;
  for (let p = 0; p + 11 < t.length; p += 12) {
    for (let i = 0; i < 3; i++) {
      const x = view.ox + t[p + 6 + i * 2] * k, y = view.oy + t[p + 7 + i * 2] * k;
      lx = Math.min(lx, x); hx = Math.max(hx, x); ly = Math.min(ly, y); hy = Math.max(hy, y);
    }
  }
  if (!(hx > lx)) return;
  let bx = Math.floor(lx) - 3, by = Math.floor(ly) - 3, ex = Math.ceil(hx) + 3, ey = Math.ceil(hy) + 3;
  const tm = ctx.getTransform();
  const plain = Math.abs(tm.a - 1) < 1e-6 && Math.abs(tm.d - 1) < 1e-6 && Math.abs(tm.b) < 1e-6 && Math.abs(tm.c) < 1e-6;
  if (plain) {
    const cv = (ctx as { canvas?: { width: number; height: number } }).canvas;
    if (cv) { bx = Math.max(bx, Math.floor(-tm.e)); by = Math.max(by, Math.floor(-tm.f)); ex = Math.min(ex, Math.ceil(cv.width - tm.e)); ey = Math.min(ey, Math.ceil(cv.height - tm.f)); }
  }
  const bw = ex - bx, bh = ey - by;
  if (bw <= 0 || bh <= 0) return;
  if (typeof OffscreenCanvas === 'undefined' || bw > 8192 || bh > 8192) { drawTris(ctx, src, t, view, k, ks, 0, 0, false); return; }
  if (!seamCv) seamCv = new OffscreenCanvas(bw, bh);
  if (seamCv.width < bw || seamCv.height < bh) { seamCv.width = Math.max(seamCv.width, bw); seamCv.height = Math.max(seamCv.height, bh); }
  const sc = seamCv.getContext('2d') as OffscreenCanvasRenderingContext2D;
  sc.setTransform(1, 0, 0, 1, 0, 0);
  sc.globalAlpha = 1;
  sc.globalCompositeOperation = 'copy';
  sc.clearRect(0, 0, seamCv.width, seamCv.height);
  sc.imageSmoothingEnabled = ctx.imageSmoothingEnabled;
  sc.imageSmoothingQuality = ctx.imageSmoothingQuality;
  drawTris(sc, src, t, view, k, ks, bx, by, true);
  ctx.drawImage(seamCv, 0, 0, bw, bh, bx, by, bw, bh);
}

/** The triangles one by one, each clipped to itself grown on its shared edges; `copy` writes them over each other instead of blending. */
function drawTris(ctx: Ctx, src: CanvasImageSource, t: Float32Array, view: WarpView, k: number, ks: number, ox: number, oy: number, copy: boolean): void {
  const { fx = 0, fy = 0 } = view;
  for (let p = 0; p + 11 < t.length; p += 12) {
    const s0x = (t[p] - fx) * ks, s0y = (t[p + 1] - fy) * ks, s1x = (t[p + 2] - fx) * ks, s1y = (t[p + 3] - fy) * ks, s2x = (t[p + 4] - fx) * ks, s2y = (t[p + 5] - fy) * ks;
    const d0x = view.ox + t[p + 6] * k, d0y = view.oy + t[p + 7] * k;
    const d1x = view.ox + t[p + 8] * k, d1y = view.oy + t[p + 9] * k;
    const d2x = view.ox + t[p + 10] * k, d2y = view.oy + t[p + 11] * k;
    // affine S -> D from the three corner pairs
    const det = (s1x - s0x) * (s2y - s0y) - (s2x - s0x) * (s1y - s0y);
    if (Math.abs(det) < 1e-9) continue;
    const A = ((d1x - d0x) * (s2y - s0y) - (d2x - d0x) * (s1y - s0y)) / det;
    // a slant that is only rounding counts as none: the canvas loses pixels at the rim of a picture slanted by next to nothing
    const flat = (v: number): number => (Math.abs(v) < 1e-7 ? 0 : v);
    const C = flat(((d2x - d0x) * (s1x - s0x) - (d1x - d0x) * (s2x - s0x)) / det);
    const B = flat(((d1y - d0y) * (s2y - s0y) - (d2y - d0y) * (s1y - s0y)) / det);
    const D = ((d2y - d0y) * (s1x - s0x) - (d1y - d0y) * (s2x - s0x)) / det;
    const E = d0x - A * s0x - C * s0y;
    const F = d0y - B * s0x - D * s0y;
    // every edge moved outward by GROW pixels (a mitered corner), so two neighbours overlap by a pixel and the
    // antialiased edges never leave a hairline on flat colour; a sliver falls back to a clamped miter
    const dt = (d1x - d0x) * (d2y - d0y) - (d2x - d0x) * (d1y - d0y);
    const sg = dt < 0 ? -1 : 1;
    const e01 = Math.hypot(d1x - d0x, d1y - d0y) || 1, e12 = Math.hypot(d2x - d1x, d2y - d1y) || 1, e20 = Math.hypot(d0x - d2x, d0y - d2y) || 1;
    // outward unit normals of the edges 0-1, 1-2, 2-0
    const n01x = sg * (d1y - d0y) / e01, n01y = -sg * (d1x - d0x) / e01;
    const n12x = sg * (d2y - d1y) / e12, n12y = -sg * (d2x - d1x) / e12;
    const n20x = sg * (d0y - d2y) / e20, n20y = -sg * (d0x - d2x) / e20;
    // shared edges grow; outline edges stay (a fixed edge and a grown one meet where both offset lines cross)
    const sh = (ax: number, ay: number, bx: number, by: number): number => ((edgeUse.get(edgeKey(ax, ay, bx, by)) ?? 2) > 1 ? GROW : 0);
    const g01 = sh(d0x, d0y, d1x, d1y), g12 = sh(d1x, d1y, d2x, d2y), g20 = sh(d2x, d2y, d0x, d0y);
    const miter = (ax: number, ay: number, ga: number, bx: number, by: number, gb: number): [number, number] => {
      const c = ax * bx + ay * by;
      if (ga === gb) {
        const q = Math.max(0.25, 1 + c);
        return [((ax + bx) * ga) / q, ((ay + by) * ga) / q];
      }
      const s = Math.max(0.1, 1 - c * c), u = ga - c * gb, v = gb - c * ga;
      return [(ax * u + bx * v) / s, (ay * u + by * v) / s];
    };
    const m0 = miter(n20x, n20y, g20, n01x, n01y, g01), m1 = miter(n01x, n01y, g01, n12x, n12y, g12), m2 = miter(n12x, n12y, g12, n20x, n20y, g20);
    const g0x = d0x + m0[0], g0y = d0y + m0[1], g1x = d1x + m1[0], g1y = d1y + m1[1], g2x = d2x + m2[0], g2y = d2y + m2[1];
    // the source rectangle covers the grown triangle mapped back, not only the triangle: where the mesh squeezes the
    // picture a grown pixel reaches several source pixels, and with 'copy' an unsampled strip would write transparent
    // over the neighbour, a white hairline along every shared edge
    const inv = A * D - B * C;
    const ux = (gx: number, gy: number): number => (D * (gx - E) - C * (gy - F)) / inv;
    const uy = (gx: number, gy: number): number => (A * (gy - F) - B * (gx - E)) / inv;
    const lo = (a: number, b: number): number => Math.max(a - 64, Math.min(a, b)), hi = (a: number, b: number): number => Math.min(a + 64, Math.max(a, b));
    const sx0 = Math.min(s0x, s1x, s2x), sy0 = Math.min(s0y, s1y, s2y), sx1 = Math.max(s0x, s1x, s2x), sy1 = Math.max(s0y, s1y, s2y);
    const gxs = Math.abs(inv) > 1e-12 ? [ux(g0x, g0y), ux(g1x, g1y), ux(g2x, g2y)] : [sx0, sx1];
    const gys = Math.abs(inv) > 1e-12 ? [uy(g0x, g0y), uy(g1x, g1y), uy(g2x, g2y)] : [sy0, sy1];
    // and a pixel or two of the target more, or the rectangle's own soft edge would clear the outermost pixels
    const room = (a: number, b: number): number => 1 + Math.min(64, (1.5 * (Math.abs(a) + Math.abs(b))) / Math.max(1e-12, Math.abs(inv))), roomX = room(D, C), roomY = room(A, B);
    const minX = Math.max(0, Math.floor(lo(sx0, Math.min(...gxs)) - roomX)), minY = Math.max(0, Math.floor(lo(sy0, Math.min(...gys)) - roomY));
    const maxX = Math.ceil(hi(sx1, Math.max(...gxs)) + roomX), maxY = Math.ceil(hi(sy1, Math.max(...gys)) + roomY);
    ctx.save();
    if (copy) ctx.setTransform(1, 0, 0, 1, -ox, -oy);
    ctx.beginPath();
    ctx.moveTo(g0x, g0y);
    ctx.lineTo(g1x, g1y);
    ctx.lineTo(g2x, g2y);
    ctx.closePath();
    ctx.clip();
    ctx.transform(A, B, C, D, E, F);
    ctx.drawImage(src, minX, minY, maxX - minX, maxY - minY, minX, minY, maxX - minX, maxY - minY);
    ctx.restore();
  }
}
