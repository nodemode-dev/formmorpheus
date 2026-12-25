// The window's side of FormMorpheus for Android: it follows the form factor the app reports (a keyboard or mouse plugged
// in, the window resized) and takes the files other apps hand over. A movie (.fmo) opens; a picture, video or sound
// goes into the open movie. The app has copied each file into the engine's inbox before it calls here.
import type { Engine } from '../engine/engine';
import { t } from '../ui/i18n';
import { toast } from '../ui/toast';
import { keepFieldInView } from '../ui/typing';
import { onAndroid } from './android';

interface Handed { path: string; name: string; movie: boolean }
interface AndroidShellOptions {
  engine: Engine;
  openFromPath: (path: string) => Promise<void>;
  importFile: (file: File) => Promise<void>;
}

export function installAndroidShell(opts: AndroidShellOptions): void {
  if (!onAndroid()) return;
  const root = document.documentElement;
  window.addEventListener('form-platform', () => {
    const form = (window as unknown as { __FORM_PLATFORM__?: { form?: string } }).__FORM_PLATFORM__?.form;
    const next = form === 'desktop' || form === 'tablet' ? form : 'phone';
    if (root.getAttribute('data-form') !== next) root.setAttribute('data-form', next);
  });
  keepFieldInView();
  let chain: Promise<void> = Promise.resolve();
  const take = async (item: Handed): Promise<void> => {
    if (item.movie) { await opts.openFromPath(item.path); return; }
    if (!opts.engine.movie) { toast(t('Open or make a movie first, then bring in {name}.').replace('{name}', item.name), 'info'); return; }
    const res = await fetch(`/api/system/inbox?path=${encodeURIComponent(item.path)}`);
    if (!res.ok) { toast(t('The file could not be opened.'), 'error'); return; }
    await opts.importFile(new File([await res.blob()], item.name));
  };
  (window as unknown as { __formmorpheusOpen?: (list: Handed[]) => void }).__formmorpheusOpen = (list) => {
    for (const item of Array.isArray(list) ? list : []) chain = chain.then(() => take(item)).catch(() => undefined);
  };
}
