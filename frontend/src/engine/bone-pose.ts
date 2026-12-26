// Where a rig's bones are for a pose: forward kinematics with turn, move and stretch, reaching for a point (inverse
// kinematics), and what the rig adds to a pose by itself: bones that turn with others, smart poses, limits, targets and
// springs. Everything is worked out from the block and the frame, so scrubbing shows what playing shows. Pure, no DOM.
import { evalChannel } from '@formai/vector/motion/keys';
import type { Bone, Content, KeyLane, Pose, Rig } from './types';

const RAD = Math.PI / 180;
const num = (v: number | undefined, d = 0): number => (v !== undefined && Number.isFinite(v) ? v : d);
const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);
/** Degrees brought to -180..180. */
export const wrap = (d: number): number => ((((d + 180) % 360) + 360) % 360) - 180;

/** The bone a channel belongs to ("b3.x" is bone b3's). */
export const boneOfChannel = (id: string): string => id.replace(/\.[xys]$/, '');
/** Whether a left and right flip turns the sign of a channel: turns and sideways moves do, up and down and stretch do not. */
export const flipsSign = (id: string): boolean => !/\.[ys]$/.test(id);

/** The posed bones: per bone the turn from rest (radians), the rigid part [cos, sin, tx, ty] and how long it is (1 at rest). */
export interface Posed { turn: Float64Array; rigid: Float64Array; long: Float64Array }

const indexes = new WeakMap<Rig, { index: Map<string, number>; order: number[]; parent: Int32Array }>();

/** The bones' places by id, their parents (-1: none, itself or a loop) and an order in which parents come first. */
export function rigIndex(rig: Rig): { index: Map<string, number>; order: number[]; parent: Int32Array } {
  const have = indexes.get(rig);
  if (have) return have;
  const bones = rig.bones, index = new Map(bones.map((b, i) => [b.id, i] as const));
  const parent = Int32Array.from(bones, (b, i) => { const p = b.parent !== undefined ? index.get(b.parent) : undefined; return p === undefined || p === i ? -1 : p; });
  const order: number[] = [], state = new Uint8Array(bones.length);
  const visit = (i: number): void => {
    if (state[i]) return;
    state[i] = 1;
    const p = parent[i];
    // a parent still being visited is a loop: the bone that closes it stands alone
    if (p >= 0) { if (state[p] === 1) parent[i] = -1; else visit(p); }
    state[i] = 2;
    order.push(i);
  };
  for (let i = 0; i < bones.length; i++) visit(i);
  const out = { index, order, parent };
  indexes.set(rig, out);
  return out;
}

const dir = (b: Bone): [number, number] => [Math.cos(b.angle * RAD), Math.sin(b.angle * RAD)];

/** A rest point near a bone made longer by `k`: along the bone it moves out, across it thins, and nothing behind the joint changes. */
export function stretched(b: Bone, k: number, x: number, y: number): [number, number] {
  if (k === 1) return [x, y];
  const [ux, uy] = dir(b), dx = x - b.x, dy = y - b.y, along = dx * ux + dy * uy;
  if (along <= 0) return [x, y];
  const across = dy * ux - dx * uy, thin = 1 + (1 / Math.sqrt(k) - 1) * Math.min(1, along / Math.max(1e-6, b.length * 0.25));
  return [b.x + ux * along * k - uy * across * thin, b.y + uy * along * k + ux * across * thin];
}

const LONG_MIN = 0.05;

/** The bones of `rig` in a pose, as it stands (what the rig adds by itself is in the pose already). */
export function posed(rig: Rig, pose: Pose | null): Posed {
  const bones = rig.bones, n = bones.length, { order, parent } = rigIndex(rig);
  const turn = new Float64Array(n), rigid = new Float64Array(n * 4), long = new Float64Array(n);
  for (const i of order) {
    const b = bones[i], p = parent[i], o = i * 4;
    const above = p >= 0 ? turn[p] : 0;
    turn[i] = (b.free ? 0 : above) + num(pose?.[b.id]) * RAD;
    long[i] = Math.max(LONG_MIN, 1 + num(pose?.[`${b.id}.s`]));
    let hx = b.x, hy = b.y;
    const mx = num(pose?.[`${b.id}.x`]), my = num(pose?.[`${b.id}.y`]);
    if (p >= 0) {
      const q = p * 4, at = stretched(bones[p], long[p], hx, hy);
      hx = rigid[q] * at[0] - rigid[q + 1] * at[1] + rigid[q + 2] + rigid[q] * mx - rigid[q + 1] * my;
      hy = rigid[q + 1] * at[0] + rigid[q] * at[1] + rigid[q + 3] + rigid[q + 1] * mx + rigid[q] * my;
    } else { hx += mx; hy += my; }
    const cs = Math.cos(turn[i]), sn = Math.sin(turn[i]);
    rigid[o] = cs; rigid[o + 1] = sn;
    rigid[o + 2] = hx - (cs * b.x - sn * b.y);
    rigid[o + 3] = hy - (sn * b.x + cs * b.y);
  }
  return { turn, rigid, long };
}

