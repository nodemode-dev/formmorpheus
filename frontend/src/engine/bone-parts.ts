// The bones of a group at work on the drawings inside it. Each drawing is moved by itself, in a way of its own (Bind): its
// points or a mesh over it blended between the bones that run through it, every point with one bone, or the whole of it
// with one bone. The bones are carried into the drawing's own space to find what they hold there, and its points into the
// group's space to be moved. Pure apart from reading the ink.
import { coverOf, onInk, drawnCover, type Cover } from './bone-ground';
import { bender, bendsParts, boneArea, boneRect, boneTip, holders, laid, meshSize, ownPaint, posedSkin, rigidBone, rigidMatrix, skinOf, skinQuads, weigher, type Bender, type Laid, type Skin } from './bones';
import type { InkOf, R4 } from './ink';
import { animate, type Animated } from './keys';
import { end } from './model';
import { srcFrame } from './retime';
import { stageBox } from './shape-ops';
import { apply, bindOf, IDENT, invert, memberMatrix, mul, type Mat } from './transform';
import type { Bind, Bone, Content, Movie, Pose, Rig, Track } from './types';
import type { Moved } from './vector-bones';
import { vectorHooks } from './vector-hooks';
import { grab, type Rect } from './warp-draw';

/** How a drawing, or a shape of one, lies on each bone at rest: the share of the bone in it, how near its middle the bone runs (0 to 1), the share of it that is nearest to the bone, whether it encloses anything, and how large it is beside the others. */
export interface PartFit { share: Float64Array; mid: Float64Array; near: Float64Array; area: boolean; size: number }

// ---- Ink of anything ------------------------------------------------------------------

const LONG = 512;
const inks = new Map<string, Cover | null>();
const INKS_KEPT = 48;
const keep = (key: string, c: Cover | null): Cover | null => { if (inks.size >= INKS_KEPT) inks.delete(inks.keys().next().value as string); inks.set(key, c); return c; };

/** The box a block fills in its own picture's space, for one that has no ink to read. */
function boxOf(c: Content, movie: Movie, local: number): R4 | null {
  const s = stageBox(c, local + c.start, movie);
  if (s) return [movie.width / 2 + s.cx - s.w / 2, movie.height / 2 + s.cy - s.h / 2, movie.width / 2 + s.cx + s.w / 2, movie.height / 2 + s.cy + s.h / 2];
  if (c.kind === 'audio' || c.kind === 'adjust') return null;
  const r = boneRect(c, movie);
  return [r.x, r.y, r.x + r.w, r.y + r.h];
}

interface Leaf { cover: Cover | null; box: R4; to: Mat; key: string }

/** Every drawn thing in a block, with where it lies in the block's own space. */
function leavesOf(c: Content, movie: Movie, local: number, ink: InkOf | null, to: Mat, out: Leaf[], deep = 0): void {
  if (c.kind === 'group') {
    if (deep > 8) return;
    const f = srcFrame(c, local);
    for (const x of shownIn(c.tracks, f)) leavesOf(x, movie, f - x.start, ink, mul(to, memberMatrix(movie, x, f, animate(x, f - x.start))), out, deep + 1);
    return;
  }
  const cover = c.kind === 'vector' ? vectorInk(c, movie, local) : coverOf(c, movie, local, ink), box = cover ? null : boneArea(c, movie, local, ink) ?? (c.kind === 'vector' ? null : boxOf(c, movie, local));
  if (cover) out.push({ cover, box: [cover.box.x, cover.box.y, cover.box.x + cover.box.w, cover.box.y + cover.box.h], to, key: `${cover.key}@${to.map((v) => Math.round(v * 1000) / 1000)}` });
  else if (box) out.push({ cover: null, box, to, key: `${box.map(Math.round)}@${to.map((v) => Math.round(v * 1000) / 1000)}` });
}

/** The blocks that show inside a group at its own frame, the top one first. */
export function shownIn(tracks: Track[], f: number): Content[] {
  return tracks.flatMap((t) => { const x = t.hidden ? undefined : t.content.find((q) => f >= q.start && f < end(q)); return x && !x.hidden && x.opacity > 0 && x.kind !== 'audio' && x.kind !== 'adjust' ? [x] : []; });
}

/** The ink of a Vector drawing at a frame. */
function vectorInk(c: Content, movie: Movie, local: number): Cover | null {
  const key = vectorHooks.key?.(c, local);
  if (!key) return null;
  const id = `v${key}|${movie.width}x${movie.height}`, have = inks.get(id);
  if (have !== undefined) return have;
  const d = drawnCover(c, movie, local);
  return keep(id, d && d.share > 0 ? { ...d, key: id } : null);
}

