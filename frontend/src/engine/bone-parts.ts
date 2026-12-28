// The bones of a group at work on the drawings inside it. Each drawing is moved by itself, in a way of its own (Bind): its
// points or a mesh over it blended between the bones that run through it, every point with one bone, or the whole of it
// with one bone. The bones are carried into the drawing's own space to find what they hold there, and its points into the
// group's space to be moved. Pure apart from reading the ink.
import { coverOf, onInk, drawnCover, type Cover } from './bone-ground';
import { bender, bendsParts, bentFirst, boneArea, boneRect, boneTip, holders, laid, meshSize, ownPaint, pictureRig, posedSkin, rigidBone, rigidMatrix, skinOf, skinQuads, weigher, type Bender, type First, type Laid, type Skin } from './bones';
import { rigIndex } from './bone-pose';
import { asOne, letGo, listed, ownWays, polysOf, STILL, together } from './bone-ways';
import type { BindAt } from './bone-rig';
import { asGroup, isPart, layered, layerOf } from './drawing-parts';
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
  return all.length ? laidOver(all, box) : null;
}

/** The ink of several things together, in the space of `box`. */
function laidOver(all: Leaf[], box: Rect): Cover | null {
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
export const groundOf = (c: Content, movie: Movie, local: number, ink: InkOf | null): Cover | null => (c.rig && pictureRig(c.rig).rig.bind?.how ? inkOf(c, movie, local, ink) : coverOf(c, movie, local, ink));

// ---- A drawing on the group's bones ---------------------------------------------------

/** Bones picked by hand for what holds a part: of the bones that run through the part only these move it. */
type Among = readonly Readonly<Record<string, boolean>>[];

/** A layer's way to be bound where its Drawing says nothing, what is painted on that Drawing, and the Drawing's own id when it sits in a group. */
interface Within { bind: Bind | undefined; base?: Rig['paint']; part?: string; among?: Among }

/**
 * A group whose bones move its drawings one by one, or a Drawing or Flipbook whose bones move its layers, at a moment.
 * `up`: from the space the drawings are being laid in to the group's (a folder inside it lies between). `inn`: the Drawing
 * whose layers are being laid; `top`: the same for all of it, when the block is such a Drawing. `ties`: what is worked out
 * once for the whole of it.
 */
export interface Hold { movie: Movie; group: Content; rig: Rig; pose: Pose | null; /** The group's own frame, as its drawings count it. */ f: number; up: Mat; ink: InkOf | null; inn?: Within; top?: Within; /** The Mesh of the group, which bends its picture before the bones do. */ first?: First | null; ties: { of: Map<string, Uint8Array> | null; kin?: Map<string, string[]>; parts?: Part[]; held?: Map<string, Holding> } }

const handedOn = new WeakMap<Bind, Bind>();
/** A binding as those take it over that have none: the bones that were picked for the one thing are not theirs, but say which may be (`among`). */
function handed(b: Bind | undefined): Bind | undefined {
  if (!b?.bones) return b;
  let out = handedOn.get(b);
  if (!out) { const { bones: _b, ...rest } = b; out = rest; handedOn.set(b, out); }
  return out;
}
const amongOf = (b: Bind | undefined, more: Among | undefined): { among?: Among } => (b?.bones ? { among: [...(more ?? []), b.bones] } : more ? { among: more } : {});

export function holdOf(movie: Movie, group: Content, pose: Pose | null, f: number, ink: InkOf | null, first: First | null = null): Hold | null {
  const { rig } = group;
  if (!rig || !bendsParts(group) || !rig.bones.length) return null;
  const all: Within = { bind: handed(rig.bind), ...amongOf(rig.bind, undefined) };
  return { movie, group: asGroup(group), rig, pose, f, up: IDENT, ink, first, ...(group.kind === 'group' ? {} : { top: all, inn: all }), ties: { of: null } };
}

/** A part of the group as the bones find it: its place in the group and how it is bound. `at`: what an edit of its binding names. */
export interface Part { c: Content; local: number; to: Mat; bind: Bind | undefined; at: BindAt; base?: Rig['paint']; among?: Among }

/** Whether a folder in the group hands the bones on to what it holds: it has no binding and no bones of its own. A Drawing hands them on to its layers unless it goes with one bone or is to bend as one picture. */
function opens(movie: Movie, c: Content): boolean {
  if (c.rig || isPart(c)) return false;
  const bind = bindOf(movie, c);
  return c.kind === 'group' ? !bind?.how : layered(c) && bind?.how !== 'rigid' && !bind?.whole;
}

const merged = new WeakMap<Bind, { of: Bind; out: Bind }>();

/** How a drawing of the group is bound: its own way, or that of what it is in (`all`) with what was painted on the drawing itself. */
function wayOf(h: Hold, c: Content, all: Bind | undefined): Bind | undefined {
  const own = bindOf(h.movie, c);
  if (!own || !all || own.how) return own ?? all;
  const have = merged.get(own);
  if (have?.of === all) return have.out;
  const out: Bind = { ...own, ...(all.how ? { how: all.how } : {}), ...(own.bone === undefined && all.bone !== undefined ? { bone: all.bone } : {}), ...(own.polys === undefined && all.polys !== undefined ? { polys: all.polys } : {}) };
  merged.set(own, { of: all, out });
  return out;
}

const inner = new WeakMap<Bind, Bind>();

/** What the layers of a Drawing in the group take over from it. Its painting lies under theirs. */
function withinOf(h: Hold, c: Content): Within {
  const way = wayOf(h, c, handed(h.rig.bind)), among = amongOf(way, amongOf(h.rig.bind, undefined).among);
  if (!way?.paint && !way?.shapes) return { bind: handed(way), part: c.id, ...among };
  let bind = inner.get(way);
  if (!bind) { const { paint: _p, shapes: _s, bones: _b, ...rest } = way; bind = rest; inner.set(way, bind); }
  return { bind, part: c.id, ...(way.paint ? { base: way.paint } : {}), ...among };
}

/** What names a part for an edit: a drawing of the group, or a layer of a Drawing. */
const placeOf = (c: Content, inn: Within | undefined): BindAt => (inn ? { ...(inn.part !== undefined ? { part: inn.part } : {}), shape: layerOf(c.id) } : { part: c.id });

/** A drawing where it lies, with its binding: its own, or that of the group or the Drawing (`inn`) it is in. */
const partAs = (h: Hold, c: Content, local: number, to: Mat, inn: Within | undefined): Part => ({ c, local, to, bind: wayOf(h, c, inn ? inn.bind : handed(h.rig.bind)), at: placeOf(c, inn), ...(inn?.base ? { base: inn.base } : {}), ...(inn ? amongOf(undefined, inn.among) : amongOf(h.rig.bind, undefined)) });

/** Every drawing the group's bones move by itself, the top one first. */
export function partsOf(h: Hold): Part[] {
  if (h.ties.parts) return h.ties.parts;
  const out: Part[] = [], walk = (tracks: Track[], f: number, to: Mat, deep: number, inn: Within | undefined): void => {
    for (const c of shownIn(tracks, f)) {
      const local = f - c.start, at = mul(to, memberMatrix(h.movie, c, f, animate(c, local)));
      if (opens(h.movie, c) && deep < 8) walk(asGroup(c).tracks, srcFrame(c, local), at, deep + 1, c.kind === 'group' ? undefined : withinOf(h, c));
      else out.push(partAs(h, c, local, at, inn));
    }
  };
  walk(h.group.tracks, h.f, IDENT, 0, h.top);
  h.ties.parts = out;
  return out;
}

const CARRIED = 6;
interface Carried { sig: string; bind: Bind | undefined; base: Rig['paint']; under: Rig['paint']; rig: Rig }
const carriedRigs = new WeakMap<Bone[], Map<string, Carried[]>>();

const written = new WeakMap<object, string>();
const paintSig = (p: Rig['paint']): string => { if (!p) return ''; let s = written.get(p); if (s === undefined) { s = JSON.stringify(p); written.set(p, s); } return s; };

/** Whether two lists of bones picked by hand say the same. */
function sameList(a: Bind['bones'], b: Bind['bones']): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  const ids = Object.keys(a);
  return ids.length === Object.keys(b).length && ids.every((id) => a[id] === b[id]);
}

