// A small picture of a palette style, drawn by the same code that paints the Stage: an area for a color or a
// generated fill, a sample line for a vector brush or a stamp. Used by the Palette swatches and the Style kinds.
import type { VecStroke, VecStyle } from '../engine/vector-types';
import { styleKind } from '../engine/vector-style-kinds';
import { drawStyledStroke, fillArea } from '../engine/vector-style-draw';
import { strokeRings } from '../engine/vector-brush';
import { ringsToD } from '../engine/vector-path';

const samples = new Map<string, VecStroke>();

/** A gentle S across a w by h box, thinner at the ends. */
function sample(w: number, h: number): VecStroke {
  const key = `${w}x${h}`;
  let s = samples.get(key);
  if (!s) {
    const pts: number[] = [];
    for (let i = 0; i <= 16; i++) { const u = i / 16; pts.push(w * (0.1 + 0.8 * u), h * (0.5 - 0.22 * Math.sin(u * Math.PI * 2)), 0.55 + 0.45 * Math.sin(u * Math.PI)); }
    s = { id: `thumb-${key}`, pts, color: '#000000', size: Math.max(3, h * 0.28), thin: 0.6 };
    samples.set(key, s);
  }
  return s;
}

/** Paints style `s` into the canvas (its CSS size times the screen's pixel ratio). */
export function paintThumb(cv: HTMLCanvasElement, s: VecStyle, css: { w: number; h: number }): void {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const pw = Math.round(css.w * dpr), ph = Math.round(css.h * dpr);
  if (cv.width !== pw || cv.height !== ph) { cv.width = pw; cv.height = ph; }
  const ctx = cv.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, pw, ph);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (s.n === 0) {
    ctx.strokeStyle = '#e5484d';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(2, css.h - 2); ctx.lineTo(css.w - 2, 2); ctx.stroke();
    return;
  }
  ctx.globalAlpha = s.alpha ?? 1;
  const k = styleKind(s);
  if (k.group === 'brush' || k.group === 'custom') {
    const st = k.group === 'custom' ? { ...sample(css.w, css.h), size: css.h * 0.5 } : sample(css.w, css.h);
    drawStyledStroke(ctx, st, s, () => new Path2D(ringsToD(strokeRings(st))));
    return;
  }
  const box = { x: 0, y: 0, w: css.w, h: css.h };
  const p = new Path2D();
  p.rect(0, 0, css.w, css.h);
  fillArea(ctx, p, 'nonzero', s, s.color, () => box);
}
