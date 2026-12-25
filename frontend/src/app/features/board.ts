// The story board (#44 part 4): panels, Make Scenes (the board laid out as scenes with its sketches on a Board
// track, which plays and exports as an animatic) and a contact sheet of every panel as a picture.
import type { FeatureKit } from '../feature-kit';
import { addPanel, boardOf, clearCams, clearSketch, duplicatePanels, makeScenes, movePanel, panelStarts, panelsFromImages, removePanel, removePanels, setBoardRef, setBoardSound, setPanelImage, setPanelSound, undoCam, undoSketchStroke } from '../../engine/board';
import { uid } from '../../engine/model';
import type { Asset, Movie } from '../../engine/types';
import { importMedia } from '../../media/import';
import { BoardAnimatic } from '../../ui/board-animatic';
import { BoardView, drawCams, drawPanel } from '../../ui/board-view';
import { t } from '../../ui/i18n';
import { comboOf } from '../../ui/commands';
import { anyDialogOpen } from '../../ui/dialogs';
import { PopupMenu } from '../../ui/menu';
import { tf } from '../../ui/i18n-fill';
import { toast } from '../../ui/toast';
import { platform } from '../../platform';
import '../../styles/board.css';

/** Every panel in a grid, three across, with its number, length, note and dialogue under it. */
async function contactSheet(m: Movie, blobs: Map<string, Blob>): Promise<Blob> {
  const pics = new Map<string, ImageBitmap>();
  for (const p of boardOf(m).panels) {
    const blob = p.image ? blobs.get(p.image) : undefined;
    if (p.image && blob && !pics.has(p.image)) { try { pics.set(p.image, await createImageBitmap(blob)); } catch { /* drawn without it */ } }
  }
  const b = boardOf(m);
  const cols = 3, cw = 560, gap = 32, pad = 48, th = Math.round((cw * m.height) / m.width), text = 132, ch = th + text;
  const rows = Math.max(1, Math.ceil(b.panels.length / cols));
  const W = pad * 2 + cols * cw + (cols - 1) * gap, H = pad * 2 + 56 + rows * ch + (rows - 1) * gap;
  const cv = new OffscreenCanvas(W, H);
  const ctx = cv.getContext('2d') as OffscreenCanvasRenderingContext2D;
  ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#111111'; ctx.font = '600 28px Inter, sans-serif'; ctx.textBaseline = 'top';
  ctx.fillText(m.name, pad, pad);
  const { starts } = panelStarts(b);
  const wrap = (s: string, x: number, y: number, max: number, lines: number): number => {
    const words = s.replace(/\s+/g, ' ').trim().split(' ');
    let line = '', n = 0;
    for (const w of words) {
      const next = line ? `${line} ${w}` : w;
      if (ctx.measureText(next).width > max && line) { ctx.fillText(line, x, y + n * 20); n++; line = w; if (n >= lines) return n; } else line = next;
    }
    if (line && n < lines) { ctx.fillText(line, x, y + n * 20); n++; }
    return n;
  };
  b.panels.forEach((p, i) => {
    const x = pad + (i % cols) * (cw + gap), y = pad + 56 + Math.floor(i / cols) * (ch + gap);
    drawPanel(ctx, p, m, x, y, cw, p.image ? pics.get(p.image) ?? null : null);
    drawCams(ctx, p.camera, m, x, y, cw);
    ctx.strokeStyle = '#c8c8cc'; ctx.lineWidth = 1; ctx.strokeRect(x + 0.5, y + 0.5, cw - 1, th - 1);
    ctx.fillStyle = '#111111'; ctx.font = '600 16px Inter, sans-serif';
    ctx.fillText(`${i + 1}`, x, y + th + 10);
    ctx.fillStyle = '#6b6b72'; ctx.font = '14px Inter, sans-serif';
    ctx.fillText(`${Math.round((p.frames / m.fps) * 10) / 10} s · ${starts[i] + 1}`, x + 36, y + th + 12);
    ctx.fillStyle = '#111111'; ctx.font = '15px Inter, sans-serif';
    const used = p.note ? wrap(p.note, x, y + th + 36, cw, 2) : 0;
    if (p.dialogue) { ctx.fillStyle = '#3a3a40'; ctx.font = 'italic 15px Inter, sans-serif'; wrap(`"${p.dialogue}"`, x, y + th + 36 + used * 20 + (used ? 6 : 0), cw, 2); }
  });
  for (const bmp of pics.values()) bmp.close();
  return cv.convertToBlob({ type: 'image/png' });
}