const place = (r: Float64Array, i: number, x: number, y: number): [number, number] => { const o = i * 4; return [r[o] * x - r[o + 1] * y + r[o + 2], r[o + 1] * x + r[o] * y + r[o + 3]]; };

/** Where bone `i`'s head and tip are. */
export const headOf = (rig: Rig, p: Posed, i: number): [number, number] => place(p.rigid, i, rig.bones[i].x, rig.bones[i].y);
export function tipOf(rig: Rig, p: Posed, i: number): [number, number] {
  const b = rig.bones[i], [ux, uy] = dir(b), l = b.length * p.long[i];
  return place(p.rigid, i, b.x + ux * l, b.y + uy * l);
}

// ---- Reaching for a point -----------------------------------------------------------

/** The bones a pull on bone `end` moves: up to where the skeleton branches, a bone keeps its own angle or another target holds one. */
export function chainOf(rig: Rig, end: string): number[] {
  const { index, parent } = rigIndex(rig), out: number[] = [];
  const kids = new Int32Array(rig.bones.length);
  for (const p of parent) if (p >= 0) kids[p]++;
  let i = index.get(end) ?? -1;
  while (i >= 0) {
    out.unshift(i);
    const p = parent[i];
    if (p < 0 || rig.bones[i].free || kids[p] > 1 || rig.bones[p].target) break;
    i = p;
  }
  return out;
}

/** The most a bone may be squashed, as a share of its length. */
export const SQUASH_MAX = 0.9;

/** How far it is from the first joint of a chain to its tip at rest. */
function restReach(bones: readonly Bone[]): number {
  const a = bones[0], z = bones[bones.length - 1], [ux, uy] = dir(z);
  return Math.max(1e-6, Math.hypot(z.x + ux * z.length - a.x, z.y + uy * z.length - a.y));
}

const held = (b: Bone, deg: number): number => clamp(deg, num(b.min, -Infinity), num(b.max, Infinity));

/**
 * The pose with bone `end`'s tip brought to (x, y), as near as limits allow, turning the bones of its chain. Two bones
 * keep bending the way they bend now; longer chains share the turn. Bones that may stretch do so when the point is too far;
 * bones that may squash get shorter as soon as the point is nearer than their chain reaches at rest, and bend beyond that.
 */