/** Whether two parts of a kind are bound alike. What a Drawing has for its layers does not matter to a layer. `painted`: whether paint that says the same counts as the same. */
function alikeBound(a: Bind | undefined, b: Bind | undefined, vector: boolean, painted = false): boolean {
  if (a === b) return true;
  return a?.how === b?.how && a?.bone === b?.bone && a?.polys === b?.polys && sameList(a?.bones, b?.bones) && a?.points === b?.points && (!vector || a?.shapes === b?.shapes) && (a?.paint === b?.paint || (painted && paintSig(a?.paint) === paintSig(b?.paint)));
}

/** The group's bones as they lie in a drawing's own space, with the drawing's binding; `only`: the bones that may move it; `as`: what they make of it together, where that was set bone by bone. The same object while nothing about them changed, also when another drawing was painted. */
export function rigIn(h: Hold, p: Part, only: Uint8Array | null, as: Holding | null = null): Rig {
  let all = carriedRigs.get(h.rig.bones);
  if (!all) { all = new Map(); carriedRigs.set(h.rig.bones, all); }
  const list = all.get(p.c.id) ?? [], sig = `${p.to.join()}|${only ? only.join('') : ''}|${meshSize(h.rig)}${as ? `|${as.on?.join('') ?? ''}` : ''}`;
  const have = list.find((x) => x.sig === sig && x.base === p.base && x.under === h.rig.paint && alikeBound(x.bind, p.bind, p.c.kind === 'vector'));
  if (have) return have.rig;
  const back = invert(p.to) ?? IDENT, size = Math.sqrt(Math.abs(p.to[0] * p.to[3] - p.to[1] * p.to[2])) || 1;
  const bones = h.rig.bones.map((b): Bone => {
    const t = boneTip(b), [x, y] = apply(back, b.x, b.y), [tx, ty] = apply(back, t[0], t[1]);
    return { ...b, x, y, length: Math.max(1e-3, Math.hypot(tx - x, ty - y)), angle: (Math.atan2(ty - y, tx - x) * 180) / Math.PI };
  });
  // the shapes of a Vector drawing put the ways of their own bones together
  const one = as && p.c.kind !== 'vector', bind = as ? as.bind : p.bind;
  const rig: Rig = { bones: one ? asOne(bones, as.solid) : bones, bend: 'arc', shapes: true, mesh: meshSize(h.rig) / size, ...(bind ? { bind } : {}), ...(p.bind?.paint ? { paint: p.bind.paint } : {}) };
  const over = h.rig.paint, { to } = p, more: Laid = { only, paint: null, paints: new Set(over ? Object.keys(over.w) : []), ...(as ? { not: letGo(p.bind?.bones), auto: as.on } : {}) };
  if (over) more.paint = (id, x, y) => ownPaint(over, id, ...apply(to, x, y));
  if (p.base) {
    // what is painted on the Drawing a layer belongs to, in the pixels they share
    const { base } = p, under = more.paint;
    more.paint = (id, x, y) => (under?.(id, x, y) ?? 0) + ownPaint(base, id, x, y);
    more.paints = new Set([...more.paints, ...Object.keys(base.w)]);
  }
  laid.set(rig, more);
  list.unshift({ sig, bind: p.bind, base: p.base, under: over, rig });
  if (list.length > CARRIED) list.pop();
  all.set(p.c.id, list);
  return rig;
}

