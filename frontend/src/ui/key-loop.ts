// Loops on keys, for every place keys are picked: the kinds of loop, what a pick holds now, setting, changing, writing
// out and removing one, the Loop card of the key menus, and the Loop Options dialog. The work itself is in
// engine/key-loops.ts and engine/key-select-ops.ts.
import type { Engine } from '../engine/engine';
import { canLoop, loopOf, loops, loopTargets, type KeyLoop, type LoopMode, type LoopRef } from '../engine/key-loops';
import { keyedBlock, keyZero, loopKeys, unloopKeys, writeLoops } from '../engine/key-select-ops';
import { laneFrames } from '../engine/keys';
import type { Movie } from '../engine/types';
import { Dialog } from './dialogs';
import { el, setText } from './dom';
import { loopPointKeys, pointLoop, pointMovieFrame, type PointKeyRef } from './frames-points';
import { t } from './i18n';
import { tf } from './i18n-fill';
import { Popover, popRow, popSep, type PopRow } from './popover';
import { toast } from './toast';

/** What a loop is put on: lane keys, a channel's own keys, and point keys. */
export interface LoopPick { refs: LoopRef[]; points?: PointKeyRef[] }

export const LOOP_KINDS: ReadonlyArray<{ mode: LoopMode; label: string; about: string }> = [
  { mode: 'repeat', label: 'Loop: Repeat', about: 'The keys before this one play again and again, from their first frame each time, until the next key or the end of the block.' },
  { mode: 'add', label: 'Loop: Additive', about: 'The keys play again, and every pass starts where the last one ended, so a step becomes a walk and a turn goes on turning.' },
  { mode: 'pingpong', label: 'Loop: Back and Forth', about: 'The keys play backward, then forward again, and so on.' },
];

interface Looping { loop: KeyLoop | null; frame: number; start: number; first: number; zero: number; last: number }

/** The loop at the pick (its first lane or path speaks for the rest), and the frames it runs over; null when nothing in it can loop. */
export function loopingOf(m: Movie | null, pick: LoopPick): Looping | null {
  if (!m) return null;
  for (const r of loopTargets(pick.refs.filter((x) => canLoop(x.kind)))) {
    const c = keyedBlock(m, r), lane = c?.keys.find((l) => l.kind === r.kind), frames = lane ? laneFrames(lane, r.channel) : [];
    if (!c || !frames.length || frames[0] >= r.frame) continue;
    const now = loopOf(c, r.kind, r.frame, r.channel);
    return { loop: now?.loop ?? null, frame: r.frame, start: now?.start ?? (r.back === undefined ? frames[0] : r.frame - r.back), first: frames[0], zero: r.kind === 'camera' ? 0 : keyZero(m, c), last: c.duration - 1 };
  }
  const p = pick.points?.length ? pointLoop(m, pick.points) : null, one = pick.points?.[0];
  if (!p?.can || !one) return null;
  return { ...p, zero: (pointMovieFrame(m, { ...one, frame: 0 }) ?? 0), last: Infinity };
}

/** Whether any lane or path of the pick loops, at its key or anywhere in the lane. */
export const isLooping = (m: Movie | null, pick: LoopPick): boolean =>
  !!m && (pick.refs.some((r) => { const c = keyedBlock(m, r); return !!c && loops(c, r.kind); }) || (!!pick.points?.length && !!pointLoop(m, pick.points)?.loop));

export function setPickLoop(engine: Engine, pick: LoopPick, loop: KeyLoop): void {
  const targets = loopTargets(pick.refs.filter((r) => canLoop(r.kind)));
  if (!engine.run('Loop Keys', (m) => loopPointKeys(loopKeys(m, targets, loop), pick.points ?? [], loop))) return;
  const now = loopingOf(engine.movie, pick);
  if (now && now.frame >= now.last) toast(t('The loop plays from this key to the end of the block. Make the block longer to see it.'), 'info', { ms: 3200 });
}

/** One kind of loop at the pick. A loop that is there keeps its start. */
export function loopPick(engine: Engine, pick: LoopPick, mode: LoopMode): void {
  const was = loopingOf(engine.movie, pick)?.loop, several = loopTargets(pick.refs).some((r) => r.back !== undefined);
  setPickLoop(engine, pick, { ...(was && !several ? was : {}), mode });
}

export function unloopPick(engine: Engine, pick: LoopPick): void {
  engine.run('Remove Loop', (m) => loopPointKeys(unloopKeys(m, loopTargets(pick.refs)), pick.points ?? [], null));
}

export function writePick(engine: Engine, pick: LoopPick): void {
  engine.run('Write Loop as Keys', (m) => writeLoops(m, loopTargets(pick.refs)));
}

export const canWrite = (m: Movie | null, pick: LoopPick): boolean => !!m && pick.refs.some((r) => { const c = keyedBlock(m, r); return !!c && loops(c, r.kind); });

type Start = 'first' | 'back' | 'from';

