import type { Engine } from '../engine/engine';
import * as keyOps from '../engine/key-ops';
import * as tops from '../engine/transform-ops';
import { animate, channelSpec, evalLane, hasKeyAt, kindSpec, laneChannels, laneOf, shownOf, storedOf } from '../engine/keys';
import type { KeyKind } from '../engine/types';
import { toast } from './toast';
import { binEntries } from '../engine/bin-ops';
import { groupCtx } from '../engine/group-ctx';
import { innerBase, ownerGroup, updateAny } from '../engine/group-inner-ops';
import { layerKind, setLayerHidden, trackById, type LayerKind } from '../engine/layer-ops';
import { openGroups } from './group-open';
import { findContent } from '../engine/transform';
import type { ButtonAction, Content, Movie, SymbolPlay, SymbolType, Track } from '../engine/types';
import { setButtonAction, setInstancePlay, symbolById } from '../engine/symbols';
import { markersOf } from '../engine/marker-ops';
import { stateFrames } from '../io/html-export';
import { tf } from './i18n-fill';
import { el, q, setClass, setHidden, setText } from './dom';
import { exposures, LIB_DRAG, libDrag } from './frames-grid';
import { blockOfLayer } from '../engine/span';
import { followPick } from './follow-pick';
import { vecObjects } from './vector-objects-state';
import { addObjLayer, assignRefs, itemRefsOn as itemsOn, itemRefsUnder, layerList, nextLayerName as nextObjName, objLayers, objRows, objState, patchObj, placeObj, refOf } from '../engine/vector-layers';
import { BASE_LAYER, drawingItems, vecIndexAt, withDoc } from '../engine/vector-doc';
import { srcFrame } from '../engine/retime';
import type { VecRef } from './vector-objects-state';

const BASE_OBJ = '';
import { onLanguage, t } from './i18n';
import { icon } from './icons';

const KIND_LABEL: Record<string, string> = {
  drawing: 'Drawing', flipbook: 'Flipbook', image: 'Picture', video: 'Video', audio: 'Sound', text: 'Text', group: 'Group',
  shape: 'Shape', solid: 'Solid', adjust: 'Adjustment', vector: 'Vector Drawing',
};

type Field = 'x' | 'y' | 'scaleX' | 'scaleY' | 'skewX' | 'skewY' | 'rotation' | 'opacity';

interface LibRow { key: string; kind: string; name: string; detail: string; target: string | null; img?: string | null; lib?: string; drag?: string }

/** What the Library and Objects tabs ask of the Frames interface: a saved item's menu, and using one. */
export interface DockHooks {
  libMenu(itemId: string, x: number, y: number): void;
  useItem(itemId: string): void;
  /** The menu of a Vector block's object layer or group (`obj`; '' is the base layer). */
  objMenu?(content: string, obj: string, x: number, y: number, group: boolean): void;
  /** The key picked in Channels or the Sequencer: its block and lane, so Properties shows that lane's values. */
  pickedKey?(): { id: string; kind: KeyKind } | null;
  /** True while Schematic is shown: Properties is read-only there. */
  readOnly?(): boolean;
}

/** What the Library asks of symbols (app/features/symbols.ts): placing one, its row menu and its picture. */
export interface DockSymbols {
  place(sid: string, client?: { x: number; y: number }): void;
  menu(sid: string, x: number, y: number): void;
  preview(sid: string): string | null;
  onPreview(fn: () => void): void;
}

export const SYMBOL_DRAG = 'application/x-formmorpheus-symbol';

const TYPE_LABEL: Record<SymbolType, string> = { graphic: 'Graphic', clip: 'Movie Clip', button: 'Button' };
const PLAY_LABEL: Array<[SymbolPlay, string]> = [['loop', 'Loop'], ['once', 'Play Once'], ['single', 'Single Frame']];

function eachContent(tracks: Track[], fn: (c: Content) => void): void {
  for (const tr of tracks) for (const c of tr.content) { fn(c); if (c.tracks.length) eachContent(c.tracks, fn); }
}

/** What the movie holds, by kind: its drawings and Flipbooks, its groups and characters, and its pictures, video, sound and fonts. */
export function libraryRows(m: Movie): { title: string; rows: LibRow[] }[] {
  // the groups the movie places itself; their inner parts belong to them and are counted, not listed
  const uses = new Map<string, Content[]>();
  eachContent(m.tracks, (c) => { if (c.symbol) uses.set(c.symbol.id, [...(uses.get(c.symbol.id) ?? []), c]); });
  const symbols: LibRow[] = (m.symbols ?? []).map((s) => {
    const n = uses.get(s.id)?.length ?? 0;
    return { key: s.id, kind: 'symbol', name: s.name, detail: `${t(TYPE_LABEL[s.type])} · ${n === 1 ? t('1 use') : t('{n} uses').replace('{n}', String(n))}`, target: uses.get(s.id)?.[0]?.id ?? null };
  });
  const groups: LibRow[] = [];
  for (const tr of m.tracks) for (const c of tr.content) {
    if (c.kind !== 'group' || c.symbol) continue;
    let parts = 0;
    eachContent(c.tracks, () => { parts++; });
    const what = c.character ? t('Character') : t('Group');
    groups.push({ key: c.id, kind: c.character ? 'character' : 'group', name: c.name, detail: `${what} · ${t('{n} parts').replace('{n}', String(parts))} · ${tf('frame {n}', { n: c.start + 1 })}`, target: c.id, drag: `use:${c.id}` });
  }
  const drawings: LibRow[] = [];
  const media: LibRow[] = [];
  // a symbol's drawings are listed once, as the symbol, not once in each instance
  const outsideSymbols = (tracks: Track[], fn: (c: Content) => void): void => {
    for (const tr of tracks) for (const c of tr.content) { fn(c); if (c.tracks.length && !c.symbol) outsideSymbols(c.tracks, fn); }
  };
  outsideSymbols(m.tracks, (c) => {
    if (c.kind !== 'vector' || !c.vec) return;
    const n = c.vec.frames.length;
    drawings.push({ key: c.id, kind: 'vector', name: c.name, detail: `${n === 1 ? t('1 drawing') : t('{n} drawings').replace('{n}', String(n))} · ${tf('frame {n}', { n: c.start + 1 })}`, target: c.id, drag: `use:${c.id}` });
  });
  for (const e of binEntries(m)) {
    // a picture, video or sound file drops as a new block of it; a painted drawing as a copy of its block
    const drag = e.kind === 'drawing' ? (e.uses[0] ? `use:${e.uses[0].id}` : undefined) : e.kind === 'font' ? undefined : `asset:${e.key}`;
    const row: LibRow = { key: e.key, kind: e.kind, name: e.name, detail: e.uses.length === 1 ? t('1 use') : t('{n} uses').replace('{n}', String(e.uses.length)), target: e.uses[0]?.id ?? null, drag };
    (e.kind === 'drawing' ? drawings : media).push(row);
  }
  const saved = m.library ?? [];
  const actions: LibRow[] = saved.filter((x) => x.kind === 'action').map((x) => ({
    key: x.id, kind: 'action', lib: x.id, target: null, name: x.name,
    detail: x.kind === 'action' ? `${t('Action')} · ${t('{n} frames').replace('{n}', String(x.length + 1))}` : '',
  }));
  const keptDrawings: LibRow[] = saved.filter((x) => x.kind === 'drawing').map((x) => ({
    key: x.id, kind: 'saved', lib: x.id, target: null, name: x.name,
    detail: x.kind === 'drawing' ? t(KIND_LABEL[x.content.kind] ?? x.content.kind) : '',
  }));
  const clips: LibRow[] = saved.filter((x) => x.kind === 'clip').map((x) => ({
    key: x.id, kind: 'clip', lib: x.id, target: null, name: x.name,
    detail: x.kind === 'clip' ? `${t(KIND_LABEL[x.content.kind] ?? x.content.kind)} · ${t('{n} frames').replace('{n}', String(x.content.duration))}` : '',
  }));
  return [
    { title: t('Actions'), rows: actions },
    { title: t('Clips'), rows: clips },
    { title: t('Saved Drawings'), rows: keptDrawings },
    { title: t('Symbols'), rows: symbols },
    { title: t('Drawings and Flipbooks'), rows: drawings },
    { title: t('Groups and Characters'), rows: groups },
    { title: t('Media'), rows: media },
  ].filter((s) => s.rows.length);
}

/** The glyph of a group's own layer in Objects, by what it holds (as in the Layers panel). */
const KIND_LAYER_ICON: Record<LayerKind, string> = {
  empty: 'layers', vector: 'penTool', fbf: 'paintbrush', drawing: 'brush', image: 'image', video: 'film', sound: 'play',
  text: 'typeTool', shape: 'shape', group: 'folder', character: 'folderOpen', symbol: 'smartObject', mixed: 'layers',
};

/** Layer `t` holds block `id`, on it or inside a group on it. */
const holds = (t: Track, id: string): boolean => t.content.some((c) => c.id === id || (c.kind === 'group' && c.tracks.some((x) => holds(x, id))));

