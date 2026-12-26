// How a skeleton holds what a block draws, for the Binding part of the Bones card and its map on the Stage: which drawing or
// shape is being bound, what the bones move of it, how far they reach, and what the brush gives them. The edits themselves
// are engine/bone-rig.ts, the drawings of a group engine/bone-parts.ts.
import { bonePose } from '../engine/bone-pose';
import { boneFor, carrierOf, groundOf, heldRig, holdOf, inkOf, kinWith, meshOf, partsOf, shownIn, skinInGroup, throughTo, type Hold, type Part } from '../engine/bone-parts';
import { onInk, type Cover } from '../engine/bone-ground';
import { bendsParts, bendsShapes, boneArea, boneRect, laid, polysOf, posedSkin, reachOf, restAt, rigidBone, skinOf, type Skin } from '../engine/bones';
import { bindAt, bindPoints, paintPart, paintWeight, type BindAt } from '../engine/bone-rig';
import { layered, layerRows } from '../engine/drawing-parts';
import type { InkOf } from '../engine/ink';
import { srcFrame } from '../engine/retime';
import { apply, invert } from '../engine/transform';
import type { Bind, Content, Movie, Pose, Rig, Track } from '../engine/types';
import { vectorHooks, type GroupBones } from '../engine/vector-hooks';

export type How = NonNullable<Bind['how']>;

/** What the bones move of one drawing, layer or shape, for the map on the Stage. */
export interface Shown {
  /** A line: x, y as posed, x, y at rest and the weight, for each point, where each run of points ends, and how wide the line is. `dots`: its points are bound one by one. */
  line?: { q: Float32Array; ends: number[]; width: number; dots: boolean };
  /** `cover`: where the picture has ink at rest; `edge`: the outline of a shape as posed. `sole`: the bone that all of it goes with, or -1. `lines`: how large a cell has to be on the screen for its lines to be shown; 0 for never. */
  mesh?: { skin: Skin; pts: Float32Array; sole: number; cover: Cover | null; edge: number[][] | null; lines: number };
}

/** The group's hold on its drawings at a frame, also at rest. */
export const holdNow = (c: Content, movie: Movie, local: number, ink: InkOf | null, pose: Pose | null = bonePose(c, local)): Hold | null => holdOf(movie, c, pose, srcFrame(c, local), ink);

const heldBy = (h: Hold, p: Part): GroupBones => ({ rig: heldRig(h, p), moved: throughTo(h, p.to) });
const byPoints = (p: Part): boolean => p.c.kind === 'vector';

/** Whether a part of the block is what `at` names, holds the shape it names, or lies in the drawing or folder it names. */
const names = (c: Content, at: BindAt, p: Part): boolean => (at.shape ? p.at.part === at.part && (p.at.shape === undefined || p.at.shape === at.shape) : !at.part || within(c, at.part, p.at.part ?? ''));
const sameAs = (a: BindAt, b: BindAt): boolean => a.part === b.part && a.shape === b.shape;

/** How something in the block is bound as it stands: its own way, else that of what it is in. For a whole group whose drawings all go one way, that way. */
export function howOf(c: Content, h: Hold | null, at: BindAt): How {
  const own = bindAt(c, at)?.how;
  if (own) return own;
  const it = h && at.shape ? partsOf(h).find((p) => sameAs(p.at, at)) : undefined;
  if (it) return it.bind?.how ?? 'weight';
  if (at.shape) return howOf(c, h, { part: at.part });
  const all = h ? partsOf(h).filter((p) => names(c, at, p)).map((p) => p.bind?.how ?? 'weight') : [];
  return all.length && all.every((x) => x === all[0]) ? all[0] : 'weight';
}

/** The bone a rigid binding names. */
export const boneOf = (c: Content, h: Hold | null, at: BindAt): string | undefined => bindAt(c, at)?.bone ?? (h ? partsOf(h).find((p) => sameAs(p.at, at))?.bind?.bone : undefined) ?? (at.shape ? boneOf(c, h, { part: at.part }) : undefined);

/** How many polygons are set for something in the block: its own number, else that of what it is in. */
export function polysFor(c: Content, at: BindAt): number {
  const own = bindAt(c, at);
  return own?.polys !== undefined || (!at.part && !at.shape) ? polysOf(own) : polysFor(c, at.shape ? { part: at.part } : {});
}

