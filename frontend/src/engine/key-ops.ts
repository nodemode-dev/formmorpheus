// Pure keyframe edits: every function returns a new Content (structural sharing) and never mutates.
import type { Content, Ease, Key, KeyKind, KeyLane, MeshNet } from './types';
import { animate, baseValues, dynamicSpec, easeAt, evalLane, laneRank, kindSpec, laneFrames, laneOf, warpRows, warpSize } from './keys';
import { WARP_MAX, WARP_MIN, meshOffset, warpId } from './warp-draw';
import { mirrorSpan, withEase } from './graph-ops';
import { mappedLoop } from './key-loops';
import { srcFrame } from './retime';


function defaultOptions(kind: KeyKind): Record<string, string | number | boolean> {
  const out: Record<string, string | number | boolean> = {};
  for (const o of kindSpec(kind).options ?? []) out[o.id] = o.def;
  return out;
}


/** Replace (or insert) a lane, keeping lanes in KEY_KINDS order. A null lane removes it. */
function withLane(c: Content, kind: KeyKind, lane: KeyLane | null): Content {
  const old = c.keys ?? [];
  const at = old.findIndex((l) => l.kind === kind);
  // an effect lane that already exists keeps its place in the stack
  if (lane && at >= 0 && kindSpec(kind).fx) return { ...c, keys: old.map((l, i) => (i === at ? lane : l)) };
  const rest = old.filter((l) => l.kind !== kind);
  if (lane) {
    rest.push(lane);
    rest.sort((a, b) => laneRank(a.kind) - laneRank(b.kind));
  }
  return { ...c, keys: rest };
}

/** Drop empty channels; null when nothing is left. */
function tidy(lane: KeyLane): KeyLane | null {
  const channels: Record<string, Key[]> = {};
  let any = false;
  for (const id in lane.channels) {
    if (lane.channels[id].length) {
      channels[id] = lane.channels[id];
      any = true;
    }
  }
  return any ? { ...lane, channels } : null;
}

function putKey(list: Key[], key: Key): Key[] {
  const out: Key[] = [];
  let placed = false;
  for (const k of list) {
    if (k.frame === key.frame) {
      if (!placed) out.push(key);
      placed = true;
    } else if (k.frame > key.frame && !placed) {
      out.push(key);
      out.push(k);
      placed = true;
    } else out.push(k);
  }
  if (!placed) out.push(key);
  return out;
}

function easeBefore(list: Key[], frame: number): Ease | null {
  let e: Ease | null = null;
  for (const k of list) {
    if (k.frame < frame) e = k.ease;
    else break;
  }
  return e;
}

function newLane(kind: KeyKind): KeyLane {
  // lanes start collapsed to one bar (Expand opens the per-parameter rows)
  return { kind, expanded: false, channels: {}, options: defaultOptions(kind) };
}

export function setKeys(c: Content, kind: KeyKind, at: number, values: Record<string, number>, ease?: Ease): Content {
  const frame = Math.round(at);
  const lane = laneOf(c, kind) ?? newLane(kind);
  const channels: Record<string, Key[]> = { ...lane.channels };
  let changed = false;
  const dyn = dynamicSpec(kind);
  for (const spec of dyn ? Object.keys(values).map(dyn) : kindSpec(kind).channels) {
    const v = values[spec.id];
    if (v === undefined || !Number.isFinite(v)) continue;
    const list = channels[spec.id] ?? [];
    // the pivot channels are keyed only once the pivot is moved from its unkeyed value
    if (!list.length && kind === 'move' && (spec.id === 'px' || spec.id === 'py') && v === (c.pivot?.[spec.id === 'px' ? 'x' : 'y'] ?? 0)) continue;
    // and the skew channels once the content is skewed away from its unkeyed slant
    if (!list.length && kind === 'move' && (spec.id === 'skewX' || spec.id === 'skewY') && v === (c.transform[spec.id] ?? 0)) continue;
    const existing = list.find((k) => k.frame === frame);
    const e = ease ?? existing?.ease ?? easeBefore(list, frame) ?? 'linear';
    if (existing && existing.value === v && existing.ease === e) continue;
    // keep what else the key carries (spatial tangents, custom ease handles)
    const { out: oldOut, in: oldIn, ...kept } = existing ?? ({} as Partial<Key>);
    // custom ease handles only mean something with ease 'custom'; any other ease drops the stale ones
    channels[spec.id] = putKey(list, e === 'custom' ? { ...kept, ...(oldOut ? { out: oldOut } : {}), ...(oldIn ? { in: oldIn } : {}), frame, value: v, ease: e } : { ...kept, frame, value: v, ease: e });
    changed = true;
  }
  if (!changed) return c;
  return withLane(c, kind, { ...lane, channels });
}

