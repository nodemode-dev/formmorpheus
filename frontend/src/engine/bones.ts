// Bones: a chain of rest-pose bones on a content, a triangle mesh over its rect skinned to them by distance
// weights, forward kinematics from per-bone rotations, and linear blend skinning to deformed vertices.
// The output triangles use warpQuads's layout (12 numbers each: 3 source corners, 3 destination corners) so
// warp-draw's triangle drawer renders them. Bones run first, then Warp / Distort (render.ts). Pure, no DOM.
import { contentRect, grab, localToStage, unwarped, type Rect } from './warp-draw';
import type { Animated } from './keys';
import { boneOfChannel, headOf, posed, rigIndex, stretched, tipOf, turnToward } from './bone-pose';
import { asOne, letGo, listed, ownWays, polysOf, POLYS_MAX, together } from './bone-ways';
import type { Bind, Bone, Content, Movie, Pose, Rig } from './types';
import { canvasOf } from './canvas';
import { drawnInk, type InkOf, type R4 } from './ink';
import { alongInk, cellsOn, cornersOn, evenOut, halfWidth, onInk, type Cover } from './bone-ground';
import { layered } from './drawing-parts';

/** A canvas matrix. */
export type Six = [number, number, number, number, number, number];

export const MESH_DEFAULT = 24;
export const MESH_MIN = 8;
export const MESH_MAX = 96;
/** The mesh coarsens itself past this many cells so a 4K picture still draws every frame. */
const MAX_CELLS = 6000;
/** A bone moves vertices within this share of its length, fading out from FADE_FROM of that reach; the joint's bend zone is about this wide. */
const REACH = 0.4;
const FADE_FROM = 0.25;
/** Round joints: past this share of the nearest bone's reach, every reach grows along with the distance. */
const WIDEN = 1.6;

export function meshSize(rig: Rig): number {
  const n = rig.mesh;
  return n !== undefined && Number.isFinite(n) ? Math.min(MESH_MAX, Math.max(MESH_MIN, n)) : MESH_DEFAULT;
}

export function boneTip(b: Bone): [number, number] {
  const r = (b.angle * Math.PI) / 180;
  return [b.x + Math.cos(r) * b.length, b.y + Math.sin(r) * b.length];
}

/** "Bone 3" for the id "b3". */
export function boneLabel(id: string): string {
  const m = /^b(\d+)$/.exec(id);
  return m ? `Bone ${m[1]}` : id;
}

/** The next free bone id ("b1", "b2", ...). */
export function nextBoneId(rig: Rig | undefined): string {
  let n = 0;
  for (const b of rig?.bones ?? []) {
    const m = /^b(\d+)$/.exec(b.id);
    if (m) n = Math.max(n, Number(m[1]));
  }
  return `b${n + 1}`;
}

// ---- Skin --------------------------------------------------------------------

export interface Skin {
  rect: Rect;
  cols: number;
  rows: number;
  /** Rest position of each vertex, (cols + 1) x (rows + 1), row by row. */
  rx: Float32Array;
  ry: Float32Array;
  /** How many bones may move a vertex: 2, or 4 in a rig with round joints. */
  per: number;
  /** The bones that move each vertex (indices into rig.bones) and their weights, `per` to a vertex; weight 0 pads. */
  bi: Int16Array;
  bw: Float32Array;
  /** Round joints: the cells sorted by the bone that holds most of each, so an arm that folds over the body lies on it. */
  order?: Uint32Array;
  /** The first triangle of each bone's cells in that order. */
  sheets?: number[];
  /** Round joints: 1 for each cell with ink in it, the only ones drawn; null when that is all of them. */
  on?: Uint8Array | null;
  /** How far each bone reaches, when the picture's own limbs say so; null: by its length (reachOf). */
  reach?: Float64Array | null;
}

const skinCache = new WeakMap<Rig, Map<string, Skin>>();
/** Skins kept per rig: a Flipbook's drawings each have their own ink, so scrubbing back and forth rebuilds none. */
const SKINS_KEPT = 24;

/** The rectangle the skin's grid is laid over: the picture's own (an image, a video, a text box), else the Drawing's canvas. */
export function boneRect(c: Content, movie: Movie): Rect {
  return c.kind === 'drawing' || c.kind === 'flipbook' || c.kind === 'vector' ? canvasOf(c, movie) : contentRect(c, movie);
}

/** The part of the grid that is skinned at the block's own frame `local`: what the Drawing, Flipbook or Vector block draws; null for the whole grid. */
export function boneArea(c: Content, movie: Movie, local: number, ink: InkOf | null): R4 | null {
  if (!ink && c.kind !== 'vector') return null;
  // bones lie on the drawing as its Mesh, its Warp or its Distort finds it
  const own = unwarped(c), r = drawnInk(movie, own.mesh && !own.rig?.bones.length ? { ...own, mesh: undefined } : own, local, ink ?? (() => undefined));
  return r ?? null;
}

export function segDist(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax, dy = by - ay;
  const l2 = dx * dx + dy * dy;
  const t = l2 > 0 ? Math.min(1, Math.max(0, ((px - ax) * dx + (py - ay) * dy) / l2)) : 0;
  return Math.hypot(px - (ax + dx * t), py - (ay + dy * t));
}

/** The grid over `rect` and the cells of it that cover `area` (with one cell to spare each side), as column and row ranges. */
function gridSpan(rig: Rig, rect: Rect, area: R4 | null, cover: Cover | null = null): { gc: number; gr: number; i0: number; i1: number; j0: number; j1: number } {
  let step = meshSize(rig);
  // only cells with ink are drawn, so a figure on an empty canvas gets the cells the empty part does not need
  const cells = Math.ceil(rect.w / step) * Math.ceil(rect.h / step), most = cover ? Math.min(MAX_CELLS * 4, MAX_CELLS / Math.max(0.01, 1.5 * cover.share)) : MAX_CELLS;
  if (cells > most) step *= Math.sqrt(cells / most);
  const gc = Math.max(1, Math.ceil(rect.w / step)), gr = Math.max(1, Math.ceil(rect.h / step));
  if (!area) return { gc, gr, i0: 0, i1: gc, j0: 0, j1: gr };
  const cw = rect.w / gc, chh = rect.h / gr;
  const i0 = Math.min(gc - 1, Math.max(0, Math.floor((area[0] - rect.x) / cw) - 1));
  const i1 = Math.max(i0 + 1, Math.min(gc, Math.ceil((area[2] - rect.x) / cw) + 1));
  const j0 = Math.min(gr - 1, Math.max(0, Math.floor((area[1] - rect.y) / chh) - 1));
  const j1 = Math.max(j0 + 1, Math.min(gr, Math.ceil((area[3] - rect.y) / chh) + 1));
  return { gc, gr, i0, i1, j0, j1 };
}

