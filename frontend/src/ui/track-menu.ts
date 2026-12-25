import type { Engine } from '../engine/engine';
import * as ops from '../engine/ops';
import * as trackOps from '../engine/track-ops';
import * as lockOps from '../engine/lock-ops';
import { setTrackDepth, setTrackScreen } from '../engine/camera';
import { setMute, setSolo } from '../media/audio-edit';
import { el, q, setClass, setText } from './dom';
import { icon } from './icons';
import { soundFxCard } from './sound-fx-card';
import { Popover, popField, popRow, popSep } from './popover';
import { t } from './i18n';
import '../styles/depth.css';

/** The named depth steps, far to near; `depth` is what the camera's move is multiplied by. */
export const DEPTH_STEPS: ReadonlyArray<{ name: string; depth: number }> = [
  { name: 'Far background', depth: 0.25 },
  { name: 'Background', depth: 0.5 },
  { name: 'Middle', depth: 0.75 },
  { name: 'Normal', depth: 1 },
  { name: 'Foreground', depth: 1.5 },
  { name: 'Close foreground', depth: 2 },
];

/** The index of the step a depth value is, or -1 for a value between steps (set by the Camera card's slider). */
export function depthStepOf(depth: number | undefined): number {
  const d = depth ?? 1;
  return DEPTH_STEPS.findIndex((s) => Math.abs(s.depth - d) < 0.005);
}

export class TrackMenu {
  private readonly pop: Popover;
  private readonly list: HTMLElement;
  private close: () => void;
  private trackId: string | null = null;
  private readonly name;
  private readonly paste = popRow('paste', 'Paste at Playhead');
  private pasteT!: HTMLButtonElement;
  private readonly add = popRow('plus', 'Add track above');
  private readonly clearGap = popRow('removeGap', 'Remove empty section');
  private readonly up = popRow('chevronUp', 'Move up');
  private readonly down = popRow('chevronDown', 'Move down');
  private readonly screen = popRow(null, 'Fixed to screen', { check: true });
  private readonly lock = popRow(null, 'Lock track', { check: true });
  private readonly mute = popRow(null, 'Mute sound', { check: true });
  private readonly solo = popRow(null, 'Solo sound', { check: true });
  private readonly rec = popRow('audio', 'Record sound...');
  private readonly fxRow = popRow('audio', 'Sound effects...');
  private readonly depth = popRow('layers', 'Depth', { sub: true });
  private readonly depthPanel = Popover.panel('fm-pop fm-tm fm-pop-sub');
  private readonly depthRows = DEPTH_STEPS.map((s) => popRow(null, s.name, { check: true }));
  /** Whether the Depth submenu hangs on a card yet: this menu's own, or the block menu's (embed). */
  private hosted = false;
  onRecord: (() => void) | null = null;