export function addLane(c: Content, kind: KeyKind, at: number, keyAtStart: boolean, ease: Ease): Content {
  const frame = Math.round(at);
  const existing = laneOf(c, kind);
  if (existing) return setKeys(c, kind, frame, evalLane(c, existing, frame));
  // Time Remap starts from what the block shows now: source frame at each key, so adding the lane changes nothing
  const base = kind === 'time' ? { src: srcFrame(c, frame) } : baseValues(c, kind);
  let out = setKeys(c, kind, frame, base, ease);
  if (keyAtStart && frame > 0) out = setKeys(out, kind, 0, kind === 'time' ? { src: srcFrame(c, 0) } : base, ease);
  return out;
}

export function moveKey(c: Content, kind: KeyKind, from: number, to: number, channel?: string): Content {
  const lane = laneOf(c, kind);
  if (!lane || from === to) return c;
  const channels: Record<string, Key[]> = { ...lane.channels };
  let changed = false;
  for (const id in lane.channels) {
    if (channel && id !== channel) continue;
    const list = lane.channels[id];
    const k = list.find((q) => q.frame === from);
    if (!k) continue;
    channels[id] = putKey(
      list.filter((q) => q.frame !== from),
      { ...k, frame: to },
    );
    changed = true;
  }
  return changed ? withLane(c, kind, { ...lane, channels }) : c;
}

export function deleteKey(c: Content, kind: KeyKind, at: number, channel?: string): Content {
  const lane = laneOf(c, kind);
  if (!lane) return c;
  const channels: Record<string, Key[]> = { ...lane.channels };
  let changed = false;
  for (const id in lane.channels) {
    if (channel && id !== channel) continue;
    const list = lane.channels[id];
    if (!list.some((q) => q.frame === at)) continue;
    channels[id] = list.filter((q) => q.frame !== at);
    changed = true;
  }
  return changed ? withLane(c, kind, tidy({ ...lane, channels })) : c;
}

/** A lane less. The Mesh effect goes with its lane, net and all. */
export function deleteLane(c: Content, kind: KeyKind): Content {
  const out = laneOf(c, kind) ? withLane(c, kind, null) : c;
  if (kind !== 'mesh' || !out.mesh) return out;
  const { mesh: _m, ...rest } = out;
  return rest;
}

export function setEase(c: Content, kind: KeyKind, at: number, ease: Ease, channel?: string): Content {
  const lane = laneOf(c, kind);
  if (!lane) return c;
  const channels: Record<string, Key[]> = { ...lane.channels };
  let changed = false;
  for (const id in lane.channels) {
    if (channel && id !== channel) continue;
    const list = lane.channels[id];
    if (!list.some((q) => q.frame === at && q.ease !== ease)) continue;
    channels[id] = list.map((q) => (q.frame === at ? withEase(q, ease) : q));
    changed = true;
  }
  return changed ? withLane(c, kind, { ...lane, channels }) : c;
}

export function setAllEases(c: Content, kind: KeyKind, ease: Ease): Content {
  const lane = laneOf(c, kind);
  if (!lane) return c;
  const channels: Record<string, Key[]> = {};
  for (const id in lane.channels) channels[id] = lane.channels[id].map((k) => (k.ease === ease ? k : withEase(k, ease)));
  return withLane(c, kind, { ...lane, channels });
}

