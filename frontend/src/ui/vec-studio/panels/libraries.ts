import type { Engine, VNode } from '@formai/vector/engine';
import { newDoc, newId } from '@formai/vector/engine/doc';
import { rectPath } from '@formai/vector/engine/geometry';
import { hex, solid, toCmyk, toRgb, fill as fillItem, stroke as strokeItem } from '@formai/vector/engine/paint';
import { textNode } from '@formai/vector/engine/text';
import { libraryFromDoc, SWATCH_LIBRARIES, type LibSwatch, type SwatchLibrary } from '@formai/vector/engine/swatch-libraries';
import { Commands } from '../../commands';
import { el, patchList, q, setClass, setDisabled, setStyleVar, setText, setTitle } from '../../dom';
import { PopupMenu, type MenuItem } from '../../menu';
import { toast } from '../../toast';
import { downloadBlob } from '../../../io/api';
import { readAse, writeAse } from '../ase';
import { askForm } from '../form-dialog';
import { vicon as icon } from '../lib';
import { tileThumb } from '../pattern-thumb';
import { paintCss } from '../rail';
import { selectCtl } from './kit';
import { swatchPaint } from './color';

const USER_SW = 'formmorpheus.vecStudio.userSwatchLibraries';
const read = <T>(key: string): T[] => { try { const v: unknown = JSON.parse(localStorage.getItem(key) ?? '[]'); return Array.isArray(v) ? (v as T[]) : []; } catch { return []; } };
const write = (key: string, v: unknown): boolean => { try { localStorage.setItem(key, JSON.stringify(v)); return true; } catch { return false; } };

export const userSwatchLibraries = (): SwatchLibrary[] => read<SwatchLibrary>(USER_SW).filter((l) => l && typeof l.id === 'string' && Array.isArray(l.groups)).map((l) => ({ ...l, user: true }));
export function keepUserSwatchLibrary(lib: SwatchLibrary): boolean { return write(USER_SW, [...userSwatchLibraries().filter((l) => l.id !== lib.id), { ...lib, user: true }]); }

const swatchTitle = (s: LibSwatch): string => `${s.name}${s.spot ? ' · spot' : s.global ? ' · global process' : s.paint.type === 'color' ? ' · process' : s.paint.type === 'gradient' ? ' · gradient' : ' · pattern'}`;

export class SwatchLibraryPanel {
  readonly body = el('<div class="cv-kit-page cv-libp"></div>');
  private readonly grid = el('<div class="cv-swatch-grid cv-swatchp-grid cv-libp-grid" role="listbox" aria-label="Library swatches"></div>');
  private readonly pick;
  private readonly note = el('<p class="cv-note cv-libp-note"></p>');
  private readonly addAll: HTMLButtonElement;
  private readonly closeBtn: HTMLButtonElement;
  private readonly blank = newDoc(64, 64);
  private opened: SwatchLibrary[] = [];
  private cur: SwatchLibrary | null = null;

  constructor(private readonly engine: Engine, private readonly menu: (anchor: HTMLElement) => void) {
    this.pick = selectCtl('', [['', 'No library open']], (id) => { const l = this.opened.find((x) => x.id === id); if (l) { this.cur = l; this.sync(); } });
    const head = el('<div class="cv-kit-row cv-libp-head"></div>');
    head.appendChild(this.pick.el);
    const foot = el('<div class="cv-panel-foot"></div>');
    const mk = (name: string, label: string, run: (b: HTMLButtonElement) => void): HTMLButtonElement => { const b = el<HTMLButtonElement>(`<button class="cv-icon-btn" type="button" title="${label}" aria-label="${label}">${icon(name, 16)}</button>`); b.addEventListener('click', () => run(b)); foot.appendChild(b); return b; };
    mk('library', 'Swatch Libraries menu', (b) => this.menu(b));
    this.addAll = mk('add', 'Add every swatch of this library to the Swatches panel', () => { if (this.cur) { const ids = this.engine.addLibrarySwatches(this.cur); this.engine.notice(`Added ${ids.length} swatches from ${this.cur.name}.`); } });
    this.closeBtn = mk('close', 'Close this library', () => this.closeCurrent());
    this.grid.addEventListener('click', (ev) => {
      const lib = this.cur;
      if (!lib) return;
      const h = (ev.target as HTMLElement).closest<HTMLElement>('.cv-sw-group');
      if (h) { const g = lib.groups[Number(h.dataset.g)]; if (g) { const ids = engine.addLibrarySwatches({ ...lib, groups: [g] }); engine.notice(`Added ${g.name || lib.name} (${ids.length} swatches) to the Swatches panel.`); } return; }
      const t = (ev.target as HTMLElement).closest<HTMLElement>('.cv-sw-tile');
      if (!t) return;
      const [gi, si] = (t.dataset.at ?? '').split(':').map(Number), g = lib.groups[gi], s = g?.swatches[si];
      if (!g || !s) return;
      if (!engine.doc) { engine.notice('Open a document to use library swatches.'); return; }
      const [id] = engine.addLibrarySwatches({ ...lib, groups: [{ ...g, swatches: [s] }] });
      const sw = engine.doc.swatches.find((x) => x.id === id);
      if (sw) engine.setActivePaint(swatchPaint(sw));
    });
    this.body.append(head, this.grid, this.note, foot);
    engine.on('projects', () => this.sync());
    this.sync();
  }