/** The Drawing in a group that `at` names or whose layer it names, when it has layers to bend one by one. */
export function layeredAt(c: Content, at: BindAt): Content | null {
  const find = (tracks: Track[]): Content | null => { for (const t of tracks) for (const x of t.content) { if (x.id === at.part) return x; const f = x.kind === 'group' ? find(x.tracks) : null; if (f) return f; } return null; };
  const x = at.part && c.kind === 'group' ? find(c.tracks) : null;
  return x && !x.rig && layered(x) ? x : null;
}

export interface Row { at: BindAt; name: string; deep: number }

/** Rows of one name told apart by a number: shapes nobody named are all "Path". */
function numbered(rows: Row[]): Row[] {
  const all = new Map<string, number>(), seen = new Map<string, number>(), key = (r: Row): string => `${r.deep}|${r.name}`;
  for (const r of rows) all.set(key(r), (all.get(key(r)) ?? 0) + 1);
  return rows.map((r) => {
    if ((all.get(key(r)) ?? 0) < 2) return r;
    const n = (seen.get(key(r)) ?? 0) + 1;
    seen.set(key(r), n);
    return { ...r, name: `${r.name} ${n}` };
  });
}

/** What can be bound by itself in a block, for a list: the drawings of a group, the layers of a Drawing, and the shapes of the Vector drawing being bound. */
export function rowsOf(c: Content, local: number, at: BindAt): Row[] {
  const out: Row[] = [], shapes = (x: Content, l: number, part: string | undefined, deep: number): void => { for (const s of vectorHooks.shapes?.(x, l) ?? []) out.push({ at: { part, shape: s.id }, name: s.name, deep: deep + s.deep }); };
  if (c.kind === 'vector') { if (c.rig?.shapes) shapes(c, local, undefined, 0); return numbered(out); }
  if (!bendsParts(c)) return out;
  const layers = (x: Content, part: string | undefined, deep: number): void => { for (const l of layerRows(x)) out.push({ at: { ...(part !== undefined ? { part } : {}), shape: l.id }, name: l.name, deep }); };
  if (c.kind !== 'group') { layers(c, undefined, 0); return numbered(out); }
  const walk = (tracks: Track[], f: number, deep: number): void => {
    for (const x of shownIn(tracks, f)) {
      // by the name of its layer, as the Layers panel and Channels list it
      out.push({ at: { part: x.id }, name: tracks.find((t) => t.content.includes(x))?.name || x.name, deep });
      if (x.kind === 'group' && !x.rig && !x.bind?.how && deep < 6) walk(x.tracks, srcFrame(x, f - x.start), deep + 1);
      else if (x.kind === 'vector' && at.part === x.id) shapes(x, f - x.start, x.id, deep + 1);
      else if (at.part === x.id && !x.rig && !x.bind?.whole && x.bind?.how !== 'rigid') layers(x, x.id, deep + 1);
    }
  };
  walk(c.tracks, srcFrame(c, local), 0);
  return numbered(out);
}

/** The bone that lies best in what is being bound, to begin a rigid binding with. */
export function bestBone(c: Content, movie: Movie, local: number, ink: InkOf | null, h: Hold | null, at: BindAt): string | undefined {
  const rig = c.rig as Rig, all = h ? partsOf(h) : [], p = all.find((x) => sameAs(x.at, at)) ?? all.find((x) => (at.part || at.shape) && names(c, at, x));
  if (at.shape && (!p || p.c.kind === 'vector')) {
    const of = p && h ? heldBy(h, p) : null, x = p?.c ?? c, l = p?.local ?? local;
    const much = rig.bones.map((_, i) => { const q = vectorHooks.points?.(x, l, i, { held: of, shape: at.shape }); let sum = 0; for (let k = 4; q && k < q.length; k += 5) sum += q[k]; return sum; }), all0 = much.reduce((s, v) => s + v, 0);
    return carrierOf(rig, much, (i) => much[i] > 0.05 * all0);
  }
  if (h && p) return boneFor(h, p);
  // the block by itself, as if it were the one drawing of a group
  const alone: Hold = { movie, group: c, rig: { ...rig, bind: undefined }, pose: null, f: local, up: [1, 0, 0, 1, 0, 0], ink, ties: { of: null } };
  return boneFor(alone, { c: { ...c, rig: undefined }, local, to: [1, 0, 0, 1, 0, 0], bind: undefined, at: {} });
}