const ROW_ICON: Record<string, string> = { action: 'keyframe', saved: 'save', clip: 'film', symbol: 'smartObject', vector: 'penTool', drawing: 'brush', group: 'folder', character: 'folderOpen', image: 'image', video: 'film', audio: 'play', font: 'charA' };

/**
 * The Frames interface's right column: Properties (the picked block's place, size, turn and opacity at the Playhead,
 * or the movie's settings when nothing is picked) and Library (what the movie holds). A value typed on a block that
 * has Move and Scale keys sets a key at the Playhead, as dragging it on the Stage does; otherwise it sets the block's
 * resting place.
 */
export class FramesDock {
  readonly root: HTMLElement;
  private readonly props: HTMLElement;
  private readonly lib: HTMLElement;
  private readonly fields = new Map<Field, HTMLInputElement>();
  private readonly nameInput: HTMLInputElement;
  private queued = 0;
  private libSig = '';
  private objSig = '';
  private readonly objs: HTMLElement;
  hooks: DockHooks | null = null;

  constructor(private readonly engine: Engine, private readonly symbols: DockSymbols | null = null) {
    this.root = el(`<aside class="fm-fr-dock">
<div class="fm-fr-tabs" role="tablist">
<button class="fm-fr-tab is-on" type="button" role="tab" data-tab="props">${t('Properties')}</button>
<button class="fm-fr-tab" type="button" role="tab" data-tab="objs">${t('Objects')}</button>
<button class="fm-fr-tab" type="button" role="tab" data-tab="lib">${t('Library')}</button>
<button class="fm-fr-fold" type="button" data-fold="props" aria-expanded="true" title="${t('Collapse Properties')}" aria-label="${t('Collapse Properties')}">${icon('chevronDown', 14)}</button>
</div>
<div class="fm-fr-pane" data-pane="objs" hidden>
<p class="fm-fr-k" data-v="objtrack"></p>
<div class="fm-fr-objbar" role="toolbar" aria-label="${t('Object layers')}" hidden>
<button class="fm-fr-txt" type="button" data-cmd="vobj-new-layer" title="${t('New Object Layer')}">${icon('add', 13)}${t('Layer')}</button>
<button class="fm-fr-txt" type="button" data-cmd="vobj-delete-picked" title="${t('Delete Picked Objects')}">${icon('delete', 13)}${t('Delete')}</button>
</div>
<div class="fm-fr-objs"></div>
</div>
<div class="fm-fr-pane" data-pane="props">
<p class="fm-fr-note fm-fr-ro" hidden>${t('Properties are read-only in Schematic, where keys do not show. Pick Channels or the Sequencer to change values.')}</p>
<div class="fm-fr-lane" hidden>
<p class="fm-fr-k" data-v="lanekind"></p>
<p class="fm-fr-note" data-v="lanewhere"></p>
<div class="fm-fr-two fm-fr-lanerows"></div>
</div>
<div class="fm-fr-empty">
<p class="fm-fr-k">${t('Movie')}</p>
<dl class="fm-fr-dl"><dt>${t('Size')}</dt><dd data-v="size"></dd><dt>${t('Frame rate')}</dt><dd data-v="fps"></dd><dt>${t('Length')}</dt><dd data-v="len"></dd></dl>
<button class="cv-btn fm-fr-wide" type="button" data-cmd="movie-settings">${t('Movie Settings...')}</button>
<p class="fm-fr-note">${t('Pick a block on the Stage or in the frame grid to see its properties.')}</p>
</div>
<div class="fm-fr-block">
<p class="fm-fr-k" data-v="kind"></p>
<label class="fm-fr-field fm-fr-full"><span>${t('Name')}</span><input class="fm-fr-in" data-f="name" type="text" maxlength="80"></label>
<div class="fm-fr-two">
<label class="fm-fr-field"><span>X</span><input class="fm-fr-in" data-f="x" type="number" step="1"></label>
<label class="fm-fr-field"><span>Y</span><input class="fm-fr-in" data-f="y" type="number" step="1"></label>
<label class="fm-fr-field"><span>${t('Scale X')} %</span><input class="fm-fr-in" data-f="scaleX" type="number" step="1"></label>
<label class="fm-fr-field"><span>${t('Scale Y')} %</span><input class="fm-fr-in" data-f="scaleY" type="number" step="1"></label>
<label class="fm-fr-field"><span>${t('Skew X')}</span><input class="fm-fr-in" data-f="skewX" type="number" step="0.5" min="-85" max="85"></label>
<label class="fm-fr-field"><span>${t('Skew Y')}</span><input class="fm-fr-in" data-f="skewY" type="number" step="0.5" min="-85" max="85"></label>
<label class="fm-fr-field"><span>${t('Rotation')}</span><input class="fm-fr-in" data-f="rotation" type="number" step="0.5"></label>
<label class="fm-fr-field"><span>${t('Opacity')} %</span><input class="fm-fr-in" data-f="opacity" type="number" step="1" min="0" max="100"></label>
</div>
<dl class="fm-fr-dl"><dt>${t('Starts at frame')}</dt><dd data-v="start"></dd><dt>${t('Length')}</dt><dd data-v="dur"></dd></dl>
<p class="fm-fr-note" data-v="keyed"></p>
<div class="fm-fr-sym" hidden>
<p class="fm-fr-k">${t('Symbol')}</p>
<dl class="fm-fr-dl"><dt>${t('Symbol')}</dt><dd data-v="sym"></dd><dt>${t('Type')}</dt><dd data-v="symtype"></dd><dt>${t('Frame labels')}</dt><dd data-v="labels"></dd></dl>
<div class="fm-fr-two fm-fr-symplay">
<label class="fm-fr-field"><span>${t('Play')}</span><select class="fm-fr-in" data-f="play">${PLAY_LABEL.map(([v, l]) => `<option value="${v}">${t(l)}</option>`).join('')}</select></label>
<label class="fm-fr-field"><span>${t('First frame')}</span><input class="fm-fr-in" data-f="first" type="number" step="1" min="1"></label>
</div>
<div class="fm-fr-symclick">
<label class="fm-fr-field fm-fr-full"><span>${t('Shows')}</span><select class="fm-fr-in" data-f="state">${['Up', 'Over', 'Down', 'Hit'].map((s, i) => `<option value="${i}">${s}</option>`).join('')}</select></label>
<label class="fm-fr-field fm-fr-full"><span>${t('On click')}</span><select class="fm-fr-in" data-f="click"></select></label>
<label class="fm-fr-field fm-fr-full" data-v="urlrow"><span>${t('Web address')}</span><input class="fm-fr-in" data-f="url" type="url" placeholder="https://" spellcheck="false"></label>
</div>
<button class="cv-btn fm-fr-wide" type="button" data-cmd="symbol-edit">${t('Edit Symbol in Place')}</button>
</div>
</div>
</div>
<div class="fm-fr-pane" data-pane="lib" hidden>
<div class="fm-fr-libbar">
<button class="cv-btn" type="button" data-cmd="lib-save-action">${t('Save Action')}</button>
<button class="cv-btn" type="button" data-cmd="lib-save-drawing">${t('Save Drawing')}</button>
<button class="cv-btn" type="button" data-cmd="lib-save-clip">${t('Save Clip')}</button>
</div>
<div class="fm-fr-lib"></div>
</div>
</aside>`);
    this.props = q(this.root, '[data-pane="props"]');
    onLanguage(() => this.schedule());
    this.lib = q(this.root, '.fm-fr-lib');
    this.nameInput = q<HTMLInputElement>(this.root, '[data-f="name"]');
    for (const f of ['x', 'y', 'scaleX', 'scaleY', 'skewX', 'skewY', 'rotation', 'opacity'] as Field[]) {
      const input = q<HTMLInputElement>(this.root, `[data-f="${f}"]`);
      this.fields.set(f, input);
      input.addEventListener('change', () => this.write(f, Number(input.value)));
      this.scrubbers.set(input, (v, merge) => this.write(f, v, merge));
      const key = this.keyButton();
      key.addEventListener('click', (e) => { e.preventDefault(); this.toggleFieldKey(f); });
      input.after(key);
      this.fieldKeys.set(f, key);
    }
    this.props.addEventListener('pointerdown', (e) => this.scrubDown(e));
    this.laneRows = q(this.root, '.fm-fr-lanerows');
    this.nameInput.addEventListener('change', () => {
      const c = this.current()?.c;
      if (c && this.nameInput.value.trim()) this.engine.run('Rename', (m) => updateAny(m, c.id, (cc) => ({ ...cc, name: this.nameInput.value })));
    });
    const foldBtn = q<HTMLButtonElement>(this.root, '[data-fold="props"]');
    const foldProps = (on: boolean): void => {
      this.root.classList.toggle('is-props-folded', on);
      const word = t(on ? 'Expand Properties' : 'Collapse Properties');
      foldBtn.title = word;
      foldBtn.setAttribute('aria-label', word);
      foldBtn.setAttribute('aria-expanded', String(!on));
      foldBtn.innerHTML = icon(on ? 'chevronRight' : 'chevronDown', 14);
    };
    try { if (localStorage.getItem('formmorpheus.frames.propsFolded') === '1') foldProps(true); } catch { /* open */ }
    foldBtn.addEventListener('click', () => {
      const on = !this.root.classList.contains('is-props-folded');
      foldProps(on);
      try { localStorage.setItem('formmorpheus.frames.propsFolded', on ? '1' : '0'); } catch { /* not kept */ }
    });
    q(this.root, '.fm-fr-tabs').addEventListener('click', (e) => {
      if ((e.target as HTMLElement).closest('[data-fold]')) return;
      const tab = (e.target as HTMLElement).closest<HTMLElement>('[data-tab]')?.dataset.tab;
      if (tab && this.root.classList.contains('is-props-folded')) foldBtn.click();
      if (tab) this.showTab(tab === 'lib' || tab === 'objs' ? tab : 'props');
    });
    this.objs = q(this.root, '.fm-fr-objs');
    q(this.root, '[data-pane="objs"]').addEventListener('click', (e) => this.objClick(e));
    this.objs.addEventListener('keydown', (e) => {
      if ((e.key === 'Enter' || e.key === ' ') && (e.target as HTMLElement).matches('[data-row]')) { e.preventDefault(); (e.target as HTMLElement).click(); }
    });
    openGroups.on(() => { const m = this.engine.movie; if (m && !q(this.root, '[data-pane="objs"]').hidden) this.patchObjs(m); });
    vecObjects.on(() => { const m = this.engine.movie; if (m && !q(this.root, '[data-pane="objs"]').hidden) this.patchObjs(m); });
    this.objs.addEventListener('dblclick', (e) => this.objDouble(e));
    this.objs.addEventListener('pointerdown', (e) => this.objDragStart(e));
    this.objs.addEventListener('contextmenu', (e) => {
      const r = (e.target as HTMLElement).closest<HTMLElement>('[data-obj]');
      if (!r || !this.hooks?.objMenu) return;
      e.preventDefault();
      this.hooks.objMenu(r.dataset.row ?? '', r.dataset.obj ?? '', e.clientX, e.clientY, r.classList.contains('is-grp'));
    });
    this.lib.addEventListener('click', (e) => {
      const id = (e.target as HTMLElement).closest<HTMLElement>('[data-target]')?.dataset.target;
      if (id) this.engine.select([id]);
    });
    const libRow = (e: Event): HTMLElement | null => (e.target as HTMLElement).closest<HTMLElement>('[data-lib]');
    this.lib.addEventListener('dblclick', (e) => { const r = libRow(e); if (r?.dataset.lib) this.hooks?.useItem(r.dataset.lib); });
    this.lib.addEventListener('contextmenu', (e) => {
      const r = libRow(e);
      if (!r?.dataset.lib || !this.hooks) return;
      e.preventDefault();
      this.hooks.libMenu(r.dataset.lib, e.clientX, e.clientY);
    });
    const symRow = (e: Event): HTMLElement | null => (e.target as HTMLElement).closest<HTMLElement>('[data-sid]');
    this.lib.addEventListener('dblclick', (e) => { const r = symRow(e); if (r?.dataset.sid) this.symbols?.place(r.dataset.sid); });
    this.lib.addEventListener('contextmenu', (e) => {
      const r = symRow(e);
      if (!r?.dataset.sid || !this.symbols) return;
      e.preventDefault();
      this.symbols.menu(r.dataset.sid, e.clientX, e.clientY);
    });
    // every row can be dragged: a saved item, a symbol (onto the Stage or a layer), a block of the movie (a copy) or a file
    this.lib.addEventListener('dragstart', (e) => {
      const l = libRow(e);
      const raw = l?.dataset.lib ?? (e.target as HTMLElement).closest<HTMLElement>('[data-drag]')?.dataset.drag ?? null;
      const r = symRow(e);
      if (!e.dataTransfer) return;
      if (r?.dataset.sid) {
        e.dataTransfer.setData(SYMBOL_DRAG, r.dataset.sid);
        e.dataTransfer.setData(LIB_DRAG, `sym:${r.dataset.sid}`);
        libDrag.raw = `sym:${r.dataset.sid}`;
      } else if (raw) {
        e.dataTransfer.setData(LIB_DRAG, raw);
        libDrag.raw = raw;
      } else return;
      e.dataTransfer.effectAllowed = 'copy';
    });
    this.lib.addEventListener('dragend', () => { libDrag.raw = null; });
    this.symbols?.onPreview(() => this.schedule());
    const playSel = q<HTMLSelectElement>(this.root, '[data-f="play"]');
    const firstIn = q<HTMLInputElement>(this.root, '[data-f="first"]');
    playSel.addEventListener('change', () => {
      const c = this.engine.selected[0];
      if (c?.symbol) this.engine.run('Symbol Play', (m) => setInstancePlay(m, c.id, playSel.value as SymbolPlay));
    });
    const clickSel = q<HTMLSelectElement>(this.root, '[data-f="click"]');
    const urlIn = q<HTMLInputElement>(this.root, '[data-f="url"]');
    const action = (): ButtonAction | null => {
      const v = clickSel.value;
      if (v === 'url') return /^https?:\/\//i.test(urlIn.value.trim()) ? { kind: 'url', href: urlIn.value.trim() } : null;
      if (v.startsWith('goto:')) return { kind: 'goto', marker: v.slice(5) };
      return null;
    };
    const writeAction = (): void => {
      const c = this.engine.selected[0];
      if (!c?.symbol) return;
      // a link waits for its address before it is kept
      if (clickSel.value === 'url' && !action()) { this.urlPending = c.id; setHidden(q(this.root, '[data-v="urlrow"]'), false); urlIn.focus(); return; }
      this.urlPending = null;
      this.engine.run('Button Action', (m) => setButtonAction(m, c.id, action()));
    };
    clickSel.addEventListener('change', writeAction);
    const stateSel = q<HTMLSelectElement>(this.root, '[data-f="state"]');
    stateSel.addEventListener('change', () => {
      const c = this.engine.selected[0], m = this.engine.movie;
      const def = c?.symbol && m ? symbolById(m, c.symbol.id) : null;
      if (c && def) this.engine.run('Button State', (mm) => setInstancePlay(mm, c.id, 'single', stateFrames(def)[Number(stateSel.value)] ?? 0));
    });
    urlIn.addEventListener('change', writeAction);
    firstIn.addEventListener('change', () => {
      const c = this.engine.selected[0];
      const v = Number(firstIn.value);
      if (c?.symbol && Number.isFinite(v)) this.engine.run('Symbol First Frame', (m) => setInstancePlay(m, c.id, c.symbol?.play ?? 'loop', v - 1));
    });
    for (const ev of ['movie', 'selection', 'time', 'projects', 'mode'] as const) engine.on(ev, () => this.schedule());
  }

