// Stretching picked keys in time: an Alt-drag of the first or last picked key spreads or squeezes the pick about the
// other end, in whole frames, and stops before two keys meet. Channels and the Sequencer both use it; one Undo step.
import type { Engine } from '../engine/engine';
import { updateAny } from '../engine/group-inner-ops';
import { keyBounds, keyZero, stretchKeys, type KeyRef } from '../engine/key-select-ops';
import { findContent } from '../engine/transform';
import type { Movie } from '../engine/types';
import { t } from './i18n';
import { tf } from './i18n-fill';
import { keyTip } from './key-snap';

export class KeyStretch {
  /** Movie frames: the end that stays, the grabbed key's first place and where it is now. */
  cur: number;
  private readonly tag = `keys-stretch-${Date.now()}`;

  private constructor(private readonly engine: Engine, private readonly base: Movie, private readonly refs: KeyRef[], readonly anchor: number, private readonly grab: number) {
    this.cur = grab;
  }

  /** A stretch of `refs` by `ref` when it is their first or last key and they span two frames or more; else null. */
  static start(engine: Engine, refs: KeyRef[], ref: KeyRef): KeyStretch | null {
    const m = engine.movie;
    const c = m ? findContent(m, ref.id) : null;
    const b = m ? keyBounds(m, refs) : null;
    if (!m || !c || !b || b.hi === b.lo) return null;
    const at = keyZero(m, c) + ref.frame;
    if (at !== b.lo && at !== b.hi) return null;
    return new KeyStretch(engine, m, refs, at === b.hi ? b.lo : b.hi, at);
  }

  get moved(): boolean { return this.cur !== this.grab; }

  /**
   * Moves the grabbed end to movie frame `at`, or to the frame nearest it, back toward where it is, at which no two
   * keys meet, and shows the span and the percent by the pointer (`x`, `y`). Returns the picked keys as they are now,
   * or null when nothing changed.
   */
  move(at: number, x: number, y: number): KeyRef[] | null {
    const { anchor, grab } = this;
    const run = (end: number) => stretchKeys(this.base, this.refs, anchor, (end - anchor) / (grab - anchor));
    let end = grab > anchor ? Math.max(anchor + 1, at) : Math.min(anchor - 1, at);
    let res = run(end);
    while (!res && end !== this.cur) { end += Math.sign(this.cur - end); res = run(end); }
    const len = Math.abs(end - anchor);
    keyTip.show(x, y, `${t('Stretch Keys')} · ${tf('{n} frames', { n: len + 1 })} · ${Math.round((len / Math.abs(grab - anchor)) * 100)}%`);
    if (!res || end === this.cur) return null;
    const out = res;
    const ids = [...new Set(this.refs.map((r) => r.id))];
    const ok = this.engine.run('Stretch Keys', (mv) => ids.reduce((acc, id) => { const c = findContent(out.movie, id); return c ? updateAny(acc, id, () => c) : acc; }, mv), this.tag);
    if (!ok) return null;
    this.cur = end;
    this.engine.seek(end);
    return out.refs;
  }

  end(): void {
    keyTip.hide();
    if (this.moved) this.engine.endGesture();
  }
}