const PLACES = 9;
const LOOKS = 600;
/** Two lines are the sides of a limb when neither is farther from the bone than this share of its length. */
const BETWEEN = 0.75;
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
  // a bone runs through the ink, or in line work, which has nothing in it, through what lies between two lines
  const held = rig.bones.filter((_, i) => grip[i]), usual = held.reduce((s, b) => s + b.length, 0) / Math.max(1, held.length), between = rig.bones.map(() => [0, 0]);
  let ink = 0, gap = 0;
  rig.bones.forEach((b, i) => {
    if (!grip[i]) return;
    const t = boneTip(b), dx = t[0] - b.x, dy = t[1] - b.y, l = Math.hypot(dx, dy) || 1, nx = (-dy / l) * step, ny = (dx / l) * step, wide = Math.max(1, (BETWEEN * Math.max(l, usual)) / step);
    let inn = 0, mid = 0;
    for (let s = 0; s < PLACES; s++) {
      const u = (s + 0.5) / PLACES, x = b.x + dx * u, y = b.y + dy * u, on = inside(x, y), end = on ? most : wide;
      if (!on && !cover) continue;
      const run = (d: number): number => { let n = 1; while (n < end && inside(x + nx * n * d, y + ny * n * d) === on) n++; return n; }, a = run(1), c = run(-1), m = Math.min(a, c) / Math.max(a, c);
      if (on) { inn++; mid += m; ink++; } else if (Math.max(a, c) < wide) { between[i][0]++; between[i][1] += m; gap++; }
    }
    out.share[i] = inn / PLACES; out.mid[i] = inn ? mid / inn : 0;
  });
  if (gap > ink) between.forEach(([n, m], i) => { const inn = out.share[i] * PLACES, all = inn + n; if (all) { out.mid[i] = (out.mid[i] * inn + m) / all; out.share[i] = all / PLACES; } });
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
  h.ties.kin = kinOf(h, out);
  h.ties.of = out;
  return out;
}

