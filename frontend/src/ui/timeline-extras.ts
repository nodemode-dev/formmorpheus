// Pieces of the Timeline that live beside its canvas code: the end-bar menu, the keyframe-selection menu, the key
// selection itself, lasso geometry and the Free Trim banner. timeline.ts keeps the drawing and the pointer routing.
import type { Engine } from '../engine/engine';
import { contentEnd } from '../engine/model';
import * as ops from '../engine/ops';
import * as selOps from '../engine/key-sel-ops';
import { byBlock, deleteKeys, easeKeys, type KeyRef } from '../engine/key-select-ops';
import { updateAny } from '../engine/group-inner-ops';
import { lockedAt } from '../engine/lock-ops';
import type { Ease, KeyKind, Movie } from '../engine/types';
import { promptName } from './dialogs';
import { formatHms, parseHms } from './duration-hms';
import { t } from './i18n';
import { keyClips } from './key-clipboard';
import { loopCard } from './key-loop';
import { Popover, popRow, popSep } from './popover';
import '../styles/timeline-extras.css';

export type Pt = [number, number];

/** True when `p` lies inside the closed polygon `poly` (even-odd). */
export function inPoly(poly: readonly Pt[], x: number, y: number): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** True when the trail passes within `r` of the point. */
export function nearTrail(trail: readonly Pt[], x: number, y: number, r: number): boolean {
  for (let i = 0; i < trail.length; i++) {
    const [a, b] = trail[i];
    if (Math.abs(a - x) <= r && Math.abs(b - y) <= r) return true;
    if (i > 0) {
      // sample along the segment so a quick stroke across a small target still counts
      const [pa, pb] = trail[i - 1];
      const n = Math.ceil(Math.hypot(a - pa, b - pb) / r);
      for (let k = 1; k < n; k++) { const t = k / n; if (Math.abs(pa + (a - pa) * t - x) <= r && Math.abs(pb + (b - pb) * t - y) <= r) return true; }
    }
  }
  return false;
}

/** The lasso touches a rectangle: it encloses its centre, or the trail runs through it. */
export function lassoTouches(trail: readonly Pt[], x: number, y: number, w: number, h: number): boolean {
  if (trail.length < 2) return false;
  if (inPoly(trail, x + w / 2, y + h / 2)) return true;
  for (let i = 0; i < trail.length; i++) {
    const [a, b] = trail[i];
    if (a >= x - 2 && a <= x + w + 2 && b >= y - 2 && b <= y + h + 2) return true;
    if (i > 0) {
      const [pa, pb] = trail[i - 1];
      const n = Math.max(1, Math.ceil(Math.hypot(a - pa, b - pb) / 6));
      for (let k = 1; k < n; k++) { const t = k / n, sx = pa + (a - pa) * t, sy = pb + (b - pb) * t; if (sx >= x && sx <= x + w && sy >= y && sy <= y + h) return true; }
    }
  }
  return false;
}

/** The chosen keyframes: per content, by lane kind and content-local frame. Cleared when the content selection moves on. */
export class KeySelection {
  private readonly by = new Map<string, Map<string, selOps.KeyRef>>();
  /** Bumped on every change so the Timeline can cheaply tell. */
  rev = 0;

  get size(): number { let n = 0; for (const m of this.by.values()) n += m.size; return n; }
  ids(): string[] { return [...this.by.keys()]; }
  has(id: string, kind: KeyKind, frame: number): boolean { return !!this.by.get(id)?.has(selOps.refKey({ kind, frame })); }
  refs(id: string): selOps.KeyRef[] { return [...(this.by.get(id)?.values() ?? [])]; }
  /** Every chosen key with the block it is on. */
  all(): KeyRef[] { return this.ids().flatMap((id) => this.refs(id).map((r) => ({ id, ...r }))); }

  /** Chooses exactly these keys. */
  pick(refs: readonly KeyRef[]): void { this.set(new Map([...byBlock(refs)].map(([id, list]) => [id, list.map((r) => ({ kind: r.kind, frame: r.frame }))]))); }

  clear(): void {
    if (!this.by.size) return;
    this.by.clear();
    this.rev++;
  }

  toggle(id: string, kind: KeyKind, frame: number): void {
    const r = { kind, frame }, k = selOps.refKey(r);
    let m = this.by.get(id);
    if (!m) { m = new Map(); this.by.set(id, m); }
    if (m.has(k)) { m.delete(k); if (!m.size) this.by.delete(id); } else m.set(k, r);
    this.rev++;
  }

  /** Replaces the selection with `next` (id to its refs). */
  set(next: Map<string, selOps.KeyRef[]>): void {
    this.by.clear();
    for (const [id, list] of next) if (list.length) this.by.set(id, new Map(list.map((r) => [selOps.refKey(r), r])));
    this.rev++;
  }

  /** Keeps only contents in `ids`. */
  keepOnly(ids: ReadonlySet<string>): void {
    let changed = false;
    for (const id of [...this.by.keys()]) if (!ids.has(id)) { this.by.delete(id); changed = true; }
    if (changed) this.rev++;
  }
}