/** Whether the bones move this rig's picture on a mesh of its own (Bind 'mesh'). */
const meshed = (rig: Rig): boolean => rig.bend === 'arc' && rig.bind?.how === 'mesh';

/** A mesh of about `polys` polygons laid over what is drawn and nothing else: the box of the ink, cut into cells of which those with ink count. */
function ownMesh(polys: number, rect: Rect, area: R4 | null, cover: Cover | null): { box: Rect; gc: number; gr: number } {
  let [x0, y0, x1, y1] = area ?? [rect.x, rect.y, rect.x + rect.w, rect.y + rect.h];
  if (cover) {
    const { mask, box } = cover, kx = box.w / mask.w, ky = box.h / mask.h;
    let a = mask.w, b = mask.h, c = -1, d = -1;
    for (let y = 0; y < mask.h; y++) for (let x = 0; x < mask.w; x++) if (mask.on[y * mask.w + x]) { if (x < a) a = x; if (x > c) c = x; if (y < b) b = y; d = y; }
    if (c >= 0) { x0 = box.x + a * kx; y0 = box.y + b * ky; x1 = box.x + (c + 1) * kx; y1 = box.y + (d + 1) * ky; }
  }
  // two pixels to spare, for the soft edge of what is drawn
  const box: Rect = { x: x0 - 2, y: y0 - 2, w: Math.max(1, x1 - x0 + 4), h: Math.max(1, y1 - y0 + 4) }, want = polys / 2;
  let step = Math.sqrt((box.w * box.h) / want), gc = 1, gr = 1;
  for (let pass = 0; pass < 6; pass++) {
    gc = Math.max(1, Math.round(box.w / step)); gr = Math.max(1, Math.round(box.h / step));
    const on = cover ? cellsOn(cover, box.x, box.y, box.w / gc, box.h / gr, gc, gr) : null;
    let n = gc * gr;
    if (on) { n = 0; for (const v of on) n += v; }
    if (Math.abs(n / want - 1) < 0.04 || gc * gr > POLYS_MAX * 8) break;
    step *= Math.sqrt(n / want);
  }
  return { box, gc, gr };
}

const asPicture = new WeakMap<Rig, { rig: Rig; sole: number }>();

/** A block's bones as they bend its one picture together, and the bone that has all of it (-1 without one, STILL when none holds it). The rig itself while nothing was set bone by bone. */
export function pictureRig(rig: Rig): { rig: Rig; sole: number } {
  const list = rig.bind?.bones, one = rigidBone(rig, rig.bind);
  if (!list && !ownWays(rig.bones)) return { rig, sole: one };
  const have = asPicture.get(rig);
  if (have) return have;
  const grip = holders(rig), only = list ? listed(rig.bones, list, grip) : Uint8Array.from(grip, (on, i) => +(one < 0 ? on : i === one));
  const { sole, bind, solid } = together(rig.bones, rig.bind, only), out = { rig: { ...rig, bend: 'arc' as const, bones: asOne(rig.bones, solid), bind }, sole };
  laid.set(out.rig, { only, paint: null, paints: new Set(), not: letGo(list) });
  asPicture.set(rig, out);
  return out;
}

/** The skin mesh over `rect`, only over the cells that cover `area` when given (cached per rig object, rect, cells and ink). */
export function skinOf(of: Rig, rect: Rect, area: R4 | null = null, cover: Cover | null = null): Skin {
  const { rig } = pictureRig(of);
  const g = meshed(rig) ? null : gridSpan(rig, rect, area, rig.bend === 'arc' ? cover : null);
  const key = `${rect.x},${rect.y},${rect.w},${rect.h}|${g ? `${g.i0},${g.i1},${g.j0},${g.j1}` : cover ? '' : area?.map(Math.round)}|${rig.bend === 'arc' && cover ? cover.key : ''}`;
  let kept = skinCache.get(rig);
  const have = kept?.get(key);
  if (have) return have;
  const skin = buildSkin(rig, rect, area, cover);
  if (!kept) { kept = new Map(); skinCache.set(rig, kept); }
  if (kept.size >= SKINS_KEPT) kept.delete(kept.keys().next().value as string);
  kept.set(key, skin);
  return skin;
}

/**
 * The grid is always laid over the whole `rect`, so a vertex sits at the same place and carries the same weights
 * whatever part is skinned: a block's picture deforms exactly as it did when the whole canvas was skinned.
 * `cover` is where the picture has ink; only a rig with round joints makes use of it (bone-ground.ts).
 */