/** Where a block has ink, whatever it is made of: pictures, a Vector drawing, or a group with all it holds. Null when that says nothing. */
export function inkOf(c: Content, movie: Movie, local: number, ink: InkOf | null): Cover | null {
  if (c.kind === 'vector') return vectorInk(c, movie, local);
  if (c.kind !== 'group') return coverOf(c, movie, local, ink);
  const all: Leaf[] = [], box = boneRect(c, movie);
  leavesOf(c, movie, local, ink, IDENT, all);
  if (!all.length) return null;
  const key = `g${box.x},${box.y},${box.w},${box.h}|${all.map((l) => l.key).join('+')}`, have = inks.get(key);
  if (have !== undefined) return have;
  const k = LONG / Math.max(box.w, box.h), w = Math.max(1, Math.round(box.w * k)), h = Math.max(1, Math.round(box.h * k)), on = new Uint8Array(w * h);
  for (const l of all) {
    const back = invert(l.to), at = l.cover ? onInk(l.cover) : (x: number, y: number): boolean => x >= l.box[0] && x <= l.box[2] && y >= l.box[1] && y <= l.box[3];
    if (!back) continue;
    const q = [[0, 1], [2, 1], [2, 3], [0, 3]].map(([i, j]) => apply(l.to, l.box[i], l.box[j]));
    const cell = (v: number, o: number, n: number): number => Math.min(n, Math.max(0, Math.floor((v - o) * k)));
    const x0 = cell(Math.min(...q.map((p) => p[0])), box.x, w), x1 = cell(Math.max(...q.map((p) => p[0])), box.x, w - 1), y0 = cell(Math.min(...q.map((p) => p[1])), box.y, h), y1 = cell(Math.max(...q.map((p) => p[1])), box.y, h - 1);
    // four places in each cell, so that a thin line is not stepped over
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (!on[y * w + x]) for (const [u, v] of [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]]) {
      const [px, py] = apply(back, box.x + (x + u) / k, box.y + (y + v) / k);
      if (at(px, py)) { on[y * w + x] = 1; break; }
    }
  }
  let n = 0;
  for (const v of on) n += v;
  return keep(key, n ? { key, box, mask: { w, h, on }, share: n / on.length } : null);
}

/** The box round what has ink. */
export function inkBox({ box, mask }: Cover): Rect {
  let a = mask.w, b = mask.h, c = -1, d = -1;
  for (let y = 0; y < mask.h; y++) for (let x = 0; x < mask.w; x++) if (mask.on[y * mask.w + x]) { if (x < a) a = x; if (x > c) c = x; if (y < b) b = y; d = y; }
  if (c < 0) return box;
  const kx = box.w / mask.w, ky = box.h / mask.h;
  return { x: box.x + a * kx, y: box.y + b * ky, w: (c + 1 - a) * kx, h: (d + 1 - b) * ky };
}

/** Where a block has ink, for the mesh its own bones bend it with. A picture made before 1.6.0, whose binding was never touched, keeps the mesh it had. */
export const groundOf = (c: Content, movie: Movie, local: number, ink: InkOf | null): Cover | null => (c.rig?.bind?.how ? inkOf(c, movie, local, ink) : coverOf(c, movie, local, ink));

// ---- A drawing on the group's bones ---------------------------------------------------

/** A group whose bones move its drawings one by one, at a moment. `up`: from the space the drawings are being laid in to the group's (a folder inside it lies between). */
export interface Hold { movie: Movie; group: Content; rig: Rig; pose: Pose | null; /** The group's own frame, as its drawings count it. */ f: number; up: Mat; ink: InkOf | null; ties: { of: Map<string, Uint8Array> | null } }

export const holdOf = (movie: Movie, group: Content, pose: Pose | null, f: number, ink: InkOf | null): Hold | null => (group.rig && bendsParts(group) && group.rig.bones.length ? { movie, group, rig: group.rig, pose, f, up: IDENT, ink, ties: { of: null } } : null);

/** A part of the group as the bones find it: its place in the group and how it is bound. */
export interface Part { c: Content; local: number; to: Mat; bind: Bind | undefined }

/** Whether a folder in the group hands the bones on to what it holds: it has no binding and no bones of its own. */
const opens = (movie: Movie, c: Content): boolean => c.kind === 'group' && !c.rig && !bindOf(movie, c)?.how;

const merged = new WeakMap<Bind, { of: Bind; out: Bind }>();