class LoopOptions extends Dialog {
  private readonly mode = el<HTMLSelectElement>('<select class="cv-input" aria-label="Loop"></select>');
  private readonly start = el<HTMLSelectElement>('<select class="cv-input" aria-label="Starts at"></select>');
  private readonly num = el<HTMLInputElement>('<input class="cv-input" type="number" min="1" step="1" aria-label="Frames">');
  private readonly numRow: HTMLElement;
  private readonly note = el('<p class="cv-note" role="status"></p>');
  private at: Looping | null = null;
  private done: ((v: KeyLoop | null) => void) | null = null;

  constructor() {
    super('Loop Options', 460);
    this.field('Loop', this.mode);
    this.field('Starts at', this.start);
    this.numRow = this.field('Frames', this.num);
    this.body.append(this.note);
    this.button('Cancel', 'ghost', () => this.finish(null));
    const ok = this.button('OK', 'primary', () => this.finish(this.value()));
    this.mode.addEventListener('change', () => this.show());
    this.start.addEventListener('change', () => { const a = this.at; if (a) this.num.value = String(this.start.value === 'from' ? a.zero + a.start + 1 : a.frame - a.start); this.show(); });
    this.num.addEventListener('input', () => this.show());
    this.num.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); ok.click(); } });
    this.onClose = () => this.finish(null);
  }

  ask(at: Looping): Promise<KeyLoop | null> {
    this.at = at;
    const rows = (s: HTMLSelectElement, list: ReadonlyArray<readonly [string, string]>): void => { s.replaceChildren(...list.map(([v, label]) => { const o = document.createElement('option'); o.value = v; o.textContent = t(label); return o; })); };
    rows(this.mode, LOOP_KINDS.map((k) => [k.mode, k.label] as const));
    rows(this.start, [['first', 'The first key'], ['back', 'Frames before this key (relative)'], ['from', 'A fixed frame (absolute)']]);
    const l = at.loop, how: Start = l?.from !== undefined ? 'from' : l?.back !== undefined || (!l && at.start !== at.first) ? 'back' : 'first';
    this.mode.value = l?.mode ?? 'repeat';
    this.start.value = how;
    this.num.value = String(how === 'from' ? at.zero + at.start + 1 : at.frame - at.start);
    this.show();
    this.open(this.mode);
    return new Promise((r) => { this.done = r; });
  }

  private value(): KeyLoop | null {
    const a = this.at, n = Math.round(Number(this.num.value)), mode = this.mode.value as LoopMode;
    if (!a) return null;
    if (this.start.value === 'first' || !Number.isFinite(n)) return { mode };
    // the start is always at least one frame before the key
    return this.start.value === 'back' ? { mode, back: Math.max(1, n) } : { mode, from: Math.min(a.frame - 1, n - 1 - a.zero) };
  }

  private show(): void {
    const a = this.at, v = this.value();
    this.numRow.hidden = this.start.value === 'first';
    if (!a || !v) return;
    const start = v.from ?? (v.back !== undefined ? a.frame - v.back : a.first);
    const kind = LOOP_KINDS.find((k) => k.mode === v.mode);
    setText(this.note, `${t(kind?.about ?? '')} ${tf('It repeats frames {a} to {b}.', { a: a.zero + start + 1, b: a.zero + a.frame + 1 })}`);
  }

  private finish(v: KeyLoop | null): void {
    const r = this.done;
    this.done = null;
    if (this.isOpen) this.close();
    r?.(v);
  }
}

let dlg: LoopOptions | null = null;

export async function loopOptions(engine: Engine, pick: LoopPick): Promise<void> {
  const at = loopingOf(engine.movie, pick);
  if (!at) return;
  dlg ??= new LoopOptions();
  const v = await dlg.ask(at);
  if (v) setPickLoop(engine, pick, v);
}

/** The Loop card of a key menu; `refresh` brings its checks up to the pick when it opens. */
export function loopCard(engine: Engine, pick: () => LoopPick, close: () => void): { row: PopRow; panel: HTMLElement; refresh: () => void } {
  const row = popRow(null, 'Loop', { sub: true }), panel = Popover.panel('fm-pop fm-cm-sub fm-pop-sub');
  const add = (label: string, run: (p: LoopPick) => void, check = false): PopRow => {
    const r = popRow(null, label, check ? { check: true } : {});
    r.el.addEventListener('click', () => { const p = pick(); close(); run(p); });
    panel.appendChild(r.el);
    return r;
  };
  const kinds = LOOP_KINDS.map((k) => { const r = add(k.label, (p) => loopPick(engine, p, k.mode), true); r.el.title = t(k.about); return { mode: k.mode, r }; });
  panel.appendChild(popSep());
  const opts = add('Loop Options', (p) => { void loopOptions(engine, p); });
  const write = add('Write Loop as Keys', (p) => writePick(engine, p));
  const off = add('Remove Loop', (p) => unloopPick(engine, p));
  return {
    row, panel,
    refresh: () => {
      const m = engine.movie, p = pick(), at = loopingOf(m, p), on = isLooping(m, p);
      row.setDisabled(!at && !on);
      for (const k of kinds) { k.r.setDisabled(!at); k.r.setChecked(at?.loop?.mode === k.mode); }
      opts.setDisabled(!at);
      write.setDisabled(!canWrite(m, p));
      off.setDisabled(!on);
    },
  };
}