export function reach(rig: Rig, pose: Pose, end: string, x: number, y: number, chain = chainOf(rig, end)): Pose {
  const out: Pose = { ...pose }, m = chain.length;
  if (!m) return out;
  const bones = chain.map((i) => rig.bones[i]), last = chain[m - 1];
  for (const b of bones) if (b.stretch || b.squash) out[`${b.id}.s`] = 0;
  let p = posed(rig, out);
  const root = headOf(rig, p, chain[0]);
  const squashed = bones.some((b) => b.squash) ? Math.hypot(x - root[0], y - root[1]) / restReach(bones) : 1;
  if (squashed < 1) {
    for (const b of bones) if (b.squash) out[`${b.id}.s`] = -Math.min(1 - squashed, SQUASH_MAX, b.squash);
    p = posed(rig, out);
  }
  const joints = (): [number, number][] => [...chain.map((i) => headOf(rig, p, i)), tipOf(rig, p, last)];
  const turnBy = (k: number, rad: number): void => { const b = bones[k]; out[b.id] = held(b, num(out[b.id]) + (rad / RAD)); p = posed(rig, out); };
  const between = (a: [number, number], b: [number, number], c: [number, number]): number => {
    const u = Math.atan2(b[1] - a[1], b[0] - a[0]), v = Math.atan2(c[1] - a[1], c[0] - a[0]);
    return Math.atan2(Math.sin(v - u), Math.cos(v - u));
  };
  const to: [number, number] = [x, y];
  if (m === 2) {
    const j = joints(), a = Math.hypot(j[1][0] - j[0][0], j[1][1] - j[0][1]), b = Math.hypot(j[2][0] - j[1][0], j[2][1] - j[1][1]);
    const d = clamp(Math.hypot(x - root[0], y - root[1]), Math.abs(a - b) + 1e-6, a + b - 1e-6);
    const cross = (j[1][0] - j[0][0]) * (j[2][1] - j[1][1]) - (j[1][1] - j[0][1]) * (j[2][0] - j[1][0]);
    // a straight limb bends the way its limits leave it
    const way = Math.abs(cross) > 1e-3 * a * b ? Math.sign(cross) : num(bones[1].max, 1) > -num(bones[1].min, 0) ? 1 : -1;
    if (a > 1e-6 && b > 1e-6) {
      const bent = Math.acos(clamp((d * d - a * a - b * b) / (2 * a * b), -1, 1)) * way;
      const u = Math.atan2(j[1][1] - j[0][1], j[1][0] - j[0][0]), w = Math.atan2(j[2][1] - j[1][1], j[2][0] - j[1][0]);
      turnBy(1, Math.atan2(Math.sin(bent - (w - u)), Math.cos(bent - (w - u))));
      turnBy(0, between(root, joints()[2], to));
    }
  }
  if (m > 2) {
    // the joints are drawn to the point and back to the root until both hold (FABRIK): every bone takes its share
    const j = joints(), len = j.slice(1).map((q, k) => Math.hypot(q[0] - j[k][0], q[1] - j[k][1])), all = len.reduce((s, l) => s + l, 0);
    const far = Math.hypot(x - root[0], y - root[1]), pull = (a: [number, number], b: [number, number], l: number): [number, number] => { const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-9; return [a[0] + ((b[0] - a[0]) / d) * l, a[1] + ((b[1] - a[1]) / d) * l]; };
    // a chain in one line with the point would stay in it: its joints give way a little first
    const ux = (x - root[0]) / (far || 1), uy = (y - root[1]) / (far || 1);
    if (far < all && j.every((q) => Math.abs((q[0] - root[0]) * uy - (q[1] - root[1]) * ux) < all * 0.01)) for (let k = 1; k < m; k++) { j[k][0] -= uy * all * 0.03; j[k][1] += ux * all * 0.03; }
    for (let it = 0; it < 40 && Math.hypot(j[m][0] - x, j[m][1] - y) > 0.05; it++) {
      j[m] = [x, y];
      for (let k = m - 1; k >= 0; k--) j[k] = pull(j[k + 1], j[k], len[k]);
      j[0] = [root[0], root[1]];
      for (let k = 0; k < m; k++) j[k + 1] = pull(j[k], j[k + 1], len[k]);
    }
    for (let k = 0; k < m; k++) { const now = joints(); turnBy(k, between(now[k], now[k + 1], j[k + 1])); }
  }
  // cyclic descent, a little at a time: what mends a limb stopped by a limit
  const step = m === 2 ? Math.PI : 12 * RAD;
  for (let it = 0; it < 60; it++) {
    let j = joints();
    if (Math.hypot(j[m][0] - x, j[m][1] - y) < 0.05) break;
    let moved = 0;
    for (let k = m - 1; k >= 0; k--) {
      const r = clamp(between(j[k], j[m], to), -step, step), was = num(out[bones[k].id]);
      turnBy(k, r);
      moved += Math.abs(num(out[bones[k].id]) - was);
      j = joints();
    }
    if (moved < 1e-4) break;
  }
  const give = bones.reduce((s, b) => s + b.length * num(b.stretch), 0), far = Math.hypot(x - root[0], y - root[1]), tip = tipOf(rig, p, last);
  const short = far - Math.hypot(tip[0] - root[0], tip[1] - root[1]);
  if (give > 0 && short > 0.05 && squashed >= 1) {
    const share = Math.min(1, short / give);
    for (const b of bones) if (b.stretch) out[`${b.id}.s`] = share * b.stretch;
    p = posed(rig, out);
    turnBy(0, between(root, tipOf(rig, p, last), to));
  }
  for (const b of bones) out[b.id] = Math.round(num(out[b.id]) * 100) / 100;
  return out;
}