  showTab(tab: 'props' | 'objs' | 'lib'): void {
    for (const b of Array.from(this.root.querySelectorAll<HTMLElement>('.fm-fr-tab'))) b.classList.toggle('is-on', b.dataset.tab === tab);
    setHidden(this.props, tab !== 'props');
    setHidden(q(this.root, '[data-pane="objs"]'), tab !== 'objs');
    setHidden(q(this.root, '[data-pane="lib"]'), tab !== 'lib');
    this.schedule();
  }

  schedule(): void {
    if (this.queued || this.root.offsetParent === null) return;
    this.queued = requestAnimationFrame(() => { this.queued = 0; this.patch(); });
  }

  /** What Properties shows: the part picked inside a group (from the layer tree or the Stage), else the picked block; with where its tracks start. */
  private current(): { c: Content; base: number } | null {
    const m = this.engine.movie;
    if (!m) return null;
    const inner = groupCtx.picked ? findContent(m, groupCtx.picked) : null;
    if (inner) return { c: inner, base: innerBase(m.tracks, inner.id) };
    const c = this.engine.selected[0];
    return c ? { c, base: 0 } : null;
  }

  private write(f: Field, v: number, merge: string | null = null): void {
    const cur = this.current();
    if (!cur || !Number.isFinite(v)) return;
    const c = cur.c;
    if (f === 'opacity') { this.engine.run('Opacity', (m) => updateAny(m, c.id, (cc) => ({ ...cc, opacity: Math.max(0, Math.min(100, v)) / 100 })), merge); return; }
    const local = this.engine.frame - cur.base - c.start;
    // the skew is held short of 90 degrees, where the picture would fold to a line
    const val = f === 'skewX' || f === 'skewY' ? Math.max(-85, Math.min(85, v)) : v;
    this.engine.run(t('Move'), (m) => updateAny(m, c.id, (cc) => {
      const inBlock = local >= 0 && local < cc.duration;
      const keyed = cc.keys.some((l) => l.kind === 'move') && inBlock;
      const kx = cc.transform.stretchX ?? 1, ky = cc.transform.stretchY ?? 1;
      // a scale typed in is the whole shown scale; the keys hold it without the stretch, which multiplies them
      const keyVal = (): Record<string, number> => f === 'scaleX' ? { scaleX: val / 100 / kx } : f === 'scaleY' ? { scaleY: val / 100 / ky } : { [f]: val };
      // Compose moves, scales, skews or turns the whole motion, as a drag of the box there does
      if (keyed && this.engine.mode === 'compose') return keyOps.composeMotion(cc, local, keyVal());
      if (keyed) return keyOps.setKeys(cc, 'move', local, keyVal());
      // Keyframe and Perform on a block without Move keys: the first value starts them at the Playhead with the whole
      // pose as it shows, as a drag on the Stage does, so a second value at another frame animates between the two
      if (inBlock && this.engine.mode !== 'compose') {
        const now = animate(cc, local);
        return keyOps.setKeys(cc, 'move', local, { x: now.x, y: now.y, scaleX: now.scaleX / kx, scaleY: now.scaleY / ky, rotation: now.rotation, ...keyVal() });
      }
      if (f === 'scaleX' || f === 'scaleY') {
        // unkeyed: Scale follows X and the stretch carries what Y has of its own
        const now = animate(cc, local);
        const sx = f === 'scaleX' ? val / 100 : now.scaleX, sy = f === 'scaleY' ? val / 100 : now.scaleY;
        if (!sx) return cc;
        return { ...cc, transform: tops.withStretch({ ...cc.transform, scale: sx }, 1, sy / sx) };
      }
      return { ...cc, transform: { ...cc.transform, [f]: val } };
    }), merge);
  }

