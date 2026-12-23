import { capabilities } from '../io/api';

/** In the desktop app a right-click where no menu of the app's opens shows nothing, except on text, which keeps Copy and Paste. */
export function installPageMenu(): void {
  void capabilities().then((c) => {
    if (!c?.desktop) return;
    window.addEventListener('contextmenu', (e) => {
      const at = e.target instanceof Element ? e.target : null;
      if (at?.closest('input, textarea, [contenteditable]:not([contenteditable="false"])')) return;
      if (String(window.getSelection() ?? '')) return;
      e.preventDefault();
    });
  });
}