/** The turn (degrees) that points bone `id` at world angle `target`, given the rest of the pose. */
export function turnToward(rig: Rig, pose: Pose | null, id: string, target: number): number {
  const { index, parent } = rigIndex(rig), i = index.get(id);
  if (i === undefined) return 0;
  const b = rig.bones[i], above = b.free || parent[i] < 0 ? 0 : posed(rig, pose).turn[parent[i]] / RAD;
  return wrap(target - b.angle - above);
}

/** The channels a drag of bone `id` writes: its turn; its chain's turns and stretches; its move; or its turn and stretch. */
export function dragChannels(rig: Rig, how: 'turn' | 'reach' | 'move' | 'long', id: string): string[] {
  if (how === 'move') return [`${id}.x`, `${id}.y`];
  if (how === 'long') return [id, `${id}.s`];
  if (how === 'turn') return [id];
  return chainOf(rig, id).flatMap((i) => { const b = rig.bones[i]; return b.stretch || b.squash ? [b.id, `${b.id}.s`] : [b.id]; });
}

/**
 * The keyed values that bring bone `id` to (x, y): its tip pointed there ('turn'), brought there with its chain ('reach')
 * or by getting longer ('long'), or its head put there ('move'). What the rig adds by itself is taken off again, and a
 * turn goes on from where it is, so a bone can be wound round more than once.
 */
export function draggedPose(rig: Rig, raw: Pose, how: 'turn' | 'reach' | 'move' | 'long', id: string, x: number, y: number): Pose {
  const { index, parent } = rigIndex(rig), i = index.get(id), out: Pose = {};
  if (i === undefined) return out;
  const b = rig.bones[i], shown = settled(rig, raw), want: Pose = {}, p = posed(rig, shown), h = headOf(rig, p, i);
  const on = (ch: string, deg: number): number => num(shown[ch]) + wrap(deg - num(shown[ch]));
  if (how === 'reach') {
    const next = reach(rig, shown, id, x, y);
    for (const ch of dragChannels(rig, how, id)) want[ch] = /\.s$/.test(ch) ? num(next[ch]) : on(ch, num(next[ch]));
  } else if (how === 'move') {
    const q = parent[i], at = headOf(rig, posed(rig, { ...shown, [`${id}.x`]: 0, [`${id}.y`]: 0 }), i), t = q >= 0 ? p.turn[q] : 0, dx = x - at[0], dy = y - at[1];
    want[`${id}.x`] = dx * Math.cos(t) + dy * Math.sin(t);
    want[`${id}.y`] = dy * Math.cos(t) - dx * Math.sin(t);
  } else {
    want[id] = held(b, on(id, turnToward(rig, shown, id, Math.atan2(y - h[1], x - h[0]) / RAD)));
    if (how === 'long') want[`${id}.s`] = clamp(Math.hypot(x - h[0], y - h[1]) / Math.max(1e-6, b.length) - 1, -0.9, 8);
  }
  for (const ch in want) {
    const k = /\.s$/.test(ch) ? 1e4 : /\.[xy]$/.test(ch) ? 10 : 100;
    out[ch] = Math.round((num(raw[ch]) + want[ch] - num(shown[ch])) * k) / k || 0;
  }
  return out;
}

// ---- What the rig does by itself ----------------------------------------------------

/** Whether a rig adds anything to the keys: without it a pose is just its keys, as before 1.4.0. */
export const isLive = (rig: Rig): boolean =>
  !!rig.smart?.length || rig.bones.some((b) => b.follow || b.target || b.spring || b.min !== undefined || b.max !== undefined);

