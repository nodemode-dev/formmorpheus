// The interfaces of one window (DEV_PLAN #44): Dream, the Stage over the Timeline of blocks, and Frames, a frame grid
// with a tools column, Properties and the Library. Both arrange the same movie, engine and commands; nothing here
// is a feature of its own. The movie keeps the interface it was last open in (Movie.layout); new movies take the
// choice in Preferences > General > New movies. The iPad keeps Dream.
import type { FeatureKit } from '../feature-kit';
import * as ops from '../../engine/ops';
import * as keyOps from '../../engine/key-ops';
import { evalLane, laneFrames } from '../../engine/keys';
import { layoutOf, withLayout } from '../../engine/layout';
import { groupCtx } from '../../engine/group-ctx';
import type { Content, UiLayout } from '../../engine/types';
import { FrameGrid } from '../../ui/frames-grid';
import { FramesDock, type DockSymbols } from '../../ui/frames-dock';
import type { BoardView } from '../../ui/board-view';
import type { ShapeTool } from '../../ui/shape-stage';
import { el, q, setClass } from '../../ui/dom';
import { t } from '../../ui/i18n';
import { icon } from '../../ui/icons';
import { platform } from '../../platform';
import { vectorHoldLonger, type VectorKit } from './vector';
import '../../styles/frames.css';

const TOOLS: Array<[string, string, string]> = [
  ['select', 'cursor', 'Selection'],
  ['rect', 'tRect', 'Rectangle'],
  ['ellipse', 'tEllipseShape', 'Ellipse'],
  ['polygon', 'tPolygon', 'Polygon'],
  ['star', 'tStar', 'Star'],
  ['line', 'tLine', 'Line'],
  ['pen', 'tPen', 'Pen'],
  ['brush', 'tBrush', 'Brush'],
  ['text', 'tType', 'Text'],
];

