// Layer folders (#69): the commands and the right-click menu of a folder in the Layers panel, and the items a layer's
// own menu gets for folders. The folder model and its ops are engine/folder-ops.ts; the rows are ui/layers-tree.ts.
import type { FeatureKit } from '../feature-kit';
import {
  deleteFolder, duplicateFolder, FOLDER_FILTERS, folderById, folderCount, folderOf, leaveFolder, newFolder, renameFolder, setFolderFilter,
  setFolderColor, setFolderLayers, setFolderOpacity, tidyFolders, ungroupFolder,
} from '../../engine/folder-ops';
import { HIGHLIGHTS, type FolderFilter, type Highlight } from '../../engine/types';
import { folderFold } from '../../ui/folder-fold';
import '../../styles/timeline-folders.css';

/** The colors a folder can take: the layers' highlight colors. */
const FOLDER_COLORS = HIGHLIGHTS.filter((h): h is Exclude<Highlight, 'none'> => h !== 'none');
import type { LayersTree } from '../../ui/layers-tree';
import { layerPick } from '../../ui/layer-pick';
import { PopupMenu, type MenuItem } from '../../ui/menu';
import { promptName } from '../../ui/dialogs';
import { t } from '../../ui/i18n';

const OPACITIES = [100, 75, 50, 25, 10];
const FILTER_LABEL: Record<FolderFilter, string> = {
  red: 'Red', orange: 'Orange', yellow: 'Yellow', green: 'Green', cyan: 'Cyan', blue: 'Blue', magenta: 'Magenta', gray: 'Gray',
};

/** What the Frames interface adds to a layer's right-click menu, and the opener of a folder's own menu. */
export interface FoldersKit {
  layerItems: MenuItem;
  menu(folderId: string, x: number, y: number): void;
}

