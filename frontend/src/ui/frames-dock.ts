import type { Engine } from '../engine/engine';
import * as keyOps from '../engine/key-ops';
import { animate } from '../engine/keys';
import { binEntries } from '../engine/bin-ops';
import { groupCtx } from '../engine/group-ctx';
import { innerBase, updateAny } from '../engine/group-inner-ops';
import { findContent } from '../engine/transform';
import type { ButtonAction, Content, Movie, SymbolPlay, SymbolType, Track } from '../engine/types';
import { setButtonAction, setInstancePlay, symbolById } from '../engine/symbols';
import { markersOf } from '../engine/marker-ops';
import { stateFrames } from '../io/html-export';
import { tf } from './i18n-fill';
import { el, q, setClass, setHidden, setText } from './dom';
import { exposures, LIB_DRAG, libDrag } from './frames-grid';
import { t } from './i18n';
import { icon } from './icons';

const KIND_LABEL: Record<string, string> = {
  drawing: 'Drawing', flipbook: 'Flipbook', image: 'Picture', video: 'Video', audio: 'Sound', text: 'Text', group: 'Group',
  shape: 'Shape', solid: 'Solid', adjust: 'Adjustment', vector: 'Vector Drawing',
};

type Field = 'x' | 'y' | 'scale' | 'rotation' | 'opacity';

interface LibRow { key: string; kind: string; name: string; detail: string; target: string | null; img?: string | null; lib?: string; drag?: string }