export function installInterfaces(kit: FeatureKit, vector: VectorKit, symbols: DockSymbols | null = null, board: BoardView | null = null): void {
  const { root, engine, commands, stage } = kit;
  const main = q(root, '.fm-main');
  const has = (): boolean => !!engine.movie;
  const desktop = platform.kind !== 'ipad';
  // Frames is for the desktop; Dream and Board are everywhere
  const shown = (): UiLayout => {
    const l = layoutOf(engine.movie);
    if (l === 'board' && board) return 'board';
    return desktop && l === 'frames' ? 'frames' : 'dream';
  };

  const tools = el(`<nav class="fm-fr-tools" aria-label="${t('Tools')}"></nav>`);
  for (const [id, ic, label] of TOOLS) {
    const b = el<HTMLButtonElement>(`<button class="fm-fr-tool" type="button" data-tool="${id}">${icon(ic, 18)}</button>`);
    b.title = t(label);
    b.setAttribute('aria-label', t(label));
    tools.appendChild(b);
  }
  tools.appendChild(el('<span class="fm-fr-tools-gap"></span>'));
  tools.appendChild(el(`<button class="fm-fr-tool" type="button" data-cmd="stage-fit">${icon('fitView', 18)}</button>`));
  const grid = new FrameGrid(engine, (id) => commands.run(id));
  const dock = new FramesDock(engine, symbols);
  main.append(tools, dock.root, grid.root);
  grid.editInner = (c) => { if (c.kind === 'vector') vector.editor.open(c.id); };
  // working inside a group: the frame grid shows its layers in Frames, the Timeline opens it in Dream
  const dreamOpen = groupCtx.open;
  groupCtx.open = (id) => { if (main.classList.contains('is-frames')) grid.setScope(id); else dreamOpen(id); };

  const switcher = el(`<div class="fm-ui-switch" role="group" aria-label="${t('Interface')}">
<button class="fm-ui-seg" type="button" data-ui="dream">${t('Dream')}</button>
<button class="fm-ui-seg" type="button" data-ui="frames">${t('Frames')}</button>
<button class="fm-ui-seg" type="button" data-ui="board">${t('Board')}</button>
</div>`);
  if (!desktop) q(switcher, '[data-ui="frames"]').remove();
  if (!board) q(switcher, '[data-ui="board"]').remove();
  if (board) main.appendChild(board.root);
  // first in the title bar's trailing group, so the bar's four columns stay as they are
  q(root, '.cv-zoom').prepend(switcher);
  switcher.addEventListener('click', (e) => {
    const id = (e.target as HTMLElement).closest<HTMLElement>('[data-ui]')?.dataset.ui;
    if (id) commands.run(`interface-${id}`);
  });

  const activeTool = (): string => {
    const k = stage.shapeStage.active;
    return k ?? 'select';
  };
  const setShape = (k: ShapeTool | null): void => {
    const now = stage.shapeStage.active;
    if (k === now) return;
    if (k === null) { if (now) stage.shapeStage.toggleTool(now); return; }
    stage.shapeStage.toggleTool(k);
  };
  tools.addEventListener('click', (e) => {
    const id = (e.target as HTMLElement).closest<HTMLElement>('[data-tool]')?.dataset.tool;
    if (!id || !engine.movie) return;
    if (id === 'select') setShape(null);
    else if (id === 'brush') {
      setShape(null);
      // the frame-based brush draws vectors: the picked Vector drawing, a picked raster drawing in Draw & Paint, else a new Vector drawing
      const c = engine.selected[0];
      if (c?.kind === 'vector') vector.editor.open(c.id, 'brush');
      else commands.run(c && (c.kind === 'drawing' || c.kind === 'flipbook') ? 'enter-content' : 'add-vector');
    } else if (id === 'text') { setShape(null); commands.run('add-text'); }
    else setShape(id as ShapeTool);
    patchTools();
  });

  const patchTools = (): void => {
    const on = activeTool();
    for (const b of Array.from(tools.querySelectorAll<HTMLButtonElement>('[data-tool]'))) {
      setClass(b, 'is-on', b.dataset.tool === on);
      const want = String(b.dataset.tool === on);
      if (b.getAttribute('aria-pressed') !== want) b.setAttribute('aria-pressed', want);
      if (b.disabled === has()) b.disabled = !has();
    }
  };

  let applied: UiLayout | null = null;
  const apply = (): void => {
    const l = shown();
    for (const b of Array.from(switcher.querySelectorAll<HTMLElement>('[data-ui]'))) {
      setClass(b, 'is-on', b.dataset.ui === l);
      const want = String(b.dataset.ui === l);
      if (b.getAttribute('aria-pressed') !== want) b.setAttribute('aria-pressed', want);
    }
    setClass(switcher, 'is-idle', !has());
    patchTools();
    if (l === applied) return;
    applied = l;
    setClass(main, 'is-frames', l === 'frames');
    setClass(main, 'is-board', l === 'board');
    root.dataset.ui = l;
    board?.schedule();
    // the Stage and the Timeline measure themselves on resize; one event refits both to the new arrangement
    window.dispatchEvent(new Event('resize'));
    grid.schedule();
    dock.schedule();
  };
  for (const ev of ['movie', 'projects', 'selection'] as const) engine.on(ev, apply);
  root.addEventListener('pointerup', () => requestAnimationFrame(patchTools));
  window.addEventListener('keyup', () => requestAnimationFrame(patchTools));

  const use = (l: UiLayout): void => {
    if (!engine.movie) return;
    // view state, kept in the movie but never an undo step
    engine.view((m) => withLayout(m, l));
    apply();
  };

  /** The block the frame commands work on: the picked one under the Playhead, else the one under it on the current layer. */
  const target = (): Content | null => {
    const m = engine.movie;
    if (!m) return null;
    const f = engine.frame;
    const over = (c: Content): boolean => f >= c.start && f < c.start + c.duration;
    const picked = engine.selected.find(over);
    if (picked) return picked;
    const tr = m.tracks.find((x) => x.id === engine.selection.track);
    return tr?.content.find(over) ?? null;
  };

  commands.add(
    { id: 'interface-dream', label: 'Dream', keys: ['Alt+Mod+1'], enabled: has, checked: () => shown() === 'dream', group: 'View', description: 'Shows the Stage over the Timeline of blocks.', run: () => use('dream') },
    { id: 'interface-frames', label: 'Frames', keys: ['Alt+Mod+2'], enabled: () => has() && desktop, checked: () => shown() === 'frames', group: 'View', description: 'Shows the frame grid, the tools column, Properties and the Library.', run: () => use('frames') },
    { id: 'interface-board', label: 'Board', keys: ['Alt+Mod+3'], enabled: () => has() && !!board, checked: () => shown() === 'board', group: 'View', description: 'Shows the story board: panels with a sketch, a note, dialogue and a length.', run: () => use('board') },
    {
      id: 'frames-key', label: 'Insert Keyframe', keys: ['F6'], enabled: () => !!target(), mutates: true, group: 'Animate',
      description: 'Adds a key at the Playhead to every lane of the block there (a Move and Scale lane when it has none).',
      run: () => {
        const c = target();
        if (!c) return;
        // in a Vector drawing a keyframe is a new drawing, starting as a copy of the one showing
        if (c.kind === 'vector') { if (!engine.selected.some((s) => s.id === c.id)) engine.select([c.id]); commands.run('vector-copy'); return; }
        const local = engine.frame - c.start;
        engine.run('Insert Keyframe', (m) => ops.updateContent(m, c.id, (cc) => {
          if (!cc.keys.length) return keyOps.addLane(cc, 'move', local, m.addKeyAtStart, 'linear');
          return cc.keys.reduce((out, lane) => (lane.kind === 'bones' || laneFrames(lane).includes(local) || !Object.keys(evalLane(cc, lane, local)).length ? out : keyOps.addLane(out, lane.kind, local, false, 'linear')), cc);
        }));
      },
    },
    {
      id: 'frames-insert', label: 'Insert Frame', keys: ['F5'], enabled: () => !!target(), mutates: true, group: 'Animate',
      description: 'Makes the block at the Playhead one frame longer; what follows on its layer moves along.',
      run: () => {
        const c = target();
        if (c?.kind === 'vector') vectorHoldLonger(kit, c);
        else if (c) engine.run('Insert Frame', (m) => ops.trimContent(m, c.id, 'end', 1, true));
      },
    },
    {
      id: 'frames-remove', label: 'Remove Frame', keys: ['Shift+F5'], enabled: () => (target()?.duration ?? 0) > 1, mutates: true, group: 'Animate',
      description: 'Makes the block at the Playhead one frame shorter; what follows on its layer moves back.',
      run: () => { const c = target(); if (c && c.duration > 1) engine.run('Remove Frame', (m) => ops.trimContent(m, c.id, 'end', -1, true)); },
    },
  );
  kit.menu('View', ['-', { label: 'Interface', items: ['interface-dream', 'interface-frames', 'interface-board'] }]);
  apply();
}