/** An edit of the chosen keys, block by block; those on a locked track are passed over, and refused when there are no others. */
export function editChosen(m: Movie, sel: KeySelection, fn: (m: Movie, refs: KeyRef[]) => Movie): Movie {
  const all = [...byBlock(sel.all()).values()], free = all.filter((refs) => !lockedAt(m, refs[0].id));
  if (all.length && !free.length) throw new ops.OpError('Track is locked');
  return free.reduce(fn, m);
}

export const reverseChosen = (m: Movie, sel: KeySelection): Movie => editChosen(m, sel, (acc, refs) => updateAny(acc, refs[0].id, (c) => selOps.reverseRefs(c, refs)));

const run = (id: string): void => { document.dispatchEvent(new CustomEvent('fm:command', { detail: id })); };

/** Menu of the chosen keyframes: Cut Keys, Copy Keys, Paste Keys, Set easing, Reverse, Loop, Delete. */
export class KeySelMenu {
  private readonly pop = new Popover('fm-cm fm-ksm', 220);
  private readonly rows = {
    cut: popRow('cutKey', 'Cut Keys'), copy: popRow('copyKey', 'Copy Keys'), paste: popRow('pasteKey', 'Paste Keys'), reverse: popRow(null, 'Reverse keyframes'),
    none: popRow(null, 'Select none'), del: popRow(null, 'Delete keyframes', { danger: true }),
  };

  /** `easings` builds the panel of the Set easing row (ui/action-menu.ts has it; this file loads before that one). */
  constructor(private readonly engine: Engine, private readonly sel: KeySelection, private readonly onChange: () => void, easings: (pick: (ease: Ease) => void) => HTMLElement) {
    const r = this.rows, ease = popRow(null, 'Set easing', { sub: true });
    this.pop.attachSub(ease.el, easings((e) => { this.engine.run('Set Easing', (m) => editChosen(m, this.sel, (acc, refs) => easeKeys(acc, refs, e))); this.pop.hide(); }));
    for (const [row, id] of [[r.cut, 'frames-cut-keys'], [r.copy, 'frames-copy-keys'], [r.paste, 'frames-paste-keys']] as const) row.el.addEventListener('click', () => { this.pop.hide(); run(id); this.onChange(); });
    r.reverse.el.addEventListener('click', () => { this.engine.run('Reverse Keyframes', (m) => reverseChosen(m, this.sel)); this.pop.hide(); });
    r.none.el.addEventListener('click', () => { this.sel.clear(); this.onChange(); this.pop.hide(); });
    r.del.el.addEventListener('click', () => { if (this.engine.run('Delete Keyframes', (m) => editChosen(m, this.sel, deleteKeys))) this.sel.clear(); this.onChange(); this.pop.hide(); });
    this.loop = loopCard(engine, () => ({ refs: sel.all() }), () => this.pop.hide());
    this.pop.attachSub(this.loop.row.el, this.loop.panel, this.loop.refresh);
    this.pop.body.append(r.cut.el, r.copy.el, r.paste.el, popSep(), ease.el, r.reverse.el, this.loop.row.el, r.none.el, popSep(), r.del.el);
  }
  private readonly loop: ReturnType<typeof loopCard>;

  open(x: number, y: number): void {
    this.loop.refresh();
    this.rows.paste.setDisabled(!keyClips.size);
    this.pop.showAt(x, y);
  }
}

/** Menu of the movie's end bar: type a length, fit the length to the content, fit the view. */
export class EndBarMenu {
  private readonly pop = new Popover('fm-cm fm-ebm', 216);
  constructor(private readonly engine: Engine, fitView: () => void) {
    const dur = popRow(null, 'Enter duration');
    const fit = popRow(null, 'Fit to content');
    const view = popRow(null, 'Fit view to movie');
    dur.el.addEventListener('click', () => { this.pop.hide(); void this.enter(); });
    fit.el.addEventListener('click', () => { this.pop.hide(); this.engine.run('Fit Duration to Content', (m) => ops.fitToContent(m)); });
    view.el.addEventListener('click', () => { this.pop.hide(); fitView(); });
    this.pop.body.append(dur.el, fit.el, popSep(), view.el);
    this.fit = fit;
  }
  private readonly fit;

  open(x: number, y: number): void {
    const m = this.engine.movie;
    this.fit.setDisabled(!m || contentEnd(m) <= 0 || contentEnd(m) === m.duration);
    this.pop.showAt(x, y);
  }

  private async enter(): Promise<void> {
    const m = this.engine.movie;
    if (!m) return;
    const v = await promptName(t('Movie duration (hours:minutes:seconds, like 0:00:10 or 1m 30s)'), formatHms(m.duration, m.fps), t('Set'));
    const n = v === null ? NaN : parseHms(v, m.fps) ?? NaN;
    if (Number.isFinite(n) && n >= 1 && n <= 200000) this.engine.run('Movie Duration', (mv) => ops.patchMovie(mv, { duration: n }));
  }
}