export function buildSkin(rig: Rig, rect: Rect, area: R4 | null = null, cover: Cover | null = null): Skin {
  if (rig.bend === 'arc') return arcSkin(rig, rect, area, cover);
  const { gc, gr, i0, i1, j0, j1 } = gridSpan(rig, rect, area);
  const cols = i1 - i0, rows = j1 - j0;
  const nv = (cols + 1) * (rows + 1);
  const rx = new Float32Array(nv), ry = new Float32Array(nv);
  const bi = new Int16Array(nv * 2), bw = new Float32Array(nv * 2);
  const nb = rig.bones.length;
  const ax = new Float64Array(nb), ay = new Float64Array(nb), bx = new Float64Array(nb), by = new Float64Array(nb);
  const reach = new Float64Array(nb);
  let mean = 0;
  for (let i = 0; i < nb; i++) {
    const b = rig.bones[i], t = boneTip(b);
    ax[i] = b.x; ay[i] = b.y; bx[i] = t[0]; by[i] = t[1];
    mean += b.length;
    reach[i] = Math.max(20, b.length * REACH);
  }
  // softening: keeps a vertex on a bone finite and gives joints a short, smooth bend
  const e2 = Math.pow(Math.max(4, 0.06 * (nb ? mean / nb : 0)), 2);
  for (let j = 0; j <= rows; j++) {
    for (let i = 0; i <= cols; i++) {
      const v = j * (cols + 1) + i;
      const px = rect.x + ((i0 + i) / gc) * rect.w, py = rect.y + ((j0 + j) / gr) * rect.h;
      rx[v] = px; ry[v] = py;
      let b0 = -1, b1 = -1, w0 = 0, w1 = 0, near = 0, nearD = Infinity;
      for (let k = 0; k < nb; k++) {
        const d = segDist(px, py, ax[k], ay[k], bx[k], by[k]);
        if (d < nearD) { nearD = d; near = k; }
        // inverse square of the distance, faded to nothing at the bone's reach so far parts stay put
        const u = Math.min(1, Math.max(0, (d - reach[k] * FADE_FROM) / (reach[k] * (1 - FADE_FROM))));
        const w = (1 - u * u * (3 - 2 * u)) / (d * d + e2);
        if (w > w0) { b1 = b0; w1 = w0; b0 = k; w0 = w; }
        else if (w > w1) { b1 = k; w1 = w; }
      }
      // beyond every bone's reach the nearest bone alone carries the vertex
      if (b0 < 0 || w0 <= 0) { bi[v * 2] = near; bi[v * 2 + 1] = near; bw[v * 2] = 1; continue; }
      const q = b1 >= 0 && w1 > 0 ? w1 / (w0 + w1) : 0;
      bi[v * 2] = b0;
      bi[v * 2 + 1] = b1 < 0 ? b0 : b1;
      bw[v * 2] = 1 - q;
      bw[v * 2 + 1] = q;
    }
  }
  return { rect, cols, rows, rx, ry, per: 2, bi, bw };
}

const strengthOf = (b: Bone): number => Math.min(6, Math.max(0.05, b.strength ?? 1));

/** How far a bone's pull reaches (content pixels) by its length: full up to a quarter of it, nothing beyond. */
export const reachOf = (b: Bone): number => Math.max(20, b.length * REACH) * strengthOf(b);

/** What was painted for a bone at a point, between the lattice points (-1 to 1). */
export function paintedAt(rig: Rig, id: string, x: number, y: number): number {
  const over = laid.get(rig)?.paint;
  return over ? Math.min(1, Math.max(-1, over(id, x, y) + ownPaint(rig.paint, id, x, y))) : ownPaint(rig.paint, id, x, y);
}

/** What a lattice of painted weights holds for a bone at a point. */
export function ownPaint(p: Rig['paint'], id: string, x: number, y: number): number {
  const w = p?.w[id];
  if (!p || !w || !(p.step > 0)) return 0;
  const gx = x / p.step, gy = y / p.step, i = Math.floor(gx), j = Math.floor(gy), u = gx - i, v = gy - j;
  const at = (a: number, b: number): number => w[`${a},${b}`] ?? 0;
  return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v;
}

/** The step of the lattice new paint goes on: the mesh as it is drawn, so a stroke shows at every point it touches. */
export function paintStep(of: Rig, rect: Rect): number {
  const { rig } = pictureRig(of);
  // a mesh of its own can be much finer than the rig's cells
  if (meshed(rig)) return Math.min(MESH_DEFAULT, Math.max(4, Math.sqrt((2 * rect.w * rect.h) / polysOf(rig.bind)) / 2));
  const g = gridSpan(rig, rect, null);
  return Math.max(rect.w / g.gc, rect.h / g.gr);
}

/**
 * The bones that move the picture, in a rig with round joints. One with no reach moves nothing, and neither does a handle:
 * a bone that stands by itself for others to reach for, unless it was given a reach of its own.
 */
export function holders(rig: Rig): boolean[] {
  const out = rig.bones.map((b) => (b.strength !== undefined ? b.strength > 0 : b.parent !== undefined || !rig.bones.some((q) => q.target === b.id) || rig.bones.some((q) => q.parent === b.id)));
  const only = laid.get(rig)?.only, some = only ? out.map((on, i) => on && only[i] === 1) : null;
  if (some?.includes(true)) return some;
  return out.includes(true) ? out : out.fill(true);
}

/** With fewer polygons than this for each bone a limb cannot bend at its joints. */
const POLYS_BONE = 8;
/** The polygons of a mesh of its own: as many as are set, and enough for the bones that move it. One bone needs no more than are set. */
function polysHeld(rig: Rig): number {
  let n = 0;
  for (const on of holders(rig)) n += on ? 1 : 0;
  return Math.max(polysOf(rig.bind), n > 1 ? n * POLYS_BONE : 0);
}

/** What a rig carried into a drawing of a group has besides its bones (bone-parts.ts): the only bones that may move the drawing, and the paint laid on the group. */
export interface Laid {
  only: Uint8Array | null; paint: ((id: string, x: number, y: number) => number) | null; paints: ReadonlySet<string>;
  /** Bones the thing was taken from by hand: nothing painted for them counts. */
  not?: ReadonlySet<string>;
  /** Of the bones in `only` those that move a shape by running through it; the others are there for shapes that were given to them. */
  auto?: Uint8Array | null;
}
export const laid = new WeakMap<Rig, Laid>();

/** Whether anything is painted for bone `id`. */
export const isPainted = (rig: Rig, id: string): boolean => { const over = laid.get(rig); return !over?.not?.has(id) && (!!rig.paint?.w[id] || !!over?.paints.has(id)); };
/** Whether a rig has any painted weights. */
export const hasPaint = (rig: Rig): boolean => !!rig.paint || !!laid.get(rig)?.paints.size;

/** How many bones may share a point in a rig with round joints. */
export const PER = 4;

export interface Weigher {
  /** The bone nearest to a point, by each bone's own reach. */
  near(x: number, y: number): number;
  /** Writes the bones that move a point and their weights at `at`; with `only`, from those bones alone (paint adds others). `far`: the point's distance from each bone, when not the straight one; `reaches`: how far each reaches, when not by its length. */
  weigh(x: number, y: number, only: Uint8Array | null, bi: Int16Array, bw: Float32Array, at: number, far?: Float64Array | null, reaches?: Float64Array | null): void;
}

