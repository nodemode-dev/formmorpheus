// Edits of a skeleton: joints moved at rest, bones hung elsewhere or taken out, a ready skeleton laid into a picture,
// poses kept, flipped and made smart, and weights painted. Each returns a new Content; the pose maths is bone-pose.ts.
import { boneLabel, boneTip, holders, newRig, paintStep } from './bones';
import { boneOfChannel, flipsSign, rigIndex } from './bone-pose';
import { uid } from './model';
import type { Bind, Bone, Content, Pose, Rig, Track } from './types';
import type { Rect } from './warp-draw';

export const boneName = (b: Bone): string => b.name || boneLabel(b.id);

const r1 = (n: number): number => Math.round(n * 10) / 10;
const withRig = (c: Content, fn: (rig: Rig) => Rig): Content => { if (!c.rig) return c; const rig = fn(c.rig); return rig === c.rig ? c : { ...c, rig }; };
const near = (x: number, y: number, p: readonly [number, number]): boolean => Math.hypot(x - p[0], y - p[1]) < 1.5;

/** A bone with some settings changed; one set to undefined is taken off. */
export function patchBone(c: Content, id: string, patch: Partial<Bone>): Content {
  // reach, stiffness and a way of holding are the round joints' own; a rig from before 1.4.0 gets those with the first of them
  const round = patch.strength !== undefined || patch.stiff !== undefined || patch.how !== undefined;
  return withRig(c, (rig) => ({
    ...rig, ...(round ? { bend: 'arc' as const } : {}), bones: rig.bones.map((b) => {
      if (b.id !== id) return b;
      const next: Bone = { ...b, ...patch };
      for (const k of Object.keys(patch) as (keyof Bone)[]) if (patch[k] === undefined) delete next[k];
      return next;
    }),
  }));
}

/** How far a bone reaches, as a share of its usual reach. 1 is not kept, except on a bone that others reach for, which reaches nowhere by itself. */
export function setStrength(c: Content, id: string, v: number): Content {
  return patchBone(c, id, { strength: v === 1 && !c.rig?.bones.some((b) => b.target === id) ? undefined : v });
}

/** A Vector drawing's shapes bent one by one, or the whole drawing as a picture. */
export function bendShapes(c: Content, on: boolean): Content {
  return withRig(c, (rig) => { const { shapes: _s, ...rest } = rig; return on ? { ...rest, bend: 'arc', shapes: true } : rest; });
}

/** Whether bone `id` hangs, near or far, from bone `from`. */
export function hangsFrom(rig: Rig, id: string, from: string): boolean {
  const { index, parent } = rigIndex(rig), end = index.get(from);
  for (let i = index.get(id) ?? -1; i >= 0; i = parent[i]) if (i === end) return true;
  return false;
}

/** Hangs a bone from another, or from none. A bone cannot hang from itself or from one that hangs from it. */
export function hangBone(c: Content, id: string, from: string | undefined): Content {
  if (c.rig && from !== undefined && hangsFrom(c.rig, from, id)) return c;
  return patchBone(c, id, { parent: from });
}

/** Everything in the rig that names a bone that is no longer there, taken out: links, poses, smart poses, paint and keys. */
function tidied(c: Content): Content {
  const rig = c.rig;
  if (!rig) return c;
  const has = new Set(rig.bones.map((b) => b.id)), left = (v: Pose): Pose => Object.fromEntries(Object.entries(v).filter(([ch]) => has.has(boneOfChannel(ch))));
  const bones = rig.bones.map((b) => {
    if ((!b.follow || has.has(b.follow.bone)) && (!b.target || has.has(b.target))) return b;
    const next = { ...b };
    if (b.follow && !has.has(b.follow.bone)) delete next.follow;
    if (b.target && !has.has(b.target)) delete next.target;
    return next;
  });
  const out: Rig = { ...rig, bones };
  if (rig.poses) out.poses = rig.poses.map((p) => ({ ...p, values: left(p.values) }));
  if (rig.smart) out.smart = rig.smart.filter((s) => has.has(s.bone)).map((s) => ({ ...s, values: left(s.values) }));
  if (rig.paint) out.paint = { ...rig.paint, w: Object.fromEntries(Object.entries(rig.paint.w).filter(([id]) => has.has(id))) };
  const keys = c.keys.flatMap((lane) => {
    if (lane.kind !== 'bones') return [lane];
    const channels = Object.fromEntries(Object.entries(lane.channels).filter(([ch]) => has.has(boneOfChannel(ch))));
    return Object.keys(channels).length ? [{ ...lane, channels }] : [];
  });
  const next: Content = { ...c, keys };
  if (rig.bind) { const b = boundTo(rig.bind, has); if (b) out.bind = b; else delete out.bind; }
  if (bones.length) next.rig = out; else delete next.rig;
  if (c.kind === 'group' && rig.parts) next.tracks = eachIn(c.tracks, (x) => (x.bind ? withOwn(x, bones.length ? boundTo(x.bind, has) : undefined) : x));
  return next;
}

