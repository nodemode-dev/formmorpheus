import { KEY_MISSING, KEY_TAKEN, missingCapabilities, showUnsupported } from './app/capability';
import { platform } from './platform';
import { startLanguage, startPageTranslator } from './ui/i18n';
import { applyTheme } from './ui/themes';
import { keyRequired, keyTaken, loadWindowKey, windowKey } from './io/window-key';
import { carryOldScale } from './ui/prefs';
import { bootScale, syncScale } from './ui/ui-scale';
import { hideBrowserMenu } from './ui/browser-menu';

hideBrowserMenu();
bootScale();
if (!carryOldScale()) void syncScale();
applyTheme();
// The app loads only when the web component has what it needs, so a missing piece shows a message, not a broken window.
const missing = missingCapabilities();
const app = missing.length ? null : import('./app/app');
let taken = false;
void loadWindowKey().catch(() => undefined).then(() => keyTaken()).then((is) => { taken = is; }).then(() => startLanguage()).finally(() => {
  const keyless = !windowKey() && keyRequired();
  if (!app || taken || keyless) {
    if (app && taken) showUnsupported([KEY_TAKEN], 'FormMorpheus is already open in another window.', false);
    else if (app) showUnsupported([KEY_MISSING], 'FormMorpheus cannot start in this page.', false);
    else showUnsupported(missing);
    void import('./ui/dom').then((m) => m.revealApp());
    return;
  }
  void app.then(async (m) => {
    await m.appLanguageReady();
    m.startApp();
    startPageTranslator();
    platform.ready();
  });
});
