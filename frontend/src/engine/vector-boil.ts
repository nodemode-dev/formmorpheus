// Line boil keyed on a Vector block (0.98.0): one lane, kind 'lineboil', one channel, `state`: 1 is Start, 0 is Stop.
// A Start carries the block's whole Style Palette as it was when the key was set (`Key.styles`), so a moved, copied,
// pasted or split key keeps its look. From a Start to the next key the drawing uses that palette and boils; a Stop
// holds the look of the Start before it, still; before the first key nothing boils. A Start with no palette of its own
// (a key added in the Timeline) goes on with the one before it. A block without keys on the lane draws as before: the
// palette as it is, each style by its own Line boil tick. Pure; no DOM.
import { styleKind, type BrushStyle } from '@formai/vector/extras/styles/kinds';
import * as keyOps from './key-ops';
import { laneOf } from './keys';
import type { Content, Key } from './types';

export const BOIL_LANE = 'lineboil' as const;
const STATE = 'state';

/** The block's keys on the Line boil lane, by frame. */
export function boilKeys(c: Content): Key[] {
  return laneOf(c, BOIL_LANE)?.channels[STATE] ?? [];
}

const isStart = (k: Key): boolean => k.value >= 0.5;
const canBoil = (s: BrushStyle): boolean => !!styleKind(s.kind)?.params.some((p) => p.id === 'boil');
/** Whether any of the styles can boil. */
export const anyBoils = (list: readonly BrushStyle[]): boolean => list.some(canBoil);
const ticked = (s: BrushStyle): boolean => Number(s.p?.boil ?? 0) > 0;
const withBoil = (s: BrushStyle, boil: number): BrushStyle => (canBoil(s) ? { ...s, p: { ...(s.p ?? {}), boil } } : s);

const stilled = new WeakMap<BrushStyle[], BrushStyle[]>();
const boiling = new WeakMap<BrushStyle[], BrushStyle[]>();

/** The styles with Line boil off: the look stays, nothing moves. */
function still(list: BrushStyle[]): BrushStyle[] {
  let out = stilled.get(list);
  if (!out) { out = list.map((s) => withBoil(s, 0)); stilled.set(list, out); }
  return out;
}

/** A Start's styles: the ones with Line boil ticked boil; when none is ticked, every style that can boil does. */
function started(list: BrushStyle[]): BrushStyle[] {
  let out = boiling.get(list);
  if (!out) { out = list.some((s) => canBoil(s) && ticked(s)) ? list : list.map((s) => withBoil(s, 1)); boiling.set(list, out); }
  return out;
}

/** The styles block `c` draws with at its own frame `local`, or null when its Line boil lane has no keys (the drawing's own styles). */
export function boilStylesAt(c: Content, local: number): BrushStyle[] | null {
  const keys = boilKeys(c);
  if (!keys.length || !c.vec) return null;
  let at = -1;
  for (let i = 0; i < keys.length && keys[i].frame <= local; i++) at = i;
  let look: BrushStyle[] | undefined;
  for (let i = at; i >= 0 && !look; i--) if (isStart(keys[i])) look = keys[i].styles;
  const list = look ?? c.vec.styles;
  return at >= 0 && isStart(keys[at]) ? started(list) : still(list);
}

/** The block's palette as it is being edited, boiling as a Start set now would; null when the lane has no keys (it draws as ticked). */
export function draftStyles(c: Content): BrushStyle[] | null {
  return c.vec && boilKeys(c).length ? started(c.vec.styles) : null;
}

/** What the key at `local` is: 'start', 'stop', or null for none. */
export function boilKeyAt(c: Content, local: number): 'start' | 'stop' | null {
  const k = boilKeys(c).find((x) => x.frame === Math.round(local));
  return k ? (isStart(k) ? 'start' : 'stop') : null;
}

/** A Start key at `local` with the block's Style Palette now, or a Stop key. A key already there becomes it. */
export function setBoilKey(c: Content, local: number, start: boolean): Content {
  if (c.kind !== 'vector' || !c.vec) return c;
  const frame = Math.round(local), styles = c.vec.styles;
  const out = keyOps.setKeys(c, BOIL_LANE, frame, { [STATE]: start ? 1 : 0 }, 'hold');
  const carry = (k: Key): Key => {
    if (k.frame !== frame) return k;
    const { styles: _old, ...rest } = k;
    return start ? { ...rest, styles } : rest;
  };
  return { ...out, keys: out.keys.map((l) => (l.kind === BOIL_LANE ? { ...l, channels: { ...l.channels, [STATE]: (l.channels[STATE] ?? []).map(carry) } } : l)) };
}
