// Steadying a freehand line as the pen moves, as the Vector Brush's Smooth does (ui/vector-editor.ts): Smooth eases
// the drawn point toward the pen, so a higher strength trails further behind and takes out the shake; Rope lets the pen
// move a rope length before the line follows. Pure; no DOM.

export type SteadyMode = 'smooth' | 'rope' | 'off';

export const isSteadyMode = (v: unknown): v is SteadyMode => v === 'smooth' || v === 'rope' || v === 'off';

/**
 * Moves the drawn point `at` (changed in place) toward the pen at (`x`, `y`). `strength` is 0 to 1 and `px` the size
 * of one screen pixel in the drawing's units, so the rope is as long on screen at any zoom.
 */
export function steadyStep(at: { x: number; y: number }, x: number, y: number, strength: number, mode: SteadyMode, px: number): void {
  const s = Math.max(0, Math.min(1, strength));
  if (mode === 'rope') {
    const rope = s * 36 * px, dx = x - at.x, dy = y - at.y, dist = Math.hypot(dx, dy);
    if (dist > rope) { at.x += (dx / dist) * (dist - rope); at.y += (dy / dist) * (dist - rope); }
    return;
  }
  const k = mode === 'off' ? 1 : 1 - s * 0.85;
  at.x += (x - at.x) * k;
  at.y += (y - at.y) * k;
}