// ---- Binding --------------------------------------------------------------------------

/** What a binding is set for: a drawing in a group (`part`), a shape or layer in a Vector drawing, a layer of a Drawing or a row of a Flipbook (`shape`), or with neither the block's own picture. */
export interface BindAt { part?: string; shape?: string }

/** A binding without what names no bone that is there, and without what says nothing. */
function boundTo(b: Bind, has: ReadonlySet<string> | null): Bind | undefined {
  const { bone, bones, points, shapes, paint, ...rest } = b, out: Bind = rest, kept = <T>(o: Record<string, T>, keep: (v: T, k: string) => boolean): Record<string, T> | undefined => { const l = Object.entries(o).filter(([k, v]) => keep(v, k)); return l.length ? Object.fromEntries(l) : undefined; };
  if (bone !== undefined && (!has || has.has(bone))) out.bone = bone;
  if (out.how === 'rigid' && out.bone === undefined) delete out.how;
  // what loses the last bone it was given to goes with those that run through it again
  const list = bones && (has ? kept(bones, (_v, k) => has.has(k)) : bones), any = (o: Record<string, boolean>): boolean => Object.values(o).includes(true);
  if (bones && list && (any(list) || !any(bones))) out.bones = list;
  const p = points && kept(points, (v) => !has || has.has(v)), w = paint && kept(paint.w, (v, k) => (!has || has.has(k)) && Object.keys(v).length > 0);
  if (p) out.points = p;
  if (paint && w) out.paint = { step: paint.step, w };
  const s = shapes && Object.fromEntries(Object.entries(shapes).flatMap(([k, v]) => { const n = boundTo(v, has); return n ? [[k, n]] : []; }));
  if (s && Object.keys(s).length) out.shapes = s;
  return Object.values(out).some((v) => v !== undefined) ? out : undefined;
}

const withOwn = (x: Content, bind: Bind | undefined): Content => { const { bind: _b, ...rest } = x; return bind ? { ...rest, bind } : rest as Content; };

/** Every content in a group's tracks, and in the folders there, through `fn`. */
function eachIn(tracks: Track[], fn: (c: Content) => Content): Track[] {
  const out = tracks.map((t) => {
    const content = t.content.map((x) => { const y = fn(x), inner = y.kind === 'group' && !y.rig ? eachIn(y.tracks, fn) : y.tracks; return inner === y.tracks ? y : { ...y, tracks: inner }; });
    return content.some((x, i) => x !== t.content[i]) ? { ...t, content } : t;
  });
  return out.some((t, i) => t !== tracks[i]) ? out : tracks;
}

function partIn(tracks: Track[], id: string): Content | undefined {
  for (const t of tracks) for (const x of t.content) { if (x.id === id) return x; const f = x.kind === 'group' ? partIn(x.tracks, id) : undefined; if (f) return f; }
  return undefined;
}

/** How something in a block is bound by itself; undefined when it goes as what it is in does. */
export function bindAt(c: Content, at: BindAt): Bind | undefined {
  const whole = at.part ? partIn(c.tracks, at.part)?.bind : c.rig?.bind;
  return at.shape ? whole?.shapes?.[at.shape] : whole;
}