/** Drawings go together when they share this much of the bones that move either: the lines of a figure and its colors. */
const ALIKE = 0.6;

/** The drawings that lie on the same bones in the same place, by the id of each: they get the same bones here and the same ground below, so that lines and colors on layers of their own do not part. */
function kinOf(h: Hold, ties: Map<string, Uint8Array>): Map<string, string[]> {
  const list = partsOf(h).filter((p) => ties.has(p.c.id) && (p.c.kind === 'drawing' || p.c.kind === 'flipbook' || p.c.kind === 'image')), out = new Map<string, string[]>();
  const alike = (a: Uint8Array, b: Uint8Array): boolean => { let both = 0, any = 0; for (let i = 0; i < a.length; i++) { both += a[i] & b[i]; any += a[i] | b[i]; } return any > 0 && both / any >= ALIKE; };
  const was = new Map(list.map((p) => [p.c.id, ties.get(p.c.id) as Uint8Array]));
  for (const p of list) {
    if (out.has(p.c.id)) continue;
    const all = [p];
    for (let i = 0; i < all.length; i++) for (const q of list) if (!all.includes(q) && !out.has(q.c.id) && q.to.every((v, k) => Math.abs(v - p.to[k]) < 1e-3) && alike(was.get(all[i].c.id) as Uint8Array, was.get(q.c.id) as Uint8Array)) all.push(q);
    if (all.length < 2) continue;
    const on = new Uint8Array(h.rig.bones.length), ids = all.map((q) => q.c.id);
    for (const id of ids) (was.get(id) as Uint8Array).forEach((v, i) => { on[i] |= v; });
    for (const id of ids) { ties.set(id, on); out.set(id, ids); }
  }
  return out;
}

/** The ids of the drawings that go together with one, itself among them. */
export const kinWith = (h: Hold, p: Part): string[] => { tiesOf(h); return h.ties.kin?.get(p.c.id) ?? [p.c.id]; };