  /** Each number field's live writer for a drag on its label (one Undo step per drag, by the merge key). */
  private readonly scrubbers = new WeakMap<HTMLInputElement, (v: number, merge: string) => void>();
  private readonly fieldKeys = new Map<Field, HTMLButtonElement>();
  private laneRows!: HTMLElement;
  private laneSig = '';
  private laneAt: { id: string; kind: KeyKind; base: number } | null = null;
  private scrub: { input: HTMLInputElement; x: number; v: number; step: number; min: number; max: number; pointer: number; merge: string; moved: boolean } | null = null;

  private keyButton(): HTMLButtonElement {
    const b = el<HTMLButtonElement>(`<button class="fm-fr-key" type="button" aria-pressed="false"><svg viewBox="0 0 12 12" width="11" height="11" aria-hidden="true"><path d="M6 1.2 10.8 6 6 10.8 1.2 6z" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/></svg></button>`);
    b.title = t('Key at the Playhead: filled when this value has a key here; click to add or remove it');
    b.setAttribute('aria-label', t('Key at the Playhead'));
    return b;
  }

  private markKey(b: HTMLButtonElement, on: boolean): void {
    setClass(b, 'is-on', on);
    if (b.getAttribute('aria-pressed') !== String(on)) b.setAttribute('aria-pressed', String(on));
  }

  /** The lane and channel a Properties field keys: Move for place, size, slant and turn, Opacity for opacity. */
  private static fieldLane(f: Field): { kind: KeyKind; ch: string } { return f === 'opacity' ? { kind: 'opacity', ch: 'amount' } : { kind: 'move', ch: f }; }

  /** Adds a key at the Playhead holding the field's value there, or takes the key that is there out. */
  private toggleFieldKey(f: Field): void {
    const cur = this.current();
    if (!cur || this.hooks?.readOnly?.()) return;
    const { kind, ch } = FramesDock.fieldLane(f);
    const local = this.engine.frame - cur.base - cur.c.start;
    if (local < 0 || local >= cur.c.duration) { toast(t('Move the Playhead into the block to key it.'), 'info', { ms: 1800 }); return; }
    this.toggleKey(cur.c.id, kind, ch, local, (cc) => {
      if (kind === 'opacity') { const lane = laneOf(cc, 'opacity'); return lane ? evalLane(cc, lane, local).amount ?? 1 : 1; }
      const a = animate(cc, local);
      return f === 'scaleX' ? a.scaleX / (cc.transform.stretchX ?? 1) : f === 'scaleY' ? a.scaleY / (cc.transform.stretchY ?? 1) : a[f] ?? 0;
    });
  }

  private toggleKey(id: string, kind: KeyKind, ch: string, local: number, now: (c: Content) => number): void {
    const m = this.engine.movie, c = m ? findContent(m, id) : null;
    if (!c) return;
    const lane = laneOf(c, kind);
    const on = !!lane && hasKeyAt(lane, local, ch);
    const label = on ? 'Remove Keyframe' : 'Insert Keyframe';
    this.engine.run(label, (mv) => updateAny(mv, id, (cc) => (on ? keyOps.deleteKey(cc, kind, local, ch) : keyOps.setKeys(cc, kind, local, { [ch]: now(cc) }))));
  }

  /**
   * The picked key's lane (an effect, a filter, opacity; Move keys are the block's own fields): its channels as rows,
   * made again only when the lane or its channels change, the values and key marks written in place.
   */
  private patchLane(m: Movie, cur: { c: Content; base: number } | null): boolean {
    const box = q(this.root, '.fm-fr-lane');
    const pk = this.hooks?.pickedKey?.() ?? null;
    const lane = pk && cur && pk.id === cur.c.id && pk.kind !== 'move' ? laneOf(cur.c, pk.kind) : null;
    if (!lane || !cur || !pk) { setHidden(box, true); this.laneAt = null; return false; }
    setHidden(box, false);
    const c = cur.c, local = Math.max(0, Math.min(c.duration - 1, this.engine.frame - cur.base - c.start));
    this.laneAt = { id: c.id, kind: pk.kind, base: cur.base };
    const specs = laneChannels(lane);
    const sig = JSON.stringify([c.id, pk.kind, specs.map((s) => s.id)]);
    if (sig !== this.laneSig) {
      this.laneSig = sig;
      setText(q(box, '[data-v="lanekind"]'), t(kindSpec(pk.kind).label));
      const frag = document.createDocumentFragment();
      for (const s of specs) {
        const row = el(`<label class="fm-fr-field"><span class="fm-fr-scrub"></span><input class="fm-fr-in" type="number"></label>`);
        setText(q(row, 'span'), t(s.label));
        const input = q<HTMLInputElement>(row, 'input');
        input.dataset.ch = s.id;
        input.step = String(s.step * s.display);
        input.min = String(shownOf(s, s.min));
        input.max = String(shownOf(s, s.max));
        input.addEventListener('change', () => this.writeLane(s.id, Number(input.value)));
        this.scrubbers.set(input, (v, merge) => this.writeLane(s.id, v, merge));
        const key = this.keyButton();
        key.dataset.ch = s.id;
        key.addEventListener('click', (e) => {
          e.preventDefault();
          const at = this.laneAt, mm = this.engine.movie, cc = at && mm ? findContent(mm, at.id) : null;
          if (!at || !cc || this.hooks?.readOnly?.()) return;
          const l = Math.max(0, Math.min(cc.duration - 1, this.engine.frame - at.base - cc.start));
          this.toggleKey(at.id, at.kind, s.id, l, (x) => { const ln = laneOf(x, at.kind); return ln ? evalLane(x, ln, l)[s.id] ?? s.def : s.def; });
        });
        input.after(key);
        frag.appendChild(row);
      }
      this.laneRows.replaceChildren(frag);
    }
    const vals = evalLane(c, lane, local);
    for (const input of Array.from(this.laneRows.querySelectorAll<HTMLInputElement>('input[data-ch]'))) {
      const s = specs.find((x) => x.id === input.dataset.ch);
      if (s) this.put(input, String(Math.round(shownOf(s, vals[s.id] ?? s.def) * 1000) / 1000));
    }
    for (const key of Array.from(this.laneRows.querySelectorAll<HTMLButtonElement>('.fm-fr-key'))) this.markKey(key, hasKeyAt(lane, local, key.dataset.ch ?? ''));
    setText(q(box, '[data-v="lanewhere"]'), tf('{name}, frame {n}', { name: c.name, n: String(cur.base + c.start + local + 1) }));
    return true;
  }

  /** A value typed or dragged in a lane row: a key at the Playhead, as the Action menu's card writes it. */
  private writeLane(ch: string, shown: number, merge: string | null = null): void {
    const at = this.laneAt, m = this.engine.movie, c = at && m ? findContent(m, at.id) : null;
    if (!at || !c || !Number.isFinite(shown) || this.hooks?.readOnly?.()) return;
    const spec = channelSpec(at.kind, ch);
    if (!spec) return;
    const v = Math.max(spec.min, Math.min(spec.max, storedOf(spec, shown)));
    const local = Math.max(0, Math.min(c.duration - 1, this.engine.frame - at.base - c.start));
    this.engine.run(t(kindSpec(at.kind).label), (mv) => updateAny(mv, at.id, (cc) => keyOps.setKeys(cc, at.kind, local, { [ch]: v })), merge);
  }