/** A binding changed. Bones made before 1.4.0 get round joints with it, and a group whose drawing is bound by itself has its drawings moved one by one. */
export function setBind(c: Content, at: BindAt, fn: (b: Bind) => Bind): Content {
  const change = (b: Bind | undefined): Bind | undefined => {
    if (!at.shape) return boundTo(fn(b ?? {}), null);
    const own = boundTo(fn(b?.shapes?.[at.shape] ?? {}), null), { [at.shape]: _s, ...others } = b?.shapes ?? {};
    return boundTo({ ...(b ?? {}), shapes: own ? { ...others, [at.shape]: own } : others }, null);
  };
  const next = withRig(c, (rig) => {
    if (at.part) return rig.parts && rig.bend === 'arc' ? rig : { ...rig, bend: 'arc', parts: true };
    const { bind, ...rest } = rig, b = change(bind);
    return { ...rest, bend: 'arc', ...(b ? { bind: b } : {}) };
  });
  return at.part && next.rig ? { ...next, tracks: eachIn(next.tracks, (x) => (x.id === at.part ? withOwn(x, change(x.bind)) : x)) } : next;
}

/** One way of binding for a block and all in it: what a drawing, a layer or a shape had of its own goes, but not its painting. `bones`: with 'rigid' the bone each of them goes with. */
export function bindAll(c: Content, how: NonNullable<Bind['how']>, bones: readonly { at: BindAt; bone: string }[]): Content {
  const bare = (b: Bind | undefined): Bind => {
    const { how: _h, bone: _b, shapes, ...rest } = b ?? {};
    return shapes ? { ...rest, shapes: Object.fromEntries(Object.entries(shapes).map(([k, v]) => [k, bare(v)])) } : rest;
  };
  let next = setBind(c, {}, (b) => (how === 'weight' || how === 'rigid' ? bare(b) : { ...bare(b), how }));
  if (next.rig?.parts && next.kind === 'group') next = { ...next, tracks: eachIn(next.tracks, (x) => (x.bind ? withOwn(x, boundTo(bare(x.bind), null)) : x)) };
  return how === 'rigid' ? bones.reduce((x, { at, bone }) => setBind(x, at, (b) => ({ ...b, how: 'rigid', bone })), next) : next;
}

/** One thing that bones hold: where its binding is set, and the bones that hold it now and that would with none picked by hand, by their ids. */
export interface Holds { at: BindAt; on: readonly string[]; auto: readonly string[] }

const trues = (ids: readonly string[]): Record<string, boolean> => Object.fromEntries(ids.map((id) => [id, true]));

/**
 * Gives things to bone `id`, or takes them from it. Each then goes with the bones that held it and this one, or without it;
 * with 'alone' it goes with this one and no other. `how`: the way the bone holds what it holds, which it keeps from then on
 * whatever is set for the others.
 */
export function giveTo(c: Content, id: string, list: readonly Holds[], on: boolean | 'alone', how: NonNullable<Bind['how']>): Content {
  const rig = c.rig, b = rig?.bones.find((x) => x.id === id);
  if (!rig || !b) return c;
  let next = b.how === undefined ? patchBone(c, id, { how }) : c;
  // one that reaches nowhere can hold nothing
  if (on && !holders(rig)[rig.bones.indexOf(b)]) next = setStrength(next, id, 1);
  const alone = on === 'alone' ? Object.fromEntries(rig.bones.map((x) => [x.id, x.id === id])) : null;
  return list.reduce((x, { at, on: now }) => setBind(x, at, (q) => ({ ...q, bones: alone ?? { ...(q.bones ?? trues(now)), [id]: !!on } })), next);
}

/** The way bone `id` holds what it moves, in `list`. A thing that is its own alone is noted down as such, so that what goes with one bone is known without looking at the drawing. */
export function setWay(c: Content, id: string, how: NonNullable<Bind['how']>, list: readonly Holds[]): Content {
  const next = patchBone(c, id, { how });
  return how !== 'rigid' ? next : list.filter((x) => x.on.length === 1 && x.on[0] === id).reduce((x, { at, on }) => setBind(x, at, (q) => (q.bones ? q : { ...q, bones: trues(on) })), next);
}

