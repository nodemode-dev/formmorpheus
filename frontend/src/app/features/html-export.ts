// File > HTML Page (#44 part 5): the movie as one self-contained web page that plays at its frame rate, with its
// Button symbols answering the pointer. The work runs with a progress notice and ends in a download.
import type { FeatureKit } from '../feature-kit';
import { exportHtml, pageButtons } from '../../io/html-export';
import { t } from '../../ui/i18n';
import { tf } from '../../ui/i18n-fill';
import { toast } from '../../ui/toast';
import { platform } from '../../platform';

/** The longest side of the page's pictures: sharp on a laptop screen, light enough to send. */
const PAGE_WIDTH = 1280;

export function installHtmlExport(kit: FeatureKit): void {
  const { engine, renderer, commands } = kit;
  let busy = false;
  commands.add({
    id: 'export-html', label: 'HTML Page...', enabled: () => !!engine.movie && !busy, group: 'File',
    description: 'Saves the movie as one web page that plays by itself, with Button symbols that answer the pointer.',
    run: async () => {
      const m = engine.movie;
      if (!m || busy) return;
      busy = true;
      engine.stop();
      let close = toast(t('Making the HTML page...'), 'info', { ms: 600000 });
      let shown = 0;
      try {
        const blob = await exportHtml(m, renderer, {
          width: Math.min(PAGE_WIDTH, m.width),
          progress: (done, total) => {
            const pct = Math.floor((done / total) * 100);
            if (pct >= shown + 10) { shown = pct; close(); close = toast(tf('Making the HTML page... {n}%', { n: pct }), 'info', { ms: 600000 }); }
          },
        });
        close();
        const name = await platform.files.download(blob, `${m.name || 'Movie'}.html`);
        if (!name) return;
        const n = pageButtons(m).length;
        const said = n === 0 ? t('{file} saved.').replace('{file}', name) : n === 1 ? tf('{file} saved, with 1 button.', { file: name }) : tf('{file} saved, with {n} buttons.', { file: name, n });
        toast(said, 'info', { ms: 2600 });
      } catch {
        close();
        toast(t('The HTML page could not be made.'), 'error');
      } finally {
        busy = false;
      }
    },
  });
  kit.menu('File', ['export-html']);
}
