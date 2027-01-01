import type { Engine } from '../engine/engine';
import { isMissingPart } from '../engine/source-merge';
import { durationLabel } from '../engine/time';
import type { Content, Movie } from '../engine/types';
import { el, pendingClass, q, setClass, setStyleVar, setText, setTitle } from './dom';
import { icon } from './icons';
import { onLanguage, t, tn } from './i18n';
import { tf } from './i18n-fill';
import { contentName } from './canvas-words';
import { historyLabel } from './history-label';
import { redoName, undoName, undoScope } from './undo-scope';
import { JobsList } from './jobs-list';

export const SERVICE_NOTE = 'The engine service saves and opens movies in the library. Start it with ./formmorpheus.';

const MODE_HINT: Record<string, string> = {
  compose: 'Compose · drag content in time and between tracks, trim its edges, right-click for options',
  perform: 'Perform · select a block and drag it on the Stage: the movie plays and your gesture becomes keys; lift to pause',
  keyframe: 'Keyframe · tap the pill on the Playhead for Action, drag the Stage box to set keys, right-click a lane for easing',
};

export class StatusBar {
  private readonly dims: HTMLElement;
  private readonly engineText: HTMLElement;
  private readonly hint: HTMLElement;
  private readonly busy: HTMLElement;
  private readonly undoBtn: HTMLButtonElement;
  private readonly redoBtn: HTMLButtonElement;
  private readonly jobs: JobsList;
  private errorTimer = 0;
  private dismiss: (() => void) | null = null;

  constructor(host: HTMLElement, private readonly engine: Engine) {
    host.insertAdjacentHTML('beforeend', `<div class="cv-st-tools"><button class="cv-st-btn" type="button" data-cmd="undo" title="Undo" aria-label="Undo">${icon('undo', 14)}</button><button class="cv-st-btn" type="button" data-cmd="redo" title="Redo" aria-label="Redo">${icon('redo', 14)}</button></div>
      <span class="cv-st-dims"></span><span class="cv-st-hint"></span>
      <span class="cv-st-busy" role="button" tabindex="0" title="Jobs"><span class="cv-st-busy-label">Working</span><span class="cv-st-bar" role="progressbar"><i></i></span><span class="cv-st-steps"></span></span>
      <span class="cv-st-engine">Engine: checking</span>`);
    this.dims = q(host, '.cv-st-dims');
    this.hint = q(host, '.cv-st-hint');
    this.busy = q(host, '.cv-st-busy');
    this.engineText = q(host, '.cv-st-engine');
    this.undoBtn = q<HTMLButtonElement>(host, '[data-cmd="undo"]');
    this.redoBtn = q<HTMLButtonElement>(host, '[data-cmd="redo"]');
    this.jobs = new JobsList(engine, this.busy);
    this.busy.addEventListener('click', () => this.jobs.toggle());
    engine.on('movie', () => this.syncDims());
    engine.on('projects', () => { this.syncDims(); this.syncHistory(); });
    engine.on('history', () => this.syncHistory());
    undoScope.watch(() => this.syncHistory());
    engine.on('selection', () => this.syncDims());
    onLanguage(() => this.syncDims());
    engine.on('mode', () => this.syncHint());
    engine.on('progress', () => this.syncProgress());
    engine.on('notice', (n) => { if (n.kind === 'error') this.flashError(n.vars ? tf(n.text, n.vars) : n.text); });
    this.syncDims();
    this.syncHistory();
    this.syncHint();
  }

  setEngine(text: string, note = ''): void {
    setText(this.engineText, text);
    setTitle(this.engineText, note);
  }

  private syncDims(): void {
    const m = this.engine.movie;
    const base = m ? `${m.width} × ${m.height} px · ${m.fps} fps · ${durationLabel(m.duration, m.fps)}` : '';
    const ids = this.engine.selection.content;
    let pick = '';
    if (m && ids.length === 1) {
      const found = this.find(m.tracks, ids[0]);
      if (found) pick = ` · ${t('{name}: frame {a} to {b}, {d}').replace('{name}', contentName(found.name)).replace('{a}', String(found.start)).replace('{b}', String(found.start + found.duration)).replace('{d}', durationLabel(found.duration, m.fps))}`;
      if (found && isMissingPart(m, found.id)) pick += ` · ${t('Not in the source file')}`;
    } else if (ids.length > 1) pick = ` · ${tn(ids.length, '{n} selected', '{n} selected')}`;
    setText(this.dims, base + pick);
    setTitle(this.dims, base + pick);
  }

  private find(tracks: Movie['tracks'], id: string): Content | null {
    for (const t of tracks) for (const c of t.content) {
      if (c.id === id) return c;
      if (c.kind === 'group') { const hit = this.find(c.tracks, id); if (hit) return hit; }
    }
    return null;
  }

  private syncHistory(): void {
    const back = undoName(this.engine), again = redoName(this.engine);
    if (this.undoBtn.disabled !== (back === null)) this.undoBtn.disabled = back === null;
    if (this.redoBtn.disabled !== (again === null)) this.redoBtn.disabled = again === null;
    setTitle(this.undoBtn, back !== null ? `${t('Undo')} ${historyLabel(back)}` : t('Undo'));
    setTitle(this.redoBtn, again !== null ? `${t('Redo')} ${historyLabel(again)}` : t('Redo'));
  }

  private syncHint(): void {
    if (this.errorTimer) return;
    setClass(this.hint, 'is-error', false);
    const text = MODE_HINT[this.engine.mode] ?? '';
    setText(this.hint, text);
    setTitle(this.hint, text);
  }

  /** A sentence (already translated) shown in place of the mode hint for a few seconds. */
  note(text: string): void { this.flashError(text, false); }

  private flashError(text: string, error = true): void {
    window.clearTimeout(this.errorTimer);
    setClass(this.hint, 'is-error', error);
    setText(this.hint, text);
    setTitle(this.hint, text);
    this.errorTimer = window.setTimeout(() => { this.errorTimer = 0; this.syncHint(); }, 6000);
  }

  private syncProgress(): void {
    const jobs = this.engine.jobs;
    if (jobs.length > 0 && !this.dismiss) this.dismiss = pendingClass(this.busy);
    else if (jobs.length === 0 && this.dismiss) { this.dismiss(); this.dismiss = null; }
    const done = jobs.reduce((s, j) => s + j.done, 0), total = jobs.reduce((s, j) => s + j.total, 0);
    const pct = total > 0 ? Math.round((done / total) * 100) : 0;
    setStyleVar(q(this.busy, '.cv-st-bar'), '--p', `${pct}%`);
    setText(q(this.busy, '.cv-st-steps'), total > 0 ? `${pct}%` : '');
  }
}