  /** A press on a number field's label starts a drag that changes the value: right to raise, left to lower, Shift ten times faster. */
  private scrubDown(e: PointerEvent): void {
    const label = (e.target as HTMLElement).closest<HTMLElement>('.fm-fr-field > span:first-child');
    const input = label?.parentElement?.querySelector<HTMLInputElement>('input[type="number"]');
    if (!label || !input || e.button !== 0 || !this.scrubbers.has(input) || this.hooks?.readOnly?.()) return;
    e.preventDefault();
    const num = (s: string, d: number): number => (s === '' || !Number.isFinite(Number(s)) ? d : Number(s));
    this.scrub = { input, x: e.clientX, v: num(input.value, 0), step: num(input.step, 1) || 1, min: num(input.min, -Infinity), max: num(input.max, Infinity), pointer: e.pointerId, merge: `prop-scrub-${Date.now()}`, moved: false };
    try { label.setPointerCapture(e.pointerId); } catch { /* the window listeners still see it */ }
    const move = (ev: PointerEvent): void => {
      const s = this.scrub;
      if (!s || ev.pointerId !== s.pointer) return;
      const steps = Math.round((ev.clientX - s.x) / 3) * (ev.shiftKey ? 10 : 1);
      if (!steps && !s.moved) return;
      s.moved = true;
      const v = Math.max(s.min, Math.min(s.max, Math.round((s.v + steps * s.step) * 1000) / 1000));
      if (s.input.value !== String(v)) { s.input.value = String(v); this.scrubbers.get(s.input)?.(v, s.merge); }
    };
    // a label's click would focus its field, and a focused field is never written by the panel: a drag leaves it unfocused
    label.addEventListener('click', (ev) => ev.preventDefault(), { once: true, capture: true });
    const up = (ev: PointerEvent): void => {
      if (!this.scrub || ev.pointerId !== this.scrub.pointer) return;
      if (!this.scrub.moved) { this.scrub = null; window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); input.focus(); return; }
      this.scrub = null;
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      this.engine.endGesture();
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  }

  private put(input: HTMLInputElement, value: string): void {
    if (document.activeElement !== input && input.value !== value) input.value = value;
  }

  private patch(): void {
    const m = this.engine.movie;
    if (!m) return;
    const cur = this.current();
    const c = cur?.c ?? null, base = cur?.base ?? 0;
    // read-only in Schematic; a picked key's lane (not Move) takes the block's place
    const ro = !!this.hooks?.readOnly?.();
    setHidden(q(this.root, '.fm-fr-ro'), !ro);
    setClass(this.props, 'is-ro', ro);
    if (this.props.inert !== ro) this.props.inert = ro;
    const lane = this.patchLane(m, cur);
    setHidden(q(this.root, '.fm-fr-empty'), !!c);
    setHidden(q(this.root, '.fm-fr-block'), !c || lane);
    setText(q(this.root, '[data-v="size"]'), `${m.width} × ${m.height}`);
    setText(q(this.root, '[data-v="fps"]'), `${m.fps} ${t('fps')}`);
    setText(q(this.root, '[data-v="len"]'), t('{n} frames').replace('{n}', String(m.duration)));
    if (c) {
      const local = Math.max(0, Math.min(c.duration - 1, this.engine.frame - base - c.start));
      const a = animate(c, local);
      setText(q(this.root, '[data-v="kind"]'), t(c.character ? 'Character' : KIND_LABEL[c.kind] ?? c.kind));
      this.put(this.nameInput, c.name);
      this.put(this.fields.get('x') as HTMLInputElement, String(Math.round(a.x * 10) / 10));
      this.put(this.fields.get('y') as HTMLInputElement, String(Math.round(a.y * 10) / 10));
      this.put(this.fields.get('scaleX') as HTMLInputElement, String(Math.round(a.scaleX * 1000) / 10));
      this.put(this.fields.get('scaleY') as HTMLInputElement, String(Math.round(a.scaleY * 1000) / 10));
      this.put(this.fields.get('skewX') as HTMLInputElement, String(Math.round((a.skewX ?? 0) * 10) / 10));
      this.put(this.fields.get('skewY') as HTMLInputElement, String(Math.round((a.skewY ?? 0) * 10) / 10));
      this.put(this.fields.get('rotation') as HTMLInputElement, String(Math.round(a.rotation * 10) / 10));
      this.put(this.fields.get('opacity') as HTMLInputElement, String(Math.round(c.opacity * 100)));
      for (const [f, key] of this.fieldKeys) {
        const { kind, ch } = FramesDock.fieldLane(f);
        const ln = laneOf(c, kind);
        this.markKey(key, !!ln && hasKeyAt(ln, this.engine.frame - base - c.start, ch));
      }
      setText(q(this.root, '[data-v="start"]'), String(base + c.start + 1));
      setText(q(this.root, '[data-v="dur"]'), t('{n} frames').replace('{n}', String(c.duration)));
      setText(q(this.root, '[data-v="keyed"]'), !c.keys.some((l) => l.kind === 'move') ? ''
        : this.engine.mode === 'compose' ? t('This block has keyframes: in Compose a value you type moves, scales or turns its whole motion.')
          : t('This block has keyframes: a value you type sets a key at the Playhead.'));
      const def = c.symbol ? symbolById(m, c.symbol.id) : null;
      setHidden(q(this.root, '.fm-fr-sym'), !def);
      if (def && c.symbol) {
        setText(q(this.root, '[data-v="kind"]'), t('Instance'));
        setText(q(this.root, '[data-v="sym"]'), def.name);
        setText(q(this.root, '[data-v="symtype"]'), t(TYPE_LABEL[def.type]));
        setText(q(this.root, '[data-v="labels"]'), (def.labels ?? []).map((l) => `${l.frame + 1} ${l.name}`).join(', ') || t('None'));
        setHidden(q(this.root, '.fm-fr-symplay'), def.type !== 'graphic');
        const sel = q<HTMLSelectElement>(this.root, '[data-f="play"]');
        if (document.activeElement !== sel && sel.value !== c.symbol.play) sel.value = c.symbol.play;
        this.put(q<HTMLInputElement>(this.root, '[data-f="first"]'), String(c.offset + 1));
        setHidden(q(this.root, '.fm-fr-symclick'), def.type !== 'button');
        if (def.type === 'button') this.patchClick(m, c);
      }
    }
    if (!q(this.root, '[data-pane="lib"]').hidden) this.patchLib(m);
    if (!q(this.root, '[data-pane="objs"]').hidden) this.patchObjs(m);
  }

  /**
   * The layer Objects lists: the one holding the part picked inside a group (a group's own layer), else the current
   * layer; with the groups it sits in, outermost first, and the movie frame of its frame 0.
   */
  private objLayer(m: Movie): { track: Track; groups: Content[]; base: number } | null {
    const p = groupCtx.picked;
    if (p) {
      const groups: Content[] = [];
      let g = ownerGroup(m.tracks, p);
      while (g) { groups.unshift(g); g = ownerGroup(m.tracks, g.id); }
      const own = groups[groups.length - 1];
      const track = own?.tracks.find((tr) => tr.content.some((c) => c.id === p));
      if (track) return { track, groups, base: innerBase(m.tracks, p) };
    }
    const track = m.tracks.find((x) => x.id === this.engine.selection.track) ?? null;
    return track ? { track, groups: [], base: 0 } : null;
  }

  /** The block Objects marks as picked: the part inside a group, else the selection's first. */
  private objPicked(): string | null { return groupCtx.picked ?? this.engine.selection.content[0] ?? null; }

  /**
   * Objects row clicks: the fold of a group, the eye of a block or of a group's layer, the way back up to the group,
   * and the rows themselves. A block row picks the block (through its group when it is inside one); a drawing row
   * goes to where that drawing starts; a group's layer row picks that layer's block at the Playhead, or its first,
   * so Objects then lists that layer.
   */
  private objClick(e: MouseEvent): void {
    const m = this.engine.movie;
    const target = e.target as HTMLElement;
    if (this.dragged) { this.dragged = false; return; }
    if (!m) return;
    if (target.closest('[data-act="up"]')) {
      const at = this.objLayer(m);
      const g = at?.groups[at.groups.length - 1];
      if (!g) return;
      if (at && at.groups.length === 1) this.engine.selectOwn([g.id]);
      else this.engine.select([g.id]);
      return;
    }
    if (target.closest('.fm-fr-objbar')) { vecObjects.target = null; return; }
    const r = target.closest<HTMLElement>('[data-row]');
    if (!r) return;
    const act = target.closest<HTMLElement>('[data-act]')?.dataset.act;
    if (this.objRowClick(e, r, act)) return;
    const id = r.dataset.row ?? '';
    if (r.dataset.layer) {
      const tr = trackById(m, r.dataset.layer);
      if (!tr) return;
      if (act === 'eye') { this.engine.run(tr.hidden ? 'Show Layer' : 'Hide Layer', (mv) => setLayerHidden(mv, tr.id, !tr.hidden)); return; }
      // the layer's block at the Playhead, else its nearest one, through every group window around it
      const c = blockOfLayer(m, tr.id, this.engine.frame);
      if (c) { followPick(this.engine, c.id); this.engine.select([c.id]); }
      return;
    }
    const c = findContent(m, id);
    if (!c) return;
    if (act === 'fold') { openGroups.toggle(id); return; }
    if (act === 'eye') { this.engine.run(c.hidden ? 'Show Content' : 'Hide Content', (mv) => updateAny(mv, id, (x) => { const n: Content = { ...x }; if (x.hidden) delete n.hidden; else n.hidden = true; return n; })); return; }
    // a drawing row goes to where that drawing starts; any other row brings the Playhead to the block (Settings)
    if (r.dataset.at) { this.engine.stop(); this.engine.seek(Number(r.dataset.at)); }
    else followPick(this.engine, id);
    const top = m.tracks.some((tr) => tr.content.some((x) => x.id === id));
    if (top) this.engine.selectOwn([id], this.engine.selection.track);
    else this.engine.select([id]);
  }