/** How a drawing of the group is bound: its own way, or the group's with what was painted on the drawing itself. */
function wayOf(h: Hold, c: Content): Bind | undefined {
  const own = bindOf(h.movie, c), all = h.rig.bind;
  if (!own || !all || own.how) return own ?? all;
  const have = merged.get(own);
  if (have?.of === all) return have.out;
  const out: Bind = { ...own, ...(all.how ? { how: all.how } : {}), ...(own.polys === undefined && all.polys !== undefined ? { polys: all.polys } : {}) };
  merged.set(own, { of: all, out });
  return out;
}

/** Every drawing the group's bones move by itself, the top one first. */
export function partsOf(h: Hold): Part[] {
  const out: Part[] = [], walk = (tracks: Track[], f: number, to: Mat, deep: number): void => {
    for (const c of shownIn(tracks, f)) {
      const local = f - c.start, at = mul(to, memberMatrix(h.movie, c, f, animate(c, local)));
      if (opens(h.movie, c) && deep < 8) walk(c.tracks, srcFrame(c, local), at, deep + 1);
      else out.push({ c, local, to: at, bind: wayOf(h, c) });
    }
  };
  walk(h.group.tracks, h.f, IDENT, 0);
  return out;
}

const CARRIED = 6;
interface Carried { sig: string; bind: Bind | undefined; rig: Rig }
const carriedRigs = new WeakMap<Rig, Map<string, Carried[]>>();

/** The group's bones as they lie in a drawing's own space, with the drawing's binding; `only`: the bones that may move it. */
export function rigIn(h: Hold, p: Part, only: Uint8Array | null): Rig {
  let all = carriedRigs.get(h.rig);
  if (!all) { all = new Map(); carriedRigs.set(h.rig, all); }
  const list = all.get(p.c.id) ?? [], sig = `${p.to.join()}|${only ? only.join('') : ''}`, have = list.find((x) => x.sig === sig && x.bind === p.bind);
  if (have) return have.rig;
  const back = invert(p.to) ?? IDENT, size = Math.sqrt(Math.abs(p.to[0] * p.to[3] - p.to[1] * p.to[2])) || 1;
  const bones = h.rig.bones.map((b): Bone => {
    const t = boneTip(b), [x, y] = apply(back, b.x, b.y), [tx, ty] = apply(back, t[0], t[1]);
    return { ...b, x, y, length: Math.max(1e-3, Math.hypot(tx - x, ty - y)), angle: (Math.atan2(ty - y, tx - x) * 180) / Math.PI };
  });
  const rig: Rig = { bones, bend: 'arc', shapes: true, mesh: meshSize(h.rig) / size, ...(p.bind ? { bind: p.bind } : {}), ...(p.bind?.paint ? { paint: p.bind.paint } : {}) };
  const w = h.rig.paint?.w, more: Laid = { only, paint: null, paints: new Set(w ? Object.keys(w) : []) };
  if (w) more.paint = (id, x, y) => ownPaint(h.rig.paint, id, ...apply(p.to, x, y));
  laid.set(rig, more);
  list.unshift({ sig, bind: p.bind, rig });
  if (list.length > CARRIED) list.pop();
  all.set(p.c.id, list);
  return rig;
}

const PLACES = 9;
const LOOKS = 600;
const fits = new WeakMap<Rig, Map<string, PartFit[]>>();

/** How a drawing lies on the bones: a Vector drawing shape by shape, anything else as a whole. */
function fitOf(h: Hold, p: Part): PartFit[] {
  const rig = rigIn(h, p, null);
  if (p.c.kind === 'vector') return vectorHooks.fit?.(p.c, p.local, rig) ?? [];
  let kept = fits.get(rig);
  if (!kept) { kept = new Map(); fits.set(rig, kept); }
  const cover = inkOf(p.c, h.movie, p.local, h.ink), box = boxOf(p.c, h.movie, p.local), key = cover ? cover.key : String(box?.map(Math.round));
  const have = kept.get(key);
  if (have) return have;
  const fit = [inkFit(rig, cover, box)];
  if (kept.size > 24) kept.clear();
  kept.set(key, fit);
  return fit;
}