/**
 * A Drawing or Flipbook as the group of its layers, to be drawn. Layers right over one another that go together and are
 * bound alike have the same mesh, so they are drawn as one picture and bent once.
 */
export function drawnAs(h: Hold, c: Content): Content {
  const g = asGroup(c);
  tiesOf(h);
  const { kin } = h.ties;
  if (!kin?.size) return g;
  const parts = new Map(partsOf(h).map((p) => [p.c.id, p])), tracks: Track[] = [];
  let last: Part | undefined, joined = false;
  for (const t of g.tracks) {
    const x = t.content[0], p = t.hidden ? undefined : parts.get(x.id);
    if (!p) continue;
    const plain = x.blend === 'normal' && kin.has(x.id);
    if (plain && last && kin.get(last.c.id) === kin.get(x.id) && alikeBound(last.bind, p.bind, false, true)) {
      const up = tracks[tracks.length - 1].content[0], own = (y: Content): Partial<Content> => (y.kind === 'drawing' ? { layers: y.layers.map((l) => (l.id === layerOf(y.id) ? { ...l, opacity: l.opacity * y.opacity } : l)) } : { flip: y.flip.map((r) => ({ ...r, opacity: r.opacity * y.opacity })) });
      const a = own(up), b = own(x);
      tracks[tracks.length - 1] = { ...t, content: [{ ...up, opacity: 1, ...(a.layers ? { layers: [...a.layers, ...(b.layers ?? [])] } : { flip: [...(a.flip ?? []), ...(b.flip ?? [])] }) }] };
      joined = true;
    } else tracks.push(t);
    last = plain ? p : undefined;
  }
  return joined ? { ...g, tracks } : g;
}

/** Where a drawing has ink for its mesh, and those that go together with it: bound alike they stand on one ground. */
function groundIn(h: Hold, p: Part): { cover: Cover | null; area: R4 | null } {
  const cover = inkOf(p.c, h.movie, p.local, h.ink), area = boneArea(p.c, h.movie, p.local, h.ink) ?? (p.c.kind === 'shape' || p.c.kind === 'solid' ? boxOf(p.c, h.movie, p.local) : null);
  tiesOf(h);
  const ids = cover ? h.ties.kin?.get(p.c.id) : undefined;
  if (!ids) return { cover, area };
  const mine = holdingOf(h, p).bind, with0 = partsOf(h).filter((q) => { if (!ids.includes(q.c.id)) return false; const { bind, sole } = holdingOf(h, q); return bind?.how === mine?.how && polysOf(bind) === polysOf(mine) && sole === -1; });
  const leaves: Leaf[] = with0.flatMap((q) => { const c = inkOf(q.c, h.movie, q.local, h.ink); return c ? [{ cover: c, box: [c.box.x, c.box.y, c.box.x + c.box.w, c.box.y + c.box.h] as R4, to: IDENT, key: c.key }] : []; });
  if (leaves.length < 2) return { cover, area };
  const all = laidOver(leaves, boneRect(p.c, h.movie));
  if (!all) return { cover, area };
  const b = inkBox(all);
  return { cover: all, area: [b.x, b.y, b.x + b.w, b.y + b.h] };
}

/**
 * The bone that carries a whole picture, by how much of it lies on each: an arm that hangs from a body goes with the bone
 * at the shoulder, so that it stays on the body, and not with the one that has most of it. `on`: the bones that run through it.
 */
export function carrierOf(rig: Rig, much: ArrayLike<number>, on: (i: number) => boolean): string {
  let best = 0;
  for (let i = 1; i < rig.bones.length; i++) if (much[i] > much[best]) best = i;
  const { parent } = rigIndex(rig);
  let top = best;
  // a bone that it merely crosses does not carry it
  while (parent[top] >= 0 && on(parent[top]) && much[parent[top]] >= 0.3 * much[best]) top = parent[top];
  return rig.bones[parent[top] >= 0 ? top : best].id;
}

