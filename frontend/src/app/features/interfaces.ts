// The interfaces of one window (DEV_PLAN #44): Dream, the Stage over the Timeline of blocks, and Frames, a frame grid
// with a tools column, Properties and the Library. Both arrange the same movie, engine and commands; nothing here
// is a feature of its own. The movie keeps the interface it was last open in (Movie.layout); new movies take the
// choice in Preferences > General > New movies. The iPad keeps Dream.
import type { FeatureKit } from '../feature-kit';
import * as ops from '../../engine/ops';
import * as keyOps from '../../engine/key-ops';
import { evalLane, kindSpec, laneFrames } from '../../engine/keys';
import { layoutOf, withLayout } from '../../engine/layout';
import { groupCtx } from '../../engine/group-ctx';
import type { Content, Ease, KeyKind, LibItem, Movie, Track, UiLayout } from '../../engine/types';
import { tf } from '../../ui/i18n-fill';
import { holdTo, insertFrames, pullBack, removeFrames, removeKeyAt } from '../../engine/frame-ops';
import { innerBase, updateAny, withinOwner } from '../../engine/group-inner-ops';
import { lastKeys } from '../../engine/key-loops';
import { deleteKeys, easeKeys, keyEase } from '../../engine/key-select-ops';
import { LOOP_ITEMS, setLoopSource } from '../key-loop-commands';
import { copyRefs, pasteClips, reverseRefs } from '../../engine/key-sel-ops';
import type { KeyClip } from '../../engine/key-ops';
import { layerPick } from '../../ui/layer-pick';
import { findContent } from '../../engine/transform';
import { pathTo } from '../../engine/split-around';
import type { PathEase } from '../../engine/vector-keys';
import { copyPointKeys, deletePointKeys, easePointKeys, pastePointKeys, pointEase, pointMovieFrame, type PointClip } from '../../ui/frames-points';
import { applyLibAction, deleteLibItem, DRAWING_KINDS, dropLibItem, placeDrawing, renameLibItem, saveAction, saveClip, saveDrawing } from '../../engine/library-ops';
import { duplicateTrack } from '../../engine/track-ops';
import { flipIndexAt, flipStartOf } from '../../engine/model';
import { insertFrame, splitFrame } from '../../engine/flip-ops';
import { srcFrame } from '../../engine/retime';
import { FrameGrid, hiddenLanes, setLaneHidden } from '../../ui/frames-grid';
import { FramesDock, type DockSymbols } from '../../ui/frames-dock';
import { AddNewMenu } from '../../ui/add-new';
import { LayersTree } from '../../ui/layers-tree';
import { installFolders } from './folders';
import { installSchematic } from './schematic';
import { TimelineTabs } from '../../ui/timeline-tabs';
import { vecIndexAt, vecStarts } from '../../engine/vector-doc';
import { trimInner } from '../../engine/group-inner-ops';
import { addLayerAt, deleteLayer, renameLayer, dropLength, dropOnLayer, ensureLayer, layerBase, listOf, moveLayer, parseLibDrop, setLayerColor, setLayerPinned, trackById, withListOf, type LayerColor, type LibDrop } from '../../engine/layer-ops';
import { trackName } from '../../engine/model';
import { addTrack } from '../../engine/ops';
import { lockedAt } from '../../engine/lock-ops';
import '../../styles/layers-tree.css';
import '../../styles/studio.css';
import type { BoardView } from '../../ui/board-view';
import type { ShapeTool } from '../../ui/shape-stage';
import type { ShapeOp } from '../../ui/vec-studio/studio';
import { PopupMenu, type MenuItem } from '../../ui/menu';
import { effectMenu } from './effect-add';
import { keyChosen } from '../../ui/key-state';
import { promptName } from '../../ui/dialogs';
import { toast } from '../../ui/toast';
import { el, q, setClass, setHidden, setText, setTitle } from '../../ui/dom';
import { scrollHints } from '../../ui/scroll-hints';
import { t, tn } from '../../ui/i18n';
import { icon } from '../../ui/icons';
import { platform } from '../../platform';
import { type VectorKit } from './vector';
import { attachSizer } from '../../ui/panel-sizer';
import { scrollerBars } from '../../ui/drag-bar';
import '../../styles/frames.css';

/** The easings a key's right-click menu offers (the full set is in the Dream Timeline's key card). */
const EASES_MENU: Array<[Ease, string]> = [['linear', 'Linear'], ['out', 'Ease in'], ['in', 'Ease out'], ['inout', 'Ease in & out'], ['hold', 'Hold']];
const POINT_EASES: Array<[PathEase, string]> = [['linear', 'Linear'], ['smooth', 'Smooth'], ['hold', 'Hold']];
/** The Stage keeps at least this width when the Build panel or the right column is widened. */
const STAGE_MIN_W = 320;
/** Where each layout keeps whether its right column (Layers, Properties, Objects, the Library) is off. */
const DOCK_STORE: Partial<Record<UiLayout, string>> = { dream: 'formmorpheus.studio.dock', frames: 'formmorpheus.frames.dock' };