/** How a picture lies on the bones, by its ink or, without any to read, by its box. */
function inkFit(rig: Rig, cover: Cover | null, box: R4 | null): PartFit {
  const nb = rig.bones.length, out: PartFit = { share: new Float64Array(nb), mid: new Float64Array(nb), near: new Float64Array(nb), area: true, size: 1 }, grip = holders(rig);
  if (!cover && !box) return out;
  const b4 = box as R4, inside = cover ? onInk(cover) : (x: number, y: number): boolean => x >= b4[0] && x <= b4[2] && y >= b4[1] && y <= b4[3];
  const step = cover ? cover.box.w / cover.mask.w : Math.max(1, Math.max(b4[2] - b4[0], b4[3] - b4[1]) / 256), most = 600;
  rig.bones.forEach((b, i) => {
    if (!grip[i]) return;
    const t = boneTip(b), dx = t[0] - b.x, dy = t[1] - b.y, l = Math.hypot(dx, dy) || 1, nx = (-dy / l) * step, ny = (dx / l) * step;
    let inn = 0, mid = 0;
    for (let s = 0; s < PLACES; s++) {
      const u = (s + 0.5) / PLACES, x = b.x + dx * u, y = b.y + dy * u;
      if (!inside(x, y)) continue;
      const run = (d: number): number => { let n = 1; while (n < most && inside(x + nx * n * d, y + ny * n * d)) n++; return n; }, a = run(1), c = run(-1);
      inn++; mid += Math.min(a, c) / Math.max(a, c);
    }
    out.share[i] = inn / PLACES; out.mid[i] = inn ? mid / inn : 0;
  });
  const by = weigher(rig);
  let seen = 0;
  const look = (x: number, y: number): void => { out.near[by.near(x, y)]++; seen++; };
  if (cover) {
    const { mask, box: r } = cover, total = Math.max(1, cover.share * mask.on.length), every = Math.max(1, Math.floor(total / LOOKS));
    for (let i = 0, n = 0; i < mask.on.length; i++) if (mask.on[i] && n++ % every === 0) look(r.x + (((i % mask.w) + 0.5) * r.w) / mask.w, r.y + ((Math.floor(i / mask.w) + 0.5) * r.h) / mask.h);
  } else for (let j = 0; j < 12; j++) for (let i = 0; i < 12; i++) look(b4[0] + ((i + 0.5) / 12) * (b4[2] - b4[0]), b4[1] + ((j + 0.5) / 12) * (b4[3] - b4[1]));
  if (seen) for (let i = 0; i < nb; i++) out.near[i] /= seen;
  return out;
}

/** As between the shapes of one drawing (vector-bones.ts): a bone moves the drawings it runs through the middle of. */
const IN = 0.2, MIDDLE = 0.2, BESIDE = 0.5, CLOSE = 0.3, ALONG = 0.15;

/** The bones that move each drawing of the group. One that no bone runs through goes with the bones nearest to it. */
function tiesOf(h: Hold): Map<string, Uint8Array> {
  if (h.ties.of) return h.ties.of;
  const nb = h.rig.bones.length, out = new Map<string, Uint8Array>(), best = new Float64Array(nb);
  const all = partsOf(h).filter((p) => rigidBone(h.rig, p.bind) < 0).map((p) => ({ id: p.c.id, f: fitOf(h, p) }));
  for (const { f } of all) for (const s of f) for (let i = 0; i < nb; i++) if (s.share[i] >= IN && s.mid[i] > best[i]) best[i] = s.mid[i];
  for (const { id, f } of all) {
    const on = new Uint8Array(nb);
    for (const s of f) {
      let any = false;
      for (let i = 0; i < nb; i++) if (s.share[i] >= IN && s.mid[i] >= MIDDLE && s.mid[i] >= BESIDE * best[i]) { on[i] = 1; any = true; }
      if (any) continue;
      const top = s.near.indexOf(Math.max(...s.near)), least = s.area ? CLOSE : ALONG;
      for (let i = 0; i < nb; i++) if (i === top || s.near[i] >= least) on[i] = 1;
    }
    out.set(id, on);
  }
  h.ties.of = out;
  return out;
}

/** The bone a whole drawing goes with when it is bound to one: the bone that runs through most of it, else the one nearest to it. */
export function boneFor(h: Hold, p: Part): string {
  let best = 0, most = -1;
  for (let i = 0; i < h.rig.bones.length; i++) {
    let v = 0;
    for (const s of fitOf(h, p)) v += s.size * (s.near[i] + (s.share[i] >= IN ? s.share[i] * (0.2 + s.mid[i]) : 0));
    if (v > most) { most = v; best = i; }
  }
  return h.rig.bones[best].id;
}

/** The bones of a drawing's own space for what the group makes of it now. */
export const heldRig = (h: Hold, p: Part): Rig => rigIn(h, p, tiesOf(h).get(p.c.id) ?? null);