/** A bone in a limb reaches this many times half the limb's width. */
const SPAN = 1.3;
/** How far each bone reaches, from half the width of the limb it runs through; one that runs beside the picture (0) by its length. */
export const reachIn = (rig: Rig, half: (b: Bone, i: number) => number): Float64Array => Float64Array.from(rig.bones, (b, i) => { const w = half(b, i); return w > 0 ? Math.max(4, w * SPAN) * strengthOf(b) : reachOf(b); });

/** What moves a point in a rig with round joints: up to four bones, each with a reach of its own, stiff bones, and paint. */
export function weigher(rig: Rig): Weigher {
  const per = PER, nb = rig.bones.length, grip = holders(rig);
  const tips = rig.bones.map(boneTip), own = Float64Array.from(rig.bones, reachOf), paint = rig.bones.map((b) => isPainted(rig, b.id)), painted = hasPaint(rig);
  const held = rig.bones.filter((_, k) => grip[k]), mean = held.reduce((s, b) => s + b.length, 0) / Math.max(1, held.length), e2 = Math.pow(Math.max(4, 0.06 * mean), 2);
  const w = new Float64Array(nb);
  const dist = (k: number, x: number, y: number): number => (grip[k] ? segDist(x, y, rig.bones[k].x, rig.bones[k].y, tips[k][0], tips[k][1]) : Infinity);
  const near = (x: number, y: number): number => { let best = 0, bd = Infinity; for (let k = 0; k < nb; k++) { const d = dist(k, x, y) / own[k]; if (d < bd) { bd = d; best = k; } } return best; };
  const ds = new Float64Array(nb);
  const weigh = (px: number, py: number, only: Uint8Array | null, bi: Int16Array, bw: Float32Array, at: number, far: Float64Array | null = null, reaches: Float64Array | null = null): void => {
    const reach = reaches ?? own;
    // nearest by each bone's own reach, so a stronger bone holds more ground
    let near = 0, nearD = Infinity, sum = 0;
    for (let k = 0; k < nb; k++) {
      ds[k] = !grip[k] || (only && !only[k]) ? Infinity : far ? far[k] : dist(k, px, py);
      if (ds[k] / reach[k] < nearD) { nearD = ds[k] / reach[k]; near = k; }
    }
    // beyond every bone's reach the reaches grow with the distance: bones about equally far still share the point
    const wide = Math.max(1, nearD * WIDEN);
    for (let k = 0; k < nb; k++) {
      const b = rig.bones[k], u = Math.min(1, Math.max(0, (ds[k] / (reach[k] * wide) - FADE_FROM) / (1 - FADE_FROM)));
      w[k] = b.stiff || u >= 1 ? 0 : ((1 - u * u * (3 - 2 * u)) * (b.strength ?? 1)) / (ds[k] * ds[k] + e2);
      sum += w[k];
    }
    if (rig.bones[near].stiff || sum <= 0) { w.fill(0); w[near] = 1; sum = 1; }
    let add = 0;
    for (let k = 0; k < nb; k++) w[k] /= sum;
    if (painted) {
      let left = 0;
      const more = paint.map((on, k) => { const p = on ? paintedAt(rig, rig.bones[k].id, px, py) : 0; if (p < 0) w[k] *= 1 + Math.max(-1, p); left += w[k]; const a = Math.min(1, Math.max(0, p)); add += a; return a; });
      const over = Math.max(1, add), rest = 1 - Math.min(1, add);
      // a point taken from every bone stays with the nearest that was not painted away
      if (left <= 1e-9 && add <= 0) { w[near] = 1; left = 1; }
      for (let k = 0; k < nb; k++) w[k] = (left > 1e-9 ? (w[k] / left) * rest : 0) + more[k] / over;
    }
    let kept = 0;
    for (let s = 0; s < per; s++) {
      let best = -1;
      for (let k = 0; k < nb; k++) if (w[k] > 1e-4 && (best < 0 || w[k] > w[best])) best = k;
      bi[at + s] = best < 0 ? near : best;
      if (best < 0) continue;
      bw[at + s] = w[best]; kept += w[best]; w[best] = 0;
    }
    if (kept > 0) for (let s = 0; s < per; s++) bw[at + s] /= kept; else bw[at] = 1;
  };
  return { near, weigh };
}

/**
 * The bones of the corners of a mesh with wide cells (`cols` by `rows` of `cw` by `ch` over `box`), from those of the ink around
 * each corner: the usual fine mesh is weighed, and every corner takes the mean of what lies in the cells it belongs to,
 * the nearer the more. Few polygons then still go where the bone goes. Gives false for a corner with no ink around it.
 */
function weighed(rig: Rig, rect: Rect, area: R4 | null, cover: Cover, box: Rect, cw: number, ch: number, cols: number, rows: number): (v: number, bi: Int16Array, bw: Float32Array) => boolean {
  const plain: Rig = { ...rig, bind: undefined }, over = laid.get(rig), nb = rig.bones.length;
  if (over) laid.set(plain, over);
  const fine = arcSkin(plain, rect, area, cover), seen = fine.on ? cornersOn(fine.on, fine.cols, fine.rows) : null, sum = new Float32Array((cols + 1) * (rows + 1) * nb);
  for (let q = 0; q < fine.rx.length; q++) {
    if (seen && !seen[q]) continue;
    const x = (fine.rx[q] - box.x) / cw, y = (fine.ry[q] - box.y) / ch, i = Math.min(cols - 1, Math.max(0, Math.floor(x))), j = Math.min(rows - 1, Math.max(0, Math.floor(y)));
    const u = Math.min(1, Math.max(0, x - i)), w = Math.min(1, Math.max(0, y - j));
    for (const [a, b, share] of [[i, j, (1 - u) * (1 - w)], [i + 1, j, u * (1 - w)], [i, j + 1, (1 - u) * w], [i + 1, j + 1, u * w]]) {
      if (share > 0) for (let s = q * PER; s < (q + 1) * PER; s++) sum[(b * (cols + 1) + a) * nb + fine.bi[s]] += share * fine.bw[s];
    }
  }
  return (v, bi, bw) => {
    let kept = 0, one = false;
    for (let s = v * PER; s < (v + 1) * PER; s++) {
      let best = 0;
      for (let k = 1; k < nb; k++) if (sum[v * nb + k] > sum[v * nb + best]) best = k;
      // a stiff bone has its corners to itself and none of the others'
      if (s === v * PER) one = !!rig.bones[best].stiff;
      const w = one ? +(s === v * PER) : rig.bones[best].stiff ? 0 : sum[v * nb + best];
      bi[s] = best; bw[s] = w; kept += w; sum[v * nb + best] = 0;
    }
    if (!(kept > 1e-9)) { for (let s = v * PER; s < (v + 1) * PER; s++) { bi[s] = 0; bw[s] = 0; } return false; }
    for (let s = v * PER; s < (v + 1) * PER; s++) bw[s] /= kept;
    return true;
  };
}

