// How a skeleton holds what a block draws, for the Binding part of the Bones card and its map on the Stage: which drawing or
// shape is being bound, what the bones move of it, how far they reach, and what the brush gives them. The edits themselves
// are engine/bone-rig.ts, the drawings of a group engine/bone-parts.ts.
import { bonePose } from '../engine/bone-pose';
import { boneFor, groundOf, heldRig, holdOf, inkOf, meshOf, partsOf, shownIn, skinInGroup, throughTo, type Hold, type Part } from '../engine/bone-parts';
import { onInk, type Cover } from '../engine/bone-ground';
import { bendsParts, bendsShapes, boneArea, boneRect, laid, posedSkin, reachOf, restAt, rigidBone, skinOf, weightAt, type Skin } from '../engine/bones';
import { bindAt, bindPoints, paintPart, paintWeight, type BindAt } from '../engine/bone-rig';
import type { InkOf } from '../engine/ink';
import { srcFrame } from '../engine/retime';
import { apply, invert } from '../engine/transform';
import type { Bind, Content, Movie, Pose, Rig, Track } from '../engine/types';
import { vectorHooks, type GroupBones } from '../engine/vector-hooks';

export type How = NonNullable<Bind['how']>;

/** What the bones move of one drawing, for the map on the Stage: the points of a Vector drawing, or a mesh. */
export interface Shown {
  /** x, y as posed, x, y at rest and the weight, for each point, and where each run of points ends. */
  points?: { q: Float32Array; ends: number[] };
  /** `on`: whether a fine cell of the map has anything drawn under it, by a place at rest. */
  mesh?: { skin: Skin; pts: Float32Array; weight: (v: number) => number; on: ((x: number, y: number) => boolean) | null; lines: boolean };
}

/** The group's hold on its drawings at a frame, also at rest. */
export const holdNow = (c: Content, movie: Movie, local: number, ink: InkOf | null, pose: Pose | null = bonePose(c, local)): Hold | null => holdOf(movie, c, pose, srcFrame(c, local), ink);

const heldBy = (h: Hold, p: Part): GroupBones => ({ rig: heldRig(h, p), moved: throughTo(h, p.to) });
const byPoints = (p: Part): boolean => p.c.kind === 'vector' && p.bind?.how !== 'mesh';

/** How something in the block is bound as it stands: its own way, else that of what it is in. For a whole group whose drawings all go one way, that way. */
export function howOf(c: Content, h: Hold | null, at: BindAt): How {
  const own = bindAt(c, at)?.how;
  if (own) return own;
  if (at.shape) return howOf(c, h, { part: at.part });
  if (at.part) return h ? partsOf(h).find((p) => p.c.id === at.part)?.bind?.how ?? 'weight' : 'weight';
  const all = h ? partsOf(h).map((p) => p.bind?.how ?? 'weight') : [];
  return all.length && all.every((x) => x === all[0]) ? all[0] : 'weight';
}

/** The bone a rigid binding names. */
export const boneOf = (c: Content, h: Hold | null, at: BindAt): string | undefined => bindAt(c, at)?.bone ?? (at.shape ? boneOf(c, h, { part: at.part }) : at.part && h ? partsOf(h).find((p) => p.c.id === at.part)?.bind?.bone : undefined);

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

/** What can be bound by itself in a block, for a list: the drawings of a group, and the shapes of the Vector drawing being bound. */
export function rowsOf(c: Content, local: number, at: BindAt): Row[] {
  const out: Row[] = [], shapes = (x: Content, l: number, part: string | undefined, deep: number): void => { for (const s of vectorHooks.shapes?.(x, l) ?? []) out.push({ at: { part, shape: s.id }, name: s.name, deep: deep + s.deep }); };
  if (c.kind === 'vector') { if (bendsShapes(c) || c.rig?.bind?.shapes || (c.rig?.shapes && c.rig.bind?.how === 'rigid')) shapes(c, local, undefined, 0); return numbered(out); }
  if (!bendsParts(c)) return out;
  const walk = (tracks: Track[], f: number, deep: number): void => {
    for (const x of shownIn(tracks, f)) {
      out.push({ at: { part: x.id }, name: x.name, deep });
      if (x.kind === 'group' && !x.rig && !x.bind?.how && deep < 6) walk(x.tracks, srcFrame(x, f - x.start), deep + 1);
      else if (x.kind === 'vector' && at.part === x.id && (x.bind?.how ?? c.rig?.bind?.how) !== 'mesh') shapes(x, f - x.start, x.id, deep + 1);
    }
  };
  walk(c.tracks, srcFrame(c, local), 0);
  return numbered(out);
}