/** What a thing is in whose own bones say which of them may move it: the Drawing of a layer, and the block. */
const above = (at: BindAt): BindAt[] => (at.part && at.shape ? [{ part: at.part }, {}] : at.part || at.shape ? [{}] : []);
/** Whether a thing was taken from a bone, or given to it, by hand, itself or as part of what it is in. */
export const handSet = (c: Content, { at, auto }: Holds, id: string): boolean => { const own = bindAt(c, at)?.bones; return (!!own && (own[id] === true) !== auto.includes(id)) || above(at).some((a) => bindAt(c, a)?.bones?.[id] === false); };

/** Bone `id` as it was before anything was set for it in Binding: in the way of the block, holding what it runs through. */
export function freeBone(c: Content, id: string, list: readonly Holds[]): Content {
  const open = list.flatMap((x) => above(x.at)).reduce((x, at) => (bindAt(x, at)?.bones?.[id] !== false ? x : setBind(x, at, (q) => {
    const { bones, ...rest } = q, next = { ...bones, [id]: true };
    return Object.values(next).every(Boolean) ? rest : { ...rest, bones: next };
  })), c);
  return list.reduce((x, { at, auto }) => (!bindAt(x, at)?.bones ? x : setBind(x, at, (q) => {
    const { [id]: _was, ...others } = q.bones ?? {}, bones: Record<string, boolean> = auto.includes(id) ? { ...others, [id]: true } : others, now = Object.keys(bones).filter((k) => bones[k]);
    const { bones: _b, ...rest } = q;
    return now.length === auto.length && now.every((k) => auto.includes(k)) ? rest : { ...rest, bones };
  })), patchBone(open, id, { how: undefined, polys: undefined }));
}

/** Whether anything is set in Binding, on a bone or on what the bones hold, but for what was painted. */
export function anySet(c: Content): boolean {
  const some = (b: Bind | undefined): boolean => !!b && (b.how !== undefined || b.bones !== undefined || b.polys !== undefined || Object.values(b.shapes ?? {}).some(some));
  const within = (tracks: Track[]): boolean => tracks.some((t) => t.content.some((x) => some(x.bind) || (x.kind === 'group' && !x.rig && within(x.tracks))));
  return !!c.rig && (c.rig.bones.some((b) => b.how !== undefined || b.polys !== undefined) || some(c.rig.bind) || (c.kind === 'group' && !!c.rig.parts && within(c.tracks)));
}

/** The whole block as it was before anything was set in Binding, but for what was painted. */
export function freeAll(c: Content): Content {
  const bare = (b: Bind): Bind => { const { how: _h, bone: _o, bones: _b, polys: _p, shapes, ...rest } = b; return shapes ? { ...rest, shapes: Object.fromEntries(Object.entries(shapes).map(([k, v]) => [k, bare(v)])) } : rest; };
  let next = withRig(c, (rig) => { const { bind, ...rest } = rig, b = bind && boundTo(bare(bind), null); return { ...rest, ...(b ? { bind: b } : {}), bones: rig.bones.map((x) => { const { how: _h, polys: _p, ...own } = x; return own; }) }; });
  if (next.kind === 'group' && next.rig?.parts) next = { ...next, tracks: eachIn(next.tracks, (x) => (x.bind ? withOwn(x, boundTo(bare(x.bind), null)) : x)) };
  return next;
}

/** The drawings of a group bent one by one, or the group as one picture. */
export function bendParts(c: Content, on: boolean): Content {
  return withRig(c, (rig) => { const { parts: _p, ...rest } = rig; return on ? { ...rest, bend: 'arc', parts: true } : rest; });
}

/** Points of a Vector drawing given to a bone, or with null taken from bone `from` so that they go with the bone that lies best again. */
export function bindPoints(c: Content, at: BindAt, ids: string[], bone: string | null, from?: string): Content {
  return setBind(c, at.part ? { part: at.part } : {}, (b) => {
    const points = { ...(b.points ?? {}) };
    for (const id of ids) if (bone !== null) points[id] = bone; else if (from === undefined || points[id] === from) delete points[id];
    return { ...b, points };
  });
}