/** Mirrors a lane around the middle of [axis.first, axis.last]; without an axis, around the middle of its own first and last key. */
export function reverseLane(lane: KeyLane, axis?: { first: number; last: number }): KeyLane {
  let first = Infinity;
  let last = -Infinity;
  for (const id in lane.channels) {
    for (const k of lane.channels[id]) {
      if (k.frame < first) first = k.frame;
      if (k.frame > last) last = k.frame;
    }
  }
  if (first > last) return lane;
  if (axis) { first = axis.first; last = axis.last; } else if (first >= last) return lane;
  const channels: Record<string, Key[]> = {};
  for (const id in lane.channels) {
    const list = lane.channels[id];
    const n = list.length;
    const out: Key[] = new Array(n);
    // The span that ends at an old key becomes the span that leaves its mirrored key, with the ease flipped.
    for (let i = 0; i < n; i++) {
      const src = list[n - 1 - i];
      const span = i < n - 1 ? mirrorSpan(list[n - 2 - i]) : { ease: list[n - 1].ease === 'custom' ? 'linear' as const : list[n - 1].ease };
      out[i] = { frame: first + last - src.frame, value: src.value, ...span };
      // the path runs backwards: what arrived now leaves, so the tangent sides swap
      if (src.sp) out[i].sp = { ...src.sp, in: [src.sp.out[0], src.sp.out[1]], out: [src.sp.in[0], src.sp.in[1]] };
      // a loop repeats what comes before it, so it stays at the same place in the row of keys
      if (list[i].loop) out[i].loop = list[i].loop;
    }
    channels[id] = out;
  }
  return { ...lane, channels };
}

/** `whole`: mirror every lane around the content's centre (first to last frame), so the lanes stay in step; otherwise each lane inside its own span. */
export function reverseKeys(c: Content, kind?: KeyKind, whole = false): Content {
  if (!c.keys.length) return c;
  let changed = false;
  let axis: { first: number; last: number } | undefined;
  if (whole) {
    let hi = Math.max(0, Math.round(c.duration) - 1);
    for (const l of c.keys) for (const id in l.channels) for (const k of l.channels[id]) if (k.frame > hi) hi = k.frame;
    axis = { first: 0, last: hi };
  }
  const keys = c.keys.map((l) => {
    if (kind && l.kind !== kind) return l;
    const r = reverseLane(l, axis);
    if (r !== l) changed = true;
    return r;
  });
  return changed ? { ...c, keys } : c;
}

export function setExpanded(c: Content, kind: KeyKind, expanded: boolean): Content {
  const lane = laneOf(c, kind);
  if (!lane || lane.expanded === expanded) return c;
  return withLane(c, kind, { ...lane, expanded });
}

export function setLaneOption(c: Content, kind: KeyKind, id: string, value: string | number | boolean): Content {
  const lane = laneOf(c, kind);
  if (!lane || lane.options[id] === value) return c;
  return withLane(c, kind, { ...lane, options: { ...lane.options, [id]: value } });
}

/** Remove a lane option so the default applies again (the file then carries no trace of it). */
export function clearLaneOption(c: Content, kind: KeyKind, id: string): Content {
  const lane = laneOf(c, kind);
  if (!lane || !(id in lane.options)) return c;
  const { [id]: _gone, ...rest } = lane.options;
  return withLane(c, kind, { ...lane, options: rest });
}

/** Keep Line Width of a block that is bent as a picture: written on the lane of `kind`, and taken off every one of them, since it is one option for the block (keys.ts evenLines). */
export const setKeepLines = (c: Content, kind: 'warp' | 'distort' | 'mesh', on: boolean): Content => (on ? setLaneOption(c, kind, 'even', true) : clearLaneOption(clearLaneOption(clearLaneOption(c, 'warp', 'even'), 'distort', 'even'), 'mesh', 'even'));

/** Change a Warp lane's mesh to n x n nodes; every key frame is resampled from the old mesh so the pose at each key stays. */
export function setWarpSize(c: Content, n: number): Content {
  return setWarpGrid(c, n, n);
}