type Got = { asset: Asset; blob: Blob };

/** Pictures as image assets: what the browser decodes is kept as it is, anything else goes through the importer. */
async function pictures(files: File[], m: Movie): Promise<Got[]> {
  const out: Got[] = [];
  for (const f of files) {
    try {
      const bmp = await createImageBitmap(f);
      out.push({ asset: { id: uid('a'), kind: 'image', name: f.name.replace(/\.[^.]+$/, ''), mime: f.type || 'image/png', width: bmp.width, height: bmp.height, frames: 0, size: f.size }, blob: f });
      bmp.close();
      continue;
    } catch { /* not a picture the browser reads directly */ }
    try {
      const hit = (await importMedia(f, m, 0)).assets.find((a) => a.asset.kind === 'image' || a.asset.kind === 'pixels');
      if (hit) out.push({ asset: { ...hit.asset, kind: 'image' }, blob: hit.blob });
      else toast(tf('{name} is not a picture.', { name: f.name }), 'error');
    } catch (e) { toast(e instanceof Error ? e.message : tf('{name} is not a picture.', { name: f.name }), 'error'); }
  }
  return out;
}

async function sound(file: File, m: Movie): Promise<Got | null> {
  try {
    const hit = (await importMedia(file, m, 0)).assets.find((a) => a.asset.kind === 'audio');
    if (hit) return hit;
  } catch (e) { toast(e instanceof Error ? e.message : tf('{name} is not a sound.', { name: file.name }), 'error'); return null; }
  toast(tf('{name} is not a sound.', { name: file.name }), 'error');
  return null;
}

const isSound = (f: File): boolean => /^audio\//.test(f.type) || /\.(wav|mp3|aac|m4a|flac|ogg|oga|opus|aif|aiff|caf)$/i.test(f.name);

