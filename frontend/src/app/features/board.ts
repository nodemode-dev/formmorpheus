// The story board (#44 part 4): panels, Make Scenes (the board laid out as scenes with its sketches on a Board
// track, which plays and exports as an animatic) and a contact sheet of every panel as a picture.
import type { FeatureKit } from '../feature-kit';
import { addPanel, boardOf, clearSketch, makeScenes, movePanel, panelStarts, removePanel, undoSketchStroke } from '../../engine/board';
import type { Movie } from '../../engine/types';
import { BoardView, drawPanel } from '../../ui/board-view';
import { t } from '../../ui/i18n';
import { tf } from '../../ui/i18n-fill';
import { toast } from '../../ui/toast';
import { platform } from '../../platform';
import '../../styles/board.css';

/** Every panel in a grid, three across, with its number, length, note and dialogue under it. */
async function contactSheet(m: Movie): Promise<Blob> {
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
    drawPanel(ctx, p, m, x, y, cw);
    ctx.strokeStyle = '#c8c8cc'; ctx.lineWidth = 1; ctx.strokeRect(x + 0.5, y + 0.5, cw - 1, th - 1);
    ctx.fillStyle = '#111111'; ctx.font = '600 16px Inter, sans-serif';
    ctx.fillText(`${i + 1}`, x, y + th + 10);
    ctx.fillStyle = '#6b6b72'; ctx.font = '14px Inter, sans-serif';
    ctx.fillText(`${Math.round((p.frames / m.fps) * 10) / 10} s · ${starts[i] + 1}`, x + 36, y + th + 12);
    ctx.fillStyle = '#111111'; ctx.font = '15px Inter, sans-serif';
    const used = p.note ? wrap(p.note, x, y + th + 36, cw, 2) : 0;
    if (p.dialogue) { ctx.fillStyle = '#3a3a40'; ctx.font = 'italic 15px Inter, sans-serif'; wrap(`"${p.dialogue}"`, x, y + th + 36 + used * 20 + (used ? 6 : 0), cw, 2); }
  });
  return cv.convertToBlob({ type: 'image/png' });
}

export function installBoard(kit: FeatureKit): BoardView {
  const { engine, commands } = kit;
  const view = new BoardView(engine);
  const has = (): boolean => !!engine.movie;
  const panels = (): number => (engine.movie ? boardOf(engine.movie).panels.length : 0);

  const add = (): void => {
    const after = view.current;
    let id = '';
    if (engine.run('Add Panel', (m) => { const r = addPanel(m, after); id = r.id; return r.movie; })) view.pick(id);
  };
  view.onAct = (act) => {
    const id = view.current;
    if (!id) return;
    if (act === 'earlier' || act === 'later') engine.run('Move Panel', (m) => movePanel(m, id, act === 'earlier' ? -1 : 1));
    else if (act === 'delete') engine.run('Delete Panel', (m) => removePanel(m, id));
    else if (act === 'undo') engine.run('Undo Stroke', (m) => undoSketchStroke(m, id));
    else if (act === 'clear') engine.run('Clear Sketch', (m) => clearSketch(m, id));
  };

  commands.add(
    { id: 'board-add', label: 'Add Panel', enabled: has, mutates: true, group: 'Create', description: 'Adds a story panel after the picked one, two seconds long.', run: add },
    {
      id: 'board-scenes', label: 'Make Scenes', enabled: () => panels() > 0, mutates: true, group: 'Movie',
      description: 'Lays the board out on the timeline: each panel a scene, its sketch a Vector drawing on the Board track, ready to play and export as an animatic.',
      run: () => {
        let n = 0;
        if (engine.run('Make Scenes', (m) => { const r = makeScenes(m, (k) => tf('Panel {n}', { n: k }), t('Board')); n = r.count; return r.movie; })) {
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
        const blob = await contactSheet(m);
        const name = `${m.name || 'Board'} board.png`;
        platform.files.download(blob, name);
        toast(t('{file} saved.').replace('{file}', name), 'info', { ms: 2000 });
      },
    },
  );
  kit.menu('Movie', ['-', 'board-add', 'board-scenes', 'board-sheet']);
  return view;
}