/** With cells `finer` times as small as the usual ones the weights are evened out over the same distance, or a joint would get sharper with more polygons. */
const evenPasses = (finer: number): number => Math.min(48, Math.max(4, Math.round(4 * finer * finer)));

/** The mesh of a rig with round joints, weighed point by point. */
function arcSkin(rig: Rig, rect: Rect, area: R4 | null, cover: Cover | null): Skin {
  const own = meshed(rig) ? ownMesh(polysHeld(rig), rect, area, cover) : null, whole = rect;
  if (own) rect = own.box;
  const { gc, gr, i0, i1, j0, j1 } = own ? { ...own, i0: 0, i1: own.gc, j0: 0, j1: own.gr } : gridSpan(rig, rect, area, cover), cols = i1 - i0, rows = j1 - j0, nv = (cols + 1) * (rows + 1), nb = rig.bones.length;
  const rx = new Float32Array(nv), ry = new Float32Array(nv), of = weigher(rig), one = rig.bind?.how === 'point';
  let per = PER, bi = new Int16Array(nv * PER), bw = new Float32Array(nv * PER);
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
    const v = j * (cols + 1) + i;
    rx[v] = rect.x + ((i0 + i) / gc) * rect.w; ry[v] = rect.y + ((j0 + j) / gr) * rect.h;
  }
  const cw = rect.w / gc, ch = rect.h / gr, on = cover ? cellsOn(cover, rect.x + i0 * cw, rect.y + j0 * ch, cw, ch, cols, rows) : null;
  const ways = on ? inkWays(rig, cover as Cover, on, cols, rows, rx, ry, cw, ch) : null, far = new Float64Array(nb);
  const ink = cover ? onInk(cover) : null, reach = ink && cover ? reachIn(rig, (b) => { const t = boneTip(b); return halfWidth(ink, cover.box.w / cover.mask.w, b.x, b.y, t[0], t[1]); }) : null;
  const drawn = on ? cornersOn(on, cols, rows) : null;
  // the corners of a wide cell lie beside the limb it covers: there they go with the bones of the ink around them
  const wide = own && cover && Math.max(cw, ch) > meshSize(rig) ? weighed(rig, whole, area, cover, rect, cw, ch, cols, rows) : null;
  for (let v = 0; v < nv; v++) {
    if (drawn && !drawn[v]) { bw[v * PER] = 1; continue; }
    if (wide?.(v, bi, bw)) continue;
    let led = false;
    if (ways) for (let k = 0; k < nb; k++) { far[k] = ways[k][v]; if (far[k] < Infinity) led = true; }
    // a piece of the picture that no bone stands on goes by the plain distance
    of.weigh(rx[v], ry[v], null, bi, bw, v * PER, led ? far : null, reach);
  }
  if (one) {
    // the bone that holds most of a corner has it to itself
    per = 1; bi = Int16Array.from({ length: nv }, (_, v) => bi[v * PER]); bw = new Float32Array(nv).fill(1);
  } else if (on && !wide) evenOut(bi, bw, PER, nb, (b) => !!rig.bones[b].stiff, on, cols, rows, own ? evenPasses(meshSize(rig) / Math.max(cw, ch)) : undefined);
  // each cell goes with the bone that holds most of its four corners; a bone's cells come after those of the bones before it
  const nc = cols * rows, held = new Float32Array(nb), rank = new Int32Array(nb), lists: number[][] = Array.from({ length: nb }, () => []);
  rigIndex(rig).order.forEach((b, n) => { rank[b] = n; });
  for (let c = 0; c < nc; c++) {
    if (on && !on[c]) continue;
    held.fill(0);
    const v = c + Math.floor(c / cols);
    for (const p of [v, v + 1, v + cols + 1, v + cols + 2]) for (let s = p * per; s < (p + 1) * per; s++) held[bi[s]] += bw[s];
    let best = 0;
    for (let b = 1; b < nb; b++) if (held[b] > held[best]) best = b;
    lists[rank[best]].push(c);
  }
  const sheets: number[] = [];
  let at = 0;
  for (const l of lists) if (l.length) { sheets.push(at * 2); at += l.length; }
  return { rect, cols, rows, rx, ry, per, bi, bw, order: Uint32Array.from(lists.flat()), sheets, on, reach };
}

const wayCache = new WeakMap<Cover, Map<string, Float32Array>>();
const WAYS_KEPT = 200;

/** Every bone's distance from the corners of the grid along the ink, kept while the bone and the picture stay (a painted or stronger bone is where it was). */
function inkWays(rig: Rig, cover: Cover, on: Uint8Array, cols: number, rows: number, rx: Float32Array, ry: Float32Array, cw: number, ch: number): Float32Array[] {
  let kept = wayCache.get(cover);
  if (!kept) { kept = new Map(); wayCache.set(cover, kept); }
  const corners = cornersOn(on, cols, rows), ways = kept;
  return rig.bones.map((b) => {
    const key = `${rx[0]},${ry[0]},${cw},${ch},${cols},${rows}|${b.x},${b.y},${b.length},${b.angle}`, have = ways.get(key);
    if (have) return have;
    const tip = boneTip(b), way = alongInk(Float32Array.from(rx, (x, v) => segDist(x, ry[v], b.x, b.y, tip[0], tip[1])), on, corners, cols, rows, cw, ch);
    if (ways.size >= WAYS_KEPT) ways.delete(ways.keys().next().value as string);
    ways.set(key, way);
    return way;
  });
}

/** Weight of bone index `bone` at vertex `v` (0..1). */
export function weightAt(skin: Skin, bone: number, v: number): number {
  let w = 0;
  for (let s = v * skin.per; s < (v + 1) * skin.per; s++) if (skin.bi[s] === bone) w += skin.bw[s];
  return w;
}

// ---- Forward kinematics ---------------------------------------------------------