/** What the Library and Objects tabs ask of the Frames interface: a saved item's menu, and using one. */
export interface DockHooks {
  libMenu(itemId: string, x: number, y: number): void;
  useItem(itemId: string): void;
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
</div>
<div class="fm-fr-pane" data-pane="objs" hidden>
<p class="fm-fr-k" data-v="objtrack"></p>
<div class="fm-fr-objs"></div>
</div>
<div class="fm-fr-pane" data-pane="props">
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
<label class="fm-fr-field"><span>${t('Scale')} %</span><input class="fm-fr-in" data-f="scale" type="number" step="1"></label>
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
    this.lib = q(this.root, '.fm-fr-lib');
    this.nameInput = q<HTMLInputElement>(this.root, '[data-f="name"]');
    for (const f of ['x', 'y', 'scale', 'rotation', 'opacity'] as Field[]) {
      const input = q<HTMLInputElement>(this.root, `[data-f="${f}"]`);
      this.fields.set(f, input);
      input.addEventListener('change', () => this.write(f, Number(input.value)));
    }
    this.nameInput.addEventListener('change', () => {
      const c = this.current()?.c;
      if (c && this.nameInput.value.trim()) this.engine.run('Rename', (m) => updateAny(m, c.id, (cc) => ({ ...cc, name: this.nameInput.value })));
    });
    q(this.root, '.fm-fr-tabs').addEventListener('click', (e) => {
      const tab = (e.target as HTMLElement).closest<HTMLElement>('[data-tab]')?.dataset.tab;
      if (tab) this.showTab(tab === 'lib' || tab === 'objs' ? tab : 'props');
    });
    this.objs = q(this.root, '.fm-fr-objs');
    this.objs.addEventListener('click', (e) => {
      const r = (e.target as HTMLElement).closest<HTMLElement>('[data-obj]');
      if (!r?.dataset.obj) return;
      const track = this.engine.selection.track;
      // a part inside a group is picked through its group; a drawing row goes to where that drawing starts
      if (r.dataset.part) this.engine.select([r.dataset.part]);
      else this.engine.select([r.dataset.obj], track);
      if (r.dataset.at) { this.engine.stop(); this.engine.seek(Number(r.dataset.at)); }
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

  private write(f: Field, v: number): void {
    const cur = this.current();
    if (!cur || !Number.isFinite(v)) return;
    const c = cur.c;
    if (f === 'opacity') { this.engine.run('Opacity', (m) => updateAny(m, c.id, (cc) => ({ ...cc, opacity: v / 100 }))); return; }
    const local = this.engine.frame - cur.base - c.start;
    this.engine.run(t('Move'), (m) => updateAny(m, c.id, (cc) => {
      const keyed = cc.keys.some((l) => l.kind === 'move') && local >= 0 && local < cc.duration;
      if (keyed && this.engine.mode === 'compose') {
        // Compose moves, scales or turns the whole motion, as a drag of the box there does
        const now = animate(cc, local), r = now.scaleX ? v / 100 / now.scaleX : 1;
        const kx = cc.transform.stretchX ?? 1, ky = cc.transform.stretchY ?? 1;
        return keyOps.composeMotion(cc, local, f === 'scale' ? { scaleX: (now.scaleX / kx) * r, scaleY: (now.scaleY / ky) * r } : { [f]: v });
      }
      if (keyed) {
        const vals: Record<string, number> = f === 'scale' ? { scaleX: v / 100, scaleY: v / 100 } : { [f]: v };
        return keyOps.setKeys(cc, 'move', local, vals);
      }
      return { ...cc, transform: { ...cc.transform, [f]: f === 'scale' ? v / 100 : v } };
    }));
  }

  private put(input: HTMLInputElement, value: string): void {
    if (document.activeElement !== input && input.value !== value) input.value = value;
  }

  private patch(): void {
    const m = this.engine.movie;
    if (!m) return;
    const cur = this.current();
    const c = cur?.c ?? null, base = cur?.base ?? 0;
    setHidden(q(this.root, '.fm-fr-empty'), !!c);
    setHidden(q(this.root, '.fm-fr-block'), !c);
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
      this.put(this.fields.get('scale') as HTMLInputElement, String(Math.round(a.scaleX * 1000) / 10));
      this.put(this.fields.get('rotation') as HTMLInputElement, String(Math.round(a.rotation * 10) / 10));
      this.put(this.fields.get('opacity') as HTMLInputElement, String(Math.round(c.opacity * 100)));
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
   * The Objects tab: what is on the current layer, in time order; under a Vector drawing or a Flipbook each of its
   * drawings, under a group its parts. The rows are made again only when that list changes; what is picked and the
   * drawing under the Playhead are marked in place.
   */
  private patchObjs(m: Movie): void {
    const track = m.tracks.find((x) => x.id === this.engine.selection.track) ?? null;
    setText(q(this.root, '[data-v="objtrack"]'), track ? track.name : t('Layer'));
    type ObjRow = { id: string; depth: number; name: string; detail: string; icon: string; at?: number; to?: number; part?: string };
    const rows: ObjRow[] = [];
    for (const c of track ? [...track.content].sort((a, b) => a.start - b.start) : []) {
      rows.push({ id: c.id, depth: 0, name: c.name, detail: `${t(c.character ? 'Character' : KIND_LABEL[c.kind] ?? c.kind)} · ${c.start + 1}-${c.start + c.duration}`, icon: ROW_ICON[c.kind] ?? (c.kind === 'flipbook' ? 'brush' : 'image') });
      for (const xp of exposures(c, c.start + c.duration - 1)) {
        if (rows.length > 600) break;
        rows.push({ id: c.id, depth: 1, name: tf('Drawing {n}', { n: String(xp.n) }), detail: xp.blank ? t('Empty') : xp.from === xp.to ? String(xp.from + 1) : `${xp.from + 1}-${xp.to + 1}`, icon: 'penTool', at: xp.from, to: xp.to });
      }
      if (c.kind === 'group') for (const tr of c.tracks) for (const p of tr.content) rows.push({ id: c.id, depth: 1, name: p.name, detail: t(KIND_LABEL[p.kind] ?? p.kind), icon: ROW_ICON[p.kind] ?? 'image', part: p.id });
    }
    const sig = JSON.stringify(rows);
    if (sig !== this.objSig) {
      this.objSig = sig;
      const frag = document.createDocumentFragment();
      if (!track) frag.appendChild(el(`<p class="fm-fr-note">${t('Pick a layer in the frame grid to see what is on it.')}</p>`));
      else if (!rows.length) frag.appendChild(el(`<p class="fm-fr-note">${t('Nothing on this layer yet.')}</p>`));
      for (const r of rows) {
        const row = el(`<button class="fm-fr-librow fm-fr-obj" type="button">${icon(r.icon, 14)}<span class="fm-fr-libname"></span><span class="fm-fr-libdet"></span></button>`);
        row.dataset.obj = r.id;
        if (r.depth) row.classList.add('is-sub');
        if (r.at !== undefined) { row.dataset.at = String(r.at); row.dataset.to = String(r.to); }
        if (r.part) row.dataset.part = r.part;
        setText(q(row, '.fm-fr-libname'), r.name);
        setText(q(row, '.fm-fr-libdet'), r.detail);
        frag.appendChild(row);
      }
      this.objs.replaceChildren(frag);
    }
    const sel = new Set(this.engine.selection.content);
    const f = this.engine.frame;
    for (const row of Array.from(this.objs.querySelectorAll<HTMLElement>('[data-obj]'))) {
      const on = row.dataset.at !== undefined
        ? sel.has(row.dataset.obj ?? '') && f >= Number(row.dataset.at) && f <= Number(row.dataset.to)
        : !row.dataset.part && sel.has(row.dataset.obj ?? '');
      setClass(row, 'is-on', on);
    }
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
