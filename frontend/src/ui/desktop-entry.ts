import { toast } from './toast';

export interface EntryStatus { outcome: string; appimage: boolean; enabled: boolean; path: string }

const SHOWN_KEY = 'formmorpheus.desktopEntryShown';
let known: EntryStatus | null = null;
const listeners = new Set<(s: EntryStatus | null) => void>();

async function call<T>(cmd: string, args?: Record<string, unknown>): Promise<T | null> {
  if (!('__TAURI_INTERNALS__' in window)) return null;
  try { return await (await import('@tauri-apps/api/core')).invoke<T>(cmd, args); } catch { return null; }
}

function tell(): void { for (const fn of listeners) fn(known); }

export function entryStatus(): EntryStatus | null { return known; }

export function onEntryStatus(fn: (s: EntryStatus | null) => void): void { listeners.add(fn); fn(known); }

export async function setEntry(on: boolean): Promise<void> {
  await call('desktop_entry_set', { on });
  known = await call<EntryStatus>('desktop_entry_status') ?? known;
  tell();
}

export async function announceEntry(): Promise<void> {
  known = await call<EntryStatus>('desktop_entry_status');
  tell();
  if (known?.outcome !== 'added') return;
  try {
    if (sessionStorage.getItem(SHOWN_KEY) === '1') return;
    sessionStorage.setItem(SHOWN_KEY, '1');
  } catch { return; }
  toast('FormMorpheus was added to your applications menu. You can remove it now or turn this off at any time in Preferences.', 'info', { actions: [{ label: 'Remove', run: () => void setEntry(false) }] });
}
