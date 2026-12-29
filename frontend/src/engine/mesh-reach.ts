// How far a pull on picked points of a Mesh reaches: the points round them go along, less the farther away they are. Only
// what is dragged is worked out here; what comes of it is written as keys of those points like any other. Pure, no DOM.
import { bezierSeg } from './keys';

export type Falloff = 'linear' | 'smooth' | 'custom';

export interface Reach {
  on: boolean;
  /** How far it goes, as a share of the longer side of the net. */
  radius: number;
  falloff: Falloff;
  /** The two handles of the custom curve, x and y each: x is the share of the radius, y how much of the pull is left there. */
  curve: [number, number, number, number];
}
export const REACH_SET: Reach = { on: false, radius: 0.35, falloff: 'smooth', curve: [0.2, 0.6, 0.45, 0] };

const unit = (v: number): number => Math.min(1, Math.max(0, v));

/** How much of a pull is left at `t` of the radius: all of it at 0, nothing at 1. */
export function pullAt(r: Pick<Reach, 'falloff' | 'curve'>, t: number): number {
  const u = unit(t);
  if (r.falloff === 'linear') return 1 - u;
  if (r.falloff === 'smooth') return 1 - u * u * (3 - 2 * u);
  const [x1, y1, x2, y2] = r.curve;
  return unit(bezierSeg(u, 1, 0, x1, x2, y1, y2));
}

/** The points a pull on the picked ones takes along, each with its share of it, by the nearest picked point. */
export function takenAlong(points: ReadonlyArray<{ id: string; x: number; y: number }>, picked: ReadonlySet<string>, r: Reach, radius: number): Map<string, number> {
  const out = new Map<string, number>(), from = r.on && radius > 0 ? points.filter((p) => picked.has(p.id)) : [];
  if (from.length) for (const p of points) {
    if (picked.has(p.id)) continue;
    let d = Infinity;
    for (const q of from) d = Math.min(d, Math.hypot(p.x - q.x, p.y - q.y));
    const f = d < radius ? pullAt(r, d / radius) : 0;
    if (f > 0.001) out.set(p.id, f);
  }
  return out;
}
