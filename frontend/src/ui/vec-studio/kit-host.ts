import { onVectorText, useVectorLanguage, vf, vt } from '@formai/vector';
import { installKit, keyLabel, type KitMenuCommand, type KitMenuItem } from '@formai/vector/ui/kit';
import { downloadBlob } from '../../io/api';
import { Commands, setKeyLabel } from '../commands';
import { anyDialogOpen, Dialog } from '../dialogs';
import { isMac } from '../dom';
import { enhanceSelect } from '../dropdown';
import { language, onLanguage, refreshPageText, setKitText, t } from '../i18n';
import { tf } from '../i18n-fill';
import { PopupMenu, type MenuItem } from '../menu';
import { toast } from '../toast';
import { vicon } from './lib';

const live = new Map<string, KitMenuCommand>();
const commands = new Commands();
let popup: PopupMenu | null = null;

/** A kit command row as one of the menu's commands: added once per id, read from the latest opening. */
function row(c: KitMenuCommand): string {
  const id = `kit:${c.id}`;
  live.set(id, c);
  if (!commands.get(id)) {
    commands.add({
      id,
      label: () => live.get(id)?.label ?? '',
      keys: c.keys ? [c.keys] : undefined,
      enabled: () => live.get(id)?.enabled !== false,
      checked: () => !!live.get(id)?.checked,
      run: () => live.get(id)?.run(),
    });
  }
  return id;
}

/** A name the kit puts into a sentence (a default swatch's, a node's kind), in the current language when either table
 *  has it; a name the person typed stays as typed. */
const said = (v: string): string => { const own = t(v); return own !== v ? own : vt(v); };

const items = (list: KitMenuItem[]): MenuItem[] => list.map((i) => (i === '-' ? '-' : 'items' in i ? { label: i.label, items: items(i.items) } : row(i)));

/** The movie's own undo and redo, for the Objects menu's rows; the Studio sets them when it is built. */
export const movieHistory = { undo: (): void => undefined, redo: (): void => undefined };

/**
 * The Vector Studio's side of formvector's UI kit: FormMorpheus's icons, strings, dialogs, menus, dropdowns, notices
 * and downloads, its storage prefix, and the movie's own undo and redo. Installed when this module loads, so before
 * the Studio builds any kit part.
 */
function installStudioKit(): void {
  installKit({
    prefix: 'formmorpheus.vecStudio.',
    icon: (name, size) => vicon(name, size, ''),
    t,
    tf: (en, vars) => {
      const named = Object.fromEntries(Object.entries(vars).map(([k, v]) => [k, typeof v === 'string' ? said(v) : v]));
      return t(en) !== en ? tf(en, named) : vf(en, named);
    },
    onLanguage: (fn) => { onLanguage(fn); onVectorText(() => fn()); },
    overlayRoot: () => document.getElementById('overlay-root') ?? document.body,
    dialog: (title, width) => new Dialog(title, width),
    anyDialogOpen,
    menu: (list, x, y) => {
      popup ??= new PopupMenu(commands, null, true);
      popup.setItems(items(list));
      popup.openAt(x, y);
    },
    enhanceSelect: (select, opts) => { enhanceSelect(select, { search: opts.search }); },
    notify: (text, kind) => toast(text, kind === 'error' ? 'error' : 'info', { ms: 2400 }),
    save: async (blob, name) => { await downloadBlob(blob, name); },
    commands: { undo: () => movieHistory.undo(), redo: () => movieHistory.redo() },
  });
}

installStudioKit();
let spoken = '', loaded = 'en';
let speaking: Promise<void> = Promise.resolve();
// in English while the library still holds another language's table (a switch back), FormMorpheus's own English form
setKeyLabel((combo) => (isMac || language() !== 'en' || loaded === 'en' ? keyLabel(combo) : null));
/** The library's own run-time strings (default names, notices, readouts, history step names for vtx) in the app's
 *  language: loaded when the language changes and checked again whenever the Studio opens, since the saved language is
 *  made current at start without a change event. */
export function followLanguage(): void {
  const l = language();
  if (l === spoken) return;
  spoken = l;
  speaking = useVectorLanguage(l).then(() => { if (spoken === l) loaded = l; });
}

/** The library's table for the language now current, loaded; the app waits for it once before it builds the interface,
 *  so the first shortcuts it writes (Strg+Z, Umschalt) and the library's words are in that language. */
export function vectorLanguageReady(): Promise<void> {
  followLanguage();
  return speaking.catch(() => undefined);
}
followLanguage();
onLanguage(followLanguage);
setKitText(vt);
onVectorText(() => refreshPageText());