/** The bone that lies best in what is being bound, to begin a rigid binding with. */
export function bestBone(c: Content, movie: Movie, local: number, ink: InkOf | null, h: Hold | null, at: BindAt): string | undefined {
  const rig = c.rig as Rig, p = h && at.part ? partsOf(h).find((x) => x.c.id === at.part) : undefined;
  if (at.shape) {
    let best: string | undefined, most = -1;
    const of = p && h ? heldBy(h, p) : null, x = p?.c ?? c, l = p?.local ?? local;
    rig.bones.forEach((b, i) => {
      const q = vectorHooks.points?.(x, l, i, { held: of, shape: at.shape });
      let sum = 0;
      for (let k = 4; q && k < q.length; k += 5) sum += q[k];
      if (sum > most) { most = sum; best = b.id; }
    });
    return best;
  }
  if (h && p) return boneFor(h, p);
  // the block by itself, as if it were the one drawing of a group
  const alone: Hold = { movie, group: c, rig: { ...rig, bind: undefined }, pose: null, f: local, up: [1, 0, 0, 1, 0, 0], ink, ties: { of: null } };
  return boneFor(alone, { c: { ...c, rig: undefined }, local, to: [1, 0, 0, 1, 0, 0], bind: undefined });
}

/** The bone each drawing of a group goes with best. */
export const bestBones = (h: Hold): Map<string, string> => new Map(partsOf(h).map((p) => [p.c.id, boneFor(h, p)]));

/** The skin of a block's own picture, as the renderer bends it. */
export const ownSkin = (c: Content, rig: Rig, movie: Movie, local: number, ink: InkOf | null): Skin => skinOf(rig, boneRect(c, movie), boneArea(c, movie, local, ink), groundOf(c, movie, local, ink));

const drawn = (cover: Cover | null): ((x: number, y: number) => boolean) | null => {
  if (!cover) return null;
  const on = onInk(cover), s = (cover.box.w / cover.mask.w) * 0.75;
  // a thin line shows over the whole width of a cell of the map
  return (x, y) => on(x, y) || on(x - s, y) || on(x + s, y) || on(x, y - s) || on(x, y + s);
};

function pointMap(c: Content, local: number, bone: number, of: GroupBones | null, shape: string | undefined, to: Part['to'] | null): Shown {
  const ends: number[] = [], q = vectorHooks.points?.(c, local, bone, { held: of, shape: shape ?? null, ends }) ?? new Float32Array(0);
  if (to) for (let i = 0; i < q.length; i += 5) { [q[i], q[i + 1]] = apply(to, q[i], q[i + 1]); [q[i + 2], q[i + 3]] = apply(to, q[i + 2], q[i + 3]); }
  return { points: { q, ends } };
}

function meshMap(rig: Rig, skin: Skin, pts: Float32Array, bone: number, cover: Cover | null, bind: Bind | undefined): Shown {
  const sole = rigidBone(rig, bind);
  return { mesh: { skin, pts, weight: sole >= 0 ? () => (sole === bone ? 1 : 0) : (v) => weightAt(skin, bone, v), on: drawn(cover), lines: bind?.how === 'mesh' || bind?.how === 'point' } };
}

/** What a bone moves of what is being bound, as it is posed, in the block's own space. */
export function mapsOf(c: Content, movie: Movie, local: number, ink: InkOf | null, bone: number, at: BindAt, pose: Pose | null): Shown[] {
  const rig = c.rig as Rig, h = holdNow(c, movie, local, ink, pose);
  if (h) return partsOf(h).filter((p) => !at.part || within(c, at.part, p.c.id)).map((p) => {
    if (byPoints(p)) return pointMap(p.c, p.local, bone, heldBy(h, p), at.shape, p.to);
    const skin = meshOf(h, p.bind?.how === 'rigid' ? { ...p, bind: undefined } : p), sole = rigidBone(rig, p.bind);
    // a drawing that goes with one bone is not bent, so every point goes where that bone takes it
    const pts = sole < 0 ? skinInGroup(h, p, skin) : posedSkin(rig, { ...skin, per: 1, bi: new Int16Array(skin.rx.length).fill(sole), bw: new Float32Array(skin.rx.length).fill(1) }, pose, undefined, p.to);
    return meshMap(rig, skin, pts, bone, p.c.rig?.bones.length ? null : inkOf(p.c, movie, p.local, ink), p.bind);
  });
  if (c.kind === 'vector' && rig.shapes && rig.bend === 'arc' && rig.bind?.how !== 'mesh') return [pointMap(c, local, bone, null, at.shape, null)];
  const sole = rigidBone(rig, rig.bind), plain = sole >= 0 ? skinOf({ ...rig, bind: undefined }, boneRect(c, movie), boneArea(c, movie, local, ink), inkOf(c, movie, local, ink)) : ownSkin(c, rig, movie, local, ink);
  const pts = sole < 0 ? posedSkin(rig, plain, pose) : posedSkin(rig, { ...plain, per: 1, bi: new Int16Array(plain.rx.length).fill(sole), bw: new Float32Array(plain.rx.length).fill(1) }, pose);
  return [meshMap(rig, plain, pts, bone, inkOf(c, movie, local, ink), rig.bind)];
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
      if ((at.part && !within(c, at.part, p.c.id)) || p.bind?.how === 'rigid') continue;
      const size = Math.sqrt(Math.abs(p.to[0] * p.to[3] - p.to[1] * p.to[2])), own = heldRig(h, p);
      if (!holdsOn(own, bone)) continue;
      most = Math.max(most, size * (byPoints(p) ? vectorHooks.reach?.(p.c, p.local, bone, { rig: own, moved: throughTo(h, p.to) }) ?? 0 : meshOf(h, p).reach?.[bone] ?? reachOf(own.bones[bone])));
    }
    return most || plain;
  }
  if (bendsShapes(c)) return vectorHooks.reach?.(c, local, bone) || plain;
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
      if (vectorHooks.shapeAt?.(p.c, p.local, u, v, slop / size, heldBy(h, p))) return { part: p.c.id };
      continue;
    }
    const cover = inkOf(p.c, movie, p.local, ink), skin = meshOf(h, p), [u, v] = restAt(skin, skinInGroup(h, p, skin), x, y, false);
    const [a, b, w, d] = [skin.rx[0], skin.ry[0], skin.rx[skin.rx.length - 1], skin.ry[skin.ry.length - 1]];
    if (cover ? drawn(cover)?.(u, v) : u > a && u < w && v > b && v < d) return { part: p.c.id };
  }
  return null;
}