/** Per bone an affine [a, b, c, d, e, f] (x' = a x + c y + e, y' = b x + d y + f) taking rest space to posed space. */
export function boneMatrices(rig: Rig, pose: Pose | null): Float64Array {
  const p = posed(rig, pose), n = rig.bones.length, out = new Float64Array(n * 6);
  for (let i = 0; i < n; i++) {
    const b = rig.bones[i], o = i * 6, q = i * 4, cs = p.rigid[q], sn = p.rigid[q + 1], k = p.long[i] - 1;
    const r = (b.angle * Math.PI) / 180, ux = Math.cos(r), uy = Math.sin(r);
    // longer along the bone, about its head
    const s0 = 1 + k * ux * ux, s1 = k * ux * uy, s3 = 1 + k * uy * uy, along = b.x * ux + b.y * uy, sx = -k * along * ux, sy = -k * along * uy;
    out[o] = cs * s0 - sn * s1; out[o + 1] = sn * s0 + cs * s1;
    out[o + 2] = cs * s1 - sn * s3; out[o + 3] = sn * s1 + cs * s3;
    out[o + 4] = cs * sx - sn * sy + p.rigid[q + 2]; out[o + 5] = sn * sx + cs * sy + p.rigid[q + 3];
  }
  return out;
}

export interface PosedBone { head: [number, number]; tip: [number, number]; angle: number }

/** Where each bone's head and tip sit once posed (content space), and its angle in degrees. */
export function posedBones(rig: Rig, pose: Pose | null): PosedBone[] {
  const p = posed(rig, pose);
  return rig.bones.map((b, i) => ({ head: headOf(rig, p, i), tip: tipOf(rig, p, i), angle: b.angle + (p.turn[i] * 180) / Math.PI }));
}

/** The rotation of bone `id` that points it at world angle `target` (degrees), given the others' rotations. */
export const rotationToward = turnToward;

/** Whether the bones move a Vector drawing's own points (vector-bones.ts), so that no mesh bends its picture. */
export const bendsShapes = (c: Content): boolean => c.kind === 'vector' && c.rig?.shapes === true && c.rig.bend === 'arc' && !soleBone(c);

/** Whether the bones of a group move every drawing in it by itself, or those of a Drawing or Flipbook every layer (bone-parts.ts), so that no mesh bends the whole picture. */
export const bendsParts = (c: Content): boolean => c.rig?.parts === true && c.rig.bend === 'arc' && (c.kind === 'group' || layered(c));

/** The place in the rig of the bone a 'rigid' binding names; -1 without one, and then the binding counts as weights. */
export const rigidBone = (rig: Rig, bind: Bind | undefined): number => (bind?.how === 'rigid' && bind.bone !== undefined ? rigIndex(rig).index.get(bind.bone) ?? -1 : -1);

/** The bone all of a block's picture goes with; -1 when its bones share it or its parts go one by one, STILL when none holds it. */
export function soleOf(c: Content): number {
  const { rig } = c;
  if (!rig || bendsParts(c)) return -1;
  // the shapes of a Vector drawing go one by one as soon as anything is set for a shape or a bone
  const own = !!rig.bind?.bones || ownWays(rig.bones), each = c.kind === 'vector' && rig.shapes === true && rig.bend === 'arc';
  return rig.bind?.shapes ? (each || !own ? -1 : pictureRig(rig).sole) : each && own ? -1 : pictureRig(rig).sole;
}

/** Whether all of a block's picture goes with one of its own bones. A Vector drawing with shapes bound otherwise goes shape by shape. */
export const soleBone = (c: Content): boolean => soleOf(c) >= 0;

/** What the one bone a block goes with does to its picture, in the picture's own space; null when it does not go with one. */
export function soleMatrix(c: Content, pose: Pose | null): Six | null {
  const i = pose && c.rig ? soleOf(c) : -1;
  return c.rig && i >= 0 ? rigidMatrix(c.rig, pose, i) : null;
}

/** The turn and move of bone `i` in a pose, as a matrix. */
export function rigidMatrix(rig: Rig, pose: Pose | null, i: number): Six {
  const r = posed(rig, pose).rigid, o = i * 4;
  return [r[o], r[o + 1], -r[o + 1], r[o], r[o + 2], r[o + 3]];
}

/** True when the content has a rig whose mesh bends its picture at this moment: any bone is turned. */
export function bonesActive(c: Content, a: Animated): boolean {
  return !!c.rig && c.rig.bones.length > 0 && !!a.bones && !bendsShapes(c) && !bendsParts(c) && soleOf(c) === -1;
}

// ---- Skinning --------------------------------------------------------------------

/** Deformed positions of every skin vertex (x, y pairs, content space). */
export function skinPoints(skin: Skin, mats: Float64Array, out?: Float32Array): Float32Array {
  const nv = skin.rx.length;
  const pts = out && out.length >= nv * 2 ? out : new Float32Array(nv * 2);
  for (let v = 0; v < nv; v++) {
    const x = skin.rx[v], y = skin.ry[v];
    let ox = 0, oy = 0;
    for (let s = v * skin.per; s < (v + 1) * skin.per; s++) {
      const w = skin.bw[s];
      if (w === 0) continue;
      const o = skin.bi[s] * 6;
      ox += w * (mats[o] * x + mats[o + 2] * y + mats[o + 4]);
      oy += w * (mats[o + 1] * x + mats[o + 3] * y + mats[o + 5]);
    }
    pts[v * 2] = ox;
    pts[v * 2 + 1] = oy;
  }
  return pts;
}

export interface Bender {
  /** Whether a bone is longer or shorter than at rest: then even one bone moves its points apart. */
  longer: boolean;
  /** Where a point at rest goes that the bones at `from` move: written to `out` at `at`. */
  place(x: number, y: number, bi: Int16Array, bw: Float32Array, from: number, out: Float32Array | Float64Array | number[], at: number): void;
  /** The turn and shift those bones make of it together, as a canvas matrix; with a First, for what is round (x, y) at rest. */
  matrix(bi: Int16Array, bw: Float32Array, from: number, x?: number, y?: number): [number, number, number, number, number, number];
  /** What bends the picture before the bones do, if anything does: then even one bone does more than turn and move. */
  first?: First | null;
}

/** What bends a block's picture before its bones do: its Mesh (mesh-draw.ts). `sig` tells one such bend from another, `piece` is how long a straight side may be left. */
export interface First { bend: (x: number, y: number, out: number[]) => void; sig: string; piece: number }

