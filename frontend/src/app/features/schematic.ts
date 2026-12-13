// The Stage Schematic (#69): a Timeline tab with the table, the blocks of the movie's own layers and the camera as
// nodes, linked by who follows whom. The view is ui/schematic.ts, the graph engine/schematic-ops.ts; this file adds
// its commands and the right-click menus of a node and of a link.
import type { FeatureKit } from '../feature-kit';
import { setCameraFollow } from '../../engine/camera';
import { unparent } from '../../engine/parenting';
import { CAMERA, TABLE, resetLayout } from '../../engine/schematic-ops';
import { findContent } from '../../engine/transform';
import { SchematicView } from '../../ui/schematic';
import { PopupMenu } from '../../ui/menu';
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
      enabled: () => { const id = block(), m = engine.movie; return !!id && !!m && !!findContent(m, id)?.parent; },
      description: 'Links the block to the table: it stops following its parent and stays where it shows at the Playhead.',
      run: () => { const id = block(); const f = engine.frame; if (id) engine.run('Follow Nothing', (m) => unparent(m, id, f)); },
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

  const nodeMenu = new PopupMenu(commands, null, true);
  nodeMenu.onClose = () => { setTimeout(() => { menuNode = null; }, 0); };
  const wireMenu = new PopupMenu(commands, null, true);
  wireMenu.setItems(['sch-delete-link']);
  view.hooks = {
    nodeMenu: (id, x, y) => {
      menuNode = id;
      nodeMenu.setItems(id === CAMERA ? ['sch-camera-off', '-', 'sch-fit'] : id === TABLE ? ['sch-fit', 'sch-reset-layout'] : ['sch-follow-nothing', 'sch-camera-follow', '-', 'rename-content', '-', 'sch-focus', 'sch-fit']);
      nodeMenu.openAt(x, y);
    },
    wireMenu: (_child, x, y) => wireMenu.openAt(x, y),
  };
  return view;
}