/** The bone each drawing of a group, each layer of a Drawing or each shape of a Vector drawing goes with best; none for a block that has but one. */
export function bestBones(c: Content, movie: Movie, local: number, ink: InkOf | null, h: Hold | null): { at: BindAt; bone: string }[] {
  if (h) return partsOf(h).map((p) => ({ at: p.at, bone: boneFor(h, p) }));
  if (c.kind !== 'vector' || !c.rig?.shapes) return [];
  const list = vectorHooks.shapes?.(c, local) ?? [], many = list.some((s) => s.deep > 0), own = list.filter((s) => !many || s.deep > 0);
  return own.length < 2 ? [] : own.flatMap((s) => { const at = { shape: s.id }, bone = bestBone(c, movie, local, ink, null, at); return bone === undefined ? [] : [{ at, bone }]; });
}

/** The skin of a block's own picture, as the renderer bends it. */
export const ownSkin = (c: Content, rig: Rig, movie: Movie, local: number, ink: InkOf | null): Skin => skinOf(rig, boneRect(c, movie), boneArea(c, movie, local, ink), groundOf(c, movie, local, ink));

const drawn = (cover: Cover | null): ((x: number, y: number) => boolean) | null => {
  if (!cover) return null;
  const on = onInk(cover), s = (cover.box.w / cover.mask.w) * 0.75;
  // a thin line shows over the whole width of a cell of the map
  return (x, y) => on(x, y) || on(x - s, y) || on(x + s, y) || on(x, y - s) || on(x, y + s);
};

/** The shapes of a Vector drawing, the top one first; `to`: from the drawing's own space to the block's. */
function shapeShown(c: Content, local: number, bone: number, of: GroupBones | null, shape: string | undefined, to: Part['to'] | null): Shown[] {
  const size = to ? Math.sqrt(Math.abs(to[0] * to[3] - to[1] * to[2])) : 1;
  const moved = <T extends Float32Array | number[]>(q: T, step: number, pairs: number): T => { if (to) for (let i = 0; i < q.length; i += step) for (let k = 0; k < pairs * 2; k += 2) [q[i + k], q[i + k + 1]] = apply(to, q[i + k], q[i + k + 1]); return q; };
  return (vectorHooks.maps?.(c, local, bone, { held: of, shape: shape ?? null }) ?? []).map((m) => ({
    ...(m.line ? { line: { q: moved(m.line.q, 5, 2), ends: m.line.ends, width: m.line.width * size, dots: m.point } } : {}),
    ...(m.skin ? { mesh: { skin: m.skin, pts: moved(m.pts, 2, 1), sole: m.sole, cover: null, edge: m.edge.map((e) => moved(e, 2, 1)), lines: m.lines ? 3 : 0 } } : {}),
  })).reverse();
}

const meshMap = (rig: Rig, skin: Skin, pts: Float32Array, cover: Cover | null, bind: Bind | undefined): Shown => ({ mesh: { skin, pts, sole: rigidBone(rig, bind), cover, edge: null, lines: bind?.how === 'mesh' ? 3 : bind?.how === 'point' ? 8 : 0 } });

/** What a bone moves of what is being bound, as it is posed, in the block's own space, the top one first. */
export function mapsOf(c: Content, movie: Movie, local: number, ink: InkOf | null, bone: number, at: BindAt, pose: Pose | null): Shown[] {
  const rig = c.rig as Rig, h = holdNow(c, movie, local, ink, pose);
  if (h) return partsOf(h).filter((p) => names(c, at, p)).flatMap((p) => {
    if (byPoints(p)) return shapeShown(p.c, p.local, bone, heldBy(h, p), at.shape, p.to);
    const skin = meshOf(h, p.bind?.how === 'rigid' ? { ...p, bind: undefined } : p), sole = rigidBone(rig, p.bind);
    // a drawing that goes with one bone is not bent, so every point goes where that bone takes it
    const pts = sole < 0 ? skinInGroup(h, p, skin) : posedSkin(rig, { ...skin, per: 1, bi: new Int16Array(skin.rx.length).fill(sole), bw: new Float32Array(skin.rx.length).fill(1) }, pose, undefined, p.to);
    return [meshMap(rig, skin, pts, p.c.rig?.bones.length ? null : inkOf(p.c, movie, p.local, ink), p.bind)];
  });
  if (c.kind === 'vector' && rig.shapes && rig.bend === 'arc') return shapeShown(c, local, bone, null, at.shape, null);
  const sole = rigidBone(rig, rig.bind), plain = sole >= 0 ? skinOf({ ...rig, bind: undefined }, boneRect(c, movie), boneArea(c, movie, local, ink), inkOf(c, movie, local, ink)) : ownSkin(c, rig, movie, local, ink);
  const pts = sole < 0 ? posedSkin(rig, plain, pose) : posedSkin(rig, { ...plain, per: 1, bi: new Int16Array(plain.rx.length).fill(sole), bw: new Float32Array(plain.rx.length).fill(1) }, pose);
  return [meshMap(rig, plain, pts, inkOf(c, movie, local, ink), rig.bind)];
}