  constructor(private readonly engine: Engine) {
    this.pop = new Popover('fm-tm', 264);
    this.close = () => this.pop.hide();
    this.list = el<HTMLElement>('<div class="fm-tm-list"></div>');
    this.name = popField('rename', 'Track name', (v) => this.act('Rename Track', (m, id) => ops.renameTrack(m, id, v)));
    const showAll = popRow('showAll', 'Show all');
    const hideAll = popRow('hideAll', 'Hide all');
    const add = this.add;
    const del = popRow('trash', 'Delete track', { danger: true });
    this.paste.el.addEventListener('click', () => this.pasteHere());
    showAll.el.addEventListener('click', () => this.act('Show All Tracks', (m) => ops.setAllHidden(m, false)));
    hideAll.el.addEventListener('click', () => this.act('Hide All Tracks', (m) => ops.setAllHidden(m, true)));
    this.clearGap.el.addEventListener('click', () => this.act('Remove Empty Section', (m, id) => ops.removeEmptySection(m, id, this.engine.frame)));
    add.el.addEventListener('click', () => this.act('Add Track', (m, id) => ops.addTrack(m, id ? Math.max(0, m.tracks.findIndex((t) => t.id === id)) : m.tracks.length).movie));
    this.up.el.addEventListener('click', () => this.act('Move Track', (m, id) => ops.moveTrack(m, id, m.tracks.findIndex((t) => t.id === id) - 1)));
    this.down.el.addEventListener('click', () => this.act('Move Track', (m, id) => ops.moveTrack(m, id, m.tracks.findIndex((t) => t.id === id) + 1)));
    del.el.addEventListener('click', () => this.act('Delete Track', (m, id) => ops.deleteTrack(m, id)));
    this.screen.el.addEventListener('click', () => {
      const on = !this.screen.el.classList.contains('is-checked');
      this.act('Fix Track to Screen', (m, id) => setTrackScreen(m, id, on));
    });
    this.lock.el.addEventListener('click', () => {
      const on = !this.lock.el.classList.contains('is-checked');
      this.act(on ? 'Lock Track' : 'Unlock Track', (m, id) => lockOps.setTrackLocked(m, id, on));
    });
    this.mute.el.addEventListener('click', () => { const on = !this.mute.el.classList.contains('is-checked'); this.act(on ? 'Mute Track' : 'Unmute Track', (m, id) => setMute(m, id, on)); });
    this.solo.el.addEventListener('click', () => { const on = !this.solo.el.classList.contains('is-checked'); this.act(on ? 'Solo Track' : 'Unsolo Track', (m, id) => setSolo(m, id, on)); });
    this.depthRows.forEach((row, i) => row.el.addEventListener('click', () => {
      this.act(`Depth: ${DEPTH_STEPS[i].name}`, (m, id) => setTrackDepth(m, id, DEPTH_STEPS[i].depth));
    }));
    this.depthPanel.append(...this.depthRows.map((r) => r.el));
    // inside a block's Track options nobody sets onRecord: the command opens the same panel
    this.rec.el.addEventListener('click', () => { this.close(); if (this.onRecord) this.onRecord(); else document.dispatchEvent(new CustomEvent('fm:command', { detail: 'record-audio' })); });
    this.fxRow.el.addEventListener('click', () => { const id = this.trackId; this.close(); if (id) soundFxCard(this.engine).show({ kind: 'track', id }); });
    // the whole-track clipboard under the track's name; Paste for blocks stands apart, on top
    const tileRow = el<HTMLElement>('<div class="fm-cm-tiles"></div>');
    const tile = (name: 'cut' | 'copy' | 'duplicate' | 'paste', label: string, run: () => void): HTMLButtonElement => {
      const b = el<HTMLButtonElement>(`<button class="fm-cm-tile" type="button">${icon(name, 16)}<span></span></button>`);
      b.title = t(`${label} Track`);
      setText(q(b, 'span:last-child'), label);
      b.addEventListener('click', run);
      tileRow.appendChild(b);
      return b;
    };
    tile('cut', 'Cut', () => this.trackOp('Cut Track', (m, id) => { const t = m.tracks.find((x) => x.id === id); if (t) trackOps.copyTrack(t); return ops.deleteTrack(m, id); }));
    tile('copy', 'Copy', () => { const t = this.engine.movie?.tracks.find((x) => x.id === this.trackId); if (t) trackOps.copyTrack(t); this.close(); });
    tile('duplicate', 'Duplicate', () => this.trackOp('Duplicate Track', (m, id) => trackOps.duplicateTrack(m, id).movie));
    this.pasteT = tile('paste', 'Paste', () => this.trackOp('Paste Track', (m, id) => trackOps.pasteTrack(m, id).movie));
    this.list.append(this.paste.el, popSep(), this.name.el, tileRow, popSep(), showAll.el, hideAll.el, this.clearGap.el, this.depth.el, this.screen.el,this.lock.el, this.mute.el, this.solo.el, this.rec.el, this.fxRow.el, popSep(), add.el, this.up.el, this.down.el, popSep(), del.el);
    this.pop.body.appendChild(this.list);
    // the rows that need no track, all there is under the last one
    for (const n of [this.paste.el, this.paste.el.nextElementSibling, showAll.el, hideAll.el, add.el]) n?.classList.add('is-any');
  }