/** Warp mesh of `cols` nodes across and `rows` down (Add column, Add row); the picture's current bend is resampled onto it. */
export function setWarpGrid(c: Content, cols: number, rowsIn: number): Content {
  const lane = laneOf(c, 'warp');
  const size = Math.min(WARP_MAX, Math.max(WARP_MIN, Math.round(cols)));
  const rows = Math.min(WARP_MAX, Math.max(WARP_MIN, Math.round(rowsIn)));
  if (!lane || (warpSize(lane) === size && warpRows(lane) === rows)) return c;
  const old = warpSize(lane), oldRows = warpRows(lane);
  const channels: Record<string, Key[]> = {};
  const out = [0, 0];
  for (const frame of laneFrames(lane)) {
    const vals = evalLane(c, lane, frame);
    const dx: number[] = [], dy: number[] = [];
    for (let r = 0; r < oldRows; r++) for (let k = 0; k < old; k++) { dx.push(vals[warpId(r, k, 'x')] ?? 0); dy.push(vals[warpId(r, k, 'y')] ?? 0); }
    const ease = easeAt(lane, frame) ?? 'linear';
    for (let r = 0; r < rows; r++) {
      for (let k = 0; k < size; k++) {
        meshOffset(old, dx, dy, k / (size - 1), r / (rows - 1), out, false, oldRows);
        for (const [axis, v] of [['x', out[0]], ['y', out[1]]] as const) {
          const id = warpId(r, k, axis);
          (channels[id] ??= []).push({ frame, value: Math.round(v * 100) / 100, ease });
        }
      }
    }
  }
  const options: Record<string, string | number | boolean> = { ...lane.options, size };
  if (rows === size) delete options.rows;
  else options.rows = rows;
  return withLane(c, 'warp', { ...lane, channels, options });
}

export interface KeyClip {
  kind: KeyKind;
  span: number;
  channels: Record<string, Key[]>;
  /** Mesh keys: the net their points are of, for a block that has none. */
  mesh?: MeshNet;
}

/** A copy of a key `by` frames on, its loop with it. */
export const shifted = (k: Key, by: number): Key => ({ ...k, frame: k.frame + by, ...(k.loop ? { loop: mappedLoop(k, (f) => f + by) } : {}) });

export function copyKeys(c: Content, kind: KeyKind, at?: number): KeyClip | null {
  const lane = laneOf(c, kind);
  if (!lane) return null;
  const channels: Record<string, Key[]> = {};
  let first = Infinity;
  let last = -Infinity;
  for (const id in lane.channels) {
    const list = at === undefined ? lane.channels[id] : lane.channels[id].filter((k) => k.frame === at);
    if (!list.length) continue;
    channels[id] = list;
    if (list[0].frame < first) first = list[0].frame;
    if (list[list.length - 1].frame > last) last = list[list.length - 1].frame;
  }
  if (first === Infinity) return null;
  for (const id in channels) channels[id] = channels[id].map((k) => shifted(k, -first));
  return { kind, span: last - first, channels, ...(kind === 'mesh' && c.mesh ? { mesh: c.mesh } : {}) };
}

export function pasteKeys(c: Content, clip: KeyClip, at: number): Content {
  const base = Math.round(at);
  if (clip.kind === 'mesh' && !c.mesh) {
    if (!clip.mesh) return c;
    c = { ...c, mesh: clip.mesh };
  }
  const lane = laneOf(c, clip.kind) ?? newLane(clip.kind);
  const channels: Record<string, Key[]> = { ...lane.channels };
  for (const id in clip.channels) {
    let list = channels[id] ?? [];
    for (const k of clip.channels[id]) list = putKey(list, shifted(k, base));
    channels[id] = list;
  }
  return withLane(c, clip.kind, { ...lane, channels });
}

/**
 * Every key of some channels of a lane changed by one amount: `add` is added to the channel's keys, `mul` multiplies
 * them (a Compose edit of animated content moves, scales or turns its whole motion, so the path keeps its shape).
 */
export function offsetKeys(c: Content, kind: KeyKind, by: Record<string, { add?: number; mul?: number }>): Content {
  const lane = laneOf(c, kind);
  if (!lane) return c;
  const channels: Record<string, Key[]> = { ...lane.channels };
  for (const id in by) {
    const d = by[id], list = lane.channels[id];
    if (!list) continue;
    channels[id] = list.map((k) => ({ ...k, value: k.value * (d.mul ?? 1) + (d.add ?? 0) }));
  }
  return withLane(c, kind, { ...lane, channels });
}