/** Takes bones out. What hangs from one hangs from its parent then, or goes too with `whole`. */
export function removeBone(c: Content, id: string, whole = false): Content {
  const rig = c.rig, b = rig?.bones.find((x) => x.id === id);
  if (!rig || !b) return c;
  const bones = whole ? rig.bones.filter((x) => !hangsFrom(rig, x.id, id))
    : rig.bones.filter((x) => x.id !== id).map((x) => { if (x.parent !== id) return x; const { parent: _p, ...rest } = x; return b.parent !== undefined ? { ...rest, parent: b.parent } : rest; });
  return tidied({ ...c, rig: { ...rig, bones } });
}

/**
 * A joint of the skeleton at rest moved to (x, y): a bone's head or tip, with whatever is joined there, or with 'body'
 * the bone and all that hangs from it, by (x, y).
 */
export function moveJoint(c: Content, id: string, part: 'head' | 'tip' | 'body', x: number, y: number): Content {
  return withRig(c, (rig) => {
    const b = rig.bones.find((q) => q.id === id);
    if (!b) return rig;
    if (part === 'body') return { ...rig, bones: rig.bones.map((q) => (hangsFrom(rig, q.id, id) ? { ...q, x: r1(q.x + x), y: r1(q.y + y) } : q)) };
    const at: [number, number] = part === 'head' ? [b.x, b.y] : boneTip(b);
    const kin = (q: Bone): boolean => q === b || q.parent === b.id || b.parent === q.id || (q.parent !== undefined && q.parent === b.parent);
    return {
      ...rig, bones: rig.bones.map((q) => {
        if (!kin(q)) return q;
        const tip = boneTip(q), h = q === b ? part === 'head' : near(q.x, q.y, at), t = q === b ? part === 'tip' : near(tip[0], tip[1], at);
        if (!h && !t) return q;
        const hx = h ? x : q.x, hy = h ? y : q.y, dx = (t ? x : tip[0]) - hx, dy = (t ? y : tip[1]) - hy;
        return { ...q, x: r1(hx), y: r1(hy), length: Math.max(1, r1(Math.hypot(dx, dy))), angle: r1((Math.atan2(dy, dx) * 180) / Math.PI) };
      }),
    };
  });
}

// ---- Ready skeletons ----------------------------------------------------------------

/** Joints in shares of the picture's box: the name, what it hangs from, and from where to where. */
type Part = [name: string, from: number, x0: number, y0: number, x1: number, y1: number];
const side = (n: number, l: string, m: (x: number) => number): Part[] => [
  [`Arm ${l}`, 1, m(0.37), 0.25, m(0.27), 0.4], [`Forearm ${l}`, n, m(0.27), 0.4, m(0.18), 0.52], [`Hand ${l}`, n + 1, m(0.18), 0.52, m(0.13), 0.6],
  [`Thigh ${l}`, 0, m(0.42), 0.54, m(0.4), 0.75], [`Shin ${l}`, n + 3, m(0.4), 0.75, m(0.39), 0.94], [`Foot ${l}`, n + 4, m(0.39), 0.94, m(0.31), 0.98],
];
const PERSON: Part[] = [
  ['Hips', -1, 0.5, 0.54, 0.5, 0.43], ['Chest', 0, 0.5, 0.43, 0.5, 0.23], ['Head', 1, 0.5, 0.23, 0.5, 0.02],
  ...side(3, 'L', (x) => x), ...side(9, 'R', (x) => 1 - x),
];
const CHAIN = 5;

/** The words in the names of a ready skeleton, to translate. */
export const PART_WORDS = ['Hips', 'Chest', 'Head', 'Arm', 'Forearm', 'Hand', 'Thigh', 'Shin', 'Foot'];