  show(lib: SwatchLibrary): void {
    this.opened = [...this.opened.filter((l) => l.id !== lib.id), lib];
    this.cur = lib;
    this.sync();
  }
  get current(): SwatchLibrary | null { return this.cur; }

  private closeCurrent(): void {
    if (!this.cur) return;
    const i = this.opened.findIndex((l) => l.id === this.cur?.id);
    this.opened = this.opened.filter((l) => l.id !== this.cur?.id);
    this.cur = this.opened[Math.max(0, i - 1)] ?? null;
    this.sync();
  }

  private sync(): void {
    const lib = this.cur;
    this.pick.setChoices(this.opened.length ? this.opened.map((l) => [l.id, `${l.user ? 'User Defined · ' : l.folder ? `${l.folder} · ` : ''}${l.name}`] as const) : [['', 'No library open']]);
    this.pick.set(lib?.id ?? '');
    setDisabled(this.addAll, !lib || !this.engine.doc);
    setDisabled(this.closeBtn, !lib);
    const count = lib ? lib.groups.reduce((n, g) => n + g.swatches.length, 0) : 0;
    setText(this.note, lib ? `${count} swatches. Click one to add it to the document’s swatches and paint with it; click a group to add the whole group.` : 'Open a library from the Swatch Libraries menu below. Libraries are read-only; their swatches join the document when you use them.');
    const rows: Array<{ k: string; gi: number; si: number; s?: LibSwatch; name?: string }> = [];
    if (lib) lib.groups.forEach((g, gi) => { if (g.name) rows.push({ k: `${lib.id}|g${gi}`, gi, si: -1, name: g.name }); g.swatches.forEach((s, si) => rows.push({ k: `${lib.id}|${gi}:${si}`, gi, si, s })); });
    patchList(this.grid, rows, {
      key: (r) => r.k,
      create: (r) => {
        if (!r.s) { const h = el(`<div class="cv-sw-group" role="option">${icon('folder', 14)}<span class="cv-sw-group-name"></span></div>`); h.dataset.g = String(r.gi); setText(q(h, '.cv-sw-group-name'), r.name ?? ''); setTitle(h, `${r.name} · click to add the group to the Swatches panel`); return h; }
        const b = el('<button class="cv-sw-tile" type="button" role="option"></button>');
        b.dataset.at = `${r.gi}:${r.si}`;
        const pat = r.s.pattern, doc = this.engine.doc ?? this.blank;
        setStyleVar(b, '--paint', r.s.paint.type === 'pattern' ? (pat ? tileThumb(doc, pat.tile, pat.art) : null) ?? 'transparent' : paintCss(r.s.paint));
        setTitle(b, swatchTitle(r.s));
        setClass(b, 'is-spot', !!r.s.spot);
        setClass(b, 'is-global', !!r.s.global && !r.s.spot);
        return b;
      },
      update: () => undefined,
    });
  }
}

/** FormPath's Create Swatch Info: a card for each swatch (the picked ones, or all), beside the artboard, as one group. */
export function swatchInfo(engine: Engine, pickedIds: string[]): void {
  const p = engine.current, a = p?.doc.artboards[p.activeArtboard];
  if (!p || !a) return;
  const all = p.doc.swatches.filter((s) => !s.name.startsWith('['));
  const picked = new Set(pickedIds);
  const list = picked.size ? all.filter((s) => picked.has(s.id)) : all;
  if (!list.length) { toast('There are no swatches to describe.', 'error'); return; }
  const cols = 4, cw = 150, ch = 70, pitch = 170, rowH = 170, x0 = a.x + a.w + 60, y0 = a.y;
  const cards: VNode[] = list.map((s, i) => {
    const x = x0 + (i % cols) * pitch, y = y0 + Math.floor(i / cols) * rowH;
    const lines = [s.name];
    if (s.paint.type === 'color') {
      const c = s.paint.color, v = toRgb(c), k = toCmyk(c);
      lines.push(`HEX ${hex(c).toUpperCase()}`, `RGB ${Math.round(v.r)} ${Math.round(v.g)} ${Math.round(v.b)}`);
      if (k.kind === 'cmyk') lines.push(`CMYK ${Math.round(k.c)} ${Math.round(k.m)} ${Math.round(k.y)} ${Math.round(k.k)}`);
      if (s.spot) lines.push(`Spot ${s.name}`);
    } else lines.push(s.paint.type === 'gradient' ? 'Gradient' : 'Pattern');
    const rect = { id: newId('p'), kind: 'path', name: `${s.name} Swatch`, d: rectPath(x, y, cw, ch), rule: 'nonzero', opacity: 1, blend: 'normal', ap: { items: [fillItem(s.paint), strokeItem(solid({ kind: 'rgb', r: 0, g: 0, b: 0 }), 0.5)], effects: [] } } as VNode;
    const text = { ...textNode(lines.join('\n'), x, y + ch + 14, { size: 9, leading: 11 }), id: newId('t'), name: `${s.name} Info` } as VNode;
    return { id: newId('g'), kind: 'group', name: s.name, clip: false, children: [rect, text], opacity: 1, blend: 'normal', ap: { items: [], effects: [] } } as VNode;
  });
  const group: VNode = { id: newId('g'), kind: 'group', name: 'Swatch Info', clip: false, children: cards, opacity: 1, blend: 'normal', ap: { items: [], effects: [] } };
  engine.addNodes('Swatch Info', [group], { select: true });
}