  /**
   * The Objects tab: what is on one layer, in time order. Under a Vector drawing or a Flipbook come its drawings; a
   * group has a fold, and open it lists its own layers (not their blocks): pick one of them and Objects lists that
   * layer, with the way back up to the group at the top. Blocks and layers have an eye. The rows are made again only
   * when the list changes; what is picked, what is hidden and the drawing under the Playhead are marked in place.
   */
  private patchObjs(m: Movie): void {
    const at = this.objLayer(m);
    const track = at?.track ?? null;
    const head = q(this.root, '[data-v="objtrack"]');
    type ObjRow = { id: string; depth: number; name: string; detail: string; icon: string; at?: number; to?: number; layer?: string; fold?: boolean; open?: boolean; eye?: boolean; obj?: string; grp?: boolean; item?: string };
    const rows: ObjRow[] = [];
    const base = at?.base ?? 0;
    const pickedId = this.objPicked();
    let vecShown = false;
    // a layer holding just the picked Vector drawing: its row would repeat the layer's, so the header names it instead
    const sole = track && track.content.length === 1 && track.content[0].kind === 'vector' && track.content[0].id === pickedId ? track.content[0] : null;
    const lift = sole ? -1 : 0;
    /** A picked Vector block's object layers and groups, top first, each with the strokes, fills and paths of the drawing at the Playhead. */
    const objectRows = (c: Content): void => {
      const doc = c.vec;
      if (!doc) return;
      vecShown = true;
      const i = vecIndexAt(doc, srcFrame(c, this.engine.frame - base - c.start));
      const fr = i >= 0 ? doc.frames[i] : null;
      const num = new Map<string, number>();
      if (fr) {
        const seen = { stroke: 0, fill: 0, path: 0 };
        for (const n of drawingItems(fr)) { if ((n as { guide?: boolean }).guide) continue; const r = refOf(n); seen[r.kind] += 1; num.set(n.id, seen[r.kind]); }
      }
      const WORD = { stroke: 'Stroke {n}', fill: 'Fill {n}', path: 'Path {n}' } as const;
      const ICON = { stroke: 'brush', fill: 'fill', path: 'penTool' } as const;
      let hide = Infinity;
      for (const { layer, depth } of objRows(doc)) {
        if (depth > hide) continue;
        hide = Infinity;
        const oid = layer?.id ?? BASE_OBJ;
        const items = fr && !layer?.group ? itemsOn(fr, oid) : [];
        const folded = vecObjects.folded(c.id, oid);
        const kids = layer?.group ? objLayers(doc).some((x) => x.parent === oid) : items.length > 0;
        rows.push({ id: c.id, depth: 1 + depth + lift, name: layer ? layer.name : t('Base layer'), detail: layer?.group ? t('Group') : items.length === 1 ? t('1 object') : tf('{n} objects', { n: String(items.length) }), icon: layer?.group ? 'folder' : 'layers', obj: oid, grp: !!layer?.group, fold: kids, open: !folded });
        if (folded) { hide = depth; continue; }
        for (const r of items) {
          if (rows.length > 600) break;
          rows.push({ id: c.id, depth: 2 + depth + lift, name: tf(WORD[r.kind], { n: String(num.get(r.id) ?? 0) }), detail: '', icon: ICON[r.kind], item: `${r.kind}:${r.id}` });
        }
      }
    };
    for (const c of track ? [...track.content].sort((a, b) => a.start - b.start) : []) {
      const open = c.kind === 'group' && openGroups.has(c.id);
      if (c !== sole) rows.push({ id: c.id, depth: 0, name: c.name, detail: `${t(c.character ? 'Character' : KIND_LABEL[c.kind] ?? c.kind)} · ${base + c.start + 1}-${base + c.start + c.duration}`, icon: ROW_ICON[c.kind] ?? (c.kind === 'flipbook' ? 'brush' : 'image'), fold: c.kind === 'group', open, eye: true });
      for (const xp of exposures(c, c.start + c.duration - 1)) {
        if (rows.length > 600) break;
        rows.push({ id: c.id, depth: 1 + lift, name: tf('Drawing {n}', { n: String(xp.n) }), detail: xp.blank ? t('Empty') : xp.from === xp.to ? String(base + xp.from + 1) : `${base + xp.from + 1}-${base + xp.to + 1}`, icon: 'penTool', at: base + xp.from, to: base + xp.to });
      }
      if (c.kind === 'vector' && pickedId === c.id) objectRows(c);
      if (open) {
        for (const tr of c.tracks) {
          const n = tr.content.length;
          rows.push({ id: c.id, depth: 1, name: tr.name, detail: n === 1 ? t('1 block') : tf('{n} blocks', { n: String(n) }), icon: KIND_LAYER_ICON[layerKind(tr)] ?? 'layers', layer: tr.id, eye: true });
        }
      }
    }
    setHidden(q(this.root, '.fm-fr-objbar'), !vecShown);
    const crumbs = at?.groups.map((g) => g.name) ?? [];
    const sig = JSON.stringify([crumbs, track?.name ?? '', rows]);
    if (sig !== this.objSig) {
      this.objSig = sig;
      head.replaceChildren();
      if (crumbs.length) {
        const up = el(`<button class="fm-fr-objup" type="button" data-act="up" title="${t('Back to the group')}" aria-label="${t('Back to the group')}">${icon('chevronLeft', 13)}</button>`);
        head.append(up, `${crumbs.join(' › ')} › `);
      }
      head.append(track ? track.name : t('Layer'));
      if (sole && sole.name !== track?.name) head.append(` › ${sole.name}`);
      const frag = document.createDocumentFragment();
      if (!track) frag.appendChild(el(`<p class="fm-fr-note">${t('Pick a layer in the frame grid to see what is on it.')}</p>`));
      else if (!rows.length) frag.appendChild(el(`<p class="fm-fr-note">${t('Nothing on this layer yet.')}</p>`));
      for (const r of rows) {
        const row = el(`<div class="fm-fr-librow fm-fr-obj" role="button" tabindex="0"><span class="fm-fr-objfold"></span>${icon(r.icon, 14)}<span class="fm-fr-libname"></span><span class="fm-fr-libdet"></span><span class="fm-fr-objeye"></span></div>`);
        row.dataset.row = r.id;
        if (r.depth) row.classList.add('is-sub');
        if (r.at !== undefined) { row.dataset.at = String(r.at); row.dataset.to = String(r.to); }
        if (r.layer) { row.dataset.layer = r.layer; row.classList.add('is-layer'); }
        if (r.fold) {
          const word = r.obj !== undefined ? (r.open ? 'Collapse' : 'Expand') : r.open ? 'Hide its layers' : 'Show its layers';
          const f = el(`<button class="fm-fr-objbtn" type="button" data-act="${r.obj !== undefined ? 'ofold' : 'fold'}" title="${t(word)}" aria-label="${t(word)}" aria-expanded="${r.open ? 'true' : 'false'}">${icon(r.open ? 'chevronDown' : 'chevronRight', 12)}</button>`);
          q(row, '.fm-fr-objfold').appendChild(f);
        }
        if (r.eye) q(row, '.fm-fr-objeye').appendChild(el(`<button class="fm-fr-objbtn" type="button" data-act="eye"></button>`));
        if (r.obj !== undefined || r.item) {
          row.classList.add('is-vobj');
          row.style.setProperty('--fm-obj-depth', String(r.depth));
        }
        if (r.item) row.dataset.item = r.item;
        if (r.obj !== undefined) {
          row.dataset.obj = r.obj;
          row.title = `${r.name} · ${r.detail}`;
          if (r.grp) row.classList.add('is-grp');
          {
            const tools = q(row, '.fm-fr-objeye');
            const clipWord = r.obj ? 'Clipping Mask' : 'The base layer is at the bottom, so there is nothing under it to clip to';
            tools.append(
              el(`<button class="fm-fr-objbtn" type="button" data-act="oclip" title="${t(clipWord)}" aria-label="${t(clipWord)}" aria-pressed="false"${r.obj ? '' : ' disabled'}>${icon('mask', 13)}</button>`),
              el(`<button class="fm-fr-objbtn" type="button" data-act="olock" aria-pressed="false"></button>`),
              el(`<button class="fm-fr-objbtn" type="button" data-act="oeye" aria-pressed="false"></button>`),
            );
          }
        }
        setText(q(row, '.fm-fr-libname'), r.name);
        setText(q(row, '.fm-fr-libdet'), r.detail);
        frag.appendChild(row);
      }
      this.objs.replaceChildren(frag);
    }
    // marks, in place: the picked block (or the picked part, or the layer that holds it), what is hidden, the drawing at the Playhead
    const picked = this.objPicked();
    const f = this.engine.frame;
    for (const row of Array.from(this.objs.querySelectorAll<HTMLElement>('[data-row]'))) {
      const id = row.dataset.row ?? '';
      if (row.dataset.obj !== undefined || row.dataset.item) { this.markObj(m, row, id); continue; }
      let on: boolean, hidden = false;
      if (row.dataset.layer) {
        const tr = trackById(m, row.dataset.layer);
        hidden = !!tr?.hidden;
        on = !!tr && !!picked && holds(tr, picked);
      } else if (row.dataset.at !== undefined) {
        on = picked === id && f >= Number(row.dataset.at) && f <= Number(row.dataset.to);
      } else {
        on = picked === id;
        hidden = !!findContent(m, id)?.hidden;
      }
      setClass(row, 'is-on', on);
      setClass(row, 'is-hidden', hidden);
      const eye = row.querySelector<HTMLButtonElement>('[data-act="eye"]');
      if (eye) {
        const st = hidden ? 'off' : 'on';
        if (eye.dataset.state !== st) { eye.dataset.state = st; eye.innerHTML = icon(hidden ? 'eyeOff' : 'eye', 13); }
        const label = t(row.dataset.layer ? (hidden ? 'Show Layer' : 'Hide Layer') : hidden ? 'Show' : 'Hide');
        if (eye.title !== label) { eye.title = label; eye.setAttribute('aria-label', label); }
        eye.setAttribute('aria-pressed', String(hidden));
      }
    }
  }

