// Window, Workspace (0.94.0): Default, Canvas Only and the person's own saved layouts. A layout is which of the big
// areas show (the Timeline and its divider, the Build panel, the right column, the Vector Studio's panel column),
// whether the Studio's tools float, and where the divider between the Stage and the Timeline sits. Canvas Only (Tab
// on the Stage) gives the Stage the whole window but the tools; Tab again brings back what was there before.
import type { FeatureKit } from '../feature-kit';
import type { MenuItem } from '../../ui/menu';
import type { VecStudio } from '../../ui/vec-studio/studio';
import { promptName } from '../../ui/dialogs';
import { setClass } from '../../ui/dom';
import { t } from '../../ui/i18n';
import { toast } from '../../ui/toast';
import '../../styles/workspaces.css';

interface Layout { canvas: boolean; build: boolean; dock: boolean; studio: boolean; tools?: boolean; share?: string }
interface Saved extends Layout { id: string; name: string }

const STORE = 'formmorpheus.workspaces';
const CURRENT = 'formmorpheus.workspace';
const DEFAULT: Layout = { canvas: false, build: true, dock: true, studio: true, share: '' };
const CANVAS: Layout = { canvas: true, build: false, dock: false, studio: false };

const read = (k: string): string | null => { try { return localStorage.getItem(k); } catch { return null; } };
const write = (k: string, v: string): void => { try { localStorage.setItem(k, v); } catch { /* this session only */ } };
const savedList = (): Saved[] => {
  try {
    const v: unknown = JSON.parse(read(STORE) ?? '[]');
    return Array.isArray(v) ? (v as Saved[]).filter((w) => w && typeof w.id === 'string' && typeof w.name === 'string') : [];
  } catch { return []; }
};

let menuItems: () => MenuItem[] = () => [];
/** The Window menu's Workspace submenu: the two built-in layouts, the saved ones, and Save and Delete. */
export const workspaceItems = (): MenuItem[] => menuItems();

export function installWorkspaces(kit: FeatureKit, studio: VecStudio): void {
  const { commands, root } = kit;
  const main = root.querySelector<HTMLElement>('.cv-main.fm-main');
  if (!main) return;
  let current = read(CURRENT) ?? 'default';
  let before: Layout | null = null, beforeId = 'default';
  const on = (id: string): boolean => !!commands.get(id)?.checked?.();
  const capture = (): Layout => ({
    canvas: main.classList.contains('is-canvas'), build: on('build-panel'), dock: on('studio-panels'), studio: studio.panelsOpen,
    tools: studio.toolsFloating, share: document.documentElement.style.getPropertyValue('--fm-stage-share') || undefined,
  });
  const apply = (l: Layout): void => {
    setClass(main, 'is-canvas', l.canvas);
    if (on('build-panel') !== l.build) commands.run('build-panel');
    if (commands.get('studio-panels')?.enabled?.() !== false && on('studio-panels') !== l.dock) commands.run('studio-panels');
    studio.showPanels(l.studio);
    if (l.tools !== undefined && studio.toolsFloating !== l.tools) studio.floatTools(l.tools);
    if (l.share) document.documentElement.style.setProperty('--fm-stage-share', l.share);
    else if (l.share === '') document.documentElement.style.removeProperty('--fm-stage-share');
    window.dispatchEvent(new Event('resize'));
  };
  const choose = (id: string, l: Layout): void => {
    if (id === 'canvas' && current !== 'canvas') { before = capture(); beforeId = current; }
    current = id;
    write(CURRENT, id);
    apply(l);
  };
  const userCommand = (w: Saved): void => {
    const id = `workspace:${w.id}`;
    if (commands.get(id)) return;
    commands.add({ id, label: () => savedList().find((x) => x.id === w.id)?.name ?? w.name, group: 'Window', checked: () => current === w.id, run: () => { const s = savedList().find((x) => x.id === w.id); if (s) choose(s.id, s); } });
  };
  commands.add(
    {
      id: 'workspace-default', label: 'Default', group: 'Window', checked: () => current === 'default',
      description: 'Shows the Timeline, the Build panel, the right column and the Vector Studio\'s panels as the app starts.',
      run: () => choose('default', DEFAULT),
    },
    {
      id: 'workspace-canvas', label: 'Canvas Only', keys: ['Tab'], group: 'Window', checked: () => current === 'canvas',
      description: 'Gives the Stage the whole window: the Timeline, the Build panel and the right column go away, and the Vector Studio\'s panels sit on its thin icon column as popups. Again, or Tab, brings back what was there.',
      run: () => { if (current === 'canvas') choose(before ? beforeId : 'default', before ?? DEFAULT); else choose('canvas', CANVAS); },
    },
    {
      id: 'workspace-save', label: 'Save Workspace...', group: 'Window',
      description: 'Keeps the layout as it is now under a name of your own, in the Window menu\'s Workspace list.',
      run: async () => {
        const name = (await promptName('Save Workspace', ''))?.trim();
        if (!name) return;
        const list = savedList(), old = list.find((w) => w.name === name);
        const w: Saved = { ...capture(), id: old?.id ?? Date.now().toString(36), name };
        write(STORE, JSON.stringify([...list.filter((x) => x.id !== w.id), w]));
        userCommand(w);
        current = w.id;
        write(CURRENT, w.id);
        toast(t('Workspace {name} saved.').replace('{name}', name), 'info', { ms: 2000 });
      },
    },
    {
      id: 'workspace-delete', label: 'Delete Workspace', group: 'Window', enabled: () => savedList().some((w) => w.id === current),
      run: () => { write(STORE, JSON.stringify(savedList().filter((w) => w.id !== current))); choose('default', DEFAULT); },
    },
  );
  for (const w of savedList()) userCommand(w);
  menuItems = () => ['workspace-default', 'workspace-canvas', ...(savedList().length ? ['-', ...savedList().map((w) => `workspace:${w.id}`)] : []), '-', 'workspace-save', 'workspace-delete'];
  // the layout the window was left in comes back with it
  const saved = savedList().find((w) => w.id === current);
  if (current === 'canvas') apply(CANVAS);
  else if (saved) apply(saved);
}
