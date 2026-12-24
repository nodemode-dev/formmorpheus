// The Android adapter: the desktop's window inside FormMorpheus for Android (android/), where the app shell set
// window.__FORM_PLATFORM__ = {os: 'android', form} before the page started. Files leave through the engine's outbox
// and the shell's bridge (Android's save sheet or Send); everything else is the desktop's. What needs a program the
// engine would start (FFmpeg conversions, MP3) or a folder dialog is off.
import { createDesktop } from './desktop';
import { anchorDownload } from './common';
import type { Platform, PlatformInfo } from './types';

export interface AndroidBridge {
  save(token: string, path: string, name: string, mime: string): void;
  share(token: string, path: string, name: string, mime: string): void;
  termuxProbe(token: string): void;
  termuxAllow(token: string): void;
  termuxStart(token: string, id: string): void;
}

type Holder = { FormmorpheusAndroid?: AndroidBridge; __formmorpheusAndroidDone?: (token: string, said: string) => void; __FORM_PLATFORM__?: { os?: string; form?: string } };

const holder = window as unknown as Holder;
const waiting = new Map<string, (said: string) => void>();
let serial = 0;

export const onAndroid = (): boolean => holder.__FORM_PLATFORM__?.os === 'android';
export const androidBridge = (): AndroidBridge | null => (onAndroid() ? holder.FormmorpheusAndroid ?? null : null);

holder.__formmorpheusAndroidDone = (token: string, said: string): void => {
  const fn = waiting.get(token);
  waiting.delete(token);
  fn?.(said);
};

/** Runs one bridge call and waits for the shell's answer through __formmorpheusAndroidDone. */
export function askShell(start: (token: string) => void): Promise<string> {
  serial += 1;
  const token = `fm-${serial}-${Date.now()}`;
  return new Promise((done) => {
    waiting.set(token, done);
    start(token);
  });
}

async function toOutbox(blob: Blob, name: string): Promise<string> {
  const dir = ((await (await fetch('/api/system/outbox')).json()) as { dir: string }).dir;
  const res = await fetch(`/api/save-to/file?dir=${encodeURIComponent(dir)}&name=${encodeURIComponent(name)}`, { method: 'POST', body: blob });
  if (!res.ok) throw new Error(res.statusText);
  return ((await res.json()) as { path: string }).path;
}

/** The shell's answer when the place the person picked refused the file; no file name holds a slash. */
const REFUSED = '/refused';

async function sayRefused(why = ''): Promise<void> {
  const [{ toast }, { t }] = await Promise.all([import('../ui/toast'), import('../ui/i18n')]);
  toast([t('The file could not be saved there.'), why].filter(Boolean).join(' '), 'error');
}

let turn: Promise<unknown> = Promise.resolve();

/** Hands a finished file to Android: its save sheet, or Send. Resolves with the name it was saved as, once it is there;
 *  '' when the person cancelled, or when it failed and that has been said. One sheet at a time: a second file waits. */
export function handOver(blob: Blob, name: string, how: 'save' | 'share'): Promise<string> {
  const b = androidBridge();
  if (!b) { anchorDownload(blob, name); return Promise.resolve(name); }
  const one = async (): Promise<string> => {
    try {
      const path = await toOutbox(blob, name);
      const mime = blob.type || 'application/octet-stream';
      const said = await askShell((t) => (how === 'save' ? b.save(t, path, name, mime) : b.share(t, path, name, mime)));
      if (said !== REFUSED) return said;
      await sayRefused();
    } catch (e) {
      await sayRefused(e instanceof Error ? e.message : '');
    }
    return '';
  };
  const mine = turn.then(one);
  turn = mine;
  return mine;
}

export function createAndroid(info: PlatformInfo): Platform {
  const desktop = createDesktop(info);
  return {
    ...desktop,
    files: {
      pick: desktop.files.pick,
      download: (blob, name) => handOver(blob, name, 'save'),
    },
    share: {
      native: true,
      async share(req) {
        if (req.file) return (await handOver(req.file.blob, req.file.name, 'share')) !== '';
        return desktop.share.share(req);
      },
    },
    features: { ...desktop.features, penLink: false, folderPicker: false, mp3Export: false, soundConvert: false, pictureConvert: false },
  };
}