/** A ready skeleton laid into `box` (what the block shows): a standing person, or a chain of bones along the longer side for a tail, a rope or hair. */
export function layBones(c: Content, kind: 'person' | 'chain', box: Rect, name: (word: string) => string, look: Look | null = null): Content {
  let n = 0;
  for (const b of c.rig?.bones ?? []) { const m = /^b(\d+)$/.exec(b.id); if (m) n = Math.max(n, Number(m[1])); }
  const down = box.h >= box.w;
  const parts: Part[] = kind === 'person' ? PERSON : Array.from({ length: CHAIN }, (_, i): Part => {
    const a = 0.02 + (0.96 * i) / CHAIN, b = 0.02 + (0.96 * (i + 1)) / CHAIN;
    return down ? ['', i - 1, 0.5, a, 0.5, b] : ['', i - 1, a, 0.5, b, 0.5];
  });
  const bones = parts.map(([word, from, x0, y0, x1, y1], i): Bone => {
    const x = box.x + x0 * box.w, y = box.y + y0 * box.h, dx = (x1 - x0) * box.w, dy = (y1 - y0) * box.h, m = /^(.*?)( [LR])?$/.exec(word);
    return { id: `b${n + i + 1}`, ...(word ? { name: `${name(m?.[1] ?? word)}${m?.[2] ?? ''}` } : {}), ...(from >= 0 ? { parent: `b${n + from + 1}` } : {}), x: r1(x), y: r1(y), length: Math.max(1, r1(Math.hypot(dx, dy))), angle: r1((Math.atan2(dy, dx) * 180) / Math.PI) };
  });
  const laid: Content = { ...c, rig: { ...(c.rig ?? newRig(c)), bones: [...(c.rig?.bones ?? []), ...bones] } };
  // of a person the joints that lie in a limb of their own, those of the left and the right; of a chain all
  return look ? fitted(laid, bones.filter((_, i) => kind === 'chain' || / [LR]$/.test(parts[i][0])).map((b) => b.id), kind, box, look) : laid;
}

/** Where a picture is: whether a point lies on it, and how finely to look (content pixels). */
export interface Look { inside: (x: number, y: number) => boolean; step: number }

/** A ready skeleton fitted to the picture: the far joint of every bone in `ids` goes to the middle of the limb nearest to it. */
function fitted(c: Content, ids: string[], kind: 'person' | 'chain', box: Rect, { inside, step }: Look): Content {
  const most = kind === 'chain' ? Math.min(box.w, box.h) : 0.12 * box.h, down = box.h >= box.w;
  const run = (x: number, y: number, dx: number, dy: number): [number, number] => {
    let a = 0, b = 0;
    while (a < 2 * most && inside(x - (a + step) * dx, y - (a + step) * dy)) a += step;
    while (b < 2 * most && inside(x + (b + step) * dx, y + (b + step) * dy)) b += step;
    return [(b - a) / 2, a + b];
  };
  const middle = (x: number, y: number): [number, number] => {
    let px = x, py = y, best = inside(x, y) ? 0 : Infinity;
    for (let r = step; best > 0 && r <= most; r += step) for (let k = 0, n = Math.ceil((2 * Math.PI * r) / step); k < n; k++) {
      const t = (2 * Math.PI * k) / n, qx = x + r * Math.cos(t), qy = y + r * Math.sin(t);
      if (inside(qx, qy)) { px = qx; py = qy; best = 0; break; }
    }
    if (best > 0) return [x, y];
    for (let i = 0; i < 3; i++) {
      const h = run(px, py, 1, 0), v = run(px, py, 0, 1), side = kind === 'chain' ? down : h[1] <= v[1];
      if (side) px += h[0]; else py += v[0];
      if (kind === 'chain') break;
    }
    return Math.hypot(px - x, py - y) <= most ? [px, py] : [x, y];
  };
  let out = c;
  ids.forEach((id, i) => {
    const b = out.rig?.bones.find((x) => x.id === id);
    if (!b) return;
    const tip = middle(...boneTip(b));
    if (kind === 'chain' && i === 0) out = moveJoint(out, id, 'head', ...middle(b.x, b.y));
    out = moveJoint(out, id, 'tip', ...tip);
  });
  return out;
}

// ---- Poses --------------------------------------------------------------------------