export function installFolders(kit: FeatureKit, layers: LayersTree, layerOf: () => string | null): FoldersKit {
  const { engine, commands } = kit;
  // every edit leaves each folder's layers together, and a layer let go between two of them inside that folder
  engine.addCommitHook((_before, next) => tidyFolders(next));

  /** The folder a folder command works on: the right-clicked one while its menu is open, else the active layer's. */
  let menuFolder: string | null = null;
  const folderId = (): string | null => {
    const m = engine.movie;
    if (!m) return null;
    if (menuFolder && folderById(m, menuFolder)) return menuFolder;
    const id = layerOf();
    return id ? folderOf(m, id)?.id ?? null : null;
  };
  /** The movie's own layers a new folder takes: the active one and the ones picked with it. */
  const toFile = (): string[] => {
    const m = engine.movie;
    const id = layerOf();
    if (!m) return [];
    const ids = [...(id ? [id] : []), ...layerPick.ids()];
    return ids.filter((x, i) => ids.indexOf(x) === i && m.tracks.some((tr) => tr.id === x));
  };
  const batch = (field: 'hidden' | 'locked' | 'pinned', label: [string, string]) => {
    const id = folderId(), m = engine.movie;
    if (!id || !m) return;
    const c = folderCount(m, id, field);
    const on = c.on < c.all;
    if (field === 'pinned') { engine.view((mv) => setFolderLayers(mv, id, field, on)); layers.schedule(); return; }
    engine.run(on ? label[0] : label[1], (mv) => setFolderLayers(mv, id, field, on));
  };
  const allOn = (field: 'hidden' | 'locked' | 'pinned'): boolean => {
    const id = folderId(), m = engine.movie;
    if (!id || !m) return false;
    const c = folderCount(m, id, field);
    return c.all > 0 && c.on === c.all;
  };

  commands.add(
    {
      id: 'folder-new', label: 'New Folder', enabled: () => toFile().length > 0, mutates: true, group: 'Edit',
      description: 'Puts the active layer, and the layers picked with Ctrl or Shift in the Layers panel, in a new folder where the top one of them is.',
      run: () => {
        const ids = toFile();
        if (!ids.length) return;
        let made: string | null = null;
        if (engine.run('New Folder', (m) => { const r = newFolder(m, ids, `${t('Folder')} ${(m.folders?.length ?? 0) + 1}`); made = r.id; return r.movie; }) && made) {
          layerPick.clear();
          const name = folderById(engine.movie!, made)?.name ?? '';
          const fid = made as string;
          void promptName(t('Rename Folder'), name).then((n) => { if (n && n !== name) engine.run('Rename Folder', (m) => renameFolder(m, fid, n)); });
        }
      },
    },
    {
      id: 'folder-leave', label: 'Take Out of Folder', enabled: () => { const m = engine.movie, id = layerOf(); return !!m && !!id && !!folderOf(m, id); }, mutates: true, group: 'Edit',
      description: 'Takes the layer out of its folder, to just under the folder\'s last layer.',
      run: () => { const id = layerOf(); if (id) engine.run('Take Out of Folder', (m) => leaveFolder(m, id)); },
    },
    {
      id: 'folder-rename', label: 'Rename Folder...', enabled: () => !!folderId(), group: 'Edit',
      run: () => {
        const id = folderId(), f = id && engine.movie ? folderById(engine.movie, id) : null;
        if (id && f) void promptName(t('Rename Folder'), f.name).then((n) => { if (n) engine.run('Rename Folder', (m) => renameFolder(m, id, n)); });
      },
    },
    {
      id: 'folder-hide', label: 'Hide Its Layers', enabled: () => !!folderId(), checked: () => allOn('hidden'), mutates: true, group: 'Edit',
      description: 'Hides every layer of the folder, or shows them all again when they are all hidden.',
      run: () => batch('hidden', ['Hide Folder', 'Show Folder']),
    },
    {
      id: 'folder-lock', label: 'Lock Its Layers', enabled: () => !!folderId(), checked: () => allOn('locked'), mutates: true, group: 'Edit',
      description: 'Locks every layer of the folder, or unlocks them all again when they are all locked.',
      run: () => batch('locked', ['Lock Folder', 'Unlock Folder']),
    },
    {
      id: 'folder-pin', label: 'Show Its Layers in Timeline', enabled: () => !!folderId(), checked: () => allOn('pinned'), group: 'View',
      description: 'Ticks the Timeline box of every layer of the folder, so all their channels show in the Timeline; again clears them.',
      run: () => batch('pinned', ['', '']),
    },
    ...OPACITIES.map((p) => ({
      id: `folder-opacity-${p}`, label: `${p}%`, enabled: () => !!folderId(), mutates: true, group: 'Edit',
      checked: () => { const id = folderId(), f = id && engine.movie ? folderById(engine.movie, id) : null; return !!f && Math.round((f.opacity ?? 1) * 100) === p; },
      run: () => { const id = folderId(); if (id) engine.run('Folder Opacity', (m) => setFolderOpacity(m, id, p / 100)); },
    })),
    ...FOLDER_FILTERS.map((c) => ({
      id: `folder-filter-${c}`, label: FILTER_LABEL[c], enabled: () => !!folderId(), mutates: true, group: 'Edit',
      checked: () => { const id = folderId(), f = id && engine.movie ? folderById(engine.movie, id) : null; return f?.filter === c; },
      run: () => { const id = folderId(), f = id && engine.movie ? folderById(engine.movie, id) : null; if (id) engine.run('Folder Color Filter', (m) => setFolderFilter(m, id, f?.filter === c ? null : c)); },
    })),
    {
      id: 'folder-filter-none', label: 'No Filter', enabled: () => !!folderId(), mutates: true, group: 'Edit',
      checked: () => { const id = folderId(), f = id && engine.movie ? folderById(engine.movie, id) : null; return !!f && !f.filter; },
      run: () => { const id = folderId(); if (id) engine.run('Folder Color Filter', (m) => setFolderFilter(m, id, null)); },
    },
    ...FOLDER_COLORS.map((c) => ({
      id: `folder-color-${c}`, label: c[0].toUpperCase() + c.slice(1), enabled: () => !!folderId(), mutates: true, group: 'Edit',
      description: 'Gives the folder a color: its row and the band beside its layers show it in the Layers panel, Channels and the Sequencer.',
      checked: () => { const id = folderId(), f = id && engine.movie ? folderById(engine.movie, id) : null; return f?.color === c; },
      run: () => { const id = folderId(); if (id) engine.run('Folder Color', (m) => setFolderColor(m, id, c)); },
    })),
    {
      id: 'folder-color-none', label: 'No Color', enabled: () => !!folderId(), mutates: true, group: 'Edit',
      checked: () => { const id = folderId(), f = id && engine.movie ? folderById(engine.movie, id) : null; return !!f && !f.color; },
      run: () => { const id = folderId(); if (id) engine.run('Folder Color', (m) => setFolderColor(m, id, null)); },
    },
    {
      id: 'folder-fold', label: () => (folderId() && folderFold.isShut(folderId() as string) ? 'Unfold Folder' : 'Fold Folder'), enabled: () => !!folderId(), group: 'View',
      description: 'Folds the folder to its row in the Layers panel, Channels and the Sequencer, or opens it again.',
      run: () => { const id = folderId(); if (id) folderFold.toggle(id); },
    },
    {
      id: 'folder-duplicate', label: 'Duplicate Folder', enabled: () => !!folderId(), mutates: true, group: 'Edit',
      description: 'Copies the folder with every layer in it, above the folder.',
      run: () => { const id = folderId(); if (id) engine.run('Duplicate Folder', (m) => duplicateFolder(m, id).movie); },
    },
    {
      id: 'folder-ungroup', label: 'Ungroup Folder', enabled: () => !!folderId(), mutates: true, group: 'Edit',
      description: 'Removes the folder and leaves its layers where they are.',
      run: () => { const id = folderId(); if (id) engine.run('Ungroup Folder', (m) => ungroupFolder(m, id)); },
    },
    {
      id: 'folder-delete', label: 'Delete Folder and Its Layers', enabled: () => !!folderId(), mutates: true, group: 'Edit',
      description: 'Takes the folder out with every layer in it and everything on them (Undo brings them back).',
      run: () => { const id = folderId(); if (id && engine.run('Delete Folder', (m) => deleteFolder(m, id))) engine.select([]); },
    },
  );

  const OPACITY_MENU: MenuItem = { label: 'Opacity', items: OPACITIES.map((p) => `folder-opacity-${p}`) };
  const FILTER_MENU: MenuItem = { label: 'Color Filter', items: [...FOLDER_FILTERS.map((c) => `folder-filter-${c}`), '-', 'folder-filter-none'] };
  const COLOR_MENU: MenuItem = { label: 'Folder Color', items: [...FOLDER_COLORS.map((c) => `folder-color-${c}`), '-', 'folder-color-none'] };
  const menu = new PopupMenu(commands, null, true);
  menu.setItems(['folder-rename', 'folder-duplicate', 'folder-fold', COLOR_MENU, '-', 'folder-hide', 'folder-lock', 'folder-pin', '-', OPACITY_MENU, FILTER_MENU, '-', 'folder-new', 'folder-ungroup', 'folder-delete']);
  menu.onClose = () => { setTimeout(() => { menuFolder = null; }, 0); };
  // Channels and the Sequencer open the same menu from a folder's row
  folderFold.menu = (id, x, y) => { menuFolder = id; menu.openAt(x, y); };

  return {
    layerItems: { label: 'Folder', items: ['folder-new', 'folder-leave', '-', 'folder-hide', 'folder-lock', 'folder-pin', '-', COLOR_MENU, OPACITY_MENU, FILTER_MENU] },
    menu: (id, x, y) => { menuFolder = id; menu.openAt(x, y); },
  };
}
