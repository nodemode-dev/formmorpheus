import type { Engine } from '../engine/engine';
import * as ops from '../engine/ops';
import * as keyOps from '../engine/key-ops';
import { animate } from '../engine/keys';
import { binEntries } from '../engine/bin-ops';
import type { ButtonAction, Content, Movie, SymbolPlay, SymbolType, Track } from '../engine/types';
import { setButtonAction, setInstancePlay, symbolById } from '../engine/symbols';
import { markersOf } from '../engine/marker-ops';
import { stateFrames } from '../io/html-export';
import { tf } from './i18n-fill';
import { el, q, setHidden, setText } from './dom';
import { t } from './i18n';
import { icon } from './icons';

const KIND_LABEL: Record<string, string> = {
  drawing: 'Drawing', flipbook: 'Flipbook', image: 'Picture', video: 'Video', audio: 'Sound', text: 'Text', group: 'Group',
  shape: 'Shape', solid: 'Solid', adjust: 'Adjustment', vector: 'Vector Drawing',
};

type Field = 'x' | 'y' | 'scale' | 'rotation' | 'opacity';

interface LibRow { key: string; kind: string; name: string; detail: string; target: string | null; img?: string | null }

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
    groups.push({ key: c.id, kind: c.character ? 'character' : 'group', name: c.name, detail: `${what} · ${t('{n} parts').replace('{n}', String(parts))}`, target: c.id });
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
    drawings.push({ key: c.id, kind: 'vector', name: c.name, detail: n === 1 ? t('1 drawing') : t('{n} drawings').replace('{n}', String(n)), target: c.id });
  });
  for (const e of binEntries(m)) {
    const row: LibRow = { key: e.key, kind: e.kind, name: e.name, detail: e.uses.length === 1 ? t('1 use') : t('{n} uses').replace('{n}', String(e.uses.length)), target: e.uses[0]?.id ?? null };
    (e.kind === 'drawing' ? drawings : media).push(row);
  }
  return [
    { title: t('Symbols'), rows: symbols },
    { title: t('Drawings and Flipbooks'), rows: drawings },
    { title: t('Groups and Characters'), rows: groups },
    { title: t('Media'), rows: media },
  ].filter((s) => s.rows.length);
}