/** How the group's bones move points that are given in a drawing's own space. */
export function throughTo(h: Hold, to: Mat): Moved {
  const by = bender(h.rig, h.pose), back = invert(to) ?? IDENT, q = [0, 0];
  const moved: Bender = {
    longer: by.longer,
    place: (x, y, bi, bw, from, out, at) => { by.place(to[0] * x + to[2] * y + to[4], to[1] * x + to[3] * y + to[5], bi, bw, from, q, 0); out[at] = back[0] * q[0] + back[2] * q[1] + back[4]; out[at + 1] = back[1] * q[0] + back[3] * q[1] + back[5]; },
    matrix: (bi, bw, from) => mul(back, mul(by.matrix(bi, bw, from), to)),
  };
  return { by: moved, sig: `${JSON.stringify(h.pose)}|${to.join()}` };
}

/** The mesh over a drawing, in the drawing's own space. */
export function meshOf(h: Hold, p: Part): Skin {
  const { movie, ink } = h, a = animate(p.c, p.local);
  // one that bends by itself first may reach anywhere
  if (a.warp || a.distort || p.c.rig?.bones.length) return skinOf(heldRig(h, p), boneRect(p.c, movie));
  const area = boneArea(p.c, movie, p.local, ink) ?? (p.c.kind === 'shape' || p.c.kind === 'solid' ? boxOf(p.c, movie, p.local) : null);
  return skinOf(heldRig(h, p), meshRect(p.c, movie, area), area, p.c.kind === 'video' ? null : inkOf(p.c, movie, p.local, ink));
}

/** A Shape can lie outside the movie's frame, so its mesh is laid over its own box. */
const meshRect = (c: Content, movie: Movie, area: R4 | null): Rect => (area && (c.kind === 'shape' || c.kind === 'solid') ? { x: area[0], y: area[1], w: Math.max(1, area[2] - area[0]), h: Math.max(1, area[3] - area[1]) } : boneRect(c, movie));

/** What the group's bones make of one of its drawings. */
export type Held =
  /** All of it goes with one bone: the matrix lies between the group and the drawing's own place in it. */
  | { how: 'bone'; m: Mat }
  /** A Vector drawing whose own points move. */
  | { how: 'points'; rig: Rig; moved: Moved }
  /** Anything else, bent on a mesh over it. */
  | { how: 'mesh'; skin: Skin; box: Rect; quads: (post: Mat) => Float32Array }
  /** A folder that hands the bones on. */
  | { how: 'folder'; hold: Hold };

/** How a content laid at the group's (or a folder's) frame `f` with its own values `a` is to be drawn; null as it is. */
export function heldAs(h: Hold, c: Content, f: number, a: Animated): Held | null {
  if (!h.pose || c.kind === 'audio' || c.kind === 'adjust') return null;
  const to = mul(h.up, memberMatrix(h.movie, c, f, a)), local = f - c.start, bind = wayOf(h, c);
  if (opens(h.movie, c)) return { how: 'folder', hold: { ...h, up: to } };
  const back = invert(h.up) ?? IDENT, sole = rigidBone(h.rig, bind);
  if (sole >= 0) return { how: 'bone', m: mul(back, mul(rigidMatrix(h.rig, h.pose, sole), h.up)) };
  const p: Part = { c, local, to, bind };
  if (c.kind === 'vector' && bind?.how !== 'mesh') return { how: 'points', rig: heldRig(h, p), moved: throughTo(h, to) };
  const skin = meshOf(h, p), n = skin.rx.length - 1;
  const box: Rect = { x: skin.rx[0], y: skin.ry[0], w: skin.rx[n] - skin.rx[0], h: skin.ry[n] - skin.ry[0] };
  return {
    how: 'mesh', skin, box,
    quads: (post) => {
      const pts = posedSkin(h.rig, skin, h.pose, grab('part-pts', skin.rx.length * 2), to), m = mul(post, back);
      for (let i = 0; i < skin.rx.length * 2; i += 2) { const x = pts[i], y = pts[i + 1]; pts[i] = m[0] * x + m[2] * y + m[4]; pts[i + 1] = m[1] * x + m[3] * y + m[5]; }
      const out = skinQuads(skin, pts);
      for (let i = 0; i < out.length; i += 12) for (let k = 0; k < 6; k += 2) { out[i + k] -= box.x; out[i + k + 1] -= box.y; }
      return out;
    },
  };
}

/** The part with id `id` among the group's drawings. */
export const partWith = (h: Hold, id: string): Part | undefined => partsOf(h).find((p) => p.c.id === id);

/** Where a pose has the points of a drawing's skin, in the group's space. */
export const skinInGroup = (h: Hold, p: Part, skin: Skin): Float32Array => posedSkin(h.rig, skin, h.pose, undefined, p.to);
