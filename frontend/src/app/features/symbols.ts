// Symbols (#44 part 3): Convert to Symbol (F8), instances that share one set of tracks, edit in place (an edit inside
// any instance reaches all of them), Break Apart, Graphic play (loop, once, single frame), frame labels, the Library's
// symbol rows with previews, and a symbol as a .fmsym file of its own to share between movies.
import type { FeatureKit } from '../feature-kit';
import { groupCtx } from '../../engine/group-ctx';
import { srcFrame } from '../../engine/retime';
import {
  addSymbols, breakApart, convertToSymbol, deleteSymbols, duplicateSymbol, labelAt, placeSymbol, renameSymbol,
  setInstancePlay, setLabels, setSymbolType, symbolById, symbolClosure, symbolsOf, syncSymbols, unusedSymbols,
} from '../../engine/symbols';
import { findContent } from '../../engine/transform';
import { usedAssetIds } from '../../engine/asset-gc';
import { newMovie } from '../../engine/model';
import type { Asset, Content, Movie, SymbolDef, SymbolPlay, SymbolType } from '../../engine/types';
import { packMovie, unpackMovie } from '../../io/fmo';
import { promptName, confirmAction } from '../../ui/dialogs';
import { PopupMenu } from '../../ui/menu';
import { askSymbol } from '../../ui/symbol-dialog';
import { SYMBOL_DRAG } from '../../ui/frames-dock';
import { buttonSymbols } from '../../ui/symbol-pref';
import { el } from '../../ui/dom';
import { t } from '../../ui/i18n';
import { tf } from '../../ui/i18n-fill';
import { toast } from '../../ui/toast';
import { platform } from '../../platform';
import type { EditRun } from '../edit-targets';

/** What the Frames Library needs from symbols: placing one, its row menu, and a small picture of it. */
export interface SymbolsKit {
  place(sid: string, client?: { x: number; y: number }): void;
  menu(sid: string, x: number, y: number): void;
  /** An object URL of the symbol's first frame, or null until it is drawn; `onPreview` runs when one is ready. */
  preview(sid: string): string | null;
  onPreview(fn: () => void): void;
  /** Duplicate Symbol or Delete Symbol of the row menu, on symbol `sid`. */
  edit(sid: string, id: 'symbol-duplicate' | 'symbol-delete'): EditRun;
}