/** The bone a whole drawing goes with when it is bound to one, among those that run through it or else the one nearest to it. */
export function boneFor(h: Hold, p: Part): string {
  const fit = fitOf(h, p), much = h.rig.bones.map((_, i) => fit.reduce((v, s) => v + s.size * (s.near[i] + (s.share[i] >= IN ? s.share[i] * (0.2 + s.mid[i]) : 0)), 0));
  return carrierOf(h.rig, much, (i) => fit.some((s) => s.share[i] >= IN && s.mid[i] >= MIDDLE));
}

/** What the bones of the group make of one drawing: those that hold it (`on`), the bone that has all of it (-1 when they share it, STILL when none holds it), and how they are bound to it together. `wide`: `on` with the bones that were given a shape of it alone. */
export interface Holding { on: Uint8Array | null; sole: number; bind: Bind | undefined; solid: Uint8Array | null; wide?: Uint8Array }

/** Whether nothing was set bone by bone that matters to a drawing: then it is held as rigs from before 1.8.0 hold it. */
const plainly = (h: Hold, p: Part): boolean => !p.bind?.bones && !p.among && !ownWays(h.rig.bones) && !(p.c.kind === 'vector' && Object.values(p.bind?.shapes ?? {}).some((s) => s.bones));

export function holdingOf(h: Hold, p: Part): Holding {
  const { bones } = h.rig, one = rigidBone(h.rig, p.bind);
  if (plainly(h, p)) return { on: tiesOf(h).get(p.c.id) ?? null, sole: one, bind: p.bind, solid: null };
  const kept = (h.ties.held ??= new Map()), have = kept.get(p.c.id);
  if (have) return have;
  const grip = holders(h.rig), on = p.bind?.bones ? listed(bones, p.bind.bones, grip) : autoOn(h, p);
  const out: Holding = { on, ...together(bones, p.bind, on) };
  if (p.c.kind === 'vector') {
    const given = Object.values(p.bind?.shapes ?? {}).filter((s) => s.bones || s.how), wide = on.slice();
    for (const s of given) if (s.bones) listed(bones, s.bones, grip).forEach((v, i) => { wide[i] |= v; });
    out.wide = wide;
    out.bind = handed(p.bind);
    if (given.length && (out.sole !== STILL || wide.includes(1))) out.sole = -1;
  }
  kept.set(p.c.id, out);
  return out;
}

/** The bones that hold a drawing while none was picked for it by hand. */
export function autoOn(h: Hold, p: Part): Uint8Array {
  const { bones } = h.rig, one = rigidBone(h.rig, p.bind), all = one >= 0 ? Uint8Array.from(bones, (_, i) => +(i === one)) : tiesOf(h).get(p.c.id) ?? Uint8Array.from(holders(h.rig), Number);
  if (!p.among) return all;
  const may = (i: number): boolean => (p.among as Among).every((l) => l[bones[i].id] === true), left = all.map((v, i) => +(v === 1 && may(i)));
  return left.includes(1) ? left : Uint8Array.from(holders(h.rig), (on, i) => +(on && may(i)));
}

/** The bones of a drawing's own space for what the group makes of it now. */
export function heldRig(h: Hold, p: Part): Rig {
  if (plainly(h, p)) return rigIn(h, p, tiesOf(h).get(p.c.id) ?? null);
  const as = holdingOf(h, p);
  return rigIn(h, p, as.wide ?? as.on, as);
}

/** The ids of the bones that move each layer of a Drawing that bends layer by layer, by the layer's id. Empty for any other block. */
export function bonesByLayer(movie: Movie, c: Content, local: number, ink: InkOf | null): Map<string, ReadonlySet<string>> {
  const h = c.kind === 'group' ? null : holdOf(movie, c, null, srcFrame(c, local), ink), out = new Map<string, ReadonlySet<string>>();
  if (h) for (const p of partsOf(h)) { const { on } = holdingOf(h, p); if (on && p.at.shape !== undefined) out.set(p.at.shape, new Set(h.rig.bones.filter((_, i) => on[i]).map((b) => b.id))); }
  return out;
}