/** Whether `id` is the drawing `part` or lies in it (a folder). */
function within(c: Content, part: string, id: string): boolean {
  if (part === id) return true;
  const has = (tracks: Track[], on: boolean): boolean => tracks.some((t) => t.content.some((x) => (on && x.id === id) || (x.kind === 'group' && has(x.tracks, on || x.id === part))));
  return has(c.tracks, false);
}

/** How far a bone reaches round itself in what is being bound (the block's own pixels). */
export function reachNow(c: Content, movie: Movie, local: number, ink: InkOf | null, bone: number, at: BindAt): number {
  const rig = c.rig as Rig, h = holdNow(c, movie, local, ink, null), plain = reachOf(rig.bones[bone]);
  if (h) {
    let most = 0;
    for (const p of partsOf(h)) {
      if (!names(c, at, p) || p.bind?.how === 'rigid') continue;
      const size = Math.sqrt(Math.abs(p.to[0] * p.to[3] - p.to[1] * p.to[2])), own = heldRig(h, p);
      if (!holdsOn(own, bone)) continue;
      most = Math.max(most, size * (byPoints(p) ? vectorHooks.reach?.(p.c, p.local, bone, { rig: own, moved: throughTo(h, p.to) }, at.shape ?? null) ?? 0 : meshOf(h, p).reach?.[bone] ?? reachOf(own.bones[bone])));
    }
    return most || plain;
  }
  if (bendsShapes(c)) return vectorHooks.reach?.(c, local, bone, null, at.shape ?? null) || plain;
  return ownSkin(c, rig, movie, local, ink).reach?.[bone] ?? plain;
}

/** Whether a bone may move the drawing a rig was carried into. */
const holdsOn = (rig: Rig, bone: number): boolean => { const only = laid.get(rig)?.only; return !only || only[bone] === 1; };

/** The drawing and shape under a point of the block's own space, as they are posed. */
export function under(c: Content, movie: Movie, local: number, ink: InkOf | null, x: number, y: number, slop: number): BindAt | null {
  const h = holdNow(c, movie, local, ink);
  if (!h) { const s = c.kind === 'vector' ? vectorHooks.shapeAt?.(c, local, x, y, slop) : null; return s ? { shape: s } : null; }
  for (const p of partsOf(h)) {
    const back = invert(p.to);
    if (!back) continue;
    if (byPoints(p)) {
      const [u, v] = apply(back, x, y), size = Math.sqrt(Math.abs(p.to[0] * p.to[3] - p.to[1] * p.to[2])) || 1;
      if (vectorHooks.shapeAt?.(p.c, p.local, u, v, slop / size, heldBy(h, p))) return p.at;
      continue;
    }
    const cover = inkOf(p.c, movie, p.local, ink), skin = meshOf(h, p), [u, v] = restAt(skin, skinInGroup(h, p, skin), x, y, false);
    const [a, b, w, d] = [skin.rx[0], skin.ry[0], skin.rx[skin.rx.length - 1], skin.ry[skin.ry.length - 1]];
    if (cover ? drawn(cover)?.(u, v) : u > a && u < w && v > b && v < d) return p.at;
  }
  return null;
}