  /** `trackId` is '' under the last track. */
  open(x: number, y: number, trackId: string): void {
    if (!this.hosted) { this.pop.attachSub(this.depth.el, this.depthPanel); this.hosted = true; }
    this.patch(trackId);
    this.pop.showAt(x, y);
  }

  embed(host: Popover, row: HTMLElement, track: () => string | null): void {
    const panel = Popover.panel('fm-pop fm-tm fm-pop-sub');
    panel.style.width = '264px';
    panel.appendChild(this.list);
    this.close = () => host.hide();
    host.attachSub(row, panel, () => this.patch(track()));
    host.attachSub(this.depth.el, this.depthPanel);
    this.hosted = true;
  }

  patch(trackId: string | null): void {
    this.trackId = trackId;
    const m = this.engine.movie;
    const at = m && trackId ? m.tracks.findIndex((t) => t.id === trackId) : -1;
    this.name.set(at >= 0 && m ? m.tracks[at].name : '');
    this.name.setDisabled(at < 0);
    setClass(this.list, 'is-free', trackId === '');
    this.add.setLabel(trackId === '' ? 'Add track' : 'Add track above');
    this.paste.setDisabled((at < 0 && trackId !== '') || !!m?.tracks[at]?.locked || !this.engine.hasClipboard);
    setClass(this.pasteT, 'is-disabled', at < 0 || !trackOps.hasTrackClip());
    for (const b of Array.from(this.list.querySelectorAll<HTMLElement>('.fm-cm-tile'))) if (b !== this.pasteT) setClass(b, 'is-disabled', at < 0);
    this.clearGap.setDisabled(at < 0 || !m || m.tracks[at].content.some((c) => this.engine.isOver(c)));
    this.screen.setChecked(at >= 0 && !!m?.tracks[at].screen);
    this.screen.setDisabled(at < 0);
    const step = at >= 0 && m ? depthStepOf(m.tracks[at].depth) : -1;
    this.depthRows.forEach((r, i) => r.setChecked(i === step));
    this.depth.setValue(step >= 0 ? t(DEPTH_STEPS[step].name) : '');
    this.depth.setDisabled(at < 0);
    this.lock.setChecked(at >= 0 && !!m?.tracks[at].locked);
    this.lock.setDisabled(at < 0);
    this.mute.setChecked(at >= 0 && !!m?.tracks[at].mute);
    this.solo.setChecked(at >= 0 && !!m?.tracks[at].solo);
    // the row names what a click does now
    this.lock.setLabel(at >= 0 && m?.tracks[at].locked ? 'Unlock track' : 'Lock track');
    this.mute.setLabel(at >= 0 && m?.tracks[at].mute ? 'Unmute sound' : 'Mute sound');
    this.solo.setLabel(at >= 0 && m?.tracks[at].solo ? 'Unsolo sound' : 'Solo sound');
    this.mute.setDisabled(at < 0);
    this.solo.setDisabled(at < 0);
    this.up.setDisabled(at <= 0);
    this.down.setDisabled(!m || at < 0 || at >= m.tracks.length - 1);
  }

  private trackOp(label: string, fn: (m: NonNullable<Engine['movie']>, id: string) => ReturnType<typeof ops.patchMovie>): void {
    this.act(label, fn);
  }

  private pasteHere(): void {
    if (this.trackId === null) return;
    this.engine.select([], this.trackId || null);
    this.engine.paste();
    this.close();
  }

  private act(label: string, fn: (m: NonNullable<Engine['movie']>, id: string) => ReturnType<typeof ops.patchMovie>): void {
    const id = this.trackId;
    if (id === null) return;
    this.engine.run(label, (m) => fn(m, id));
    this.close();
  }
}