/** The bones at work on a picture that `first` has bent at rest. */
export function bentFirst(by: Bender, first: First | null): Bender {
  if (!first) return by;
  const { bend } = first, o = [0, 0], u = [0, 0], v = [0, 0], D = 4;
  return {
    longer: by.longer,
    first,
    place: (x, y, bi, bw, from, out, at) => { bend(x, y, o); by.place(o[0], o[1], bi, bw, from, out, at); },
    matrix: (bi, bw, from, x = 0, y = 0) => {
      bend(x, y, o); bend(x + D, y, u); bend(x, y + D, v);
      const a = (u[0] - o[0]) / D, b = (u[1] - o[1]) / D, c = (v[0] - o[0]) / D, d = (v[1] - o[1]) / D, e = o[0] - a * x - c * y, f = o[1] - b * x - d * y, m = by.matrix(bi, bw, from);
      return [m[0] * a + m[2] * b, m[1] * a + m[3] * b, m[0] * c + m[2] * d, m[1] * c + m[3] * d, m[0] * e + m[2] * f + m[4], m[1] * e + m[3] * f + m[5]];
    },
  };
}

/**
 * How a rig with round joints moves points in a pose. The bones' turns are blended, not the places they give (dual
 * complex numbers: a turn and a shift as one half-angle pair), so a point keeps its distance from the joint it bends
 * round and an elbow does not pinch. What a longer bone adds is blended first, at rest.
 */
export function bender(rig: Rig, pose: Pose | null): Bender {
  const p = posed(rig, pose), n = rig.bones.length, dual = new Float64Array(n * 4), mix = [0, 0, 0, 0];
  for (let i = 0; i < n; i++) {
    const h = p.turn[i] / 2, c = Math.cos(h), s = Math.sin(h), tx = p.rigid[i * 4 + 2], ty = p.rigid[i * 4 + 3];
    dual[i * 4] = c; dual[i * 4 + 1] = s;
    dual[i * 4 + 2] = (tx * c + ty * s) / 2; dual[i * 4 + 3] = (ty * c - tx * s) / 2;
  }
  const longer = p.long.some((l) => l !== 1);
  const blend = (bi: Int16Array, bw: Float32Array, from: number): void => {
    let a = 0, b = 0, c = 0, d = 0;
    const first = bi[from] * 4;
    for (let s = from; s < from + PER; s++) {
      let w = bw[s];
      if (w === 0) continue;
      const o = bi[s] * 4;
      // the two halves of a full turn mean the same place: the one nearer to the first bone's is taken
      if (dual[o] * dual[first] + dual[o + 1] * dual[first + 1] < 0) w = -w;
      a += w * dual[o]; b += w * dual[o + 1]; c += w * dual[o + 2]; d += w * dual[o + 3];
    }
    mix[0] = a; mix[1] = b; mix[2] = c; mix[3] = d;
  };
  return {
    longer,
    place: (x, y, bi, bw, from, out, at) => {
      if (longer) {
        const X = x, Y = y;
        for (let s = from; s < from + PER; s++) {
          const w = bw[s], i = bi[s];
          if (w === 0 || p.long[i] === 1) continue;
          const q = stretched(rig.bones[i], p.long[i], X, Y);
          x += w * (q[0] - X); y += w * (q[1] - Y);
        }
      }
      blend(bi, bw, from);
      const [a, b, c, d] = mix, l = a * a + b * b || 1e-12, mx = a * x - b * y + 2 * c, my = a * y + b * x + 2 * d;
      out[at] = (a * mx - b * my) / l;
      out[at + 1] = (a * my + b * mx) / l;
    },
    matrix: (bi, bw, from) => {
      blend(bi, bw, from);
      const [a, b, c, d] = mix, l = a * a + b * b || 1e-12, cs = (a * a - b * b) / l, sn = (2 * a * b) / l;
      return [cs, sn, -sn, cs, (2 * (a * c - b * d)) / l, (2 * (a * d + b * c)) / l];
    },
  };
}

/** Where one bone alone takes a point: turned and moved with it, and drawn out along it when it is longer. */
export function carrier(rig: Rig, pose: Pose | null): (i: number, x: number, y: number, out: Float32Array | Float64Array | number[], at: number) => void {
  const p = posed(rig, pose), r = p.rigid;
  return (i, x, y, out, at) => {
    if (p.long[i] !== 1) [x, y] = stretched(rig.bones[i], p.long[i], x, y);
    const o = i * 4;
    out[at] = r[o] * x - r[o + 1] * y + r[o + 2]; out[at + 1] = r[o + 1] * x + r[o] * y + r[o + 3];
  };
}

/** The skin of a rig in a pose. `into` takes the skin's own points to where the rig's bones are (a drawing inside a group with bones), `first` bends them there before the bones do. */
export function posedSkin(rig: Rig, skin: Skin, pose: Pose | null, out?: Float32Array, into: Six | null = null, first: First | null = null): Float32Array {
  if (first) {
    const n = skin.rx.length, rx = new Float32Array(n), ry = new Float32Array(n), o = [0, 0], [a, b, c, d, e, f] = into ?? [1, 0, 0, 1, 0, 0];
    for (let v = 0; v < n; v++) { const x = skin.rx[v], y = skin.ry[v]; first.bend(a * x + c * y + e, b * x + d * y + f, o); rx[v] = o[0]; ry[v] = o[1]; }
    return posedSkin(rig, { ...skin, rx, ry }, pose, out);
  }
  if (rig.bend !== 'arc') return skinPoints(skin, boneMatrices(rig, pose), out);
  const nv = skin.rx.length, pts = out && out.length >= nv * 2 ? out : new Float32Array(nv * 2), [a, b, c, d, e, f] = into ?? [1, 0, 0, 1, 0, 0];
  const alone = skin.per === 1 ? carrier(rig, pose) : null, by = alone ? null : bender(rig, pose);
  for (let v = 0; v < nv; v++) {
    const rx = skin.rx[v], ry = skin.ry[v], x = into ? a * rx + c * ry + e : rx, y = into ? b * rx + d * ry + f : ry;
    if (alone) alone(skin.bi[v], x, y, pts, v * 2); else by!.place(x, y, skin.bi, skin.bw, v * PER, pts, v * 2);
  }
  return pts;
}

