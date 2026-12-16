import type { VecAnchor, VecFrame, VecPath } from './vector-types';
import { nearestOnPath, pathsOf } from './vector-paths';

export type SnapLevel = 'low' | 'medium' | 'high';

export const SNAP_LEVELS: readonly SnapLevel[] = ['low', 'medium', 'high'];

export const SNAP_REACH: Record<SnapLevel, number> = { low: 6, medium: 12, high: 20 };

export const isSnapLevel = (v: unknown): v is SnapLevel => v === 'low' || v === 'medium' || v === 'high';

export interface SnapOpts {
  anchors?: (p: VecPath) => VecAnchor[];
  extra?: ReadonlyArray<readonly [number, number]>;
  lines?: boolean;
}

export interface SnapHit { pt: [number, number]; on: 'point' | 'line' }

function nearestOnPolyline(pts: number[], closed: boolean, at: readonly [number, number]): { d: number; pt: [number, number] } | null {
  const n = Math.floor(pts.length / 3);
  if (n < 2) return null;
  let best: { d: number; pt: [number, number] } | null = null;
  const segs = closed ? n : n - 1;
  for (let i = 0; i < segs; i++) {
    const j = (i + 1) % n;
    const ax = pts[i * 3], ay = pts[i * 3 + 1], bx = pts[j * 3], by = pts[j * 3 + 1];
    const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
    const u = l2 ? Math.max(0, Math.min(1, ((at[0] - ax) * dx + (at[1] - ay) * dy) / l2)) : 0;
    const x = ax + u * dx, y = ay + u * dy, d = Math.hypot(x - at[0], y - at[1]);
    if (!best || d < best.d) best = { d, pt: [x, y] };
  }
  return best;
}

export function snapOnFrame(f: VecFrame, at: readonly [number, number], reach: number, o: SnapOpts = {}): SnapHit | null {
  const anchors = o.anchors ?? ((p: VecPath) => p.pts);
  let point: [number, number] | null = null, pd = reach;
  const consider = (x: number, y: number): void => { const d = Math.hypot(x - at[0], y - at[1]); if (d < pd) { pd = d; point = [x, y]; } };
  for (const p of pathsOf(f)) for (const a of anchors(p)) consider(a.x, a.y);
  for (const s of f.strokes) {
    if (s.pts.length < 3) continue;
    consider(s.pts[0], s.pts[1]);
    consider(s.pts[s.pts.length - 3], s.pts[s.pts.length - 2]);
  }
  for (const [x, y] of o.extra ?? []) consider(x, y);
  if (!o.lines) return point ? { pt: point, on: 'point' } : null;
  let line: [number, number] | null = null, ld = reach;
  for (const s of f.strokes) {
    const r = nearestOnPolyline(s.pts, !!s.closed, at);
    if (r && r.d < ld) { ld = r.d; line = r.pt; }
  }
  for (const p of pathsOf(f)) {
    const pts = anchors(p);
    if (pts.length < 2) continue;
    const r = nearestOnPath(pts, p.closed, { x: at[0], y: at[1] });
    if (r && r.d < ld) { ld = r.d; line = [r.pt.x, r.pt.y]; }
  }
  if (point && (!line || pd <= ld + reach * 0.5)) return { pt: point, on: 'point' };
  return line ? { pt: line, on: 'line' } : null;
}