const ROW_ICON: Record<string, string> = { symbol: 'smartObject', vector: 'penTool', drawing: 'brush', group: 'folder', character: 'folderOpen', image: 'image', video: 'film', audio: 'play', font: 'charA' };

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

  constructor(private readonly engine: Engine, private readonly symbols: DockSymbols | null = null) {
    this.root = el(`<aside class="fm-fr-dock">
<div class="fm-fr-tabs" role="tablist">
<button class="fm-fr-tab is-on" type="button" role="tab" data-tab="props">${t('Properties')}</button>
<button class="fm-fr-tab" type="button" role="tab" data-tab="lib">${t('Library')}</button>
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
<div class="fm-fr-pane" data-pane="lib" hidden><div class="fm-fr-lib"></div></div>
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
      const c = this.engine.selected[0];
      if (c && this.nameInput.value.trim()) this.engine.run('Rename', (m) => ops.patchContent(m, [c.id], { name: this.nameInput.value }));
    });
    q(this.root, '.fm-fr-tabs').addEventListener('click', (e) => {
      const tab = (e.target as HTMLElement).closest<HTMLElement>('[data-tab]')?.dataset.tab;
      if (tab) this.showTab(tab === 'lib' ? 'lib' : 'props');
    });
    this.lib.addEventListener('click', (e) => {
      const id = (e.target as HTMLElement).closest<HTMLElement>('[data-target]')?.dataset.target;
      if (id) this.engine.select([id]);
    });
    const symRow = (e: Event): HTMLElement | null => (e.target as HTMLElement).closest<HTMLElement>('[data-sid]');
    this.lib.addEventListener('dblclick', (e) => { const r = symRow(e); if (r?.dataset.sid) this.symbols?.place(r.dataset.sid); });
    this.lib.addEventListener('contextmenu', (e) => {
      const r = symRow(e);
      if (!r?.dataset.sid || !this.symbols) return;
      e.preventDefault();
      this.symbols.menu(r.dataset.sid, e.clientX, e.clientY);
    });
    this.lib.addEventListener('dragstart', (e) => {
      const r = symRow(e);
      if (!r?.dataset.sid || !e.dataTransfer) return;
      e.dataTransfer.setData(SYMBOL_DRAG, r.dataset.sid);
      e.dataTransfer.effectAllowed = 'copy';
    });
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
    for (const ev of ['movie', 'selection', 'time', 'projects'] as const) engine.on(ev, () => this.schedule());
  }

  showTab(tab: 'props' | 'lib'): void {
    for (const b of Array.from(this.root.querySelectorAll<HTMLElement>('.fm-fr-tab'))) b.classList.toggle('is-on', b.dataset.tab === tab);
    setHidden(this.props, tab !== 'props');
    setHidden(q(this.root, '[data-pane="lib"]'), tab !== 'lib');
    this.schedule();
  }

  schedule(): void {
    if (this.queued || this.root.offsetParent === null) return;
    this.queued = requestAnimationFrame(() => { this.queued = 0; this.patch(); });
  }

  private write(f: Field, v: number): void {
    const c = this.engine.selected[0];
    if (!c || !Number.isFinite(v)) return;
    if (f === 'opacity') { this.engine.run('Opacity', (m) => ops.patchContent(m, [c.id], { opacity: v / 100 })); return; }
    const local = this.engine.frame - c.start;
    this.engine.run(t('Move'), (m) => ops.updateContent(m, c.id, (cc) => {
      const keyed = cc.keys.some((l) => l.kind === 'move') && local >= 0 && local < cc.duration;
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
    const c = this.engine.selected[0] ?? null;
    setHidden(q(this.root, '.fm-fr-empty'), !!c);
    setHidden(q(this.root, '.fm-fr-block'), !c);
    setText(q(this.root, '[data-v="size"]'), `${m.width} × ${m.height}`);
    setText(q(this.root, '[data-v="fps"]'), `${m.fps} ${t('fps')}`);
    setText(q(this.root, '[data-v="len"]'), t('{n} frames').replace('{n}', String(m.duration)));
    if (c) {
      const local = Math.max(0, Math.min(c.duration - 1, this.engine.frame - c.start));
      const a = animate(c, local);
      setText(q(this.root, '[data-v="kind"]'), t(c.character ? 'Character' : KIND_LABEL[c.kind] ?? c.kind));
      this.put(this.nameInput, c.name);
      this.put(this.fields.get('x') as HTMLInputElement, String(Math.round(a.x * 10) / 10));
      this.put(this.fields.get('y') as HTMLInputElement, String(Math.round(a.y * 10) / 10));
      this.put(this.fields.get('scale') as HTMLInputElement, String(Math.round(a.scaleX * 1000) / 10));
      this.put(this.fields.get('rotation') as HTMLInputElement, String(Math.round(a.rotation * 10) / 10));
      this.put(this.fields.get('opacity') as HTMLInputElement, String(Math.round(c.opacity * 100)));
      setText(q(this.root, '[data-v="start"]'), String(c.start + 1));
      setText(q(this.root, '[data-v="dur"]'), t('{n} frames').replace('{n}', String(c.duration)));
      setText(q(this.root, '[data-v="keyed"]'), c.keys.some((l) => l.kind === 'move') ? t('This block has keyframes: a value you type sets a key at the Playhead.') : '');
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
        if (r.kind === 'symbol') {
          row.dataset.sid = r.key;
          row.draggable = true;
          row.classList.add('is-symbol');
          const pic = el<HTMLElement>('<span class="fm-fr-libpic"></span>');
          if (r.img) { const img = document.createElement('img'); img.alt = ''; img.src = r.img; pic.appendChild(img); }
          row.firstElementChild?.replaceWith(pic);
        }
        setText(q(row, '.fm-fr-libname'), r.name);
        setText(q(row, '.fm-fr-libdet'), r.detail);
        box.appendChild(row);
      }
      frag.appendChild(box);
    }
    this.lib.replaceChildren(frag);
  }
}