/** The point at rest that a point of the posed skin came from, to paint on a posed picture; beside the skin the nearest corner's, or with `beside` false none (NaN). */
export function restAt(skin: Skin, pts: Float32Array, x: number, y: number, beside = true): [number, number] {
  const { cols, rows, rx, ry } = skin;
  let best = 0, bd = Infinity;
  const inside = (a: number, b: number, c: number): [number, number] | null => {
    const ax = pts[a * 2], ay = pts[a * 2 + 1], ux = pts[b * 2] - ax, uy = pts[b * 2 + 1] - ay, vx = pts[c * 2] - ax, vy = pts[c * 2 + 1] - ay, det = ux * vy - uy * vx;
    if (Math.abs(det) < 1e-9) return null;
    const s = ((x - ax) * vy - (y - ay) * vx) / det, t = ((y - ay) * ux - (x - ax) * uy) / det;
    return s >= -1e-6 && t >= -1e-6 && s + t <= 1 + 1e-6 ? [rx[a] + s * (rx[b] - rx[a]) + t * (rx[c] - rx[a]), ry[a] + s * (ry[b] - ry[a]) + t * (ry[c] - ry[a])] : null;
  };
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    if (skin.on && !skin.on[j * cols + i]) continue;
    const a = j * (cols + 1) + i, d = Math.hypot(pts[a * 2] - x, pts[a * 2 + 1] - y);
    if (d < bd) { bd = d; best = a; }
    const hit = inside(a, a + 1, a + cols + 1) ?? inside(a + 1, a + cols + 2, a + cols + 1);
    if (hit) return hit;
  }
  return beside ? [rx[best], ry[best]] : [NaN, NaN];
}

/**
 * The skinned content as triangles in warpQuads's layout: source corners in content space, destination corners
 * in Stage space (movie pixels, the content's move / scale / rotation applied) when `stage` is given, else in
 * content space (so Warp / Distort can take the result as its picture).
 */
export function boneQuads(rig: Rig, pose: Pose | null, rect: Rect, w: number, h: number, stage: Animated | null, area: R4 | null = null, cover: Cover | null = null, first: First | null = null): Float32Array {
  const skin = skinOf(rig, rect, area, cover);
  const nv = skin.rx.length;
  const pts = posedSkin(rig, skin, pose, grab('bone-pts', nv * 2), null, first);
  if (stage) {
    const s = [0, 0];
    for (let v = 0; v < nv; v++) {
      localToStage(stage, w, h, pts[v * 2], pts[v * 2 + 1], s);
      pts[v * 2] = s[0];
      pts[v * 2 + 1] = s[1];
    }
  }
  return skinQuads(skin, pts);
}

/** The triangles of a skin whose points are at `pts`. */
export function skinQuads(skin: Skin, pts: Float32Array): Float32Array {
  const { cols } = skin, cells = skin.order ? skin.order.length : cols * skin.rows;
  const out = grab('bone-quads', cells * 24);
  let p = 0;
  const tri = (a: number, b: number, c: number): void => {
    out[p++] = skin.rx[a]; out[p++] = skin.ry[a];
    out[p++] = skin.rx[b]; out[p++] = skin.ry[b];
    out[p++] = skin.rx[c]; out[p++] = skin.ry[c];
    out[p++] = pts[a * 2]; out[p++] = pts[a * 2 + 1];
    out[p++] = pts[b * 2]; out[p++] = pts[b * 2 + 1];
    out[p++] = pts[c * 2]; out[p++] = pts[c * 2 + 1];
  };
  for (let n = 0; n < cells; n++) {
    const cell = skin.order ? skin.order[n] : n, a = cell + Math.floor(cell / cols), b = a + 1, c = a + cols + 1, d = c + 1;
    tri(a, b, c);
    tri(b, d, c);
  }
  return out;
}

/** Where each bone's own triangles begin in what boneQuads() gives, to lay them over one another; null for a rig from before 1.4.0, whose later triangles replace the earlier ones. */
export const boneSheets = (rig: Rig, rect: Rect, area: R4 | null = null, cover: Cover | null = null): number[] | null => skinOf(rig, rect, area, cover).sheets ?? null;

// ---- Rig edits (pure; each returns a new Content) -------------------------------------

/** How a block's first bones are set up: round joints, in a Vector drawing the shapes bend one by one, in a group the drawings, and in a Drawing or Flipbook the layers. */
export const newRig = (c: Content): Omit<Rig, 'bones'> => (c.kind === 'vector' ? { bend: 'arc', shapes: true } : c.kind === 'group' || c.kind === 'drawing' || c.kind === 'flipbook' ? { bend: 'arc', parts: true } : { bend: 'arc' });

export function addBone(c: Content, bone: Bone): Content {
  const rig: Rig = { ...(c.rig ?? newRig(c)), bones: [...(c.rig?.bones ?? []), bone] };
  return { ...c, rig };
}

/** Remove a bone, its descendants and their keys. */
export function deleteBone(c: Content, id: string): Content {
  const rig = c.rig;
  if (!rig || !rig.bones.some((b) => b.id === id)) return c;
  const gone = new Set([id]);
  for (let grew = true; grew;) {
    grew = false;
    for (const b of rig.bones) if (b.parent !== undefined && gone.has(b.parent) && !gone.has(b.id)) { gone.add(b.id); grew = true; }
  }
  const bones = rig.bones.filter((b) => !gone.has(b.id));
  const keys = (c.keys ?? []).flatMap((lane) => {
    if (lane.kind !== 'bones') return [lane];
    const channels: typeof lane.channels = {};
    for (const ch in lane.channels) if (!gone.has(boneOfChannel(ch)) && lane.channels[ch].length) channels[ch] = lane.channels[ch];
    return Object.keys(channels).length ? [{ ...lane, channels }] : [];
  });
  const next: Content = { ...c, keys };
  if (bones.length) next.rig = { ...rig, bones };
  else delete next.rig;
  return next;
}

export function setMesh(c: Content, px: number): Content {
  if (!c.rig) return c;
  const mesh = Math.min(MESH_MAX, Math.max(MESH_MIN, Math.round(px)));
  return c.rig.mesh === mesh ? c : { ...c, rig: { ...c.rig, mesh } };
}