/** The pose the picture has for the keyed one: bones that follow, smart poses, limits and targets, in that order. */
export function settled(rig: Rig, raw: Pose): Pose {
  const out: Pose = { ...raw }, { index } = rigIndex(rig);
  const seen = new Set<string>();
  const follow = (b: Bone): number => {
    const own = num(raw[b.id]), f = b.follow, lead = f ? index.get(f.bone) : undefined;
    if (!f || lead === undefined || seen.has(b.id)) return own;
    seen.add(b.id);
    const v = own + num(f.turn) * follow(rig.bones[lead]);
    seen.delete(b.id);
    return v;
  };
  for (const b of rig.bones) if (b.follow) out[b.id] = follow(b);
  for (const s of rig.smart ?? []) {
    const t = s.at ? clamp(num(out[s.bone]) / s.at, 0, 1) : 0;
    if (t > 0) for (const ch in s.values) if (ch !== s.bone) out[ch] = num(out[ch]) + num(s.values[ch]) * t;
  }
  for (const b of rig.bones) if (b.min !== undefined || b.max !== undefined) out[b.id] = held(b, num(out[b.id]));
  let done = out;
  for (const b of rig.bones) {
    const t = b.target !== undefined ? index.get(b.target) : undefined;
    if (t === undefined) continue;
    const chain = chainOf(rig, b.id);
    if (chain.includes(t)) continue;
    const to = headOf(rig, posed(rig, done), t);
    done = reach(rig, done, b.id, to[0], to[1], chain);
  }
  return done;
}

/** The keyed values of a block's bones at one of its frames. */
export function keyedPose(c: Content, frame: number): Pose {
  const lane = c.keys?.find((l) => l.kind === 'bones'), out: Pose = {};
  if (!lane || !c.rig) return out;
  const { index } = rigIndex(c.rig);
  for (const id in lane.channels) {
    if (!index.has(boneOfChannel(id))) continue;
    const v = evalChannel(lane.channels[id], frame);
    if (v !== null && v !== 0 && Number.isFinite(v)) out[id] = v;
  }
  return out;
}

// ---- Springs ------------------------------------------------------------------------

/** The swing of every springy bone at each of its steps, worked out as far as it has been asked for. */
interface Run { bones: number[]; at: Float64Array[]; tip: Float64Array; was: Float64Array }

/** What has been worked out for a block, kept by its rig: a copy of a block shares the rig, its keys and its place tell it apart. */
interface Kept { keys: Content['keys']; transform: Content['transform']; sway: Content['sway']; run: Run | null; frame: number; pose: Pose | null }
const kept = new WeakMap<Rig, Kept[]>();
const KEPT = 6;

function keptOf(c: Content, rig: Rig): Kept {
  const list = kept.get(rig) ?? [];
  let k = list.find((x) => x.keys === c.keys && x.transform === c.transform && x.sway === c.sway);
  if (!k) {
    k = { keys: c.keys, transform: c.transform, sway: c.sway, run: null, frame: NaN, pose: null };
    list.unshift(k);
    if (list.length > KEPT) list.pop();
    kept.set(rig, list);
  }
  return k;
}

/** How the block itself lies at a frame: the 2x2 part of its Move and where its skeleton's first joint is (movie pixels). */
function carried(c: Content, move: KeyLane | undefined, frame: number): [number, number, number, number, number, number] {
  const t = c.transform, v = (id: string, d: number): number => { const k = move?.channels[id]; return k?.length ? num(evalChannel(k, frame) ?? d, d) : d; };
  const r = v('rotation', t.rotation) * RAD, cs = Math.cos(r), sn = Math.sin(r);
  const sx = (v('scaleX', t.scale) || 1e-6) * (t.stretchX ?? 1) * (t.flipH ? -1 : 1), sy = (v('scaleY', t.scale) || 1e-6) * (t.stretchY ?? 1) * (t.flipV ? -1 : 1);
  return [cs * sx, sn * sx, -sn * sy, cs * sy, v('x', t.x), v('y', t.y)];
}

/** The block's frame its springs set off at, and the frames from one of their steps to the next (Content.sway). */
function pace(c: Content): { from: number; step: number } {
  return { from: Math.min(0, num(c.sway?.from)), step: clamp(num(c.sway?.step, 1), 0.01, 100) };
}