/** A pose a Compose edit asks for at one frame: place, turn, and scale without the content's stretch (as the Stage's box reads it). */
export interface ComposePose { x: number; y: number; scaleX: number; scaleY: number; rotation: number; skewX: number; skewY: number }

const round2 = (v: number): number => Math.round(v * 100) / 100;

/**
 * A Compose edit of animated content, as if the content sat in a group of its own that was moved, scaled or turned.
 * The edit that takes the pose at `local` to `want` is applied to the whole motion about the anchor there: every Move
 * key, the path's curves and the base transform follow, so the path keeps its shape and the box stays on the picture.
 * A one-axis stretch runs along the content's own axes at that frame. No key is added unless a turn needs a place
 * key where only one of x and y had one.
 */
export function composeMotion(c: Content, local: number, want: Partial<ComposePose>): Content {
  const now = animate(c, local), t = c.transform;
  const kx = t.stretchX ?? 1, ky = t.stretchY ?? 1;
  const ratio = (w: number | undefined, n: number): number => (w === undefined || !n || !Number.isFinite(w / n) ? 1 : w / n);
  const sx = ratio(want.scaleX, now.scaleX / kx), sy = ratio(want.scaleY, now.scaleY / ky);
  const turn = (want.rotation ?? now.rotation) - now.rotation;
  const dx = (want.x ?? now.x) - now.x, dy = (want.y ?? now.y) - now.y;
  const even = Math.abs(sx - sy) < 1e-9;
  // A = R(turn) R(phi) diag(sx, sy) R(-phi): the parent's linear part
  const phi = even ? 0 : (now.rotation * Math.PI) / 180, th = (turn * Math.PI) / 180;
  const cp = Math.cos(phi), sp = Math.sin(phi), ct = Math.cos(th), st = Math.sin(th);
  const s00 = cp * cp * sx + sp * sp * sy, s01 = cp * sp * (sx - sy), s11 = sp * sp * sx + cp * cp * sy;
  const a00 = ct * s00 - st * s01, a01 = ct * s01 - st * s11, a10 = st * s00 + ct * s01, a11 = st * s01 + ct * s11;
  const cx = now.x + (now.px ?? 0), cy = now.y + (now.py ?? 0);
  // a place is the anchor's offset, so the anchor point is what the parent moves
  const place = (x: number, y: number, px: number, py: number): [number, number] => {
    const zx = x + px - cx, zy = y + py - cy;
    return [round2(cx + dx + a00 * zx + a01 * zy - px), round2(cy + dy + a10 * zx + a11 * zy - py)];
  };
  const lin = (v: [number, number]): [number, number] => [round2(a00 * v[0] + a01 * v[1]), round2(a10 * v[0] + a11 * v[1])];
  const lane = laneOf(c, 'move');
  const has = (id: string): boolean => !!lane?.channels[id]?.length;
  const [bx, by] = place(t.x, t.y, c.pivot?.x ?? 0, c.pivot?.y ?? 0);
  const base = { ...t, x: bx, y: by, rotation: round2(t.rotation + turn) };
  if (even) base.scale = Math.round(t.scale * sx * 1000) / 1000;
  else {
    // one axis: a keyed scale channel takes it, else the stretch does (a stretch past zero flips)
    if (!has('scaleX')) { base.stretchX = Math.round(kx * Math.abs(sx) * 1000) / 1000; if (sx < 0) base.flipH = !t.flipH; }
    if (!has('scaleY')) { base.stretchY = Math.round(ky * Math.abs(sy) * 1000) / 1000; if (sy < 0) base.flipV = !t.flipV; }
  }
  if (!lane) {
    for (const id of ['skewX', 'skewY'] as const) {
      const by = (want[id] ?? (now[id] ?? 0)) - (now[id] ?? 0);
      if (by) base[id] = Math.max(-85, Math.min(85, round2((t[id] ?? 0) + by)));
    }
    return { ...c, transform: base };
  }
  const channels: Record<string, Key[]> = { ...lane.channels };
  const xs = lane.channels.x ?? [], ys = lane.channels.y ?? [];
  if (xs.length || ys.length) {
    const pivotAt = (f: number): [number, number] => { const a = animate(c, f); return [a.px ?? 0, a.py ?? 0]; };
    const bend = (k: Key): Key => (k.sp ? { ...k, sp: { ...k.sp, in: lin(k.sp.in), out: lin(k.sp.out) } } : k);
    if (Math.abs(a01) < 1e-12 && Math.abs(a10) < 1e-12) {
      // no turn: x and y move apart, each on its own keys
      if (xs.length) channels.x = xs.map((k) => { const [px, py] = pivotAt(k.frame); return bend({ ...k, value: place(k.value, 0, px, py)[0] }); });
      if (ys.length) channels.y = ys.map((k) => { const [px, py] = pivotAt(k.frame); return { ...k, value: place(0, k.value, px, py)[1] }; });
    } else {
      // a turn mixes x and y, so each place key needs both: the shown place is read where only one was keyed
      let nx: Key[] = [], ny: Key[] = [];
      const frames = [...new Set([...xs, ...ys].map((k) => k.frame))].sort((a, b) => a - b);
      for (const f of frames) {
        const a = animate(c, f), kx0 = xs.find((k) => k.frame === f), ky0 = ys.find((k) => k.frame === f);
        const [x, y] = place(a.x, a.y, a.px ?? 0, a.py ?? 0);
        const ease = (kx0 ?? ky0 as Key).ease;
        nx = putKey(nx, bend(kx0 ? { ...kx0, value: x } : { frame: f, value: x, ease }));
        ny = putKey(ny, ky0 ? { ...ky0, value: y } : { frame: f, value: y, ease });
      }
      channels.x = nx;
      channels.y = ny;
    }
  }
  if (turn && channels.rotation) channels.rotation = channels.rotation.map((k) => ({ ...k, value: round2(k.value + turn) }));
  // a skew shifts the whole slant: its keys when keyed, else the unkeyed value
  for (const id of ['skewX', 'skewY'] as const) {
    const by = (want[id] ?? (now[id] ?? 0)) - (now[id] ?? 0);
    if (!by) continue;
    if (channels[id]?.length) channels[id] = channels[id].map((k) => ({ ...k, value: Math.max(-85, Math.min(85, round2(k.value + by))) }));
    else base[id] = Math.max(-85, Math.min(85, round2((t[id] ?? 0) + by)));
  }
  const scaleKeys = (id: 'scaleX' | 'scaleY', by: number): void => {
    if (by !== 1 && channels[id]) channels[id] = channels[id].map((k) => ({ ...k, value: Math.round(k.value * by * 1000) / 1000 }));
  };
  scaleKeys('scaleX', sx);
  scaleKeys('scaleY', sy);
  return { ...withLane(c, 'move', { ...lane, channels }), transform: base };
}

