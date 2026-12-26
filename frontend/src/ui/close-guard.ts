import { confirmAction } from './dialogs';
import { t } from './i18n';

export function guardClose(recording: () => boolean, keep: () => Promise<boolean>): void {
  if (!('__TAURI_INTERNALS__' in window)) return;
  void Promise.all([import('@tauri-apps/api/event'), import('@tauri-apps/api/core')]).then(async ([events, core]) => {
    const answer = (action: 'ready' | 'ask' | 'close' | 'stay'): Promise<void> => core.invoke('close_guard', { action });
    let asking = false;
    await events.listen('formmorpheus://close-requested', () => {
      if (asking) return;
      asking = true;
      if (recording()) void answer('ask').catch(() => undefined);
      const asked = recording() ? confirmAction('Close while recording?', t('The take so far is not saved. Closing now loses it.'), t('Close'), true, t('Keep recording')).then((ok) => ok && keep()) : keep();
      void asked.then((ok) => answer(ok ? 'close' : 'stay')).catch(() => answer('stay')).catch(() => undefined).finally(() => { asking = false; });
    });
    await answer('ready');
  }).catch(() => undefined);
}
