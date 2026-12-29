// The Stage Schematic (#69): a Timeline tab with the table, the blocks of the movie's own layers and the camera as
// nodes, linked by who follows whom. The view is ui/schematic.ts, the graphs engine/schematic-ops.ts and, for Parent,
// engine/schematic-parents.ts; this file adds its commands and the right-click menus of a node and of a link.
import type { FeatureKit } from '../feature-kit';
import { setCameraFollow } from '../../engine/camera';
import { findDeep } from '../../engine/character-ops';
import { groupCtx } from '../../engine/group-ctx';
import { renameLayer } from '../../engine/layer-ops';
import { unparent } from '../../engine/parenting';
import { CAMERA, OUTPUT, TABLE, resetLayout } from '../../engine/schematic-ops';
import { findContent } from '../../engine/transform';
import { clearFx, fxLanes, moveFx, setFxOff } from '../../engine/fx/stack';
import { allEffects, fxKind } from '../../engine/fx/registry';
import * as keyOps from '../../engine/key-ops';
import { updateContent } from '../../engine/ops';
import type { Content, KeyKind } from '../../engine/types';
import { ensureLane } from '../../ui/action-menu';
import { promptName } from '../../ui/dialogs';
import { t } from '../../ui/i18n';
import { SchematicView } from '../../ui/schematic';
import { PopupMenu, type MenuItem } from '../../ui/menu';
import { isDeform } from '../../ui/layer-fx-groups';
import { effectAddId, effectIds } from './effect-add';
import '../../styles/schematic.css';