/** The ids of the points of a shape of a Vector drawing, for what the brush gave them. */
export function pointsIn(c: Content, movie: Movie, local: number, ink: InkOf | null, at: BindAt): ReadonlySet<string> | null {
  if (!at.shape) return null;
  const h = holdNow(c, movie, local, ink), p = h ? partsOf(h).find((x) => names(c, at, x)) : undefined, x = p?.c ?? c, ids: string[] = [];
  if (x.kind !== 'vector') return null;
  vectorHooks.points?.(x, p?.local ?? local, 0, { held: h && p ? heldBy(h, p) : null, shape: at.shape, ids });
  return new Set(ids);
}

/** One dab of the brush at a point of the block's own space as it is posed: more or less of `bone`, or with the points bound one by one the points under it given to the bone or taken from it. */
export function dabbed(c: Content, movie: Movie, local: number, ink: InkOf | null, at: BindAt, bone: string, x: number, y: number, r: number, by: number): Content {
  const rig = c.rig as Rig, h = holdNow(c, movie, local, ink), index = rig.bones.findIndex((b) => b.id === bone);
  /** The brush on a Vector drawing, in the drawing's own space: on the shape or layer that is picked, else on the top shape under it alone. */
  const onShape = (x0: Content, v: Content, l: number, held: GroupBones | null, own: Rig, part: BindAt, px: number, py: number, pr: number): Content => {
    const shape = at.shape ?? vectorHooks.shapeAt?.(v, l, px, py, pr, held);
    if (!shape) return x0;
    const to: BindAt = { ...part, shape }, ids: string[] = [], how = howOf(x0, h, to);
    if (how === 'rigid') return x0;
    const q = vectorHooks.points?.(v, l, index, { held, shape, ids }) ?? new Float32Array(0), hit: string[] = [];
    let near = Infinity, best = -1;
    for (let i = 0; i < q.length; i += 5) { const d = Math.hypot(q[i] - px, q[i + 1] - py); if (d <= pr && ids[i / 5]) hit.push(ids[i / 5]); if (d < near) { near = d; best = i; } }
    if (how === 'point') return hit.length ? bindPoints(x0, part, hit, by > 0 ? bone : null, bone) : x0;
    // the place at rest under the brush: through the shape's map, or beside its nearest point as far as the pointer is
    let rest: [number, number] | null = null;
    for (const m of [...(vectorHooks.maps?.(v, l, index, { held, shape }) ?? [])].reverse()) if (!rest && m.skin && m.sole < 0) { const at0 = restAt(m.skin, m.pts, px, py, false); if (Number.isFinite(at0[0])) rest = at0; }
    rest ??= best >= 0 ? [q[best + 2] + px - q[best], q[best + 3] + py - q[best + 1]] : [px, py];
    return paintPart(x0, to, own, boneRect(v, movie), bone, rest[0], rest[1], pr, by);
  };
  if (h) {
    let out = c;
    const parts = partsOf(h).filter((p) => p.bind?.how !== 'rigid' && names(c, at, p));
    // with nothing picked the brush works on the top drawing or layer under it, and on what goes together with that: lines and their colors
    const top = parts.length > 1 ? under(c, movie, local, ink, x, y, r) : null, one = top && parts.find((p) => sameAs(p.at, top)), with0 = one ? kinWith(h, one) : null;
    for (const p of parts) {
      const back = invert(p.to), size = Math.sqrt(Math.abs(p.to[0] * p.to[3] - p.to[1] * p.to[2])) || 1;
      if (!back || (parts.length > 1 && !with0?.includes(p.c.id))) continue;
      if (byPoints(p)) { const [u, v] = apply(back, x, y); out = onShape(out, p.c, p.local, heldBy(h, p), heldRig(h, p), p.at, u, v, r / size); continue; }
      const skin = meshOf(h, p), rest = restAt(skin, skinInGroup(h, p, skin), x, y);
      out = paintPart(out, p.at, heldRig(h, p), skin.rect, bone, rest[0], rest[1], r / size, by);
    }
    return out;
  }
  if (bendsShapes(c)) return onShape(c, c, local, null, rig, {}, x, y, r);
  const pose = bonePose(c, local), skin = pose ? ownSkin(c, rig, movie, local, ink) : null, rest = skin ? restAt(skin, posedSkin(rig, skin, pose), x, y) : [x, y] as [number, number];
  return paintWeight(c, boneRect(c, movie), bone, rest[0], rest[1], r, by);
}