const TOOLS: Array<[string, string, string]> = [
  ['select', 'cursor', 'Selection'],
  ['vselect', 'selectStrokes', 'Select Strokes: pick the lines, fills and paths of a Vector drawing'],
  ['rect', 'tRect', 'Rectangle'],
  ['ellipse', 'tEllipseShape', 'Ellipse'],
  ['polygon', 'tPolygon', 'Polygon'],
  ['star', 'tStar', 'Star'],
  ['line', 'tLine', 'Line'],
  ['pen', 'tPen', 'Pen: editable vector paths'],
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
  const can = (id: string): boolean => { const c = commands.get(id); return !!c && commands.enabled(c); };
  const grid = new FrameGrid(engine, (id) => commands.run(id), can, (id) => { const c = commands.get(id); return !!c?.checked?.(); });
  const dock = new FramesDock(engine, symbols);
  // the Layers panel heads the right column, over Properties, Objects and the Library
  const layers = new LayersTree(engine, (id) => commands.run(id));
  dock.root.prepend(layers.root);
  // the right column and the Build panel widen and narrow from their inner edges; a double-click there resets
  const build = main.querySelector<HTMLElement>('.fm-build');
  const widthOf = (e: HTMLElement | null): number => (e && e.offsetParent ? e.getBoundingClientRect().width : 0);
  const room = (other: HTMLElement | null, min: number): number => Math.max(min, Math.min(window.innerWidth * 0.5, window.innerWidth - widthOf(other) - widthOf(tools) - STAGE_MIN_W));
  attachSizer({ panel: dock.root, host: main, name: '--fm-fr-dock-w', store: 'formmorpheus.frames.dockW', edge: 'start', min: 220, max: () => room(build, 220), label: 'Resize this panel (double-click resets)' });
  // drag bars a pen can hold, where the app hides native scrollbars: the frame grid both ways, Layers, each dock pane
  scrollerBars(q(grid.root, '.fm-fr-scroll'), ['x', 'y'], 'Scroll the frame grid');
  scrollerBars(q(layers.root, '.fm-lt-list'), ['y'], 'Scroll the Layers');
  for (const pane of Array.from(dock.root.querySelectorAll<HTMLElement>(':scope > .fm-fr-pane'))) scrollerBars(pane, ['y'], 'Scroll this panel');
  if (build) attachSizer({ panel: build, host: main, name: '--fm-build-w', store: 'formmorpheus.build.width', edge: 'end', min: 200, max: () => room(dock.root, 200), label: 'Resize this panel (double-click resets)' });
  // the shape bar: over the top of the Stage while a drawing or a block of the current layer is active
  const shapeBar = el(`<div class="fm-fr-shapebar" role="toolbar" aria-label="${t('Shapes')}" hidden>
<span class="fm-fr-shapewhat"></span>
<span class="fm-fr-shapegrp" data-g="combine"></span>
<span class="fm-fr-shapegrp" data-g="points"></span>
<span class="fm-fr-shapegrp" data-g="order"></span>
<button class="fm-fr-txt" type="button" data-op="edit">${t('Edit Drawing')}</button>
</div>`);
  const SHAPE_OPS: Array<[string, ShapeOp, string, string]> = [
    ['combine', 'union', 'Add', 'Joins the picked shapes into one.'],
    ['combine', 'subtract', 'Subtract', 'Cuts the upper picked shapes out of the lowest one.'],
    ['combine', 'clip', 'Clip', 'Keeps the upper picked shapes only where they lie inside the lowest one.'],
    ['combine', 'merge', 'Merge', 'Makes the picked shapes one shape, each outline kept, in the lowest one\'s colour.'],
    ['combine', 'blend', 'Blend', 'Flows the picked shapes into one with rounded joins and their colours mixed.'],
    ['points', 'weld', 'Weld', 'Joins two picked strokes into one line at their nearest ends.'],
    ['points', 'split', 'Split', 'Cuts a stroke in two at the point pressed in Edit Points.'],
    ['order', 'raise', 'Raise', 'Moves the picked shapes, or the picked block\'s layer, one step up.'],
    ['order', 'lower', 'Lower', 'Moves the picked shapes, or the picked block\'s layer, one step down.'],
  ];
  for (const [g, op, label, tip] of SHAPE_OPS) {
    const b = el<HTMLButtonElement>(`<button class="fm-fr-txt" type="button" data-op="${op}">${t(label)}</button>`);
    b.title = t(tip);
    q(shapeBar, `[data-g="${g}"]`).appendChild(b);
  }
  main.append(tools, dock.root, grid.root, shapeBar);

  // the Timeline panel's tabs: Channels (the frame grid), Sequencer (the block Timeline) and Graph (its curves); one
  // strip in each bar, kept in step
  const tabs = new TimelineTabs('formmorpheus.timeline.tab.frames', 'channels');
  q(grid.root, '.fm-fr-bar').prepend(tabs.make());
  // the bar is one row: what does not fit scrolls, with an arrow at the end that has more
  scrollHints(q(grid.root, '.fm-fr-bar'));
  q(root, '.fm-tl-host .fm-transport-left').prepend(tabs.make());
  // the Schematic tab: its own view in the Timeline's place, with its own copy of the tabs
  const sch = installSchematic(kit);
  sch.bar.prepend(tabs.make());
  main.appendChild(sch.root);
  const graphShown = (): boolean => { const g = root.querySelector<HTMLElement>('.fm-tl-host .fm-graph'); return !!g && !g.hidden; };
  const showTab = (): void => {
    // Frames shows Channels unless another tab is chosen; Dream (the Studio) shows the Sequencer unless Channels is
    const l = shown();
    const sc = l !== 'board' && tabs.tab === 'schematic';
    const seq = l === 'frames' && tabs.tab !== 'channels' && !sc;
    const chan = l === 'dream' && tabs.tab === 'channels';
    if (sc) sch.schedule();
    if (main.classList.contains('is-seq') === seq && main.classList.contains('is-chan') === chan && main.classList.contains('is-sch') === sc) return;
    setClass(main, 'is-seq', seq);
    setClass(main, 'is-chan', chan);
    setClass(main, 'is-sch', sc);
    if (sc) requestAnimationFrame(() => sch.schedule());
    // the Timeline that comes into view measures itself on resize
    window.dispatchEvent(new Event('resize'));
    grid.schedule();
    dock.schedule();
  };
  // a key picked in Channels or the Sequencer changes what Properties shows; the pick moves no engine state, so the
  // panel looks again after each press is let go (one patch per frame at most)
  window.addEventListener('pointerup', () => dock.schedule(), true);
  tabs.onChange = (tab, from) => {
    showTab();
    if (tab === 'graph' && !graphShown()) {
      commands.run('graph-editor');
      if (!graphShown()) toast(t('Pick a block with keys to see its curves in the Graph.'), 'info', { ms: 2400 });
    }
    if (from === 'graph' && tab !== 'graph' && graphShown()) commands.run('graph-editor');
  };

  // frame-by-frame: while a drawing is open its drawings are worked here, one interval apart
  const fbf = el(`<span class="fm-fr-fbf" role="group" aria-label="${t('Frame by frame')}" hidden>
<span class="fm-fr-fbfn"></span>
<button class="fm-fr-txt" type="button" data-run="fbf-new-frame" aria-label="${t('New Frame')}" title="${t('New Frame')}">${icon('add', 14)}<span>${t('New Frame')}</span></button>
<button class="fm-fr-txt" type="button" data-run="fbf-duplicate-frame" aria-label="${t('Duplicate Frame')}" title="${t('Duplicate Frame')}">${icon('duplicate', 14)}<span>${t('Duplicate Frame')}</span></button>
<button class="fm-fr-txt" type="button" data-run="fbf-delete-frame" aria-label="${t('Delete Frame')}" title="${t('Delete Frame')}">${icon('delete', 14)}<span>${t('Delete Frame')}</span></button>
<label class="fm-fr-fbfiv" title="${t('Frame interval: how many frames each new drawing holds (ones, twos, threes, fours)')}"><select data-f="interval"><option value="1">1s</option><option value="2">2s</option><option value="3">3s</option><option value="4">4s</option></select></label>
</span>`);
  q(grid.root, '.fm-fr-ease').after(fbf);
  const ivSel = q<HTMLSelectElement>(fbf, '[data-f="interval"]');
  let interval = 2;
  try { const v = Number(localStorage.getItem('formmorpheus.fbf.interval')); if (v >= 1 && v <= 4) interval = v; } catch { /* twos */ }
  ivSel.value = String(interval);
  ivSel.addEventListener('change', () => { interval = Number(ivSel.value) || 2; try { localStorage.setItem('formmorpheus.fbf.interval', String(interval)); } catch { /* not kept */ } });
  /** The Vector drawing open in the editor (or picked) under the Playhead, its drawing there and that drawing's start. */
  const fbfAt = (): { c: Content; i: number; n: number; start: number } | null => {
    const c = vector.target();
    if (!c?.vec?.frames.length) return null;
    const src = srcFrame(c, engine.frame - c.start);
    const i = vecIndexAt(c.vec, src);
    const starts = vecStarts(c.vec);
    return { c, i, n: c.vec.frames.length, start: c.start + starts[Math.max(0, i)] - c.offset };
  };
  const patchFbf = (): void => {
    const on = shown() === 'frames' && vector.editor.isOpen;
    setHidden(fbf, !on);
    if (!on) return;
    const at = fbfAt();
    setText(q(fbf, '.fm-fr-fbfn'), at ? tf('Drawing {i} of {n}', { i: at.i + 1, n: at.n }) : '');
    for (const b of Array.from(fbf.querySelectorAll<HTMLButtonElement>('[data-run]'))) { const off = !can(b.dataset.run ?? ''); if (b.disabled !== off) b.disabled = off; }
  };
  vector.editor.onChange(patchFbf);
  engine.on('time', patchFbf);
  engine.on('movie', patchFbf);

  // the Build panel (characters, props, scenes, effects, the camera) opens beside the tools
  const buildBtn = el<HTMLButtonElement>(`<button class="fm-fr-tool" type="button" data-cmd="build-panel" title="${t('Build:characters, props, scenes, effects and the camera')}" aria-label="${t('Build')}">${icon('character', 18)}</button>`);
  q(tools, '.fm-fr-tools-gap').after(buildBtn);
  grid.editInner = (c) => { if (c.kind === 'vector') vector.editor.open(c.id); };
  // working inside a group: the frame grid shows its layers in Frames, the Timeline opens it in Dream
  const dreamOpen = groupCtx.open;
  groupCtx.open = (id) => { if (main.classList.contains('is-frames')) grid.setScope(id); else dreamOpen(id); };

  const switcher = el(`<div class="fm-ui-switch" role="group" aria-label="${t('Interface')}">
<button class="fm-ui-seg" type="button" data-ui="dream" title="${t('Dream: the Studio, to build and stage the movie')}">${t('Dream')}</button>
<button class="fm-ui-seg" type="button" data-ui="frames">${t('Frames')}</button>
<button class="fm-ui-seg" type="button" data-ui="board">${t('Board')}</button>
</div>`);
  if (!desktop) q(switcher, '[data-ui="frames"]').remove();
  if (!board) q(switcher, '[data-ui="board"]').remove();
  if (board) main.appendChild(board.root);
  // first in the title bar's trailing group, so the bar's four columns stay as they are
  q(root, '.cv-zoom').prepend(switcher);
  // the Studio's right column on and off (over the Stage on a narrow window or the iPad)
  const panelsBtn = el<HTMLButtonElement>(`<button class="fm-ui-panels" type="button" data-cmd="studio-panels" title="${t('Layers and Properties')}" aria-label="${t('Layers and Properties')}">${icon('layers', 15)}</button>`);
  // the Build panel beside it: the title bar stays when the Vector Studio takes the tools column's place
  const buildTop = el<HTMLButtonElement>(`<button class="fm-ui-panels" type="button" data-cmd="build-panel" title="${t('Build Panel')}" aria-label="${t('Build Panel')}">${icon('character', 15)}</button>`);
  switcher.after(buildTop, panelsBtn);
  const patchBuild = (): void => {
    const on = !!commands.get('build-panel')?.checked?.();
    for (const b of [buildBtn, buildTop]) { setClass(b, 'is-on', on); if (b.getAttribute('aria-pressed') !== String(on)) b.setAttribute('aria-pressed', String(on)); }
  };
  new MutationObserver(patchBuild).observe(main, { attributes: true, attributeFilter: ['class'] });
  patchBuild();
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
    else if (id === 'vselect') {
      // one click to the lines of a drawing: the picked Vector drawing, else the one on the current layer at the Playhead
      setShape(null);
      const m = engine.movie, tr = layers.activeId() ? trackById(m, layers.activeId() as string) : null;
      const base = tr ? layerBase(m, tr.id) : 0;
      const c = engine.selected.find((x) => x.kind === 'vector') ?? tr?.content.find((x) => x.kind === 'vector' && engine.frame - base >= x.start && engine.frame - base < x.start + x.duration);
      if (c) { if (!engine.selected.some((x) => x.id === c.id)) engine.select([c.id]); vector.editor.open(c.id, 'select'); }
      else toast(t('Pick a Vector drawing, or move the Playhead over one on this layer, to select its lines.'), 'info', { ms: 2400 });
    } else if (id === 'brush') {
      setShape(null);
      // the frame-based brush draws vectors: the picked Vector drawing, a picked raster drawing in Draw & Paint, else a new Vector drawing
      const c = engine.selected[0];
      if (c?.kind === 'vector') vector.editor.open(c.id, 'brush');
      else commands.run(c && (c.kind === 'drawing' || c.kind === 'flipbook') ? 'enter-content' : 'add-vector');
    } else if (id === 'pen') {
      // the Pen draws editable vector paths: in the picked Vector drawing, else in a new one
      setShape(null);
      const c = engine.selected[0];
      if (c?.kind === 'vector') vector.editor.open(c.id, 'pen');
      else { const nid = engine.insert('vector'); if (nid) vector.editor.open(nid, 'pen'); }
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

  /** The shape bar shows in Frames while a drawing is open or a block is picked; each button is on only where it can act. */
  const pickedOne = (): Content | null => (groupCtx.picked && engine.movie ? findContent(engine.movie, groupCtx.picked) : null) ?? engine.selected[0] ?? null;
  const patchShapes = (): void => {
    const ed = vector.editor;
    const picked = pickedOne();
    const editing = ed.isOpen;
    const show = shown() === 'frames' && !!engine.movie && (editing || !!picked);
    setHidden(shapeBar, !show);
    if (!show) return;
    const st = ed.state();
    const what = editing
      ? (st.shapes === 1 ? t('1 shape picked') : st.shapes ? t('{n} shapes picked').replace('{n}', String(st.shapes)) : t('Pick shapes with Select Strokes (V)'))
      : picked ? picked.name : '';
    setText(q(shapeBar, '.fm-fr-shapewhat'), what);
    // on the main Stage a single picked Vector drawing offers its shapes at the Playhead, all of them picked
    const inside = !editing && picked?.kind === 'vector' && engine.selected.length === 1 ? ed.shapesOf(picked.id) : [];
    const shapes = editing ? st.shapes : inside.length, strokes = editing ? st.strokes : inside.filter((r) => r.kind === 'stroke').length;
    const on: Record<string, boolean> = {
      union: shapes >= 2, subtract: shapes >= 2, clip: shapes >= 2, merge: shapes >= 2, blend: shapes >= 2,
      weld: strokes === 2, split: editing ? st.point : strokes > 0,
      raise: editing ? st.shapes > 0 : !!picked, lower: editing ? st.shapes > 0 : !!picked,
    };
    for (const b of Array.from(shapeBar.querySelectorAll<HTMLButtonElement>('[data-op]'))) {
      const op = b.dataset.op ?? '';
      if (op === 'edit') {
        setHidden(b, editing || !['vector', 'drawing', 'flipbook'].includes(picked?.kind ?? ''));
        setText(b, t(picked?.kind === 'flipbook' ? 'Edit Flipbook' : 'Edit Drawing'));
        continue;
      }
      const off = !on[op];
      if (b.disabled !== off) b.disabled = off;
    }
    setTitle(q(shapeBar, '.fm-fr-shapewhat'), editing ? '' : t('Double-click a Vector drawing, or press Edit Drawing, to work on its shapes.'));
  };
  vector.editor.onChange(patchShapes);
  engine.on('time', patchShapes);
  shapeBar.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-op]');
    if (!b || b.disabled) return;
    const op = b.dataset.op as ShapeOp | 'edit';
    const picked = pickedOne();
    if (op === 'edit') { commands.run(picked?.kind === 'flipbook' ? 'frames-edit-flipbook' : 'frames-edit-drawing'); return; }
    if (vector.editor.isOpen) { vector.editor.shapeOp(op); return; }
    if (picked?.kind === 'vector' && op === 'split') { vector.editor.open(picked.id, 'points'); toast(t('In Edit Points, press a point inside a stroke, then Split.'), 'info', { ms: 2400 }); return; }
    if (picked?.kind === 'vector' && op !== 'raise' && op !== 'lower') { vector.editor.opOnAll(picked.id, op); return; }
    if ((op === 'raise' || op === 'lower') && picked) {
      // a block's stacking is its layer's place among the layers it sits with: the top layer draws over the ones under it
      const m = engine.movie, at = m ? pathTo(m.tracks, picked.id).pop() : undefined;
      const list = m && at ? listOf(m.tracks, at.track.id)?.list : undefined;
      if (!at || !list) return;
      const ti = list.findIndex((x) => x.id === at.track.id), to = op === 'raise' ? ti - 1 : ti + 1;
      if (to < 0 || to >= list.length) return;
      engine.run(op === 'raise' ? 'Raise Layer' : 'Lower Layer', (mv) => moveLayer(mv, at.track.id, to));
    }
  });

  let applied: UiLayout | null = null;
  const apply = (): void => {
    const l = shown();
    for (const b of Array.from(switcher.querySelectorAll<HTMLElement>('[data-ui]'))) {
      setClass(b, 'is-on', b.dataset.ui === l);
      const want = String(b.dataset.ui === l);
      if (b.getAttribute('aria-pressed') !== want) b.setAttribute('aria-pressed', want);
    }
    setClass(switcher, 'is-idle', !has());
    setHidden(panelsBtn, !has());
    setHidden(buildTop, !has());
    patchTools();
    patchShapes();
    engine.finiteSpans = l === 'frames';
    // there is always a layer to draw on and drop on; a movie with none gets one, made current
    const mv = engine.movie;
    if (l === 'frames' && mv && !mv.tracks.length) {
      engine.view((m) => ensureLayer(m, 'Layer 1'));
      const first = engine.movie?.tracks[0];
      if (first) engine.select([], first.id);
    }
    if (mv && groupCtx.picked) layers.reveal(mv, groupCtx.picked);
    layers.schedule();
    showTab();
    patchFbf();
    if (l === applied) return;
    // Frames is for animating: coming in from Compose it starts in Keyframe, so what is changed on the Stage is keyed
    // (the mode tabs in its bar switch back at any time)
    if (l === 'frames' && applied !== null && engine.mode === 'compose') engine.setMode('keyframe');
    applied = l;
    tabs.useStore(`formmorpheus.timeline.tab.${l}`, l === 'dream' ? 'sequencer' : 'channels');
    setClass(main, 'is-frames', l === 'frames');
    setClass(main, 'is-board', l === 'board');
    setClass(main, 'is-dream', l === 'dream');
    setClass(main, 'is-chan', l === 'dream' && tabs.tab === 'channels');
    let dockOff = false;
    try { dockOff = localStorage.getItem(DOCK_STORE[l] ?? '') === '0'; } catch { /* shown */ }
    setClass(main, 'dock-off', (l === 'dream' || l === 'frames') && dockOff);
    setClass(main, 'show-dock', false);
    // the Build column and the Timeline tab come back as they were left in Frames
    let fr = false;
    try { fr = localStorage.getItem('formmorpheus.frames.build') === '1'; } catch { /* closed */ }
    setClass(main, 'fr-build', l === 'frames' && fr);
    setClass(main, 'is-seq', l === 'frames' && tabs.tab !== 'channels' && tabs.tab !== 'schematic');
    setClass(main, 'is-sch', l !== 'board' && tabs.tab === 'schematic');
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
  /** Where the tracks holding `c` start in the movie (0 at the top, the groups' starts added up inside a group). */
  const baseOf = (c: Content): number => { const m = engine.movie; return m ? innerBase(m.tracks, c.id) : 0; };
  /** The Playhead in `c`'s own frames. */
  const localOf = (c: Content): number => engine.frame - baseOf(c) - c.start;
  const target = (): Content | null => {
    const m = engine.movie;
    if (!m) return null;
    const f = engine.frame;
    // a part picked inside a group (from the layer tree or the Stage) comes first
    const inner = groupCtx.picked ? findContent(m, groupCtx.picked) : null;
    if (inner && localOf(inner) >= 0 && localOf(inner) < inner.duration) return inner;
    const over = (c: Content): boolean => f >= c.start && f < c.start + c.duration;
    const picked = engine.selected.find(over);
    if (picked) return picked;
    const tr = m.tracks.find((x) => x.id === engine.selection.track);
    return tr?.content.find(over) ?? null;
  };

  /** The current layer when nothing is on it at the Playhead (Insert and Remove Frame then work on the empty frame). */
  const emptyLayer = (): string | null => {
    const m = engine.movie, id = engine.selection.track ?? m?.tracks[0]?.id;
    const tr = m?.tracks.find((x) => x.id === id);
    if (!tr || target()) return null;
    return tr.id;
  };

  /** A new Vector drawing at the Playhead on the current layer, open for drawing; its span is the short first span of Frames. */
  /** New Frame and Duplicate Frame: one Frame interval after the Playhead, the drawing lengthened to hold it a full interval. */
  const fbfStep = (copy: boolean): void => {
    const at = fbfAt();
    if (!at) return;
    const c = at.c, to = engine.frame + interval, end = c.start + c.duration;
    if (to + interval > end) {
      const delta = to + interval - end;
      const inner = !engine.movie?.tracks.some((x) => x.content.some((y) => y.id === c.id));
      if (!engine.run('Lengthen Drawing', (m) => (inner ? trimInner(m, c.id, 'end', delta) : ops.trimContent(m, c.id, 'end', delta, false)))) return;
    }
    engine.seek(to);
    commands.run(copy ? 'vector-copy' : 'vector-blank');
  };

  /** A new empty layer above the active one, among its neighbours (inside its group when it sits in one). */
  const newLayer = (): string | null => {
    const m = engine.movie;
    if (!m) return null;
    const act = layers.activeId();
    let id: string | null = null;
    const add = (mm: Movie): Movie => { const i = mm.tracks.findIndex((x) => x.id === act); const r = addTrack(mm, Math.max(0, i)); id = r.track.id; return r.movie; };
    const ok = engine.run('New Layer', (mv) => (act && listOf(mv.tracks, act) ? withListOf(mv, act, add) : add(mv)));
    return ok ? id : null;
  };

  /** What `add` inserts goes on a layer of its own above the active one, unless that one is empty and waiting for it. */
  const onOwnLayer = (add: () => void): void => {
    const act = engine.movie?.tracks.find((x) => x.id === engine.selection.track);
    engine.ownLayer = !!act && (act.content.length > 0 || !!act.locked);
    try { add(); } finally { engine.ownLayer = false; }
  };

  const startClip = (): void => {
    const layer = engine.selection.track ?? engine.movie?.tracks[0]?.id ?? null;
    if (layer && engine.selection.track !== layer) engine.select([], layer);
    const id = engine.insert('vector');
    if (id) vector.editor.open(id, 'brush');
  };

  /** The layer a layer command works on: the right-clicked one while its menu is open, else the current one. */
  let menuLayer: string | null = null;
  const layerOf = (): string | null => {
    const m = engine.movie;
    const id = menuLayer ?? layers.activeId();
    return m && id && trackById(m, id) ? id : null;
  };
  /** That layer and, when it is one of several picked, the active one and the others picked with it. */
  const layersOf = (): string[] => {
    const m = engine.movie, id = layerOf(), act = layers.activeId();
    if (!m || !id) return [];
    if (!layerPick.size || (id !== act && !layerPick.has(id))) return [id];
    return [...new Set([id, ...(act ? [act] : []), ...layerPick.ids()])].filter((x) => trackById(m, x));
  };
  const folders = installFolders(kit, layers, layerOf);

  /** The block whose curves the Graph shows, while the Playhead is over it. */
  const graphBlock = (): Content | null => {
    const id = kit.graph.shownId, c = id && engine.movie ? findContent(engine.movie, id) : null;
    return c && engine.isOver(c) ? c : null;
  };

  /** The easing the picked keys share, or null when they differ or none is picked. */
  const pickedEase = (): Ease | null => {
    const m = engine.movie;
    let out: Ease | null = null;
    const g = kit.graph.picked;
    if (g) return g.keys.every((k) => k.ease === g.keys[0].ease) ? g.keys[0].ease : null;
    for (const k of grid.pickedKeys) {
      const c = m ? findContent(m, k.id) : null;
      const e = c ? keyEase(c, k.kind, k.frame) : null;
      if (!e || (out && out !== e)) return null;
      out = e;
    }
    return out;
  };

  /** The channel a channel command works on: the right-clicked one. */
  let menuChannel: KeyKind | null = null;
  /** The layer whose channel was right-clicked, and the keys last copied in the Timeline. */
  let menuChannelTrack: string | null = null;
  let keyClip: KeyClip[] | null = null;
  /** Point keys last copied from the Points rows; while set, Paste Keys puts them on the picked point key's path. */
  let pointClip: PointClip[] | null = null;
  /** The blocks on the clipboard when keys were last copied in the Graph: while they are the same, those keys were copied later. */
  let graphCopy: unknown = null;
  const allTracks = (m: Movie): Track[] => {
    const out: Track[] = [];
    const walk = (list: Track[]): void => { for (const tr of list) { out.push(tr); for (const c of tr.content) if (c.kind === 'group') walk(c.tracks); } };
    walk(m.tracks);
    return out;
  };
  try { if (localStorage.getItem('formmorpheus.timeline.all') === '1') grid.setAll(true); } catch { /* the active and pinned layers */ }

  /** The Library item a Library command works on: the right-clicked one. */
  let menuItem: string | null = null;
  const libItem = (): LibItem | null => (menuItem ? engine.movie?.library?.find((x) => x.id === menuItem) ?? null : null);

  const saveClipOf = (id: string, fallback: string): void => {
    void promptName(t('Save Clip'), fallback).then((name) => {
      if (name && engine.run('Save Clip', (m) => saveClip(m, id, name).movie)) dock.showTab('lib');
    });
  };

  /** A Library row (not an action) let go on a layer, or between layers onto a new one, at movie frame `frame`. */
  const placeDrop = (what: LibDrop, at: { on: string } | { newAt: number; parent: string | null }, frame: number): void => {
    const m0 = engine.movie;
    if (!m0) return;
    const onTr = 'on' in at ? trackById(m0, at.on) : null;
    if (onTr?.locked) { toast(t('That layer is locked. Unlock it in the Layers panel to drop on it.'), 'info', { ms: 2400 }); return; }
    let placed: string | null = null, tid: string | null = 'on' in at ? at.on : null;
    const label = what.kind === 'symbol' ? 'Place Symbol' : what.kind === 'asset' ? 'Place File' : 'Place Clip';
    const ok = engine.run(label, (mv) => {
      let m = mv;
      if (!('on' in at)) { const r = addLayerAt(m, at.parent, at.newAt, trackName(m)); m = r.movie; tid = r.id; }
      const local = frame - layerBase(m, tid!);
      const r = dropOnLayer(m, what, tid!, Math.max(0, local));
      placed = r.id;
      return r.movie;
    });
    if (!ok || !placed) return;
    const m = engine.movie;
    if (m && tid && m.tracks.some((x) => x.id === tid)) engine.select([placed], tid); else engine.select([placed]);
  };

  /** An action goes on the picked block at the Playhead; a drawing is placed at the Playhead on the current layer. */
  const useItem = (id: string): void => {
    const m = engine.movie;
    const it = m?.library?.find((x) => x.id === id);
    if (!m || !it) return;
    if (it.kind === 'action') {
      const c = target() ?? engine.selected[0];
      if (!c) { toast(t('Pick the block to put the action on, then use it again.'), 'info', { ms: 2400 }); return; }
      const at = Math.max(0, engine.frame - c.start);
      if (engine.run('Apply Action', (mv) => applyLibAction(mv, it.id, c.id, at)) && engine.mode === 'compose') engine.setMode('keyframe');
      return;
    }
    let placed: string | null = null;
    const tid = engine.selection.track;
    if (it.kind === 'clip') {
      if (!tid) { toast(t('Pick a layer to put the clip on, then use it again.'), 'info', { ms: 2400 }); return; }
      if (engine.run('Place Clip', (mv) => { const r = dropLibItem(mv, it.id, tid, engine.frame); placed = r.id; return r.movie; }) && placed) engine.select([placed], tid);
      return;
    }
    const ti = Math.max(0, m.tracks.findIndex((x) => x.id === tid));
    if (engine.run('Place Drawing', (mv) => { const r = placeDrawing(mv, it.id, tid, engine.frame, ti); placed = r.id; return r.movie; }) && placed) engine.select([placed]);
  };

  commands.add(
    { id: 'interface-dream', label: 'Dream', keys: ['Alt+Mod+1'], enabled: has, checked: () => shown() === 'dream', group: 'View', description: 'The Studio: the Build panel, the Stage, the Layers panel with Properties and the Library, and the Timeline on its Sequencer.', run: () => use('dream') },
    { id: 'interface-frames', label: 'Frames', keys: ['Alt+Mod+2'], enabled: () => has() && desktop, checked: () => shown() === 'frames', group: 'View', description: 'Shows the frame grid, the tools column, Properties and the Library.', run: () => use('frames') },
    { id: 'interface-board', label: 'Board', keys: ['Alt+Mod+3'], enabled: () => has() && !!board, checked: () => shown() === 'board', group: 'View', description: 'Shows the story board: panels with a sketch, a note, dialogue and a length.', run: () => use('board') },
    {
      id: 'frames-key', label: 'Insert Keyframe', keys: ['F6'], enabled: () => !!target() || !!emptyLayer(), mutates: true, group: 'Animate',
      description: 'Sets a key at the Playhead for the block there: its place, size and turn (a Move and Scale lane when it has none) and every other lane it has. A Vector drawing gets a new drawing, copied from the one showing. On an empty frame of a layer, a new Vector drawing starts there with a short span.',
      run: () => {
        const c = target();
        if (!c) { if (emptyLayer()) startClip(); return; }
        if (!engine.selected.some((s) => s.id === c.id) && groupCtx.picked !== c.id) engine.select([c.id]);
        // in a Vector drawing a keyframe is a new drawing, starting as a copy of the one showing
        if (c.kind === 'vector' && !groupCtx.picked) { commands.run('vector-copy'); return; }
        const local = localOf(c);
        const done = engine.run('Insert Keyframe', (m) => updateAny(m, c.id, (cc) => {
          if (!cc.keys.length) return keyOps.addLane(cc, 'move', local, m.addKeyAtStart, 'linear');
          return cc.keys.reduce((out, lane) => (lane.kind === 'bones' || laneFrames(lane).includes(local) || !Object.keys(evalLane(cc, lane, local)).length ? out : keyOps.addLane(out, lane.kind, local, false, 'linear')), cc);
        }));
        if (!done) return;
        // a key is changed on the Stage only outside Compose; the layer opens so the key shows in its channel
        if (engine.mode === 'compose') engine.setMode('keyframe');
        const tr = groupCtx.picked ? null : engine.selection.track;
        if (tr && !grid.isOpen(tr)) grid.toggleOpen(tr);
        toast(t('Key set at frame {n}. Move, scale or turn the block on the Stage to change it there.').replace('{n}', String(engine.frame + 1)), 'info', { ms: 2600 });
      },
    },
    {
      id: 'frames-unkey', label: 'Remove Keyframe', keys: ['Shift+F6'], enabled: () => !!kit.graph.picked || !!grid.pickedKey || !!target(), mutates: true, group: 'Animate',
      description: 'Takes out the key picked in a key channel; with none picked, every key of the block at the Playhead, and in a Vector drawing or Flipbook the drawing that starts there. The block keeps its span.',
      run: () => {
        // the Graph hides the keys picked in Channels
        const shown = !kit.graph.isShown;
        if (kit.graph.picked || (shown && grid.pickedKey)) { commands.run('frames-delete-key'); return; }
        if (shown && grid.pickedPoint) { commands.run('frames-point-delete'); return; }
        const c = target();
        if (!c) return;
        const b0 = baseOf(c), f = engine.frame;
        engine.run('Remove Keyframe', (m) => withinOwner(m, c.id, (mm) => removeKeyAt(mm, c.id, f - b0)));
      },
    },
    {
      id: 'frames-edit-flipbook', label: 'Edit Flipbook', enabled: () => pickedOne()?.kind === 'flipbook', group: 'Animate',
      run: () => commands.run('enter-content'),
    },
    {
      id: 'frames-edit-drawing', label: 'Edit Drawing', enabled: () => ['vector', 'drawing'].includes(pickedOne()?.kind ?? ''), group: 'Animate',
      run: () => { const c = pickedOne(); if (c?.kind === 'vector') vector.editor.open(c.id, 'select'); else if (c?.kind === 'drawing') commands.run('enter-content'); },
    },
    {
      id: 'frames-show-inside', label: 'Show Its Layers', enabled: () => engine.selected[0]?.kind === 'group' && !grid.showsAll, checked: () => { const g = engine.selected[0]; return !!g && grid.isTreeOpen(g.id); }, group: 'View',
      description: 'Opens the picked group or character in the frame grid\'s layer tree, with its own layers under it.',
      run: () => { const g = engine.selected[0]; if (g?.kind === 'group') grid.toggleTree(g.id); },
    },
    {
      id: 'frames-blank', label: 'Blank Keyframe', keys: ['F7'], enabled: () => { const c = target(); return !!c && (c.kind === 'vector' || c.kind === 'flipbook'); }, mutates: true, group: 'Animate',
      description: 'Starts an empty drawing at the Playhead in the Vector drawing or Flipbook there; the drawing before it ends just before.',
      run: () => {
        const c = target();
        if (!c) return;
        if (!engine.selected.some((s) => s.id === c.id) && groupCtx.picked !== c.id) engine.select([c.id]);
        if (c.kind === 'vector') { commands.run('vector-blank'); return; }
        if (c.kind !== 'flipbook') return;
        const ri = Math.max(0, c.flip.findIndex((r) => !r.hidden));
        const row = c.flip[ri];
        const src = Math.floor(srcFrame(c, localOf(c)));
        const len = row ? row.frames.reduce((s, f) => s + Math.max(1, f.hold), 0) : 0;
        if (!row || src >= len) { toast(t('The Playhead is past the Flipbook\'s own frames (it is looping there). Insert Frame first to make room.'), 'info', { ms: 2800 }); return; }
        const i = flipIndexAt(row, src), k = src - flipStartOf(row, i);
        // where a drawing already starts, the empty one goes in before it and the drawings after move one frame later
        if (k <= 0) { engine.run('Blank Keyframe', (m) => updateAny(m, c.id, (cc) => insertFrame(cc, ri, i - 1))); return; }
        engine.run('Blank Keyframe', (m) => updateAny(m, c.id, (cc) => {
          const split = splitFrame(cc, ri, i, k);
          return { ...split, flip: split.flip.map((r, n) => (n !== ri ? r : { ...r, frames: r.frames.map((f, j) => (j === i + 1 ? { ...f, layers: f.layers.map((l) => ({ ...l, pixels: null, mask: null })) } : f)) })) };
        }));
      },
    },
    {
      id: 'frames-insert', label: 'Insert Frame', keys: ['F5'], enabled: () => !!target() || !!emptyLayer(), mutates: true, group: 'Animate',
      description: 'Adds a frame at the Playhead: the drawing there holds one frame longer, and the keys and blocks after it on the layer move one frame later. On an empty frame just after a block, that block holds one frame longer; on any other empty frame a new Vector drawing starts there with a short span.',
      run: () => {
        const c = target(), f = engine.frame;
        if (c) { const b0 = baseOf(c); engine.run('Insert Frame', (m) => withinOwner(m, c.id, (mm) => insertFrames(mm, c.id, f - b0))); return; }
        const tr = emptyLayer();
        if (!tr) return;
        const before = engine.movie?.tracks.find((x) => x.id === tr)?.content.some((x) => x.start + x.duration === f);
        if (before) engine.run('Insert Frame', (m) => holdTo(m, tr, f));
        else startClip();
      },
    },
    {
      id: 'frames-remove', label: 'Remove Frame', keys: ['Shift+F5'], enabled: () => (target()?.duration ?? 2) > 1 && (!!target() || !!emptyLayer()), mutates: true, group: 'Animate',
      description: 'Takes the frame at the Playhead out: the keys and blocks after it on the layer move one frame earlier. On an empty frame the blocks after it move back.',
      run: () => {
        const c = target(), f = engine.frame;
        if (c) { const b0 = baseOf(c); engine.run('Remove Frame', (m) => withinOwner(m, c.id, (mm) => removeFrames(mm, c.id, f - b0))); }
        else { const tr = emptyLayer(); if (tr) engine.run('Remove Frame', (m) => pullBack(m, tr, f)); }
      },
    },
    {
      id: 'frames-delete-layer', label: () => { const n = layersOf().length; return n > 1 ? tn(n, 'Delete Layer', 'Delete {n} Layers') : 'Delete Layer'; }, enabled: () => !!layerOf(), mutates: true, group: 'Edit',
      description: 'Takes the layer out with everything on it, and the layers picked with it (Undo brings them back).',
      run: () => {
        const ids = layersOf();
        if (!ids.length) return;
        // a picked layer inside a group that goes too is already gone when its turn comes
        if (!engine.run(ids.length > 1 ? 'Delete Layers' : 'Delete Layer', (m) => ids.reduce((acc, id) => (trackById(acc, id) ? deleteLayer(acc, id) : acc), m))) return;
        layerPick.clear();
        engine.select([]);
      },
    },
    {
      id: 'frames-paste-layer', label: 'Paste', mutates: true, group: 'Edit',
      description: 'Puts the copied blocks on this layer at the Playhead; where there is no room for them, on a new layer above it.',
      // a layer inside a group takes a paste through a block on it: an empty one has none to pick
      enabled: () => {
        const id = layerOf(), m = engine.movie, tr = id && m ? trackById(m, id) : null;
        if (!m || !tr || !engine.hasClipboard) return false;
        return m.tracks.includes(tr) ? !tr.locked : tr.content.length > 0 && !lockedAt(m, tr.content[0].id);
      },
      run: () => {
        const id = layerOf(), m = engine.movie, tr = id && m ? trackById(m, id) : null;
        if (!m || !tr) return;
        const top = m.tracks.includes(tr);
        if (tr.id !== layers.activeId()) { layerPick.clear(); if (top) engine.select([], tr.id); else engine.select([tr.content[0].id]); }
        engine.paste(!top);
      },
    },
    {
      id: 'frames-new-layer', label: 'New Layer', enabled: has, mutates: true, group: 'Edit',
      description: 'Adds an empty layer above the active one (inside its group when it sits in one) and makes it active.',
      run: () => { const id = newLayer(); if (id) engine.select([], engine.movie?.tracks.some((x) => x.id === id) ? id : engine.selection.track); },
    },
    {
      id: 'frames-new-fbf-layer', label: 'New Frame-by-Frame Layer', enabled: has, mutates: true, group: 'Edit',
      description: 'The same as Vector Drawing under New Layer in the Layers panel: a vector drawing on a layer of its own, or on the active one while it is empty, from the Playhead to the end of the movie, open for drawing.',
      run: () => onOwnLayer(() => {
        const id = engine.insert('vector', { duration: Math.max(1, (engine.movie?.duration ?? 1) - engine.frame) });
        if (id) vector.editor.open(id, 'brush');
      }),
    },
    ...(['red', 'orange', 'yellow', 'green', 'teal', 'blue', 'purple', 'pink'] as LayerColor[]).map((c) => ({
      id: `frames-layer-color-${c}`, label: c[0].toUpperCase() + c.slice(1), enabled: () => !!layerOf(), checked: () => { const id = layerOf(); return !!id && trackById(engine.movie!, id)?.color === c; }, group: 'Edit',
      run: () => { const id = layerOf(); if (id) engine.run('Layer Color', (m) => setLayerColor(m, id, trackById(m, id)?.color === c ? null : c)); },
    })),
    {
      id: 'frames-layer-color-none', label: 'No Color', enabled: () => !!layerOf(), group: 'Edit',
      run: () => { const id = layerOf(); if (id) engine.run('Layer Color', (m) => setLayerColor(m, id, null)); },
    },
    {
      id: 'frames-layer-pin', label: 'Show in Timeline', enabled: () => !!layerOf(), checked: () => { const id = layerOf(); return !!id && !!trackById(engine.movie!, id)?.pinned; }, group: 'View',
      description: 'Keeps the layer\'s channels in the Timeline whichever layer is active, so several layers can be timed together.',
      run: () => { const id = layerOf(); if (id) engine.view((m) => setLayerPinned(m, id, !trackById(m, id)?.pinned)); layers.schedule(); grid.schedule(); },
    },
    {
      id: 'fbf-new-frame', label: 'New Frame', keys: ['Alt+F7'], enabled: () => !!fbfAt(), mutates: true, group: 'Animate',
      description: 'Starts an empty drawing one Frame interval after the Playhead in the open Vector drawing, and moves the Playhead there; the drawing lengthens when it needs to.',
      run: () => fbfStep(false),
    },
    {
      id: 'fbf-duplicate-frame', label: 'Duplicate Frame', keys: ['Alt+F6'], enabled: () => !!fbfAt(), mutates: true, group: 'Animate',
      description: 'Starts a copy of the drawing showing, one Frame interval after the Playhead, and moves the Playhead there.',
      run: () => fbfStep(true),
    },
    {
      id: 'fbf-delete-frame', label: 'Delete Frame', enabled: () => (fbfAt()?.n ?? 0) > 1, mutates: true, group: 'Animate',
      description: 'Takes out the drawing showing at the Playhead; the drawing before it holds over its frames.',
      run: () => {
        const at = fbfAt();
        if (!at || at.n < 2) return;
        engine.seek(at.start);
        const c = at.c, b0 = baseOf(c), f = at.start;
        engine.run('Delete Frame', (m) => withinOwner(m, c.id, (mm) => removeKeyAt(mm, c.id, f - b0)));
      },
    },
    { id: 'timeline-tab-channels', label: 'Channels', keys: ['Alt+1'], enabled: () => has() && shown() !== 'board', checked: () => tabs.tab === 'channels', group: 'View', run: () => tabs.set('channels') },
    { id: 'timeline-tab-sequencer', label: 'Sequencer', keys: ['Alt+2'], enabled: () => has() && shown() !== 'board', checked: () => tabs.tab === 'sequencer', group: 'View', run: () => tabs.set('sequencer') },
    { id: 'timeline-tab-graph', label: 'Graph', keys: ['Alt+3'], enabled: () => has() && shown() !== 'board', checked: () => tabs.tab === 'graph', group: 'View', run: () => tabs.set('graph') },
    {
      id: 'timeline-tab-schematic', label: 'Schematic', keys: ['Alt+4'], enabled: () => has() && shown() !== 'board', checked: () => tabs.tab === 'schematic', group: 'View',
      description: 'Shows the Schematic in the Timeline\'s place: the table, every block and the camera as nodes, linked by who follows whom.',
      run: () => tabs.set('schematic'),
    },
    {
      id: 'studio-panels', label: 'Layers and Properties', enabled: () => has() && (shown() === 'dream' || shown() === 'frames'), checked: () => !main.classList.contains('dock-off'), group: 'View',
      description: 'Shows or hides the right column of Dream and Frames: the Layers panel, Properties, Objects and the Library. On a narrow window in Dream it opens over the Stage.',
      run: () => {
        const narrow = shown() === 'dream' && window.matchMedia('(max-width: 1100px)').matches;
        if (narrow) setClass(main, 'show-dock', !main.classList.contains('show-dock'));
        else {
          setClass(main, 'dock-off', !main.classList.contains('dock-off'));
          try { localStorage.setItem(DOCK_STORE[shown()] ?? '', main.classList.contains('dock-off') ? '0' : '1'); } catch { /* not kept */ }
        }
        window.dispatchEvent(new Event('resize'));
        layers.schedule(); dock.schedule();
      },
    },
    {
      id: 'frames-all-layers', label: 'All Layers in the Timeline', enabled: has, checked: () => grid.showsAll, group: 'View',
      description: 'Shows every layer in the Timeline, as a grid of layers, instead of the active layer and the pinned ones.',
      run: () => { grid.setAll(!grid.showsAll); try { localStorage.setItem('formmorpheus.timeline.all', grid.showsAll ? '1' : '0'); } catch { /* not kept */ } },
    },
    {
      id: 'frames-hide-channel', label: 'Hide Channel', enabled: () => !!menuChannel, group: 'View',
      description: 'Takes this kind of channel out of the Timeline for every layer. It still animates; Show All Channels brings it back.',
      run: () => { if (menuChannel) { setLaneHidden(menuChannel, true); grid.schedule(); toast(tf('{name} is hidden in Channels on every layer. Right-click a channel and choose Show All Channels to bring it back.', { name: t(kindSpec(menuChannel).label) }), 'info', { ms: 4200 }); } },
    },
    {
      id: 'frames-show-channels', label: 'Show All Channels', enabled: () => hiddenLanes.size > 0, group: 'View',
      run: () => { setLaneHidden(null, false); grid.schedule(); },
    },
    {
      id: 'frames-duplicate-layer', label: 'Duplicate Layer', enabled: () => !!layerOf(), mutates: true, group: 'Edit',
      run: () => {
        const ids = layersOf();
        if (!ids.length) return;
        engine.run(ids.length > 1 ? 'Duplicate Layers' : 'Duplicate Layer', (m) => ids.reduce((acc, x) => (acc.tracks.some((tr) => tr.id === x) ? duplicateTrack(acc, x).movie : acc), m));
      },
    },
    {
      id: 'frames-rename-layer', label: 'Rename Layer...', enabled: () => !!layerOf(), group: 'Edit',
      run: () => {
        const id = layerOf(), m0 = engine.movie, tr = id && m0 ? trackById(m0, id) : null;
        if (tr) void promptName(t('Rename Layer'), tr.name).then((name) => { if (name) engine.run('Rename Layer', (m) => renameLayer(m, tr.id, name)); });
      },
    },
    {
      id: 'frames-layer-clip', label: 'Clipping Mask', mutates: true, group: 'Edit',
      description: 'Shows the layer only where the layer below it draws, by setting each of its blocks to Clipping. Turn it off and the layer shows whole again.',
      enabled: () => { const id = layerOf(), m = engine.movie; return !!id && !!m && (trackById(m, id)?.content.length ?? 0) > 0; },
      checked: () => { const id = layerOf(), m = engine.movie, tr = id && m ? trackById(m, id) : null; return !!tr?.content.length && tr.content.every((c) => c.mask === 'clipping'); },
      run: () => {
        const id = layerOf(), m0 = engine.movie, tr = id && m0 ? trackById(m0, id) : null;
        if (!tr?.content.length) return;
        const on = !tr.content.every((c) => c.mask === 'clipping');
        engine.run('Clipping Mask', (m) => tr.content.reduce((acc, c) => updateAny(acc, c.id, (x) => ({ ...x, mask: on ? 'clipping' : 'none' })), m));
      },
    },
    {
      id: 'frames-layer-channels', label: 'Show Key Channels', enabled: () => !!layerOf(), checked: () => { const id = layerOf(); return !!id && grid.isOpen(id); }, group: 'View',
      description: 'Opens the layer into one row per animated lane, with its keys to drag in time.',
      run: () => { const id = layerOf(); if (id) grid.toggleOpen(id); },
    },
    {
      id: 'frames-select-channel-keys', label: 'Select All Keys in Channel', enabled: () => !!menuChannel && !!menuChannelTrack, group: 'Animate',
      description: 'Picks every key of this channel on this layer, across all its blocks, ready to move, ease, copy or save.',
      run: () => { if (menuChannel && menuChannelTrack) grid.pickChannel(menuChannelTrack, menuChannel); },
    },
    {
      id: 'frames-select-layer-keys', label: 'Select All Keys on Layer', enabled: () => !!layerOf(), group: 'Animate',
      description: 'Picks every key the layer shows in the Timeline, in all its channels.',
      run: () => { const id = layerOf(); if (id && !grid.pickChannel(id, null)) toast(t('This layer has no keys in the Timeline.'), 'info', { ms: 2000 }); },
    },
    {
      id: 'frames-copy-keys', label: 'Copy Keys', enabled: () => (kit.graph.isShown ? !!kit.graph.picked : grid.pickedKeys.length > 0 || grid.pickedPoints.length > 0), group: 'Animate',
      description: 'Keeps the picked keys of one block (the first one picked) to paste at the Playhead on any block; with only point keys picked, those of the first picked path.',
      run: () => {
        const m = engine.movie;
        const g = kit.graph.picked, clip = g && kit.graph.copyPicked();
        if (g && clip) {
          keyClip = [clip];
          pointClip = null;
          graphCopy = engine.clipStamp;
          toast(tf('Copied {n} keys.', { n: g.keys.length }), 'info', { ms: 1600 });
          return;
        }
        const keys = grid.pickedKeys;
        if (m && !keys.length) {
          const got = copyPointKeys(m, grid.pickedPoints);
          if (!got.length) return;
          pointClip = got;
          toast(tf('Copied {n} keys.', { n: got.length }), 'info', { ms: 1600 });
          return;
        }
        const c = m && keys.length ? findContent(m, keys[0].id) : null;
        if (!c) return;
        const clips = copyRefs(c, keys.filter((k) => k.id === c.id).map((k) => ({ kind: k.kind, frame: k.frame })));
        if (!clips.length) return;
        keyClip = clips;
        pointClip = null;
        toast(tf('Copied {n} keys.', { n: keys.filter((k) => k.id === c.id).length }), 'info', { ms: 1600 });
      },
    },
    {
      id: 'frames-paste-keys', label: 'Paste Keys', enabled: () => (kit.graph.isShown ? !pointClip && !!keyClip && !!graphBlock() : (!!pointClip && !!grid.pickedPoint) || (!pointClip && !!keyClip && !!target())), mutates: true, group: 'Animate',
      description: 'Puts the copied keys on the picked block, the first of them at the Playhead; copied point keys go on the path of the picked point key.',
      run: () => {
        const pc = pointClip, pk = kit.graph.isShown ? null : grid.pickedPoint, mm = engine.movie;
        if (pc && pk && mm) {
          const zero = pointMovieFrame(mm, { ...pk, frame: 0 });
          const ref = { ...pk, frame: Math.max(0, engine.frame - (zero ?? 0)) };
          const next = pastePointKeys(mm, ref, pc);
          if (!next) { toast(t('Copied path keys fit only a path with as many points; copied brush stroke keys fit any brush stroke.'), 'info', { ms: 2400 }); return; }
          engine.run('Paste Keys', () => next);
          return;
        }
        const c = kit.graph.isShown ? graphBlock() : target(), clips = keyClip, m = engine.movie;
        if (!c || !clips || !m) return;
        const at = engine.frame - innerBase(m.tracks, c.id) - c.start;
        if (engine.run('Paste Keys', (mv) => updateAny(mv, c.id, (x) => pasteClips(x, clips, at))) && engine.mode === 'compose') engine.setMode('keyframe');
      },
    },
    {
      id: 'frames-reverse-keys', label: 'Reverse Keys', enabled: () => grid.pickedKeys.length > 1, mutates: true, group: 'Animate',
      description: 'Plays the picked keys backward: each block\'s picked keys of a channel swap places inside their own span.',
      run: () => {
        const keys = grid.pickedKeys;
        const ids = [...new Set(keys.map((k) => k.id))];
        engine.run('Reverse Keys', (mv) => ids.reduce((acc, id) => updateAny(acc, id, (x) => reverseRefs(x, keys.filter((k) => k.id === id).map((k) => ({ kind: k.kind, frame: k.frame })))), mv));
      },
    },
    {
      id: 'frames-only-layer', label: 'Show Only This Layer in Timeline', enabled: () => !!layerOf(), group: 'View',
      description: 'Clears every Timeline box and Ctrl-pick and makes this the active layer, so the Timeline shows its channels alone.',
      run: () => {
        const id = layerOf();
        if (!id) return;
        engine.view((m) => m.tracks.length ? allTracks(m).reduce((acc, tr) => (tr.pinned ? setLayerPinned(acc, tr.id, false) : acc), m) : m);
        layerPick.clear();
        const c = engine.movie ? trackById(engine.movie, id)?.content.find((x) => engine.frame >= x.start && engine.frame < x.start + x.duration) : null;
        engine.select(c ? [c.id] : [], id);
        layers.schedule(); grid.schedule();
      },
    },
    {
      id: 'frames-delete-key', label: 'Delete Key', enabled: () => (kit.graph.isShown ? !!kit.graph.picked : grid.pickedKeys.length > 0 || grid.pickedPoints.length > 0), mutates: true, group: 'Animate',
      description: 'Takes out every key picked in the key channels and on the Points rows (a click, Shift-clicks or a lasso).',
      run: () => {
        if (kit.graph.picked) { kit.graph.deletePicked(); return; }
        const keys = grid.pickedKeys, pts = grid.pickedPoints;
        const n = keys.length + pts.length;
        if (n && engine.run(n > 1 ? 'Delete Keys' : pts.length ? 'Delete Point Key' : 'Delete Key', (m) => deletePointKeys(deleteKeys(m, keys), pts))) { grid.clearKey(); grid.clearPoint(); }
      },
    },
    {
      id: 'frames-point-delete', label: 'Delete Point Key', enabled: () => grid.pickedPoints.length > 0, mutates: true, group: 'Animate',
      description: 'Takes out the point keys picked on the Points rows. A path left with one key stops being animated and keeps that pose.',
      run: () => commands.run('frames-delete-key'),
    },
    ...POINT_EASES.map(([ease, label]) => ({
      id: `frames-point-${ease}`, label, enabled: () => grid.pickedPoints.length > 0, mutates: true, group: 'Animate',
      checked: () => { const k = grid.pickedPoint; return !!k && pointEase(engine.movie ? findContent(engine.movie, k.block) : null, k) === ease; },
      description: 'Sets how the picked point keys move to the next one: in a straight run, easing in and out, or holding until it. Lane keys picked with them take the nearest easing.',
      run: () => {
        const pts = grid.pickedPoints, keys = grid.pickedKeys;
        const lane: Ease = ease === 'smooth' ? 'inout' : ease;
        if (pts.length) engine.run('Point Key Easing', (m) => easePointKeys(keys.length ? easeKeys(m, keys, lane) : m, pts, ease));
      },
    })),
    ...EASES_MENU.map(([ease, label]) => ({
      id: `frames-key-${ease}`, label, enabled: () => (kit.graph.isShown ? !!kit.graph.picked : grid.pickedKeys.length > 0), checked: () => pickedEase() === ease, mutates: true, group: 'Animate',
      description: 'Sets the easing of every picked key: how the value travels from it to the next key. Point keys picked with them take the nearest easing.',
      run: () => {
        if (kit.graph.picked) { kit.graph.easePicked(ease); return; }
        const keys = grid.pickedKeys, pts = grid.pickedPoints;
        const point: PathEase = ease === 'linear' || ease === 'hold' ? ease : 'smooth';
        if (keys.length) engine.run('Key Easing', (m) => (pts.length ? easePointKeys(easeKeys(m, keys, ease), pts, point) : easeKeys(m, keys, ease)));
      },
    })),
    {
      id: 'lib-save-action', label: 'Save Action', enabled: () => grid.pickedKeys.length > 0 || !!target()?.keys.some((l) => l.kind !== 'time' && laneFrames(l).length), mutates: true, group: 'Animate',
      description: 'Keeps keys in the Library as a named action, to put on any block again: the keys picked in the key channels (of one block), or with none picked all of the picked block\'s keys.',
      run: () => {
        const m = engine.movie;
        const keys = grid.pickedKeys;
        const c = keys.length && m ? findContent(m, keys[0].id) : target() ?? engine.selected[0];
        if (!c) return;
        const only = keys.length ? keys.filter((k) => k.id === c.id).map((k) => ({ kind: k.kind, frame: k.frame })) : undefined;
        void promptName(t('Save Action'), tf('{name} action', { name: c.name })).then((name) => {
          if (name && engine.run('Save Action', (mv) => saveAction(mv, c.id, name, only).movie)) { dock.showTab('lib'); toast(t('Saved to the Library. Double-click it there to put it on the picked block at the Playhead.'), 'info', { ms: 2600 }); }
        });
      },
    },
    {
      id: 'lib-save-drawing', label: 'Save Drawing', enabled: () => DRAWING_KINDS.has(engine.selected[0]?.kind ?? ''), mutates: true, group: 'Animate',
      description: 'Keeps a copy of the picked Vector drawing, Drawing or Flipbook (all its drawings) in the Library, to place again.',
      run: () => {
        const c = engine.selected[0];
        if (!c) return;
        void promptName(t('Save Drawing'), c.name).then((name) => {
          if (name && engine.run('Save Drawing', (m) => saveDrawing(m, c.id, name).movie)) dock.showTab('lib');
        });
      },
    },
    {
      id: 'lib-save-clip', label: 'Save Clip', enabled: () => !!engine.selected[0] && !groupCtx.picked, mutates: true, group: 'Animate',
      description: 'Keeps a copy of the picked block in the Library as a clip (its span, drawings and keys), to drop on a layer again. Dragging a block from the frame grid onto the Library does the same.',
      run: () => {
        const c = engine.selected[0];
        if (c) saveClipOf(c.id, c.name);
      },
    },
    {
      id: 'lib-use', label: 'Use', enabled: () => !!libItem(), mutates: true, group: 'Animate',
      run: () => useItem(libItem()?.id ?? ''),
    },
    {
      id: 'lib-rename', label: 'Rename...', enabled: () => !!libItem(), group: 'Animate',
      run: () => {
        const it = libItem();
        if (it) void promptName(t('Rename'), it.name).then((name) => { if (name) engine.run('Rename Library Item', (m) => renameLibItem(m, it.id, name)); });
      },
    },
    {
      id: 'lib-delete', label: 'Delete from Library', enabled: () => !!libItem(), mutates: true, group: 'Animate',
      run: () => { const it = libItem(); if (it) engine.run('Delete from Library', (m) => deleteLibItem(m, it.id)); },
    },
  );
  kit.menu('View', ['-', { label: 'Interface', items: ['interface-dream', 'interface-frames', 'interface-board'] }]);

  // the right-click menus of the frame grid (a layer, a key) and of a saved Library item
  const layerMenu = new PopupMenu(commands, null, true);
  const COLOR_MENU: MenuItem = { label: 'Layer Color', items: ['frames-layer-color-red', 'frames-layer-color-orange', 'frames-layer-color-yellow', 'frames-layer-color-green', 'frames-layer-color-teal', 'frames-layer-color-blue', 'frames-layer-color-purple', 'frames-layer-color-pink', '-', 'frames-layer-color-none'] };
  const EASE_MENU: MenuItem = { label: 'Easing', items: EASES_MENU.map(([e]) => `frames-key-${e}`) };
  const LOOP_MENU: MenuItem = { label: 'Loop', items: LOOP_ITEMS };
  // a loop goes on the keys picked in the Graph, on the channel whose menu is open, or on the keys picked in the grid
  setLoopSource(() => {
    if (kit.graph.picked) return { refs: kit.graph.pickedRefs };
    const m = engine.movie, tr = m && menuChannel && menuChannelTrack ? trackById(m, menuChannelTrack) : null;
    if (tr && !grid.pickedKeys.some((k) => k.kind === menuChannel && tr.content.some((c) => c.id === k.id))) {
      const keyed = tr.content.filter((c) => c.keys.some((l) => l.kind === menuChannel)), here = keyed.filter((c) => engine.frame >= c.start && engine.frame < c.start + c.duration);
      return { refs: (here.length ? here : keyed).flatMap(lastKeys).filter((r) => r.kind === menuChannel) };
    }
    return grid.pickedKeys.length || grid.pickedPoints.length ? { refs: grid.pickedKeys, points: grid.pickedPoints } : null;
  });
  const TIMELINE_MENU: MenuItem = { label: 'Timeline', items: ['frames-layer-pin', 'frames-only-layer', 'frames-layer-channels', '-', 'frames-all-layers'] };
  const LAYER_ITEMS: MenuItem[] = ['frames-select-layer-keys', 'frames-paste-keys', '-', 'frames-rename-layer', 'frames-duplicate-layer', 'frames-layer-clip', COLOR_MENU, TIMELINE_MENU, folders.layerItems, '-', 'frames-new-layer', 'frames-delete-layer'];
  layerMenu.setItems(LAYER_ITEMS);
  layerMenu.onClose = () => { setTimeout(() => { menuLayer = null; }, 0); };
  const keyMenu = new PopupMenu(commands, null, true);
  keyMenu.setItems([EASE_MENU, LOOP_MENU, '-', 'frames-copy-keys', 'frames-paste-keys', 'frames-reverse-keys', '-', 'lib-save-action', '-', 'frames-delete-key']);
  const graphMenu = new PopupMenu(commands, null, true);
  graphMenu.setItems([EASE_MENU, LOOP_MENU, '-', 'frames-copy-keys', 'frames-paste-keys', '-', 'frames-delete-key']);
  kit.graph.onMenu = (x, y) => graphMenu.openAt(x, y);
  // keys picked in the Graph, while the last press was in the Timeline panel, as Channels has it; the block's own commands when none is
  kit.editTarget((act, at) => {
    if (!kit.graph.isShown || !at?.closest('.fm-tl-host')) return undefined;
    const picked = !!kit.graph.picked;
    if (act === 'paste') return picked || (!!keyClip && graphCopy === engine.clipStamp) ? 'frames-paste-keys' : undefined;
    if (!picked) return undefined;
    if (act === 'cut') return { can: () => true, run: () => { commands.run('frames-copy-keys'); commands.run('frames-delete-key'); } };
    return act === 'copy' ? 'frames-copy-keys' : act === 'delete' ? 'frames-delete-key' : null;
  });
  const chanMenu = new PopupMenu(commands, null, true);
  chanMenu.setItems(['frames-select-channel-keys', EASE_MENU, LOOP_MENU, 'frames-copy-keys', 'frames-paste-keys', '-', 'lib-save-action', '-', 'frames-hide-channel', 'frames-show-channels', 'frames-all-layers']);
  const pointMenu = new PopupMenu(commands, null, true);
  pointMenu.setItems([{ label: 'Easing', items: POINT_EASES.map(([e]) => `frames-point-${e}`) }, { label: 'Loop', items: LOOP_ITEMS }, '-', 'frames-copy-keys', 'frames-paste-keys', '-', 'frames-point-delete']);
  chanMenu.onClose = () => { setTimeout(() => { menuChannel = null; }, 0); };
  const libMenu = new PopupMenu(commands, null, true);
  libMenu.setItems(['lib-use', 'lib-rename', '-', 'lib-delete']);
  libMenu.onClose = () => { setTimeout(() => { menuItem = null; }, 0); };
  // a saved item or a symbol of the Library, pressed or focused last; the rows of the movie's own blocks pick their block
  kit.editTarget((act, at) => {
    const row = dock.root.getClientRects().length ? at?.closest<HTMLElement>('.fm-fr-librow[data-lib], .fm-fr-librow[data-sid]') : null;
    // copied blocks are pasted on the Timeline, in sight, whatever was clicked in the Library
    if (!row || act === 'paste') return undefined;
    const { lib, sid } = row.dataset;
    if (sid) return symbols && (act === 'delete' || act === 'duplicate') ? symbols.edit(sid, `symbol-${act}`) : null;
    return act === 'delete' && lib ? { can: () => !!engine.movie?.library?.some((x) => x.id === lib), run: () => { menuItem = lib; commands.run('lib-delete'); menuItem = null; }, label: 'Delete from Library' } : null;
  });
  /** The menu item that opens the picked drawing in its studio, in a group or not; null when it is not a drawing. */
  const editItem = (): MenuItem[] | null => {
    const kind = pickedOne()?.kind;
    return kind === 'vector' || kind === 'drawing' ? ['frames-edit-drawing', '-'] : kind === 'flipbook' ? ['frames-edit-flipbook', '-'] : null;
  };
  /** Whether a picked top-level block sits on layer `id`. */
  const ownsPick = (id: string): boolean => {
    const m = engine.movie, tr = m ? trackById(m, id) : null;
    return !!tr && engine.selected.some((c) => tr.content.some((x) => x.id === c.id));
  };
  /** The picked block's own items. A part inside a group has the part's items; Cut, Copy, Paste and Duplicate stay inside its group (engine.editIds). */
  const blockItems = (): MenuItem[] => {
    if (groupCtx.picked) return [...(editItem() ?? []), 'cut', 'copy', 'paste', 'duplicate', 'part-delete', '-', 'split', 'part-hide', 'part-move-out', effectMenu()];
    const clip: MenuItem[] = ['cut', 'copy', 'paste', 'duplicate', 'delete'];
    // with several blocks picked, only what works on all of them
    if (engine.selected.length > 1) return clip;
    const head = editItem() ?? (engine.selected[0]?.kind === 'group' ? ['frames-show-inside', '-'] : []);
    return [...head, ...clip, '-', 'split', effectMenu(), 'lib-save-clip'];
  };
  /** What else the Sequencer offers for blocks; Content Options opens its whole card (Opacity, Highlight, Blend mode, Convert). */
  const moreItems = (): MenuItem[] => (engine.selected.length > 1 ? ['-', 'group', 'toggle-visibility', 'open-options']
    : [{ label: 'More', items: ['open-options', '-', 'rename-content', 'duplicate-after', 'toggle-visibility', 'key-reverse', '-', 'group', 'ungroup'] }]);
  const layerSub: MenuItem = { label: 'Layer', items: LAYER_ITEMS };
  grid.hooks = {
    layerMenu: (id, x, y, inner) => {
      // the block first, its layer in a submenu at the bottom; an empty part of a layer has Paste and the layer's items
      const items: MenuItem[] = inner ? (engine.selected.length ? [...blockItems(), '-', 'group', 'ungroup', '-'] : [])
        : ownsPick(id) ? [...blockItems(), ...moreItems(), '-', layerSub] :['paste', '-', ...LAYER_ITEMS];
      layerMenu.setItems(inner ? [...items, 'frames-key', 'frames-unkey'] : items);
      // keys still chosen in the Sequencer, out of sight here, would be reversed in the block's place
      keyChosen.clear();
      menuLayer = inner ? null : id;
      layerMenu.openAt(x, y);
    },
    keyMenu: (_k, x, y) => keyMenu.openAt(x, y),
    channelMenu: (kind, x, y, trackId) => {
      menuChannel = kind; menuChannelTrack = trackId ?? null;
      chanMenu.setItems([effectMenu(), '-', 'frames-select-channel-keys', EASE_MENU, LOOP_MENU, 'frames-copy-keys', 'frames-paste-keys', '-', 'lib-save-action', '-', 'frames-hide-channel', 'frames-show-channels', 'frames-all-layers']);
      chanMenu.openAt(x, y);
    },
    pointMenu: (_k, x, y) => pointMenu.openAt(x, y),
    dropItem: (d) => {
      const m = engine.movie;
      const what = parseLibDrop(d.item);
      if (!m || !what) return;
      const it = what.kind === 'saved' ? m.library?.find((x) => x.id === what.id) : null;
      if (what.kind === 'saved' && !it) return;
      if (it?.kind === 'action') {
        if (!d.block || !d.track) { toast(t('Drop an action on a block: its keys start at the frame you drop it on.'), 'info', { ms: 2400 }); return; }
        const id = d.block, tr = d.track;
        if (engine.run('Apply Action', (mv) => applyLibAction(mv, it.id, id, d.local))) {
          if (d.inner) engine.select([id]); else engine.select([id], tr);
          if (engine.mode === 'compose') engine.setMode('keyframe');
        }
        return;
      }
      placeDrop(what, d.track ? { on: d.track } : { newAt: m.tracks.length, parent: null }, d.track ? d.frame + layerBase(m, d.track) : d.frame);
    },
    dropLength: (raw) => { const m = engine.movie, w = parseLibDrop(raw); return m && w ? dropLength(m, w) : null; },
    toLibrary: (id) => {
      const c = engine.movie ? findContent(engine.movie, id) : null;
      if (c) saveClipOf(c.id, c.name);
    },
  };
  dock.hooks = {
    libMenu: (id, x, y) => { menuItem = id; libMenu.openAt(x, y); },
    useItem: (id) => useItem(id),
    // the key picked in the key view on show: Channels (the frame grid) or the Sequencer
    pickedKey: () => {
      const chan = (main.classList.contains('is-frames') && !main.classList.contains('is-seq')) || main.classList.contains('is-chan');
      if (chan) { const k = grid.pickedKey; return k ? { id: k.id, kind: k.kind } : null; }
      const id = keyChosen.ids()[0], r = id ? keyChosen.refs(id)[0] : undefined;
      return id && r ? { id, kind: r.kind } : null;
    },
    readOnly: () => main.classList.contains('is-sch'),
    vectorObjects: (id) => { engine.select([id]); commands.run('vector-objects'); },
  };
  // what the Layers panel adds is a layer of its own above the active one, unless that one is empty and waiting for it
  const addNew = new AddNewMenu(commands, { 'add-track': 'frames-new-layer' }, (id) => {
    // a Vector drawing with a layer to itself holds to the movie's end, where other new blocks of the Frames interface run 10 frames
    onOwnLayer(() => commands.run(id === 'add-vector' ? 'frames-new-fbf-layer' : id));
  });
  layers.hooks = {
    addMenu: (anchor) => addNew.toggle(anchor),
    layerMenu: (id, x, y, inner) => {
      // the layer's own options, then its picked block at the Playhead in a submenu that names it
      const m = engine.movie, on = m ? trackById(m, id)?.content ?? [] : [], f = m ? engine.frame - layerBase(m, id) : 0;
      const part = groupCtx.picked, one = pickedOne();
      const picked = part ? [part] : engine.selection.content;
      const own = !!one && on.some((c) => picked.includes(c.id) && f >= c.start && f < c.start + c.duration);
      // Paste is the layer's own item above
      const items = own ? blockItems().filter((x) => x !== 'paste') : [];
      const sub: MenuItem[] = own ? [{ label: picked.length > 1 ? tn(picked.length, 'Content: {n} block', 'Content: {n} blocks') : tf('Content: {name}', { name: one.name }), items: part ? [...items, '-', 'frames-key', 'frames-unkey'] : items }] : [];
      // Group and Ungroup make and undo the Timeline's groups of the picked blocks; a folder is the panel's own sorting
      const tail: MenuItem[] = ['-', 'group', 'ungroup', ...sub];
      layerMenu.setItems(['frames-paste-layer', '-', ...(inner ? ['frames-select-layer-keys', '-', 'frames-rename-layer', COLOR_MENU, TIMELINE_MENU, '-', 'frames-new-layer', 'frames-delete-layer'] : LAYER_ITEMS), ...tail]);
      // keys still chosen in the Sequencer would be deleted in the block's place
      keyChosen.clear();
      menuLayer = id;
      layerMenu.openAt(x, y);
    },
    folderMenu: (id, x, y) => folders.menu(id, x, y),
    drop: (raw, at) => {
      const what = parseLibDrop(raw);
      if (!what) return;
      if (what.kind === 'saved' && engine.movie?.library?.find((x) => x.id === what.id)?.kind === 'action') {
        // an action goes on the layer's block at the Playhead
        const tid = 'on' in at ? at.on : null;
        const m = engine.movie, tr = m && tid ? trackById(m, tid) : null;
        const base = m && tid ? layerBase(m, tid) : 0;
        const c = tr?.content.find((x) => engine.frame - base >= x.start && engine.frame - base < x.start + x.duration);
        if (!c) { toast(t('Drop an action on a layer with a block at the Playhead: its keys start there.'), 'info', { ms: 2400 }); return; }
        const local = engine.frame - base - c.start;
        if (engine.run('Apply Action', (mv) => applyLibAction(mv, what.id, c.id, local)) && engine.mode === 'compose') engine.setMode('keyframe');
        return;
      }
      placeDrop(what, at, engine.frame);
    },
  };
  grid.hooks.nameMenu = layers.hooks.layerMenu;
  apply();
}
