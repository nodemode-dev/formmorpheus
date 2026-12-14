// Frame-by-frame work on a Vector block's drawings: how long one holds, the order reversed, and which drawings the
// onion skin shows around the one being drawn. Pure; no DOM.
import type { VectorDoc } from './vector-types';

/** Drawing `i` held for `hold` frames (at least 1); the drawings after it start later or earlier to match. */
export function setHold(doc: VectorDoc, i: number, hold: number): VectorDoc {
  const f = doc.frames[i];
  const h = Math.max(1, Math.min(9999, Math.round(hold)));
  if (!f || f.hold === h) return doc;
  return { ...doc, frames: doc.frames.map((x, k) => (k === i ? { ...x, hold: h } : x)) };
}

/** The drawings in the opposite order, each keeping its own hold, so the action plays backward. */
export function reverseDrawings(doc: VectorDoc): VectorDoc {
  if (doc.frames.length < 2) return doc;
  return { ...doc, frames: doc.frames.slice().reverse() };
}

/** One drawing the onion skin shows: its index, which side of the current one it is on, and how strongly. */
export interface OnionSkin { index: number; side: 'back' | 'fore'; alpha: number }

/**
 * The drawings to show around drawing `i` of `count`: up to `back` before and `fore` after, each step further away
 * fainter (the nearest at `opacity`), drawn furthest first so the nearest sits on top.
 */
export function onionPlan(i: number, count: number, back: number, fore: number, opacity: number): OnionSkin[] {
  const out: OnionSkin[] = [];
  const fade = (step: number, n: number): number => opacity * (1 - (step - 1) / (n + 1));
  for (let s = Math.max(0, back); s >= 1; s--) if (i - s >= 0) out.push({ index: i - s, side: 'back', alpha: fade(s, back) });
  for (let s = Math.max(0, fore); s >= 1; s--) if (i + s < count) out.push({ index: i + s, side: 'fore', alpha: fade(s, fore) });
  return out;
}