/** The block with its springs setting off where `f` puts the frame they did (Content.sway), so a cut does not still them. */
function mapSway(c: Content, f: (frame: number) => number): Content {
  if (!c.rig?.bones.some((b) => b.spring)) return c;
  const { from: was = 0, ...rest } = c.sway ?? {}, from = Math.min(0, f(was));
  return from === was ? c : { ...c, sway: { ...rest, ...(from ? { from } : {}) } };
}

export function mapFrames(content: Content, f: (frame: number) => number): Content {
  const c = mapSway(content, f);
  if (!c.keys.length) return c;
  const keys = c.keys.map((lane) => {
    const channels: Record<string, Key[]> = {};
    for (const id in lane.channels) {
      let list: Key[] = [];
      for (const k of lane.channels[id]) list = putKey(list, { ...k, frame: f(k.frame), ...(k.loop ? { loop: mappedLoop(k, f) } : {}) });
      channels[id] = list;
    }
    return { ...lane, channels };
  });
  return { ...c, keys };
}

export function shiftKeys(c: Content, delta: number): Content {
  if (!delta) return c;
  return mapFrames(c, (f) => f + delta);
}

export function scaleKeyTimes(c: Content, factor: number): Content {
  if (factor === 1 || !(factor > 0)) return c;
  return mapFrames(c, (f) => Math.round(f * factor));
}
