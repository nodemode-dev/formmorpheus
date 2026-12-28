// Edits of a block's Mesh: its net (mesh-net.ts) and the keys of its points. A change of the net never changes the motion:
// a point that is new, or lies elsewhere at rest, gets keys that take it where the picture there already goes.
// Pure: every function returns a new block.
import { addLane, deleteLane, setKeys } from './key-ops';
import { easeAt, laneFrames, laneOf } from './keys';
import { bendOf, meshId, meshVals, pointOf } from './mesh-draw';
import { boxNet } from './mesh-net';
import type { Content, Ease, Key, KeyLane, MeshNet } from './types';
import type { Rect } from './warp-draw';

const round = (v: number): number => Math.round(v * 100) / 100;

/** A Mesh over `box`, at rest, with its lane. */
export function startMesh(c: Content, box: Rect, at: number, keyAtStart: boolean, ease: Ease): Content {
  const out: Content = c.mesh ? c : { ...c, mesh: boxNet(box) };
  return laneOf(out, 'mesh') ? out : addLane(out, 'mesh', at, keyAtStart, ease);
}

export const dropMesh = (c: Content): Content => deleteLane(c, 'mesh');

/** The first key any point has at a frame: what a point that joins them takes its ease and loop from. */
function keyAt(lane: KeyLane, frame: number): Key | undefined {
  for (const id in lane.channels) { const k = lane.channels[id].find((q) => q.frame === frame); if (k) return k; }
  return undefined;
}

export function withNet(c: Content, net: MeshNet): Content {
  const old = c.mesh, lane = laneOf(c, 'mesh');
  if (!old || !lane) return { ...c, mesh: net };
  const was = new Map(old.points.map((p) => [p.id, p])), same = new Set(net.points.filter((p) => { const q = was.get(p.id); return q?.x === p.x && q.y === p.y; }).map((p) => p.id));
  const channels: Record<string, Key[]> = {}, fresh = net.points.filter((p) => !same.has(p.id)), turned = Object.keys(lane.channels).some((id) => /\.[rs]$/.test(id));
  for (const id in lane.channels) if (same.has(pointOf(id))) channels[id] = lane.channels[id];
  if (fresh.length) for (const f of laneFrames(lane)) {
    const bend = bendOf(old, meshVals(old, lane, f)), k = keyAt(lane, f) as Key;
    for (const p of fresh) {
      const q = bend(p.x, p.y);
      const put = (part: 'x' | 'y' | 'r' | 's', value: number): void => { (channels[meshId(p.id, part)] ??= []).push({ ...k, value: round(value) }); };
      put('x', q.x - p.x); put('y', q.y - p.y);
      if (turned) { put('r', q.r); put('s', q.s); }
    }
  }
  return { ...c, mesh: net, keys: c.keys.map((l) => (l === lane ? { ...lane, channels } : l)) };
}

/** Where a point is to be: its move from rest, and its turn and size when they change. */
export interface PointTo { x: number; y: number; r?: number; s?: number }

/** Points keyed at a frame. A point that had no key of a part gets its rest where the lane has keys beside this one, so it moves from there and not from the start. */
export function posePoints(c: Content, at: number, to: ReadonlyMap<string, PointTo>, ease: Ease): Content {
  const frame = Math.round(at), lane = laneOf(c, 'mesh'), values: Record<string, number> = {}, rest = new Map<number, Record<string, number>>();
  const frames = lane ? laneFrames(lane) : [], before = frames.filter((f) => f < frame).pop(), after = frames.find((f) => f > frame);
  const beside = (id: string, on: readonly number[]): void => { if (lane?.channels[id]?.length) return; for (const f of on) if (f !== frame) { const r = rest.get(f) ?? {}; r[id] = 0; rest.set(f, r); } };
  const next = [before, after].filter((f): f is number => f !== undefined);
  for (const [id, q] of to) {
    values[meshId(id, 'x')] = round(q.x); values[meshId(id, 'y')] = round(q.y);
    beside(meshId(id, 'x'), next); beside(meshId(id, 'y'), next);
    for (const part of ['r', 's'] as const) {
      const ch = meshId(id, part), v = q[part];
      if (v === undefined || (Math.abs(v) < 1e-6 && !lane?.channels[ch]?.length)) continue;
      values[ch] = part === 'r' ? round(v) : Math.round(v * 1e4) / 1e4;
      beside(ch, lane?.channels[meshId(id, 'x')]?.map((k) => k.frame) ?? next);
    }
  }
  let out = c;
  for (const [f, v] of rest) out = setKeys(out, 'mesh', f, v, (lane && easeAt(lane, f)) ?? ease);
  return setKeys(out, 'mesh', frame, values, (lane && easeAt(lane, frame)) ?? ease);
}

/** Every point (or those of `ids`) keyed at a frame just as it is there. */
export function holdPoints(c: Content, at: number, ids: ReadonlySet<string> | null, ease: Ease): Content {
  const net = c.mesh, lane = laneOf(c, 'mesh');
  if (!net) return c;
  const v = meshVals(net, lane, at), to = new Map<string, PointTo>();
  net.points.forEach((p, i) => { if (!ids || ids.has(p.id)) to.set(p.id, { x: v[i * 4], y: v[i * 4 + 1], r: v[i * 4 + 2], s: v[i * 4 + 3] }); });
  return to.size ? posePoints(c, at, to, ease) : c;
}

/** Points back to rest at a frame. */
export function restPoints(c: Content, at: number, ids: ReadonlySet<string> | null, ease: Ease): Content {
  const to = new Map<string, PointTo>((c.mesh?.points ?? []).filter((p) => !ids || ids.has(p.id)).map((p) => [p.id, { x: 0, y: 0, r: 0, s: 0 }]));
  return to.size ? posePoints(c, at, to, ease) : c;
}