/** Every channel of the rig that is keyed or set in `pose`, so one pose put over another leaves nothing of it. */
export function wholePose(c: Content, pose: Pose): Pose {
  const out: Pose = {}, lane = c.keys.find((l) => l.kind === 'bones');
  for (const b of c.rig?.bones ?? []) out[b.id] = 0;
  for (const ch in lane?.channels ?? {}) out[ch] = 0;
  return { ...out, ...pose };
}

export function keepPose(c: Content, name: string, values: Pose): Content {
  return withRig(c, (rig) => ({ ...rig, poses: [...(rig.poses ?? []), { id: uid('ps'), name, values }] }));
}

export function dropPose(c: Content, id: string): Content {
  return withRig(c, (rig) => { const { poses, ...rest } = rig, left = (poses ?? []).filter((p) => p.id !== id); return left.length ? { ...rest, poses: left } : rest; });
}

/** Left and right changed over: a bone whose name ends in L takes what its R has, and every turn goes the other way. */
export function flippedPose(rig: Rig, pose: Pose): Pose {
  const byName = new Map(rig.bones.map((b) => [boneName(b), b.id] as const)), other = new Map<string, string>();
  for (const b of rig.bones) {
    const m = /^(.*) ([LR])$/.exec(boneName(b)), twin = m ? byName.get(`${m[1]} ${m[2] === 'L' ? 'R' : 'L'}`) : undefined;
    if (twin) other.set(b.id, twin);
  }
  const out: Pose = {};
  for (const ch in pose) {
    const bone = boneOfChannel(ch), to = (other.get(bone) ?? bone) + ch.slice(bone.length);
    out[to] = flipsSign(ch) ? -pose[ch] || 0 : pose[ch];
  }
  return out;
}

/** What the other bones do in `pose` tied to how far `bone` is turned in it. One on the same side of rest replaces the one before. */
export function makeSmart(c: Content, bone: string, pose: Pose): Content {
  const at = pose[bone] ?? 0;
  if (!at) return c;
  const values = Object.fromEntries(Object.entries(pose).filter(([ch, v]) => ch !== bone && v !== 0));
  return withRig(c, (rig) => ({ ...rig, smart: [...(rig.smart ?? []).filter((s) => s.bone !== bone || Math.sign(s.at) !== Math.sign(at)), { id: uid('sp'), bone, at, values }] }));
}

export function dropSmart(c: Content, id: string): Content {
  return withRig(c, (rig) => { const { smart, ...rest } = rig, left = (smart ?? []).filter((s) => s.id !== id); return left.length ? { ...rest, smart: left } : rest; });
}

// ---- Painted weights ----------------------------------------------------------------

type Paint = NonNullable<Rig['paint']>;

/** One dab of the weight brush on a lattice of `step`; `whole`: every point under it goes to the bone (or is taken from it) altogether. The same object when nothing changed. */
function dabbed(paint: Paint | undefined, step: number, id: string, x: number, y: number, radius: number, by: number, whole: boolean): Paint | undefined {
  const all = paint?.w ?? {}, next: Paint['w'] = { ...all, [id]: { ...(all[id] ?? {}) } }, w = next[id];
  // a brush finer than the mesh still takes the point nearest to it
  const r = Math.max(radius, step * 0.75);
  let changed = false;
  for (let j = Math.ceil((y - r) / step); j * step <= y + r; j++) for (let i = Math.ceil((x - r) / step); i * step <= x + r; i++) {
    const d = Math.hypot(i * step - x, j * step - y) / r;
    if (d >= 1) continue;
    const key = `${i},${j}`, was = w[key] ?? 0, v = whole ? Math.sign(by) : Math.round(Math.min(1, Math.max(-1, was + by * (1 - d * d) ** 2)) * 1000) / 1000;
    if (whole && by > 0) for (const o in next) if (o !== id && (next[o][key] ?? 0) > 0) { const { [key]: _v, ...left } = next[o]; next[o] = left; changed = true; }
    if (v === was) continue;
    if (v === 0) delete w[key]; else w[key] = v;
    changed = true;
  }
  return changed ? { step, w: next } : paint;
}