function swings(c: Content, rig: Rig, until: number): Run {
  const keep = keptOf(c, rig), { order } = rigIndex(rig), { from, step } = pace(c), low = num(c.sway?.down) * RAD;
  if (!keep.run) {
    const bones = order.filter((i) => rig.bones[i].spring);
    keep.run = { bones, at: [], tip: new Float64Array(bones.length * 2), was: new Float64Array(bones.length * 2) };
  }
  const run = keep.run;
  const move = c.keys?.find((l) => l.kind === 'move'), o = rig.bones[order[0]];
  for (let f = run.at.length; f <= until; f++) {
    const at = from + f * step, pose = settled(rig, keyedPose(c, at)), m = carried(c, move, at), off = new Float64Array(run.bones.length);
    const out = (p: [number, number]): [number, number] => { const x = p[0] - o.x, y = p[1] - o.y; return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]; };
    const det = m[0] * m[3] - m[1] * m[2] || 1e-9;
    run.bones.forEach((i, k) => {
      const b = rig.bones[i], s = b.spring as NonNullable<Bone['spring']>, p = posed(rig, pose);
      const h = out(headOf(rig, p, i)), t = out(tipOf(rig, p, i)), len = Math.hypot(t[0] - h[0], t[1] - h[1]) || 1e-6, q = k * 2;
      if (f === 0) { run.tip[q] = run.was[q] = t[0]; run.tip[q + 1] = run.was[q + 1] = t[1]; return; }
      const give = clamp(num(s.give, 0.5), 0, 1), swing = clamp(num(s.swing, 0.5), 0, 1);
      const pull = 0.65 * Math.pow(1 - give, 2) + 0.012, keep = 0.35 + 0.62 * swing, hang = clamp(num(s.pull), -1, 1) * len * 0.05;
      let nx = run.tip[q] + (run.tip[q] - run.was[q]) * keep + (t[0] - run.tip[q]) * pull - hang * Math.sin(low);
      let ny = run.tip[q + 1] + (run.tip[q + 1] - run.was[q + 1]) * keep + (t[1] - run.tip[q + 1]) * pull + hang * Math.cos(low);
      const d = Math.hypot(nx - h[0], ny - h[1]) || 1e-6;
      nx = h[0] + ((nx - h[0]) / d) * len; ny = h[1] + ((ny - h[1]) / d) * len;
      run.was[q] = run.tip[q]; run.was[q + 1] = run.tip[q + 1];
      run.tip[q] = nx; run.tip[q + 1] = ny;
      // the swing as a turn in the block's own space
      const local = (x: number, y: number): number => Math.atan2((-m[1] * x + m[0] * y) / det, (m[3] * x - m[2] * y) / det);
      const a = wrap((local(nx - h[0], ny - h[1]) - local(t[0] - h[0], t[1] - h[1])) / RAD);
      const want = held(b, num(pose[b.id]) + a);
      off[k] = want - num(pose[b.id]);
      pose[b.id] = want;
    });
    run.at.push(off);
  }
  return run;
}

const SPRING_FRAMES = 20000;

/** What the springs of a block add to their bones' turns at one of its frames, by bone id; empty without springs. */
export function swayAt(c: Content, local: number): Pose {
  const rig = c.rig, out: Pose = {};
  if (!rig?.bones.some((b) => b.spring)) return out;
  const held = c.sway?.held;
  if (held) {
    for (const b of rig.bones) if (b.spring) out[b.id] = num(held[b.id]);
    return out;
  }
  const { from, step } = pace(c), f = clamp((local - from) / step, 0, SPRING_FRAMES), lo = Math.floor(f), u = f - lo;
  const run = swings(c, rig, u > 0 ? lo + 1 : lo), a = run.at[lo], b = u > 0 ? run.at[lo + 1] : a;
  run.bones.forEach((i, k) => { out[rig.bones[i].id] = a[k] + (b[k] - a[k]) * u; });
  return out;
}

/** The bones of a block at one of its frames, with all the rig adds; null when nothing is turned, moved or stretched. */
export function bonePose(c: Content, local: number): Pose | null {
  const rig = c.rig;
  if (!rig?.bones.length) return null;
  const live = isLive(rig), hit = live ? keptOf(c, rig) : null;
  if (hit && hit.frame === local) return hit.pose;
  let pose = keyedPose(c, local);
  if (live) {
    pose = settled(rig, pose);
    const swing = swayAt(c, local);
    for (const id in swing) pose[id] = num(pose[id]) + swing[id];
  }
  const out = Object.values(pose).some((v) => Math.abs(v) > 1e-9) ? pose : null;
  if (hit) { hit.frame = local; hit.pose = out; }
  return out;
}