export function installSymbols(kit: FeatureKit): SymbolsKit {
  const { engine, commands, stage, renderer } = kit;
  engine.addCommitHook(syncSymbols);

  const has = (): boolean => !!engine.movie;
  /** The symbol a row menu was opened on; otherwise the one of the picked instance. */
  let fromRow: string | null = null;
  const instance = (): Content | null => engine.selected.find((c) => !!c.symbol) ?? null;
  const current = (): SymbolDef | null => {
    const m = engine.movie;
    if (!m) return null;
    const id = fromRow ?? instance()?.symbol?.id ?? null;
    return id ? symbolById(m, id) : null;
  };
  const done = (): void => { fromRow = null; };
  /** The instance being edited in place (the open group), or the picked one. */
  const editing = (): Content | null => {
    const m = engine.movie;
    const open = groupCtx.target();
    const c = m && open ? findContent(m, open) : null;
    return c?.symbol ? c : instance();
  };

  const place = (sid: string, client?: { x: number; y: number }): void => {
    const m = engine.movie;
    if (!m) return;
    let at: { x: number; y: number } | null = null;
    const view = stage.currentView;
    if (client && view) {
      const [sx, sy] = stage.nav.local({ clientX: client.x, clientY: client.y });
      at = { x: (sx - view.ox) / view.scale - m.width / 2, y: (sy - view.oy) / view.scale - m.height / 2 };
    }
    engine.run('Place Symbol', (mm) => { const r = placeSymbol(mm, sid, engine.frame, at); return { movie: r.movie, select: [r.id] }; });
    done();
  };

  const play = (p: SymbolPlay): void => {
    const c = instance();
    if (c) engine.run('Symbol Play', (m) => setInstancePlay(m, c.id, p));
  };
  const graphic = (): boolean => { const c = instance(), m = engine.movie; return !!(c?.symbol && m && symbolById(m, c.symbol.id)?.type === 'graphic'); };

  // .fmsym: a small movie holding the symbol, the symbols it places, and the pictures they use
  const picker = el<HTMLInputElement>('<input type="file" hidden accept=".fmsym">');
  document.body.appendChild(picker);
  const exportSymbol = async (def: SymbolDef): Promise<void> => {
    const m = engine.movie;
    if (!m) return;
    const defs = symbolClosure(m, def.id);
    const shell: Movie = { ...newMovie({ name: def.name, width: m.width, height: m.height, fps: m.fps }), tracks: [], symbols: defs };
    const assets: Record<string, Asset> = {};
    const blobs = new Map<string, Blob>();
    for (const id of usedAssetIds([shell])) {
      if (m.assets[id]) assets[id] = m.assets[id];
      const b = engine.assets.get(id);
      if (b) blobs.set(id, b);
    }
    const blob = await packMovie({ ...shell, assets }, [], [], blobs, null, false);
    const name = await platform.files.download(blob, `${def.name || 'Symbol'}.fmsym`);
    if (name) toast(t('{file} saved.').replace('{file}', name), 'info', { ms: 2000 });
  };
  picker.addEventListener('change', () => {
    const file = picker.files?.[0];
    picker.value = '';
    if (!file || !engine.movie) return;
    void (async () => {
      try {
        const got = await unpackMovie(file);
        const defs = symbolsOf(got.movie);
        if (!defs.length) { toast(t('This file holds no symbols.'), 'error'); return; }
        const added: string[] = [];
        for (const [id, blob] of got.assets) if (!engine.assets.has(id)) { engine.assets.set(id, blob); added.push(id); }
        const ok = engine.run('Import Symbols', (m) => {
          const r = addSymbols(m, defs);
          const table: Record<string, Asset> = {};
          for (const [id, a] of Object.entries(got.movie.assets)) if (!m.assets[id]) table[id] = a;
          return { ...r.movie, assets: { ...r.movie.assets, ...table } };
        });
        if (!ok) { for (const id of added) engine.assets.delete(id); return; }
        toast(defs.length === 1 ? t('1 symbol was added to the Library.') : tf('{n} symbols were added to the Library.', { n: defs.length }), 'info', { ms: 2400 });
      } catch {
        toast(t('This file could not be read as symbols.'), 'error');
      }
    })();
  });

  commands.add(
    {
      id: 'convert-to-symbol', label: 'Convert to Symbol...', keys: ['F8'], icon: 'layers', enabled: () => engine.selection.content.length > 0, mutates: true, group: 'Edit',
      description: 'Makes the picked blocks a symbol: a reusable piece whose instances all change when one is edited.',
      run: async () => {
        const ids = engine.selection.content.slice();
        const first = engine.selected[0];
        const answer = await askSymbol(first?.kind === 'group' ? first.name : t('Symbol'));
        if (!answer) return;
        const type: SymbolType = answer.type === 'button' && !buttonSymbols() ? 'graphic' : answer.type;
        engine.run('Convert to Symbol', (m) => { const r = convertToSymbol(m, ids, answer.name, type); return { movie: r.movie, select: [r.id] }; });
      },
    },
    {
      id: 'symbol-edit', label: 'Edit Symbol in Place', enabled: () => !!instance(), group: 'Edit',
      description: 'Opens the picked instance to change its blocks; every instance of the symbol follows.',
      run: () => { const c = instance(); if (c) groupCtx.open(c.id); },
    },
    {
      id: 'break-apart', label: 'Break Apart', keys: ['Shift+Mod+B'], enabled: () => !!instance(), mutates: true, group: 'Edit',
      description: 'Turns the picked instance into a plain group, no longer linked to its symbol.',
      run: () => { const c = instance(); if (c) engine.run('Break Apart', (m) => breakApart(m, c.id)); },
    },
    { id: 'symbol-loop', label: 'Loop', enabled: graphic, checked: () => instance()?.symbol?.play === 'loop', mutates: true, group: 'Animate', run: () => play('loop') },
    { id: 'symbol-once', label: 'Play Once', enabled: graphic, checked: () => instance()?.symbol?.play === 'once', mutates: true, group: 'Animate', run: () => play('once') },
    { id: 'symbol-single', label: 'Single Frame', enabled: graphic, checked: () => instance()?.symbol?.play === 'single', mutates: true, group: 'Animate', run: () => play('single') },
    {
      id: 'symbol-label', label: 'Add Frame Label...', enabled: () => !!editing(), mutates: true, group: 'Animate',
      description: 'Names the frame of the symbol\'s own timeline that shows at the Playhead.',
      run: async () => {
        const c = editing(), m = engine.movie;
        if (!c?.symbol || !m) return;
        const def = symbolById(m, c.symbol.id);
        if (!def) return;
        const frame = Math.max(0, Math.min(def.duration - 1, Math.floor(srcFrame(c, Math.max(0, engine.frame - c.start)))));
        const name = await promptName(t('Frame label'), labelAt(def, frame) ?? '', t('Add'));
        if (!name) return;
        engine.run('Frame Label', (mm) => setLabels(mm, def.id, [...(def.labels ?? []).filter((l) => l.frame !== frame), { frame, name }]));
      },
    },
    {
      id: 'symbol-place', label: 'Place Symbol', enabled: () => !!current(), mutates: true, group: 'Create',
      run: () => { const d = current(); if (d) place(d.id); },
    },
    {
      id: 'symbol-rename', label: 'Rename Symbol...', enabled: () => !!current(), mutates: true, group: 'Edit',
      run: async () => {
        const d = current();
        done();
        if (!d) return;
        const name = await promptName(t('Rename Symbol'), d.name, t('Rename'));
        if (name) engine.run('Rename Symbol', (m) => renameSymbol(m, d.id, name));
      },
    },
    {
      id: 'symbol-duplicate', label: 'Duplicate Symbol', enabled: () => !!current(), mutates: true, group: 'Edit',
      run: () => { const d = current(); done(); if (d) engine.run('Duplicate Symbol', (m) => duplicateSymbol(m, d.id, (n) => tf('{name} copy', { name: n })).movie); },
    },
    {
      id: 'symbol-type-graphic', label: 'Graphic', enabled: () => !!current(), checked: () => current()?.type === 'graphic', mutates: true, group: 'Edit',
      run: () => { const d = current(); done(); if (d) engine.run('Symbol Type', (m) => setSymbolType(m, d.id, 'graphic')); },
    },
    {
      id: 'symbol-type-clip', label: 'Movie Clip', enabled: () => !!current(), checked: () => current()?.type === 'clip', mutates: true, group: 'Edit',
      run: () => { const d = current(); done(); if (d) engine.run('Symbol Type', (m) => setSymbolType(m, d.id, 'clip')); },
    },
    {
      id: 'symbol-type-button', label: 'Button', enabled: () => !!current() && buttonSymbols(), checked: () => current()?.type === 'button', mutates: true, group: 'Edit',
      run: () => { const d = current(); done(); if (d && buttonSymbols()) engine.run('Symbol Type', (m) => setSymbolType(m, d.id, 'button')); },
    },
    {
      id: 'symbol-delete', label: 'Delete Symbol', enabled: () => { const d = current(), m = engine.movie; return !!(d && m && unusedSymbols(m).includes(d.id)); }, mutates: true, group: 'Edit',
      run: () => { const d = current(); done(); if (d) engine.run('Delete Symbol', (m) => deleteSymbols(m, [d.id])); },
    },
    {
      id: 'symbol-delete-unused', label: 'Delete Unused Symbols', enabled: () => !!engine.movie && unusedSymbols(engine.movie).length > 0, mutates: true, group: 'Edit',
      run: async () => {
        const m = engine.movie;
        if (!m) return;
        const ids = unusedSymbols(m);
        if (!ids.length) return;
        const ok = await confirmAction(t('Delete Unused Symbols'), ids.length === 1 ? t('1 symbol that no instance uses will be deleted.') : tf('{n} symbols that no instance uses will be deleted.', { n: ids.length }), t('Delete'), true);
        if (ok) engine.run('Delete Unused Symbols', (mm) => deleteSymbols(mm, ids));
      },
    },
    {
      id: 'symbol-export', label: 'Symbol as File...', enabled: () => !!current(), group: 'File',
      description: 'Saves the symbol, the symbols it places and the pictures they use as a .fmsym file to bring into another movie.',
      run: () => { const d = current(); done(); if (d) void exportSymbol(d); },
    },
    {
      id: 'symbol-import', label: 'Symbols from File...', enabled: has, group: 'File',
      description: 'Adds the symbols of a .fmsym file to this movie\'s Library.',
      run: () => picker.click(),
    },
  );
  kit.menu('Content', ['-', 'convert-to-symbol', 'symbol-edit', 'break-apart', { label: 'Symbol Play', items: ['symbol-loop', 'symbol-once', 'symbol-single'] }, 'symbol-label', 'symbol-delete-unused']);
  kit.menu('File', ['symbol-import', 'symbol-export']);
  kit.contentMenu(['convert-to-symbol', 'symbol-edit', 'break-apart']);

  const rowMenu = new PopupMenu(commands, null, true);
  rowMenu.setItems(['symbol-place', 'symbol-rename', 'symbol-duplicate', { label: 'Type', items: ['symbol-type-graphic', 'symbol-type-clip', 'symbol-type-button'] }, 'symbol-export', '-', 'symbol-delete']);
  rowMenu.onClose = () => { setTimeout(done, 0); };

  // a dropped symbol row lands where it was dropped
  stage.root.addEventListener('dragover', (e) => {
    if (!e.dataTransfer?.types.includes(SYMBOL_DRAG)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
  });
  stage.root.addEventListener('drop', (e) => {
    const sid = e.dataTransfer?.getData(SYMBOL_DRAG);
    if (!sid) return;
    e.preventDefault();
    e.stopPropagation();
    place(sid, { x: e.clientX, y: e.clientY });
  }, true);

  // previews: the first frame of each symbol, drawn once per change of the symbol
  const urls = new Map<string, { def: SymbolDef; url: string | null }>();
  const listeners: Array<() => void> = [];
  let busy = false;
  const draw = async (): Promise<void> => {
    if (busy) return;
    busy = true;
    try {
      for (;;) {
        const m = engine.movie;
        const todo = m ? symbolsOf(m).find((s) => urls.get(s.id)?.def !== s) : undefined;
        if (!m || !todo) break;
        const entry = { def: todo, url: null as string | null };
        const old = urls.get(todo.id)?.url;
        urls.set(todo.id, entry);
        try {
          const inst = placeSymbol({ ...m, tracks: [], duration: Math.max(m.duration, todo.duration) }, todo.id, 0, null).movie.tracks[0].content[0];
          const shot: Movie = { ...m, tracks: [{ id: 'pv', name: '', hidden: false, content: [{ ...inst, symbol: inst.symbol ? { ...inst.symbol, play: 'single' } : undefined }] }], camera: undefined, sceneFx: undefined, subtitles: undefined, duration: Math.max(1, todo.duration) };
          const pw = 96, ph = Math.max(1, Math.round((pw * m.height) / m.width));
          await renderer.prepareFrame(shot, 0);
          const cv = new OffscreenCanvas(pw, ph);
          renderer.drawFrame(cv.getContext('2d') as unknown as CanvasRenderingContext2D, shot, 0, { scale: pw / m.width, ox: 0, oy: 0, width: pw, height: ph }, { backstage: false, background: m.background, transparentChecker: null, noCamera: true, exact: true });
          entry.url = URL.createObjectURL(await cv.convertToBlob({ type: 'image/png' }));
        } catch { entry.url = null; }
        if (old) URL.revokeObjectURL(old);
        for (const fn of listeners) fn();
      }
    } finally { busy = false; }
  };
  let shownId: string | null = null;
  const refresh = (): void => {
    const m = engine.movie;
    if ((m?.id ?? null) !== shownId) {
      shownId = m?.id ?? null;
      for (const v of urls.values()) if (v.url) URL.revokeObjectURL(v.url);
      urls.clear();
    }
    if (m?.symbols?.length) void draw();
  };
  engine.on('movie', refresh);
  engine.on('projects', refresh);

  return {
    place,
    menu: (sid, x, y) => { fromRow = sid; rowMenu.openAt(x, y); },
    preview: (sid) => urls.get(sid)?.url ?? null,
    onPreview: (fn) => { listeners.push(fn); },
    edit: (sid, id) => {
      const cmd = commands.get(id);
      const on = <T>(fn: () => T): T => { fromRow = sid; try { return fn(); } finally { done(); } };
      return { can: () => on(() => !!cmd && commands.enabled(cmd)), run: () => { on(() => commands.run(id)); }, label: cmd ? commands.label(cmd) : undefined };
    },
  };
}