/** One dab of the weight brush at (x, y): `by` is added to bone `id` in the middle of the brush, less toward its edge; with `whole` all under it is the bone's. */
export function paintWeight(c: Content, rect: Rect, id: string, x: number, y: number, radius: number, by: number, whole = c.rig?.bind?.how === 'point'): Content {
  return withRig(c, (rig) => {
    const paint = dabbed(rig.paint, rig.paint?.step ?? paintStep(rig, rect), id, x, y, radius, by, whole);
    return paint === rig.paint ? rig : { ...rig, bend: 'arc', paint };
  });
}

/** The same on one drawing of a group, one layer or one shape alone, in the drawing's own pixels; `rig`: the bones as they lie in it. */
export function paintPart(c: Content, at: BindAt, rig: Rig, rect: Rect, id: string, x: number, y: number, radius: number, by: number, whole = rig.bind?.how === 'point'): Content {
  return setBind(c, at, (b) => { const paint = dabbed(b.paint, b.paint?.step ?? paintStep(rig, rect), id, x, y, radius, by, whole); return paint === b.paint ? b : { ...b, paint }; });
}

/** A binding without what the brush gave bone `id`, on what it is for and on all it holds; the same one when there is nothing. `mine`: the points to look at, when not all. */
function unpainted(b: Bind, id: string, mine: ReadonlySet<string> | null): Bind {
  const { paint, points, shapes } = b, out: Bind = { ...b };
  let changed = false;
  if (paint?.w[id]) { const { [id]: _w, ...w } = paint.w; out.paint = { ...paint, w }; changed = true; }
  if (points && Object.entries(points).some(([k, v]) => v === id && (!mine || mine.has(k)))) { out.points = Object.fromEntries(Object.entries(points).filter(([k, v]) => v !== id || (mine && !mine.has(k)))); changed = true; }
  if (shapes) for (const [k, v] of Object.entries(shapes)) { const n = unpainted(v, id, mine); if (n !== v) { out.shapes = { ...out.shapes, [k]: n }; changed = true; } }
  return changed ? out : b;
}

/** Takes away what the brush gave a bone: on what is named and on all it holds, or with nothing named everywhere in the block. `mine`: the ids of the points of a shape. */
export function clearPaint(c: Content, id: string, at: BindAt = {}, mine: ReadonlySet<string> | null = null): Content {
  if (at.shape) {
    const there = bindAt(c, at), whole = bindAt(c, { part: at.part }), painted = there ? unpainted(there, id, null) : undefined;
    let out = painted !== there && painted ? setBind(c, at, () => painted) : c;
    if (whole?.points && mine) { const points = unpainted({ points: whole.points }, id, mine).points; if (points !== whole.points) out = setBind(out, { part: at.part }, (b) => ({ ...b, points })); }
    return out;
  }
  const bare = (x: Content): Content => { const b = x.bind ? unpainted(x.bind, id, null) : undefined; return b === x.bind ? x : withOwn(x, b && boundTo(b, null)); };
  if (at.part) {
    const tracks = eachIn(c.tracks, (x) => (x.id !== at.part ? x : x.kind === 'group' && !x.rig ? { ...bare(x), tracks: eachIn(x.tracks, bare) } : bare(x)));
    return tracks === c.tracks ? c : { ...c, tracks };
  }
  const next = withRig(c, (rig) => {
    const bind = rig.bind ? unpainted(rig.bind, id, null) : undefined;
    if (!rig.paint?.w[id] && bind === rig.bind) return rig;
    const { paint, bind: _b, ...rest } = rig, w = Object.fromEntries(Object.entries(paint?.w ?? {}).filter(([k]) => k !== id)), left = bind && boundTo(bind, null);
    return { ...rest, ...(paint && Object.keys(w).length ? { paint: { ...paint, w } } : {}), ...(left ? { bind: left } : {}) };
  });
  const tracks = c.kind === 'group' ? eachIn(next.tracks, bare) : next.tracks;
  return tracks === next.tracks ? next : { ...next, tracks };
}

/** Whether anything was painted, or any point given by hand, for a bone. */
export const hasHand = (c: Content, at: BindAt, id: string, mine: ReadonlySet<string> | null = null): boolean => clearPaint(c, id, at, mine) !== c;