  /** An object layer's or object's row, in place: chosen, active, picked in the editor, hidden, locked, clipping. */
  private markObj(m: Movie, row: HTMLElement, cid: string): void {
    const doc = findContent(m, cid)?.vec;
    if (!doc) return;
    if (row.dataset.item) {
      const rid = row.dataset.item.slice(row.dataset.item.indexOf(':') + 1);
      setClass(row, 'is-on', vecObjects.picked(cid).some((r) => r.id === rid));
      return;
    }
    const oid = row.dataset.obj ?? '';
    const l = oid ? objLayers(doc).find((x) => x.id === oid) : undefined;
    const st = objState(doc, oid);
    setClass(row, 'is-on', vecObjects.active(cid) === oid && !l?.group);
    setClass(row, 'is-chosen', vecObjects.chosen(cid).includes(oid));
    setClass(row, 'is-hidden', st.hidden);
    setClass(row, 'is-locked', st.locked);
    const baseNode = layerList(doc.frames[0]).find((x) => x.layer.id === BASE_LAYER)?.layer;
    const flags = l ?? { hidden: baseNode?.hidden, locked: baseNode?.locked, clip: undefined };
    if (!l && oid) return;
    const set =(act: string, on: boolean, ic: string, offIc: string, onLabel: string, offLabel: string): void => {
      const b = row.querySelector<HTMLButtonElement>(`[data-act="${act}"]`);
      if (!b) return;
      setClass(b, 'is-on', on);
      if (b.getAttribute('aria-pressed') !== String(on)) b.setAttribute('aria-pressed', String(on));
      const want = on ? ic : offIc;
      if (b.dataset.state !== want) { b.dataset.state = want; b.innerHTML = icon(want, 13); }
      const label = t(on ? onLabel : offLabel);
      if (b.title !== label) { b.title = label; b.setAttribute('aria-label', label); }
    };
    set('oeye', !!flags.hidden, 'eyeOff', 'eye', l ? 'Show Object Layer' : 'Show Base Layer', l ? 'Hide Object Layer' : 'Hide Base Layer');
    set('olock', !!flags.locked, 'lock', 'unlock', l ? 'Unlock Object Layer' : 'Unlock Base Layer', l ? 'Lock Object Layer' : 'Lock Base Layer');
    const clip = row.querySelector<HTMLButtonElement>('[data-act="oclip"]');
    if (clip) { setClass(clip, 'is-on', !!flags.clip); if (clip.getAttribute('aria-pressed') !== String(!!flags.clip)) clip.setAttribute('aria-pressed', String(!!flags.clip)); }
  }

  private dragged = false;

  /** The drawing of a Vector block at the Playhead, as Objects lists it. */
  private objFrame(m: Movie, c: Content): number {
    const base = this.objLayer(m)?.base ?? 0;
    return c.vec ? vecIndexAt(c.vec, srcFrame(c, this.engine.frame - base - c.start)) : -1;
  }

  /**
   * A double-click picks everything under a row on the Stage: an object layer's or group's strokes, fills and paths in
   * the editor, or every block of a layer of the frame grid.
   */
  private objDouble(e: MouseEvent): void {
    const m = this.engine.movie;
    const r = (e.target as HTMLElement).closest<HTMLElement>('[data-row]');
    if (!m || !r || (e.target as HTMLElement).closest('[data-act]')) return;
    if (r.dataset.layer) {
      const tr = trackById(m, r.dataset.layer);
      if (tr?.content.length) this.engine.select(tr.content.map((x) => x.id));
      return;
    }
    if (r.dataset.obj === undefined) return;
    const c = findContent(m, r.dataset.row ?? '');
    const i = c ? this.objFrame(m, c) : -1;
    if (!c?.vec || i < 0) return;
    const refs = itemRefsUnder(c.vec.frames[i], r.dataset.obj);
    vecObjects.setChosen(c.id, []);
    vecObjects.open?.(c.id, refs);
  }

  /**
   * Drag and drop in Objects, with a mouse, a pen or a finger: a layer or group goes into a group (the middle of its row)
   * or above or below another layer or group; strokes, fills and paths go onto a layer, onto the base layer, or into a
   * group on a new layer of their own. What is dragged is the row's own item, or all picked ones when it is among them.
   */
  private objDragStart(e: PointerEvent): void {
    const src = (e.target as HTMLElement).closest<HTMLElement>('.fm-fr-obj[data-obj], .fm-fr-obj[data-item]');
    if (!src || e.button !== 0 || (e.target as HTMLElement).closest('[data-act]')) return;
    if (src.dataset.obj === '') return;
    const cid = src.dataset.row ?? '';
    const x0 = e.clientX, y0 = e.clientY;
    let on = false;
    let drop: { row: HTMLElement; where: 'into' | 'above' | 'below' } | null = null;
    const mark = (next: typeof drop): void => {
      if (drop?.row === next?.row && drop?.where === next?.where) return;
      if (drop) drop.row.classList.remove('is-drop-into', 'is-drop-above', 'is-drop-below');
      drop = next;
      if (drop) drop.row.classList.add(`is-drop-${drop.where}`);
    };
    const move = (ev: PointerEvent): void => {
      if (ev.pointerId !== e.pointerId) return;
      if (!on) {
        if (Math.hypot(ev.clientX - x0, ev.clientY - y0) < 6) return;
        on = true;
        src.classList.add('is-dragging');
        this.objs.classList.add('is-dragging');
        this.objs.setPointerCapture(e.pointerId);
      }
      ev.preventDefault();
      const under = document.elementFromPoint(ev.clientX, ev.clientY)?.closest<HTMLElement>('.fm-fr-obj[data-obj]') ?? null;
      if (!under || under === src || under.dataset.row !== cid || !this.objs.contains(under)) { mark(null); return; }
      const box = under.getBoundingClientRect(), y = (ev.clientY - box.top) / Math.max(1, box.height);
      const into = under.classList.contains('is-grp') || src.dataset.item !== undefined || under.dataset.obj === '';
      mark({ row: under, where: into && (src.dataset.item !== undefined || (y > 0.25 && y < 0.75)) ? 'into' : y < 0.5 ? 'above' : 'below' });
    };
    const end = (ev: PointerEvent): void => {
      if (ev.pointerId !== e.pointerId) return;
      this.objs.removeEventListener('pointermove', move);
      this.objs.removeEventListener('pointerup', end);
      this.objs.removeEventListener('pointercancel', end);
      if (!on) return;
      this.dragged = true;
      window.setTimeout(() => { this.dragged = false; }, 0);
      src.classList.remove('is-dragging');
      this.objs.classList.remove('is-dragging');
      if (this.objs.hasPointerCapture(e.pointerId)) this.objs.releasePointerCapture(e.pointerId);
      const at = drop;
      mark(null);
      if (ev.type === 'pointerup' && at) this.objDrop(cid, src, at.row, at.where);
    };
    this.objs.addEventListener('pointermove', move);
    this.objs.addEventListener('pointerup', end);
    this.objs.addEventListener('pointercancel', end);
  }