export function installSchematic(kit: FeatureKit): SchematicView {
  const { engine, commands } = kit;
  const view = new SchematicView(engine, (id) => commands.run(id));

  /** The node a node command works on: the right-clicked one while its menu is open, else the picked block. */
  let menuNode: string | null = null;
  const nodeId = (): string | null => menuNode ?? engine.selection.content[0] ?? null;
  const block = (): string | null => {
    const id = nodeId(), m = engine.movie;
    return id && id !== TABLE && id !== CAMERA && m && m.tracks.some((tr) => tr.content.some((c) => c.id === id)) ? id : null;
  };
  /** The same, with the parts inside groups that Parent shows. */
  const held = (): ReturnType<typeof findDeep> => { const m = engine.movie, id = menuNode ?? (view.mode === 'parent' ? groupCtx.picked : null) ?? engine.selection.content[0]; return m && id ? findDeep(m, id) : null; };

  commands.add(
    { id: 'sch-fit', label: 'Fit to Window', enabled: () => !!engine.movie, group: 'View', description: 'Fits every node of the Schematic in its view.', run: () => view.fit() },
    { id: 'sch-focus', label: 'Focus on Current', enabled: () => !!engine.movie && engine.selection.content.length > 0, group: 'View', description: 'Puts the picked block\'s node in the middle of the Schematic.', run: () => view.focus() },
    {
      id: 'sch-reset-layout', label: 'Reset Layout', enabled: () => !!engine.movie?.schematic, group: 'View',
      description: 'Puts every node of the Schematic back in its place by its links, forgetting where they were dragged.',
      run: () => engine.view((m) => resetLayout(m)),
    },
    {
      id: 'sch-delete-link', label: 'Delete Link', enabled: () => !!view.pickedWire, mutates: true, group: 'Animate',
      description: 'Takes the picked link off: the block then follows nothing (it hangs from the table, where it shows now), or the camera follows nothing.',
      run: () => view.deleteLink(),
    },
    {
      id: 'sch-follow-nothing', label: 'Follow Nothing', mutates: true, group: 'Animate',
      enabled: () => !!held()?.content.parent,
      description: 'Links the block to the table: it stops following its parent and stays where it shows at the Playhead.',
      run: () => { const id = held()?.content.id, f = engine.frame; if (id) engine.run('Follow Nothing', (m) => unparent(m, id, f)); },
    },
    {
      id: 'sch-rename-layer', label: 'Rename Layer...', enabled: () => !!held(), mutates: true, group: 'Edit',
      description: 'Renames the layer of the picked block, which is the name it has in the Parent Schematic and in the Layers panel.',
      run: () => { const tr = held()?.track; if (tr) void promptName(t('Rename Layer'), tr.name).then((name) => { if (name) engine.run('Rename Layer', (m) => renameLayer(m, tr.id, name)); }); },
    },
    {
      id: 'sch-camera-follow', label: 'Camera Follows This', mutates: true, group: 'Animate',
      enabled: () => !!block(), checked: () => { const id = block(); return !!id && engine.movie?.camera?.follow?.id === id; },
      description: 'The camera follows the block\'s move; again stops it.',
      run: () => {
        const id = block();
        if (!id) return;
        const on = engine.movie?.camera?.follow?.id === id;
        engine.run(on ? 'Camera Follow Off' : 'Camera Follow', (m) => setCameraFollow(m, on ? null : { id, amount: 1 }));
      },
    },
    {
      id: 'sch-camera-off', label: 'Camera Follows Nothing', enabled: () => !!engine.movie?.camera?.follow, mutates: true, group: 'Animate',
      run: () => engine.run('Camera Follow Off', (m) => setCameraFollow(m, null)),
    },
  );

  // the FX Schematic: a right-clicked or picked effect node, and a block to add effects to
  const fxTarget = (): { block: string; lane: KeyKind; index: number; count: number; off: boolean } | null => {
    const m = engine.movie;
    let ref: { block: string; lane: string } | null = null;
    // the picked effect node first: a right-click picks it too, and a menu closed without a choice leaves no stale target
    ref = view.pickedFx;
    if (!ref && menuNode && menuNode.includes('|')) { const [b, l] = menuNode.split('|'); ref = { block: b, lane: l }; }
    const c = ref && m ? findContent(m, ref.block) : null;
    if (!c || !ref) return null;
    const lanes = fxLanes(c);
    const index = lanes.findIndex((l) => l.kind === ref!.lane);
    if (index < 0) return null;
    return { block: c.id, lane: lanes[index].kind, index, count: lanes.length, off: lanes[index].options.off === true };
  };
  const addTo = (): string | null => {
    const id = menuNode && !menuNode.includes('|') ? menuNode : engine.selection.content[0] ?? null;
    const m = engine.movie;
    return id && m && m.tracks.some((tr) => tr.content.some((c) => c.id === id)) ? id : null;
  };
  const fxRun = (label: string, fn: (c: Content) => Content): void => {
    const f = fxTarget();
    if (f) engine.run(label, (m) => updateContent(m, f.block, fn));
  };
  commands.add(
    {
      id: 'sch-fx-toggle', label: 'Effect On', enabled: () => !!fxTarget(), checked: () => { const f = fxTarget(); return !!f && !f.off; }, mutates: true, group: 'Animate',
      description: 'Turns the effect off or on, keeping its settings and keys.',
      run: () => { const f = fxTarget(); if (f) fxRun(f.off ? 'Effect on' : 'Effect off', (c) => setFxOff(c, f.lane, !f.off)); },
    },
    {
      id: 'sch-fx-earlier', label: 'Apply Earlier', enabled: () => { const f = fxTarget(); return !!f && f.index > 0; }, mutates: true, group: 'Animate',
      run: () => { const f = fxTarget(); if (f) fxRun('Reorder effects', (c) => moveFx(c, f.lane, f.index - 1)); },
    },
    {
      id: 'sch-fx-later', label: 'Apply Later', enabled: () => { const f = fxTarget(); return !!f && f.index < f.count - 1; }, mutates: true, group: 'Animate',
      run: () => { const f = fxTarget(); if (f) fxRun('Reorder effects', (c) => moveFx(c, f.lane, f.index + 1)); },
    },
    {
      id: 'sch-fx-remove', label: 'Remove Effect', enabled: () => !!fxTarget(), mutates: true, group: 'Animate',
      description: 'Takes the effect off its block with its keys (Undo brings it back).',
      run: () => { const f = fxTarget(); if (f) fxRun('Remove effect', (c) => keyOps.deleteLane(c, f.lane)); },
    },
    {
      id: 'sch-fx-clear', label: 'Remove All Effects', enabled: () => { const id = addTo(), m = engine.movie; const c = id && m ? findContent(m, id) : null; return !!c && fxLanes(c).length > 0; }, mutates: true, group: 'Animate',
      run: () => { const id = addTo(); if (id) engine.run('Clear effects', (m) => updateContent(m, id, (c) => clearFx(c))); },
    },
    ...allEffects().map((e) => ({
      id: `sch-fx-add-${e.id}`, label: e.label, mutates: true, group: 'Animate',
      enabled: () => { const id = addTo(), m = engine.movie; const c = id && m ? findContent(m, id) : null; return !!c && !(c.keys ?? []).some((l) => l.kind === fxKind(e.id)); },
      run: () => {
        const id = addTo(), m = engine.movie;
        const c = id && m ? findContent(m, id) : null;
        if (!c || !m) return;
        const local = Math.max(0, Math.min(c.duration - 1, engine.frame - c.start));
        engine.run('Add effect', (mv) => updateContent(mv, c.id, (cc) => ensureLane(cc, fxKind(e.id), local, mv.addKeyAtStart, 'linear')));
      },
    })),
  );
  // a right-click on a block node picks it, so Warp, Distort and Bones run the Sequencer's commands on it
  const ADD_MENU: MenuItem = { label: 'Add Effect', items: effectIds(true, (id) => (isDeform(id) ? effectAddId(id) : `sch-fx-add-${id}`)) };

  const CLIP_ITEMS: MenuItem[] = ['cut', 'copy', 'paste', 'duplicate'];

  const nodeMenu = new PopupMenu(commands, null, true);
  nodeMenu.onClose = () => { setTimeout(() => { menuNode = null; }, 0); };
  const wireMenu = new PopupMenu(commands, null, true);
  wireMenu.setItems(['sch-delete-link']);
  view.hooks = {
    nodeMenu: (id, x, y) => {
      menuNode = id;
      // no id: a right-click on the empty Schematic
      if (!id) nodeMenu.setItems(view.mode === 'parent' ? ['paste', '-', 'sch-fit'] : ['paste', '-', 'sch-fit', 'sch-reset-layout']);
      else if (view.mode === 'parent') nodeMenu.setItems(held() ? ['sch-follow-nothing', '-', 'sch-rename-layer', '-', ...CLIP_ITEMS, '-', 'sch-focus', 'sch-fit', '-', 'delete'] : ['sch-fit']);
      else if (view.mode === 'fx') {
        nodeMenu.setItems(id === OUTPUT ? ['sch-fit'] : id.includes('|') ? ['sch-fx-toggle', 'sch-fx-earlier', 'sch-fx-later', '-', 'sch-fx-remove'] : [ADD_MENU, 'sch-fx-clear', '-', ...CLIP_ITEMS, 'rename-content', '-', 'sch-focus', 'sch-fit', '-', 'delete']);
      } else nodeMenu.setItems(id === CAMERA ? ['sch-camera-off', '-', 'sch-fit'] : id === TABLE ? ['sch-fit', 'sch-reset-layout'] : ['sch-follow-nothing', 'sch-camera-follow', '-', ...CLIP_ITEMS, 'rename-content', '-', 'sch-focus', 'sch-fit', '-', 'delete']);
      nodeMenu.openAt(x, y);
    },
    wireMenu: (_child, x, y) => wireMenu.openAt(x, y),
  };
  // a picked link or effect node, wherever in the Schematic the last press was; the block stays the other commands'
  kit.editTarget((act, at) => (act !== 'delete' || !view.root.offsetParent || !at || !view.root.contains(at) ? undefined
    : view.pickedWire ? 'sch-delete-link' : view.pickedFx ? 'sch-fx-remove' : undefined));
  return view;
}