/** One dab of the brush at a point of the block's own space as it is posed: more or less of `bone`, or with the points bound one by one the points under it given to the bone or taken from it. */
export function dabbed(c: Content, movie: Movie, local: number, ink: InkOf | null, at: BindAt, bone: string, x: number, y: number, r: number, by: number): Content {
  const rig = c.rig as Rig, h = holdNow(c, movie, local, ink), index = rig.bones.findIndex((b) => b.id === bone);
  /** Points of a Vector drawing under the brush, by id, and the place at rest under it. */
  const over = (q: Float32Array | null | undefined, ids: string[], px: number, py: number, pr: number): { ids: string[]; rest: [number, number] } => {
    const hit: string[] = [];
    let near = Infinity, best = -1;
    for (let i = 0; q && i < q.length; i += 5) { const l = Math.hypot(q[i] - px, q[i + 1] - py); if (l <= pr && ids[i / 5]) hit.push(ids[i / 5]); if (l < near) { near = l; best = i; } }
    // where the nearest point lies at rest, and as far beside it as the pointer is
    return { ids: hit, rest: q && best >= 0 ? [q[best + 2] + px - q[best], q[best + 3] + py - q[best + 1]] : [px, py] };
  };
  const give = (x0: Content, to: BindAt, ids: string[]): Content => (ids.length ? bindPoints(x0, to, ids, by > 0 ? bone : null, bone) : x0);
  if (h) {
    let out = c;
    const parts = partsOf(h).filter((p) => p.bind?.how !== 'rigid' && (!at.part || within(c, at.part, p.c.id)));
    // with no drawing picked the brush works on the top one under it, and points on every drawing it touches
    const top = at.part ? null : under(c, movie, local, ink, x, y, r)?.part;
    for (const p of parts) {
      const back = invert(p.to), size = Math.sqrt(Math.abs(p.to[0] * p.to[3] - p.to[1] * p.to[2])) || 1;
      if (!back) continue;
      const [u, v] = apply(back, x, y), pr = r / size;
      if (byPoints(p)) {
        const ids: string[] = [], q = vectorHooks.points?.(p.c, p.local, index, { held: heldBy(h, p), shape: at.shape ?? null, ids }), o = over(q, ids, u, v, pr);
        if (howOf(c, h, { part: p.c.id, shape: at.shape }) === 'point') out = give(out, { part: p.c.id }, o.ids);
        else if (at.part || top === p.c.id) out = paintPart(out, p.c.id, heldRig(h, p), boneRect(p.c, movie), bone, o.rest[0], o.rest[1], pr, by);
        continue;
      }
      if (!at.part && top !== p.c.id) continue;
      const skin = meshOf(h, p), rest = restAt(skin, skinInGroup(h, p, skin), x, y);
      out = paintPart(out, p.c.id, heldRig(h, p), skin.rect, bone, rest[0], rest[1], pr, by);
    }
    return out;
  }
  if (bendsShapes(c)) {
    const ids: string[] = [], o = over(vectorHooks.points?.(c, local, index, { shape: at.shape ?? null, ids }), ids, x, y, r);
    if (howOf(c, null, at) === 'point') return give(c, {}, o.ids);
    return paintWeight(c, boneRect(c, movie), bone, ...(bonePose(c, local) ? o.rest : [x, y] as [number, number]), r, by);
  }
  const pose = bonePose(c, local), skin = pose ? ownSkin(c, rig, movie, local, ink) : null, rest = skin ? restAt(skin, posedSkin(rig, skin, pose), x, y) : [x, y] as [number, number];
  return paintWeight(c, boneRect(c, movie), bone, rest[0], rest[1], r, by);
}