  private objDrop(cid: string, src: HTMLElement, to: HTMLElement, where: 'into' | 'above' | 'below'): void {
    const m = this.engine.movie;
    const c = m ? findContent(m, cid) : null;
    if (!m || !c?.vec) return;
    const target = to.dataset.obj ?? '';
    const targetGroup = to.classList.contains('is-grp');
    if (src.dataset.item) {
      const [kind, id] = src.dataset.item.split(':');
      const picked = vecObjects.picked(cid);
      const refs = picked.some((r) => r.id === id) ? picked : [{ kind: kind as VecRef['kind'], id }];
      const i = this.objFrame(m, c);
      if (i < 0) return;
      this.engine.run('Move Objects', (mv) => withDoc(mv, cid, (d) => {
        let doc = d, layer = target;
        if (targetGroup) {
          const r = addObjLayer(doc, nextObjName(doc, (n) => tf('Object Layer {n}', { n: String(n) })), { parent: target });
          doc = r.doc;
          layer = r.id;
        }
        const nd = doc;
        return { ...nd, frames: nd.frames.map((f, k) => (k === i ? assignRefs(nd, f, refs, layer) : f)) };
      }));
      return;
    }
    const id = src.dataset.obj ?? '';
    const chosen = vecObjects.chosen(cid).filter((x) => x !== '' && x !== target);
    const ids = chosen.includes(id) ? chosen : [id];
    this.engine.run('Move Object Layer', (mv) => withDoc(mv, cid, (d) => ids.reduce((doc, one) => (
      where === 'into' ? placeObj(doc, one, { into: target || null }) : placeObj(doc, one, { beside: target, above: where === 'above' })
    ), d)));
  }

  /** A click on an object layer's row or an object's row; false when the row is neither. */
  private objRowClick(e: MouseEvent, r: HTMLElement, act: string | undefined): boolean {
    const m = this.engine.movie, cid = r.dataset.row ?? '';
    const doc = m ? findContent(m, cid)?.vec : undefined;
    if (!m || !doc) return r.dataset.obj !== undefined || !!r.dataset.item;
    const more = e.ctrlKey || e.metaKey || e.shiftKey;
    if (r.dataset.item) {
      const [kind, id] = r.dataset.item.split(':');
      const ref = { kind: kind as VecRef['kind'], id };
      const now = vecObjects.picked(cid);
      if (!more) vecObjects.setChosen(cid, []);
      vecObjects.open?.(cid, more ? (now.some((x) => x.id === id) ? now.filter((x) => x.id !== id) : [...now, ref]) : [ref]);
      return true;
    }
    if (r.dataset.obj === undefined) return false;
    const oid = r.dataset.obj;
    if (act === 'ofold') { vecObjects.setFolded(cid, oid, !vecObjects.folded(cid, oid)); return true; }
    const l = oid ? objLayers(doc).find((x) => x.id === oid) : undefined;
    const flag = act === 'oeye' ? 'hidden' : act === 'olock' ? 'locked' : act === 'oclip' ? 'clip' : null;
    if (flag && !l && !oid && flag !== 'clip') {
      const on = !!layerList(doc.frames[0]).find((x) => x.layer.id === BASE_LAYER)?.layer[flag];
      const label = flag === 'locked' ? (on ? 'Unlock Base Layer' : 'Lock Base Layer') : (on ? 'Show Base Layer' : 'Hide Base Layer');
      this.engine.run(label, (mv) => withDoc(mv, cid, (d) => patchObj(d, '', { [flag]: !on })));
      return true;
    }
    if (flag && l) {
      const label = flag === 'clip' ? 'Clipping Mask' : flag === 'locked' ? (l.locked ? 'Unlock Object Layer' : 'Lock Object Layer') : (l.hidden ? 'Show Object Layer' : 'Hide Object Layer');
      this.engine.run(label, (mv) => withDoc(mv, cid, (d) => patchObj(d, oid, { [flag]: !l[flag] })));
      return true;
    }
    if (flag) return true;
    if (more) {
      const now = vecObjects.chosen(cid);
      vecObjects.setChosen(cid, now.includes(oid) ? now.filter((x) => x !== oid) : [...now, oid]);
      return true;
    }
    vecObjects.setPicked(null, []);
    vecObjects.setChosen(cid, [oid]);
    if (!l?.group) vecObjects.setActive(cid, oid);
    return true;
  }

  private clickSig = '';
  private urlPending: string | null = null;

  /** The On click choices (play or pause, a link, each named marker) and the button's own. */
  private patchClick(m: Movie, c: Content): void {
    const sel = q<HTMLSelectElement>(this.root, '[data-f="click"]');
    const names = markersOf(m).map((mk) => mk.name).filter(Boolean);
    const sig = JSON.stringify(names);
    if (sig !== this.clickSig) {
      this.clickSig = sig;
      const opt = (v: string, label: string): HTMLOptionElement => { const o = document.createElement('option'); o.value = v; o.textContent = label; return o; };
      sel.replaceChildren(opt('play', t('Play or pause')), ...names.map((n) => opt(`goto:${n}`, tf('Go to {name}', { name: n }))), opt('url', t('Open a link')));
    }
    const def = c.symbol ? symbolById(m, c.symbol.id) : null;
    const st = q<HTMLSelectElement>(this.root, '[data-f="state"]');
    const shown = def ? Math.max(0, stateFrames(def).indexOf(c.offset)) : 0;
    if (document.activeElement !== st && st.value !== String(shown)) st.value = String(shown);
    const a = c.onClick;
    const want = this.urlPending === c.id ? 'url' : !a || a.kind === 'play' ? 'play' : a.kind === 'url' ? 'url' : `goto:${a.marker}`;
    if (document.activeElement !== sel && sel.value !== want) sel.value = want;
    setHidden(q(this.root, '[data-v="urlrow"]'), sel.value !== 'url');
    this.put(q<HTMLInputElement>(this.root, '[data-f="url"]'), a?.kind === 'url' ? a.href : '');
  }

  private patchLib(m: Movie): void {
    const sections = libraryRows(m);
    if (this.symbols) for (const s of sections) for (const r of s.rows) if (r.kind === 'symbol') r.img = this.symbols.preview(r.key);
    const sig = JSON.stringify(sections);
    if (sig === this.libSig) return;
    this.libSig = sig;
    const frag = document.createDocumentFragment();
    if (!sections.length) frag.appendChild(el(`<p class="fm-fr-note">${t('Nothing in this movie yet. Drawings, groups and media you add show here.')}</p>`));
    for (const s of sections) {
      const box = el(`<section class="fm-fr-libsec"><p class="fm-fr-k"></p></section>`);
      setText(q(box, '.fm-fr-k'), s.title);
      for (const r of s.rows) {
        const row = el(`<button class="fm-fr-librow" type="button">${icon(ROW_ICON[r.kind] ?? 'image', 14)}<span class="fm-fr-libname"></span><span class="fm-fr-libdet"></span></button>`);
        if (r.target) row.dataset.target = r.target;
        if (r.lib) {
          row.dataset.lib = r.lib;
          row.draggable = true;
          row.title = r.kind === 'action' ? t('Double-click: put this action on the picked block at the Playhead. Drag it onto a block in the frame grid. Right-click for more.')
            : r.kind === 'clip' ? t('Double-click: put this clip on the current layer at the Playhead. Drag it onto a layer in the frame grid; the blocks after it move later. Right-click for more.')
            : t('Double-click: place this drawing at the Playhead. Drag it onto a layer in the frame grid. Right-click for more.');
        }
        if (r.kind === 'symbol') {
          row.dataset.sid = r.key;
          row.draggable = true;
          row.classList.add('is-symbol');
          const pic = el<HTMLElement>('<span class="fm-fr-libpic"></span>');
          if (r.img) { const img = document.createElement('img'); img.alt = ''; img.src = r.img; pic.appendChild(img); }
          row.firstElementChild?.replaceWith(pic);
        }
        if (!r.lib && r.kind !== 'symbol' && r.drag) {
          row.dataset.drag = r.drag;
          row.draggable = true;
          row.title = t('Click: pick the block that uses it. Drag it onto a layer in the Layers panel or the Timeline to place a copy there.');
        }
        setText(q(row, '.fm-fr-libname'), r.name);
        q(row, '.fm-fr-libname').title = r.name;
        setText(q(row, '.fm-fr-libdet'), r.detail);
        box.appendChild(row);
      }
      frag.appendChild(box);
    }
    this.lib.replaceChildren(frag);
  }
}
