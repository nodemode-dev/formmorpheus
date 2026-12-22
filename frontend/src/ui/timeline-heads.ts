// The optional track header column: name, visibility, lock, mute and solo per track, and a drag handle to reorder.
// Built once; patch() only moves the rows and toggles classes and text, so nothing flashes.
import type { Engine } from '../engine/engine';
import * as ops from '../engine/ops';
import { setTrackLocked } from '../engine/lock-ops';
import { renameLayer, setLayerHidden, setLayerLocked, trackById } from '../engine/layer-ops';
import { groupCtx } from '../engine/group-ctx';
import type { LayerFolder, Movie, Track } from '../engine/types';
import { folderFold } from './folder-fold';
import { layerPick } from './layer-pick';
import { icon } from './icons';
import { t as tx } from './i18n';
import { setMute, setSolo } from '../media/audio-edit';
import { el, q, setClass, setHidden, setText, setTitle } from './dom';
import '../styles/timeline-heads.css';
import { followPick } from './follow-pick';
import { blockOfLayer, spanOf } from '../engine/span';

export type HeadsMode = 'off' | 'full' | 'slim';
const KEY = 'fm.tl.heads';
const WIDTHS: Record<HeadsMode, number> = { off: 0, full: 158, slim: 26 };

const SVG = (body: string): string => `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
const EYE = SVG('<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>');
const EYE_OFF = SVG('<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/><path d="M4 4l16 16"/>');
const LOCK = SVG('<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>');
const UNLOCK = SVG('<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 7.5-2"/>');
const SPEAKER = SVG('<path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M17 9a4 4 0 0 1 0 6"/>');
const SPEAKER_OFF = SVG('<path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M17 8l5 8"/>');
const GRIP = SVG('<circle cx="9" cy="6" r="1"/><circle cx="15" cy="6" r="1"/><circle cx="9" cy="12" r="1"/><circle cx="15" cy="12" r="1"/><circle cx="9" cy="18" r="1"/><circle cx="15" cy="18" r="1"/>');

export interface HeadsGeo {
  /** Top of a track row in the lanes area, and the block height. */
  laneTop(i: number): number;
  blockH(): number;
  /** The track index under a y inside the lanes area. */
  laneAt(y: number): number;
  /** Called when the column's width changes, so the Timeline can move its frame zero. */
  layout(): void;
  /** Right-click on a header: the track's menu. */
  menu?(x: number, y: number, id: string): void;
  /** The own layers of the groups opened on the Timeline: each with the top of its row and how deep it sits. */
  inner?(): Array<{ track: Track; y: number; depth: number }>;
  /** Whether track `i` has a row (a folded folder's tracks have none). */
  shown?(i: number): boolean;
  /** The layer folders' bands: each folder, the top and height of its band, and whether it is folded. */
  folders?(): Array<{ folder: LayerFolder; y: number; h: number; shut: boolean }>;
}

interface Row {
  el: HTMLElement;
  name: HTMLElement;
  input: HTMLInputElement;
  eye: HTMLButtonElement;
  lock: HTMLButtonElement;
  mute: HTMLButtonElement;
  solo: HTMLButtonElement;
  key: string;
}

/** A button's glyph written only when its state changes (the browser's serialized SVG never equals the source string). */
const setGlyph = (b: HTMLElement, state: string, svg: string): void => { if (b.dataset.glyph !== state) { b.dataset.glyph = state; b.innerHTML = svg; } };

const hasSound = (m: Movie, t: Track): boolean => t.content.some((c) => c.kind === 'audio' || (c.kind === 'video' && !!c.asset && !!m.assets[c.asset]?.hasAudio));

export class TrackHeads {
  readonly el = el<HTMLElement>('<div class="fm-th" aria-label="Track headers" hidden></div>');
  mode: HeadsMode = 'off';
  private readonly rows = new Map<string, Row>();
  private drag: { id: string; tag: string } | null = null;
  private lastStyle = '';

  constructor(host: HTMLElement, private readonly engine: Engine, private readonly geo: HeadsGeo) {
    host.appendChild(this.el);
    try { const v = localStorage.getItem(KEY); if (v === 'full' || v === 'slim') this.mode = v; } catch { /* storage blocked: off */ }
    this.sync();
  }

  /** Pixels the column takes at the left of the lanes (0 when off). */
  get width(): number { return WIDTHS[this.mode]; }

  set(mode: HeadsMode): void {
    if (mode === this.mode) return;
    this.mode = mode;
    try { localStorage.setItem(KEY, mode); } catch { /* not kept */ }
    this.sync();
    this.geo.layout();
  }

  /** Off, then full, then slim, then off. */
  cycle(): void { this.set(this.mode === 'off' ? 'full' : this.mode === 'full' ? 'slim' : 'off'); }

  private sync(): void {
    setHidden(this.el, this.mode === 'off');
    setClass(this.el, 'is-slim', this.mode === 'slim');
    const w = `${this.width}px`;
    if (this.el.style.width !== w) this.el.style.width = w;
  }

  /**
   * A header for a layer inside an opened group: its name, indented, with its eye and lock. It cannot be dragged here
   * (its order is its group's, changed in the Layers panel); a click picks its block at the Playhead, or its first.
   */
  private makeInner(id: string): Row {
    const node = el<HTMLElement>(`<div class="fm-th-row is-inner"><span class="fm-th-grip" aria-hidden="true"></span><span class="fm-th-name"></span><input class="fm-th-input" type="text" maxlength="80" spellcheck="false" aria-label="Track name" hidden>` +
      `<button class="fm-th-b fm-th-eye" type="button" aria-label="Hide or show">${EYE}</button><button class="fm-th-b fm-th-lock" type="button" aria-label="Lock or unlock">${UNLOCK}</button>` +
      `<button class="fm-th-b fm-th-mute" type="button" hidden></button><button class="fm-th-b fm-th-solo" type="button" hidden></button></div>`);
    const row: Row = { el: node, name: q(node, '.fm-th-name'), input: q<HTMLInputElement>(node, '.fm-th-input'), eye: q(node, '.fm-th-eye'), lock: q(node, '.fm-th-lock'), mute: q(node, '.fm-th-mute'), solo: q(node, '.fm-th-solo'), key: '' };
    const track = (): Track | null => { const m = this.engine.movie; return m ? trackById(m, id) : null; };
    row.eye.addEventListener('click', () => { const x = track(); if (x) this.engine.run(x.hidden ? 'Show Layer' : 'Hide Layer', (mv) => setLayerHidden(mv, id, !x.hidden)); });
    row.lock.addEventListener('click', () => { const x = track(); if (x) this.engine.run(x.locked ? 'Unlock Layer' : 'Lock Layer', (mv) => setLayerLocked(mv, id, !x.locked)); });
    row.name.addEventListener('click', (e) => {
      // an inner layer's name: its block at the Playhead (else the nearest), with the Playhead brought to it (Settings);
      // with Ctrl, Cmd or Shift, its layer is picked beside the active one instead
      const m = this.engine.movie;
      const x = track();
      if (!m || !x) return;
      if ((e.ctrlKey || e.metaKey || e.shiftKey) && groupCtx.picked) {
        if (!x.content.some((c) => c.id === groupCtx.picked)) layerPick.toggle(id);
        return;
      }
      layerPick.clear();
      followPick(this.engine, null, id);
      const c = blockOfLayer(m, id, this.engine.frame);
      if (c) this.engine.select([c.id]);
    });
    row.name.addEventListener('dblclick', () => {
      const x = track();
      if (!x) return;
      row.input.value = x.name;
      setHidden(row.name, true);
      setHidden(row.input, false);
      row.input.focus();
      row.input.select();
    });
    const commit = (): void => {
      if (row.input.hidden) return;
      const v = row.input.value.trim(), x = track();
      setHidden(row.input, true);
      setHidden(row.name, false);
      if (v && x && v !== x.name) this.engine.run('Rename Layer', (mv) => renameLayer(mv, id, v));
    };
    row.input.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') commit();
      else if (e.key === 'Escape') { row.input.value = track()?.name ?? ''; commit(); }
    });
    row.input.addEventListener('blur', commit);
    this.el.appendChild(node);
    return row;
  }

  /** A layer folder's header: a press folds or opens it (in the Layers panel and Channels too), a right-click opens its menu. */
  private makeFolder(id: string): Row {
    const node = el<HTMLElement>(`<div class="fm-th-row is-folder" role="button"><button class="fm-th-fold" type="button"></button><span class="fm-th-gicon" aria-hidden="true"></span><span class="fm-th-name"></span></div>`);
    const none = node.querySelector('.fm-th-fold') as HTMLButtonElement;
    const row: Row = { el: node, name: q(node, '.fm-th-name'), input: none as unknown as HTMLInputElement, eye: none, lock: none, mute: none, solo: none, key: '' };
    node.addEventListener('click', () => folderFold.toggle(id));
    node.addEventListener('contextmenu', (e) => { e.preventDefault(); folderFold.menu?.(id, e.clientX, e.clientY); });
    this.el.appendChild(node);
    return row;
  }

  private make(m: Movie, t: Track): Row {
    const node = el<HTMLElement>(`<div class="fm-th-row"><span class="fm-th-grip" title="Drag to reorder">${GRIP}</span><span class="fm-th-name"></span><input class="fm-th-input" type="text" maxlength="80" spellcheck="false" aria-label="Track name" hidden>` +
      `<button class="fm-th-b fm-th-eye" type="button" aria-label="Hide or show">${EYE}</button><button class="fm-th-b fm-th-lock" type="button" aria-label="Lock or unlock">${UNLOCK}</button>` +
      `<button class="fm-th-b fm-th-mute" type="button" aria-label="Mute">${SPEAKER}</button><button class="fm-th-b fm-th-solo" type="button" aria-label="Solo">S</button></div>`);
    const row: Row = { el: node, name: q(node, '.fm-th-name'), input: q<HTMLInputElement>(node, '.fm-th-input'), eye: q(node, '.fm-th-eye'), lock: q(node, '.fm-th-lock'), mute: q(node, '.fm-th-mute'), solo: q(node, '.fm-th-solo'), key: '' };
    const id = t.id;
    const track = (): Track | undefined => this.engine.movie?.tracks.find((x) => x.id === id);
    row.eye.addEventListener('click', () => { const x = track(); if (x) this.engine.run(x.hidden ? 'Show Track' : 'Hide Track', (mv) => ops.setTrackHidden(mv, id, !x.hidden)); });
    row.lock.addEventListener('click', () => { const x = track(); if (x) this.engine.run(x.locked ? 'Unlock Track' : 'Lock Track', (mv) => setTrackLocked(mv, id, !x.locked)); });
    row.mute.addEventListener('click', () => { const x = track(); if (x) this.engine.run(x.mute ? 'Unmute Track' : 'Mute Track', (mv) => setMute(mv, id, !x.mute)); });
    row.solo.addEventListener('click', () => { const x = track(); if (x) this.engine.run(x.solo ? 'Unsolo Track' : 'Solo Track', (mv) => setSolo(mv, id, !x.solo)); });
    row.name.addEventListener('click', () => {
      // a track's name picks the track; the Playhead comes to its block when none is at the Playhead (Settings)
      const m = this.engine.movie;
      followPick(this.engine, null, id);
      const c = m ? blockOfLayer(m, id, this.engine.frame) : null;
      const on = c && m ? (() => { const s = spanOf(m, c.id); return !!s && this.engine.frame >= s.from && this.engine.frame < s.to; })() : false;
      this.engine.selectOwn(on && c ? [c.id] : [], id);
    });
    node.addEventListener('contextmenu', (e) => { e.preventDefault(); this.geo.menu?.(e.clientX, e.clientY, id); });
    row.name.addEventListener('dblclick', () => this.rename(row, id));
    const commit = (): void => {
      if (row.input.hidden) return;
      const v = row.input.value.trim(), x = track();
      setHidden(row.input, true);
      setHidden(row.name, false);
      if (v && x && v !== x.name) this.engine.run('Rename Track', (mv) => ops.renameTrack(mv, id, v));
    };
    row.input.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') commit();
      else if (e.key === 'Escape') { row.input.value = track()?.name ?? ''; commit(); }
    });
    row.input.addEventListener('blur', commit);
    this.bindGrip(q(node, '.fm-th-grip'), id);
    this.el.appendChild(node);
    void m;
    return row;
  }

  private rename(row: Row, id: string): void {
    const t = this.engine.movie?.tracks.find((x) => x.id === id);
    if (!t) return;
    row.input.value = t.name;
    setHidden(row.name, true);
    setHidden(row.input, false);
    row.input.focus();
    row.input.select();
  }

  private bindGrip(grip: HTMLElement, id: string): void {
    grip.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      grip.setPointerCapture(e.pointerId);
      this.drag = { id, tag: `thmove-${Date.now()}` };
      setClass(this.rows.get(id)?.el ?? null, 'is-dragging', true);
    });
    grip.addEventListener('pointermove', (e) => {
      const d = this.drag;
      if (!d || d.id !== id) return;
      const r = this.el.getBoundingClientRect();
      const to = Math.max(0, Math.min((this.engine.movie?.tracks.length ?? 1) - 1, this.geo.laneAt(e.clientY - r.top)));
      const from = this.engine.movie?.tracks.findIndex((x) => x.id === id) ?? -1;
      if (from >= 0 && to !== from) this.engine.run('Move Track', (mv) => ops.moveTrack(mv, id, to), d.tag);
    });
    const done = (): void => {
      if (!this.drag) return;
      setClass(this.rows.get(this.drag.id)?.el ?? null, 'is-dragging', false);
      this.drag = null;
      this.engine.endGesture();
    };
    grip.addEventListener('pointerup', done);
    grip.addEventListener('pointercancel', done);
  }

  /** Moves and relabels the rows for the current movie and scroll. */
  patch(m: Movie): void {
    if (this.mode === 'off') return;
    const live = new Set<string>();
    const anySolo = m.tracks.some((t) => t.solo);
    m.tracks.forEach((t, i) => {
      live.add(t.id);
      let row = this.rows.get(t.id);
      if (!row) { row = this.make(m, t); this.rows.set(t.id, row); }
      const top = Math.round(this.geo.laneTop(i)), h = this.geo.blockH();
      const sound = hasSound(m, t), sel = this.engine.selection.track === t.id;
      // a folder's track carries its color as a band; a folded folder's tracks have no row
      const fo = t.folder ? m.folders?.find((x) => x.id === t.folder) : undefined;
      const fhl = fo ? fo.color ?? 'plain' : '';
      const shown = this.geo.shown ? this.geo.shown(i) : true;
      const key = `${top}|${h}|${t.name}|${t.hidden ? 1 : 0}|${t.locked ? 1 : 0}|${t.mute ? 1 : 0}|${t.solo ? 1 : 0}|${sound ? 1 : 0}|${sel ? 1 : 0}|${anySolo && !t.solo ? 1 : 0}|${fhl}|${shown ? 1 : 0}`;
      if (key === row.key) return;
      row.key = key;
      if ((row.el.dataset.fhl ?? '') !== fhl) { if (fhl) row.el.dataset.fhl = fhl; else delete row.el.dataset.fhl; }
      setHidden(row.el, !shown);
      row.el.style.transform = `translateY(${top}px)`;
      row.el.style.height = `${h}px`;
      setText(row.name, t.name);
      setTitle(row.name, t.name);
      setClass(row.el, 'is-hidden', t.hidden);
      setClass(row.el, 'is-locked', !!t.locked);
      setClass(row.el, 'is-selected', sel);
      setClass(row.eye, 'is-on', t.hidden);
      setGlyph(row.eye, t.hidden ? 'off' : 'on', t.hidden ? EYE_OFF : EYE);
      setTitle(row.eye, t.hidden ? 'Show track' : 'Hide track');
      setClass(row.lock, 'is-on', !!t.locked);
      setGlyph(row.lock, t.locked ? 'on' : 'off', t.locked ? LOCK : UNLOCK);
      setTitle(row.lock, t.locked ? 'Unlock track' : 'Lock track');
      // a track with a mute or solo set always shows it, so the state is never invisible
      setHidden(row.mute, !sound && !t.mute);
      setHidden(row.solo, !sound && !t.solo);
      setClass(row.el, 'is-muted', !!t.mute);
      setClass(row.el, 'is-solo', !!t.solo);
      setClass(row.el, 'is-quiet', anySolo && !t.solo && sound);
      setClass(row.mute, 'is-on', !!t.mute);
      setGlyph(row.mute, t.mute ? 'on' : 'off', t.mute ? SPEAKER_OFF : SPEAKER);
      setTitle(row.mute, t.mute ? 'Unmute track' : 'Mute track');
      setClass(row.solo, 'is-on', !!t.solo);
      setTitle(row.solo, t.solo ? 'Unsolo track' : 'Solo track');
    });
    // the layers of opened groups, under their group's track, named as in the Layers panel
    const h = this.geo.blockH();
    for (const n of this.geo.inner?.() ?? []) {
      const key0 = `in:${n.track.id}`;
      live.add(key0);
      let row = this.rows.get(key0);
      if (!row) { row = this.makeInner(n.track.id); this.rows.set(key0, row); }
      const tr = n.track, top = Math.round(n.y);
      const sel = !!groupCtx.picked && (layerPick.has(tr.id) || tr.content.some((c) => c.id === groupCtx.picked));
      const key = `${top}|${h}|${tr.name}|${tr.hidden ? 1 : 0}|${tr.locked ? 1 : 0}|${n.depth}|${sel ? 1 : 0}`;
      if (key === row.key) continue;
      row.key = key;
      row.el.style.transform = `translateY(${top}px)`;
      row.el.style.height = `${h}px`;
      row.el.style.setProperty('--fm-th-depth', String(n.depth));
      setText(row.name, tr.name);
      setTitle(row.name, tr.name);
      setClass(row.el, 'is-hidden', !!tr.hidden);
      setClass(row.el, 'is-locked', !!tr.locked);
      setClass(row.el, 'is-selected', sel);
      setClass(row.eye, 'is-on', !!tr.hidden);
      setGlyph(row.eye, tr.hidden ? 'off' : 'on', tr.hidden ? EYE_OFF : EYE);
      setTitle(row.eye, tr.hidden ? 'Show layer' : 'Hide layer');
      setClass(row.lock, 'is-on', !!tr.locked);
      setGlyph(row.lock, tr.locked ? 'on' : 'off', tr.locked ? LOCK : UNLOCK);
      setTitle(row.lock, tr.locked ? 'Unlock layer' : 'Lock layer');
    }
    // each layer folder's band: its fold, glyph and name, in its color
    for (const fr of this.geo.folders?.() ?? []) {
      const f = fr.folder, key0 = `fd:${f.id}`;
      live.add(key0);
      let row = this.rows.get(key0);
      if (!row) { row = this.makeFolder(f.id); this.rows.set(key0, row); }
      const top = Math.round(fr.y), hh = Math.round(fr.h);
      const key = `${top}|${hh}|${f.name}|${f.color ?? ''}|${fr.shut ? 1 : 0}`;
      if (key === row.key) continue;
      row.key = key;
      row.el.style.transform = `translateY(${top}px)`;
      row.el.style.height = `${hh}px`;
      setText(row.name, f.name);
      setTitle(row.name, f.name);
      const hl = f.color ?? '';
      if ((row.el.dataset.hl ?? '') !== hl) { if (hl) row.el.dataset.hl = hl; else delete row.el.dataset.hl; }
      setClass(row.el, 'is-shut', fr.shut);
      const fold = q<HTMLButtonElement>(row.el, '.fm-th-fold'), gi = q(row.el, '.fm-th-gicon');
      const st = fr.shut ? 'shut' : 'open';
      if (fold.dataset.state !== st) { fold.dataset.state = st; fold.innerHTML = icon(fr.shut ? 'chevronRight' : 'chevronDown', 12); gi.innerHTML = icon(fr.shut ? 'folder' : 'folderOpen', 12); }
      setTitle(fold, tx(fr.shut ? 'Show its layers' : 'Hide its layers'));
    }
    for (const [id, row] of this.rows) if (!live.has(id)) { row.el.remove(); this.rows.delete(id); }
    const st = `${this.width}`;
    if (st !== this.lastStyle) { this.lastStyle = st; for (const r of this.rows.values()) r.key = ''; }
  }
}