/** How the group's bones move points that are given in a drawing's own space. */
export function throughTo(h: Hold, to: Mat): Moved {
  const back = invert(to) ?? IDENT, q = [0, 0], size = Math.sqrt(Math.abs(to[0] * to[3] - to[1] * to[2])) || 1, first = h.first ? { ...h.first, piece: h.first.piece / size } : null;
  const into = (by: Bender): Bender => ({
    longer: by.longer,
    first,
    place: (x, y, bi, bw, from, out, at) => { by.place(to[0] * x + to[2] * y + to[4], to[1] * x + to[3] * y + to[5], bi, bw, from, q, 0); out[at] = back[0] * q[0] + back[2] * q[1] + back[4]; out[at + 1] = back[1] * q[0] + back[3] * q[1] + back[5]; },
    matrix: (bi, bw, from, x = 0, y = 0) => mul(back, mul(by.matrix(bi, bw, from, to[0] * x + to[2] * y + to[4], to[1] * x + to[3] * y + to[5]), to)),
  });
  return { by: into(bentFirst(bender(h.rig, h.pose), first)), ...(first ? { still: into(bentFirst(bender(h.rig, null), first)) } : {}), sig: `${JSON.stringify(h.pose)}|${to.join()}${first ? `|${first.sig}` : ''}` };
}

/** The mesh over a drawing, in the drawing's own space. */
export function meshOf(h: Hold, p: Part): Skin {
  const { movie } = h, a = animate(p.c, p.local);
  // one that bends by itself first may reach anywhere
  if (a.warp || a.distort || a.mesh || p.c.rig?.bones.length) return skinOf(heldRig(h, p), boneRect(p.c, movie));
  const { cover, area } = groundIn(h, p);
  return skinOf(heldRig(h, p), meshRect(p.c, movie, area), area, p.c.kind === 'video' ? null : cover);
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
  const to = mul(h.up, memberMatrix(h.movie, c, f, a)), local = f - c.start;
  if (opens(h.movie, c)) return { how: 'folder', hold: { ...h, up: to, inn: c.kind === 'group' ? undefined : withinOf(h, c) } };
  const back = invert(h.up) ?? IDENT, p = partAs(h, c, local, to, h.inn), sole = plainly(h, p) ? rigidBone(h.rig, p.bind) : holdingOf(h, p).sole;
  const first = h.first ?? null;
  if (sole === STILL && !first) return null;
  if (sole >= 0 && !first) return { how: 'bone', m: mul(back, mul(rigidMatrix(h.rig, h.pose, sole), h.up)) };
  if (c.kind === 'vector' && sole === -1) return { how: 'points', rig: heldRig(h, p), moved: throughTo(h, to) };
  // what goes with one bone, or with none, is bent by the group's Mesh all the same
  const all = meshOf(h, p), skin: Skin = sole === -1 ? all : { ...all, per: 1, bi: new Int16Array(all.rx.length).fill(Math.max(0, sole)), bw: new Float32Array(all.rx.length).fill(1) }, pose = sole === STILL ? null : h.pose, n = skin.rx.length - 1;
  const box: Rect = { x: skin.rx[0], y: skin.ry[0], w: skin.rx[n] - skin.rx[0], h: skin.ry[n] - skin.ry[0] };
  return {
    how: 'mesh', skin, box,
    quads: (post) => {
      const pts = posedSkin(h.rig, skin, pose, grab('part-pts', skin.rx.length * 2), to, first), m = mul(post, back);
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
export const skinInGroup = (h: Hold, p: Part, skin: Skin): Float32Array => posedSkin(h.rig, skin, h.pose, undefined, p.to, h.first);
