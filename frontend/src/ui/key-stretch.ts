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
import { pointMovieFrame, stretchPointKeys, type PointKeyRef } from './frames-points';

export class KeyStretch {
  /** Movie frames: the end that stays, the grabbed key's first place and where it is now. */
  cur: number;
  private readonly tag = `keys-stretch-${Date.now()}`;

  /** The picked point keys as they are now (Channels' Points rows), stretched with the lane keys. */
  points: PointKeyRef[];

  private constructor(private readonly engine: Engine, private readonly base: Movie, private readonly refs: KeyRef[], private readonly pts: PointKeyRef[], readonly anchor: number, private readonly grab: number) {
    this.cur = grab;
    this.points = pts.slice();
  }

  /** A stretch of `refs` by `ref` when it is their first or last key and they span two frames or more; else null. */
  static start(engine: Engine, refs: KeyRef[], ref: KeyRef): KeyStretch | null {
    const m = engine.movie;
    const c = m ? findContent(m, ref.id) : null;
    return m && c ? KeyStretch.startAt(engine, refs, [], keyZero(m, c) + ref.frame) : null;
  }

  /** A stretch of lane keys and point keys together, grabbed at movie frame `at`: it must be the first or last of them. */
  static startAt(engine: Engine, refs: KeyRef[], points: PointKeyRef[], at: number): KeyStretch | null {
    const m = engine.movie;
    if (!m) return null;
    const b = refs.length ? keyBounds(m, refs) : null;
    let lo = b?.lo ?? Infinity, hi = b?.hi ?? -Infinity;
    for (const p of points) { const f = pointMovieFrame(m, p); if (f !== null) { lo = Math.min(lo, f); hi = Math.max(hi, f); } }
    if (!(lo < hi) || (at !== lo && at !== hi)) return null;
    return new KeyStretch(engine, m, refs, points, at === hi ? lo : hi, at);
  }

  get moved(): boolean { return this.cur !== this.grab; }

  /**
   * Moves the grabbed end to movie frame `at`, or to the frame nearest it, back toward where it is, at which no two
   * keys meet, and shows the span and the percent by the pointer (`x`, `y`). Returns the picked keys as they are now,
   * or null when nothing changed.
   */
  move(at: number, x: number, y: number): KeyRef[] | null {
    const { anchor, grab } = this;
    const run = (end: number): { movie: Movie; refs: KeyRef[]; points: PointKeyRef[] } | null => {
      const ratio = (end - anchor) / (grab - anchor);
      const lanes = this.refs.length ? stretchKeys(this.base, this.refs, anchor, ratio) : { movie: this.base, refs: [] };
      const pts = lanes ? stretchPointKeys(lanes.movie, this.pts, anchor, ratio) : null;
      return lanes && pts ? { movie: pts.movie, refs: lanes.refs, points: pts.refs } : null;
    };
    let end = grab > anchor ? Math.max(anchor + 1, at) : Math.min(anchor - 1, at);
    let res = run(end);
    while (!res && end !== this.cur) { end += Math.sign(this.cur - end); res = run(end); }
    const len = Math.abs(end - anchor);
    keyTip.show(x, y, `${t('Stretch Keys')} · ${tf('{n} frames', { n: len + 1 })} · ${Math.round((len / Math.abs(grab - anchor)) * 100)}%`);
    if (!res || end === this.cur) return null;
    const out = res;
    const ids = [...new Set([...this.refs.map((r) => r.id), ...this.pts.map((p) => p.block)])];
    const ok = this.engine.run('Stretch Keys', (mv) => ids.reduce((acc, id) => { const c = findContent(out.movie, id); return c ? updateAny(acc, id, () => c) : acc; }, mv), this.tag);
    if (!ok) return null;
    this.cur = end;
    this.points = out.points;
    this.engine.seek(end);
    return out.refs;
  }

  end(): void {
    keyTip.hide();
    if (this.moved) this.engine.endGesture();
  }
}