/** FormPath's Swatch Libraries menu: the built-in libraries by folder, the ones saved under User Defined, opening an
 *  ASE file and saving the document's swatches as one. Each library opens in the Swatch Libraries panel. */
export class SwatchLibraryMenu {
  private readonly commands = new Commands();
  private readonly menu: PopupMenu;
  private readonly input = el<HTMLInputElement>('<input type="file" accept=".ase" hidden>');

  constructor(private readonly engine: Engine, private readonly open: (lib: SwatchLibrary) => void) {
    const has = (): boolean => !!engine.doc?.swatches.length;
    this.commands.add(
      ...SWATCH_LIBRARIES.map((l) => ({ id: `sw-lib-${l.id}`, label: l.name, run: () => open(l) })),
      ...Array.from({ length: 12 }, (_, i) => ({ id: `sw-user-${i}`, label: () => userSwatchLibraries()[i]?.name ?? '', enabled: () => !!userSwatchLibraries()[i], run: () => { const l = userSwatchLibraries()[i]; if (l) open(l); } })),
      { id: 'sw-user-none', label: 'No saved libraries yet', enabled: () => false, run: () => undefined },
      { id: 'sw-lib-other', label: 'Other Library...', run: () => this.input.click() },
      { id: 'sw-lib-save-ase', label: 'Save Swatch Library as ASE...', enabled: has, run: () => void this.save() },
    );
    this.menu = new PopupMenu(this.commands, null, true);
    document.body.appendChild(this.input);
    this.input.addEventListener('change', () => { const f = this.input.files?.[0]; this.input.value = ''; if (f) void this.load(f); });
  }

  openAt(anchor: HTMLElement): void {
    const folders = [...new Set(SWATCH_LIBRARIES.map((l) => l.folder ?? 'Other'))], users = userSwatchLibraries();
    const items: MenuItem[] = [
      ...folders.map((f): MenuItem => { const libs = SWATCH_LIBRARIES.filter((l) => (l.folder ?? 'Other') === f); return libs.length === 1 && libs[0].name === f ? `sw-lib-${libs[0].id}` : { label: f, items: libs.map((l) => `sw-lib-${l.id}`) }; }),
      '-', { label: 'User Defined', items: users.length ? users.slice(0, 12).map((_, i) => `sw-user-${i}`) : ['sw-user-none'] },
      '-', 'sw-lib-other', 'sw-lib-save-ase',
    ];
    this.menu.setItems(items);
    const r = anchor.getBoundingClientRect();
    this.menu.openAt(r.left, r.top - 8);
  }

  private async load(f: File): Promise<void> {
    try {
      const lib = readAse(await f.arrayBuffer(), f.name);
      if (!lib.groups.length) throw new Error(`${f.name} holds no swatches.`);
      this.open(lib);
    } catch (err) { toast(err instanceof Error ? err.message : String(err), 'error'); }
  }

  private async save(): Promise<void> {
    const p = this.engine.current;
    if (!p) return;
    const v = await askForm('Save Swatch Library as ASE', [{ kind: 'text', key: 'name', label: 'Library name', value: `${p.name} Swatches` }, { kind: 'note', text: 'ASE keeps solid colours (process, global and spot) and their groups; gradients and patterns are left out. The library also appears under User Defined.' }], { ok: 'Save' });
    if (!v) return;
    const name = String(v.name).trim() || 'Swatches', lib = libraryFromDoc(p.doc, name);
    if (!lib.groups.length) { toast('The document has no swatches to save.', 'error'); return; }
    keepUserSwatchLibrary(lib);
    const { blob, skipped } = writeAse(lib);
    downloadBlob(blob, `${name}.ase`);
    if (skipped) toast(`${skipped} gradient or pattern swatch${skipped === 1 ? '' : 'es'} left out of the ASE file.`);
  }
}