export function installBoard(kit: FeatureKit): BoardView {
  const { engine, commands } = kit;
  const view = new BoardView(engine);
  const player = new BoardAnimatic(engine, view.root);
  const has = (): boolean => !!engine.movie;
  const panels = (): number => (engine.movie ? boardOf(engine.movie).panels.length : 0);
  const picked = (): boolean => has() && !!view.current && boardOf(engine.movie as Movie).panels.some((p) => p.id === view.current);
  const keep = (m: Movie, got: Got[]): Movie => {
    for (const g of got) engine.assets.set(g.asset.id, g.blob);
    return { ...m, assets: { ...m.assets, ...Object.fromEntries(got.map((g) => [g.asset.id, g.asset])) } };
  };

  /** Board commands run from a menu or the palette in another interface bring the Board up, so what they do shows. */
  const showBoard = (): void => { if (!view.root.offsetParent) commands.run('interface-board'); };
  const add = (): void => {
    const after = view.current;
    let id = '';
    showBoard();
    if (engine.run('Add Panel', (m) => { const r = addPanel(m, after); id = r.id; return r.movie; })) view.pick(id);
  };
  /** Pictures onto `panel` (the first one; the rest as new panels after it), or each as a new panel after the picked one. */
  const placePictures = async (files: File[], panel: string | null): Promise<void> => {
    const m = engine.movie;
    if (!m || !files.length) return;
    const got = await pictures(files, m);
    if (!got.length) return;
    let ids: string[] = [];
    engine.run(got.length === 1 ? 'Import Picture' : 'Import Pictures', (mm) => {
      let next = keep(mm, got), rest = got;
      if (panel) { next = setPanelImage(next, panel, got[0].asset.id); rest = got.slice(1); ids = [panel]; }
      if (rest.length) { const r = panelsFromImages(next, panel ?? view.current, rest.map((g) => g.asset.id)); next = r.movie; ids = [...ids, ...r.ids]; }
      return next;
    });
    if (ids.length) view.pick(ids[0]);
  };
  const placeSound = async (file: File, panel: string | null): Promise<void> => {
    const m = engine.movie;
    if (!m) return;
    const got = await sound(file, m);
    if (!got) return;
    engine.run(panel ? 'Attach Sound' : 'Board Sound', (mm) => {
      const next = keep(mm, [got]), s = { asset: got.asset.id, trim: 0, volume: 1 };
      return panel ? setPanelSound(next, panel, s) : setBoardSound(next, s);
    });
  };
  const pick = async (accept: string, multiple: boolean): Promise<File[]> => platform.files.pick({ accept, multiple });
  const openScene = (): void => {
    const m = engine.movie, p = m ? boardOf(m).panels.find((x) => x.id === view.current) : undefined;
    const s = p?.scene ? (m?.scenes ?? []).find((x) => x.id === p.scene) : undefined;
    if (!m || !s) { toast(t('Make Scenes links each panel to its scene.'), 'info', { ms: 2400 }); return; }
    commands.run('interface-dream');
    engine.seek(Math.min(s.start, m.duration - 1));
  };
  const toggleRef = (): void => {
    const id = view.current, m = engine.movie;
    if (!id || !m) return;
    const on = boardOf(m).ref?.panel === id;
    if (engine.run(on ? 'Stop Reference' : 'Use as Reference', (mm) => setBoardRef(mm, on ? null : id, boardOf(mm).ref?.opacity ?? 0.4)) && !on) {
      toast(t('The panel shows under the Stage while you draw, in its scene once Make Scenes has linked it. It is never exported.'), 'info', { ms: 3200 });
    }
  };
  view.onFiles = (files, panel) => {
    const snd = files.filter(isSound), pic = files.filter((f) => !isSound(f));
    void (async () => {
      if (pic.length) await placePictures(pic, panel);
      if (snd.length) await placeSound(snd[0], panel ?? view.current);
    })();
  };
  view.onAct = (act) => {
    const id = view.current;
    if (!id) return;
    if (act === 'earlier' || act === 'later') engine.run('Move Panel', (m) => movePanel(m, id, act === 'earlier' ? -1 : 1));
    else if (act === 'delete') engine.run('Delete Panel', (m) => removePanel(m, id));
    else if (act === 'undo') engine.run('Undo Stroke', (m) => undoSketchStroke(m, id));
    else if (act === 'clear') engine.run('Clear Sketch', (m) => clearSketch(m, id));
    else if (act === 'cam-undo') engine.run('Undo Direction', (m) => undoCam(m, id));
    else if (act === 'cam-clear') engine.run('Clear Directions', (m) => clearCams(m, id));
    else if (act === 'image') void pick('image/*', false).then((f) => placePictures(f, id));
    else if (act === 'image-off') engine.run('Remove Picture', (m) => setPanelImage(m, id, null));
    else if (act === 'sound') void pick('audio/*', false).then((f) => (f[0] ? placeSound(f[0], id) : undefined));
    else if (act === 'sound-off') engine.run('Remove Sound', (m) => setPanelSound(m, id, null));
    else if (act === 'scene') openScene();
    else if (act === 'ref') toggleRef();
  };

  commands.add(
    { id: 'board-add', label: 'Add Panel', enabled: has, mutates: true, group: 'Create', description: 'Adds a story panel after the picked one, two seconds long.', run: add },
    {
      id: 'board-scenes', label: 'Make Scenes', enabled: () => panels() > 0, mutates: true, group: 'Movie',
      description: 'Lays the board out on the timeline: each panel a scene, its sketch a Vector drawing on the Board track, ready to play and export as an animatic.',
      run: () => {
        let n = 0;
        const names = { sketch: t('Board'), pictures: t('Board Pictures'), sound: t('Board Sounds'), music: t('Board Music') };
        if (engine.run('Make Scenes', (m) => { const r = makeScenes(m, (k) => tf('Panel {n}', { n: k }), names); n = r.count; return r.movie; })) {
          toast(n === 1 ? t('1 panel became a scene on the Board track.') : tf('{n} panels became scenes on the Board track.', { n }), 'info', { ms: 2600 });
        }
      },
    },
    {
      id: 'board-sheet', label: 'Contact Sheet', enabled: () => panels() > 0, group: 'File',
      description: 'Saves every panel of the board, with its number, length, note and dialogue, as one picture.',
      run: async () => {
        const m = engine.movie;
        if (!m) return;
        const blob = await contactSheet(m, engine.assets);
        const name = await platform.files.download(blob, `${m.name || 'Board'} board.png`);
        if (name) toast(t('{file} saved.').replace('{file}', name), 'info', { ms: 2000 });
      },
    },
  );
  commands.add(
    { id: 'board-play', label: 'Play Animatic', enabled: () => panels() > 0, group: 'Movie', description: 'Plays the board in a player over it: each panel for its length, with its dissolve or wipe, its camera directions, its sound and the board sound.', run: () => { showBoard(); player.show(view.current); } },
    { id: 'board-import', label: 'Import Pictures', enabled: has, mutates: true, group: 'Create', description: 'Makes a story panel of each picture you pick, with the picture under an empty sketch, after the picked panel.', run: () => { void pick('image/*', true).then((f) => { if (f.length) showBoard(); return placePictures(f, null); }); } },
    { id: 'board-sound', label: 'Board Sound', enabled: has, mutates: true, group: 'Movie', description: 'Picks a sound or music file heard under the whole board, in the animatic and on the Board Music track Make Scenes writes.', run: () => { void pick('audio/*', false).then((f) => (f[0] ? placeSound(f[0], null) : undefined)); } },
    { id: 'board-sound-off', label: 'Remove Board Sound', enabled: () => has() && !!boardOf(engine.movie as Movie).sound, mutates: true, group: 'Movie', run: () => { engine.run('Remove Board Sound', (m) => setBoardSound(m, null)); } },
    { id: 'board-draw', label: 'Drawing Layout', keys: [], enabled: picked, checked: () => view.focusOn, group: 'View', description: 'Opens the picked panel large, over the whole board, to draw on; Back to Board or Escape returns.', run: () => { showBoard(); view.setFocus(!view.focusOn); } },
    { id: 'board-ref', label: 'Use as Reference', enabled: picked, checked: () => has() && boardOf(engine.movie as Movie).ref?.panel === view.current, mutates: true, group: 'View', description: 'Shows the picked panel faintly under the Stage while you draw, in its scene once Make Scenes has linked it. It is never exported.', run: toggleRef },
    { id: 'board-open-scene', label: 'Open Scene', enabled: picked, group: 'View', description: 'Goes to the scene Make Scenes made for the picked panel, in the Dream interface.', run: openScene },
    {
      id: 'board-duplicate', label: 'Duplicate Panel', keys: ['Mod+D'], scope: 'board', enabled: () => has() && view.pickedIds().length > 0, mutates: true, group: 'Edit',
      description: 'Copies the picked panels (Ctrl or Shift picks several) with their drawing, picture, sound, note, dialogue, length and camera directions, each right after its own, in one step.',
      run: () => {
        const ids = view.pickedIds();
        if (!ids.length) return;
        showBoard();
        let made: string[] = [];
        if (engine.run(ids.length > 1 ? 'Duplicate Panels' : 'Duplicate Panel', (m) => { const r = duplicatePanels(m, ids); made = r.ids; return r.movie; })) view.pickMany(made);
      },
    },
    {
      id: 'board-delete', label: 'Delete Panel', enabled: () => has() && view.pickedIds().length > 0, mutates: true, group: 'Edit',
      description: 'Takes the picked panels off the board (Undo brings them back).',
      run: () => { const ids = view.pickedIds(); if (ids.length) engine.run(ids.length > 1 ? 'Delete Panels' : 'Delete Panel', (m) => removePanels(m, ids)); },
    },
  );
  kit.menu('Movie', ['-', 'board-add', 'board-duplicate', 'board-import', 'board-sound', 'board-sound-off', 'board-scenes', 'board-play', 'board-sheet']);
  // a panel card's right-click menu
  const cardMenu = new PopupMenu(commands, null, true);
  cardMenu.setItems(['board-duplicate', 'board-add', '-', 'board-draw', 'board-ref', 'board-open-scene', '-', 'board-delete']);
  view.onMenu = (x, y) => cardMenu.openAt(x, y);
  // the Board hides the Timeline: Delete and Duplicate are the picked panels', the rest do nothing; in the Drawing Layout the cards are hidden too
  kit.editTarget((act) => (!view.root.offsetParent ? undefined : act === 'duplicate' ? 'board-duplicate' : act === 'delete' && !view.focusOn ? 'board-delete' : null));
  // the Board's own keys (Duplicate Panel on Mod+D) win over the global ones while the Board shows
  window.addEventListener('keydown', (e) => {
    if (e.defaultPrevented || !view.root.offsetParent || anyDialogOpen()) return;
    if ((e.target as Element | null)?.closest?.('input, textarea, select, [contenteditable="true"]')) return;
    const cmd = commands.forScoped('board', comboOf(e));
    if (!cmd) return;
    e.preventDefault();
    e.stopPropagation();
    if (!e.repeat) commands.run(cmd.id);
  }, true);
  return view;
}
