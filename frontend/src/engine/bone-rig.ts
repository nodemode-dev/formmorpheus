// Edits of a skeleton: joints moved at rest, bones hung elsewhere or taken out, a ready skeleton laid into a picture,
// poses kept, flipped and made smart, and weights painted. Each returns a new Content; the pose maths is bone-pose.ts.
import { boneLabel, boneTip, newRig, paintStep } from './bones';
import { boneOfChannel, flipsSign, rigIndex } from './bone-pose';
import { uid } from './model';
import type { Bone, Content, Pose, Rig } from './types';
import type { Rect } from './warp-draw';

export const boneName = (b: Bone): string => b.name || boneLabel(b.id);

const r1 = (n: number): number => Math.round(n * 10) / 10;
const withRig = (c: Content, fn: (rig: Rig) => Rig): Content => { if (!c.rig) return c; const rig = fn(c.rig); return rig === c.rig ? c : { ...c, rig }; };
const near = (x: number, y: number, p: readonly [number, number]): boolean => Math.hypot(x - p[0], y - p[1]) < 1.5;

/** A bone with some settings changed; one set to undefined is taken off. */
export function patchBone(c: Content, id: string, patch: Partial<Bone>): Content {
  // reach and stiffness are the round joints' own; a rig from before 1.4.0 gets those with the first of them
  const round = patch.strength !== undefined || patch.stiff !== undefined;
  return withRig(c, (rig) => ({
    ...rig, ...(round ? { bend: 'arc' as const } : {}), bones: rig.bones.map((b) => {
      if (b.id !== id) return b;
      const next: Bone = { ...b, ...patch };
      for (const k of Object.keys(patch) as (keyof Bone)[]) if (patch[k] === undefined) delete next[k];
      return next;
    }),
  }));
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
  if (bones.length) next.rig = out; else delete next.rig;
  return next;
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

/** One dab of the weight brush at (x, y): `by` is added to bone `id` in the middle of the brush, less toward its edge. */
export function paintWeight(c: Content, rect: Rect, id: string, x: number, y: number, radius: number, by: number): Content {
  return withRig(c, (rig) => {
    const step = rig.paint?.step ?? paintStep(rig, rect), all = rig.paint?.w ?? {}, w = { ...(all[id] ?? {}) };
    // a brush finer than the mesh still takes the point nearest to it
    const r = Math.max(radius, step * 0.75);
    let changed = false;
    for (let j = Math.ceil((y - r) / step); j * step <= y + r; j++) for (let i = Math.ceil((x - r) / step); i * step <= x + r; i++) {
      const d = Math.hypot(i * step - x, j * step - y) / r;
      if (d >= 1) continue;
      const key = `${i},${j}`, was = w[key] ?? 0, v = Math.round(Math.min(1, Math.max(-1, was + by * (1 - d * d) ** 2)) * 1000) / 1000;
      if (v === was) continue;
      if (v === 0) delete w[key]; else w[key] = v;
      changed = true;
    }
    return changed ? { ...rig, bend: 'arc', paint: { step, w: { ...all, [id]: w } } } : rig;
  });
}

export function clearPaint(c: Content, id: string): Content {
  return withRig(c, (rig) => {
    if (!rig.paint?.w[id]) return rig;
    const { [id]: _w, ...w } = rig.paint.w, { paint: _p, ...rest } = rig;
    return Object.keys(w).length ? { ...rest, paint: { ...rig.paint, w } } : rest;
  });
}
