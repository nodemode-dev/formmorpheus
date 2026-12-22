// One workspace, three studios over the same Timeline: Stage (move and animate blocks), Vector (paths, shapes, brushes)
// and Raster (paint on pixels). The switch in the title bar goes between them on what is picked, and each studio
// follows the pick, so another drawing is one click away and nothing has to be finished first. A block that is not
// pixels is rasterized on the way into Raster, after asking.
import { groupCtx } from '../../engine/group-ctx';
import { findContent } from '../../engine/transform';
import type { Content, Track } from '../../engine/types';
import { el, q, setClass } from '../../ui/dom';
import { t } from '../../ui/i18n';
import type { PaintView } from '../../ui/paint-view';
import { canRasterize, rasterizeAsk } from '../../ui/rasterize';
import { toast } from '../../ui/toast';
import { formatKeys } from '../../ui/commands';
import type { FeatureKit } from '../feature-kit';
import type { VectorKit } from './vector';

type Studio = 'stage' | 'vector' | 'raster';

export function installStudios(kit: FeatureKit, vector: VectorKit, paint: PaintView): void {
  const { engine, commands, renderer, root } = kit;
  const picked = (): Content | null => {
    const m = engine.movie;
    if (!m) return null;
    return groupCtx.picked ? findContent(m, groupCtx.picked) : engine.selected.length === 1 ? engine.selected[0] : null;
  };
  /** The top block of these kinds under the Playhead, for a switch with nothing picked. */
  const topOf = (kinds: string[]): Content | null => {
    const here = (tr: Track): Content | undefined => (tr.hidden ? undefined : tr.content.find((c) => engine.frame >= c.start && engine.frame < c.start + c.duration));
    return engine.movie?.tracks.map(here).find((c) => !!c && kinds.includes(c.kind)) ?? null;
  };
  const now = (): Studio => (paint.isOpen() ? 'raster' : vector.editor.isOpen ? 'vector' : 'stage');

  const go = async (to: Studio): Promise<void> => {
    if (!engine.movie || to === now()) return;
    const c = picked();
    if (paint.isOpen()) { await paint.settled(); await paint.done(); }
    if (to === 'stage') { vector.editor.close(); return; }
    if (to === 'vector') {
      const d = c?.kind === 'vector' ? c : c ? null : topOf(['vector']);
      if (d) vector.editor.open(d.id); else commands.run('add-vector');
      return;
    }
    let d = c ?? topOf(['drawing', 'flipbook']);
    if (d && d.kind !== 'drawing' && d.kind !== 'flipbook') {
      if (!canRasterize(d)) { toast(t('This block has no picture to paint on. Pick a drawing, or a block with one.'), 'info', { ms: 2800 }); return; }
      const id = d.id;
      if (!(await rasterizeAsk(engine, renderer, id))) return;
      d = findContent(engine.movie, id);
    }
    if (!d) { const id = engine.insert('drawing'); d = id && engine.movie ? findContent(engine.movie, id) : null; }
    vector.editor.close();
    if (d) await paint.open(d.id);
  };

  const has = (): boolean => !!engine.movie;
  commands.add(
    { id: 'studio-stage', label: 'Stage Studio', keys: ['Alt+Shift+1'], group: 'View', enabled: has, checked: () => now() === 'stage', description: 'Shows the Stage, to place and animate blocks. What was drawn or painted is kept.', run: () => { void go('stage'); } },
    { id: 'studio-vector', label: 'Vector Studio', keys: ['Alt+Shift+2'], group: 'View', enabled: has, checked: () => now() === 'vector', description: 'Opens the picked Vector drawing with the vector tools over the same Stage and Timeline, or starts a new one.', run: () => { void go('vector'); } },
    { id: 'studio-raster', label: 'Raster Studio', keys: ['Alt+Shift+3'], group: 'View', enabled: has, checked: () => now() === 'raster', description: 'Opens the picked Drawing or Flipbook to paint on, over the same Timeline. A block that is not pixels is rasterized first, after asking.', run: () => { void go('raster'); } },
    {
      id: 'rasterize', label: 'Rasterize...', group: 'Edit', enabled: () => canRasterize(picked()), mutates: true,
      description: 'Turns the picked Vector drawing, text, shape, picture or group into a Drawing, or a Flipbook when it changes over time. Preserve Layer FX keeps its effects live.',
      run: () => { const c = picked(); if (c) void rasterizeAsk(engine, renderer, c.id); },
    },
  );
  kit.menu('View', ['-', { label: 'Studio', items: ['studio-stage', 'studio-vector', 'studio-raster'] }]);
  kit.menu('Content', ['-', 'rasterize']);
  kit.contentMenu(['rasterize']);

  const seg = (id: Studio, label: string, key: string): string => `<button class="fm-ui-seg" type="button" data-studio="${id}" aria-pressed="false" title="${t(label)} (${formatKeys(key)})">${t(id === 'stage' ? 'Stage' : id === 'vector' ? 'Vector' : 'Raster')}</button>`;
  const bar = el(`<div class="fm-ui-switch fm-studio-switch" role="group" aria-label="${t('Studio')}">${seg('stage', 'Stage Studio', 'Alt+Shift+1')}${seg('vector', 'Vector Studio', 'Alt+Shift+2')}${seg('raster', 'Raster Studio', 'Alt+Shift+3')}</div>`);
  q(root, '.cv-zoom').prepend(bar);
  bar.addEventListener('click', (e) => {
    const id = (e.target as HTMLElement).closest<HTMLElement>('[data-studio]')?.dataset.studio;
    if (id) commands.run(`studio-${id}`);
  });
  const patch = (): void => {
    setClass(bar, 'is-idle', !has());
    const on = now();
    for (const b of Array.from(bar.querySelectorAll<HTMLElement>('[data-studio]'))) {
      const is = b.dataset.studio === on;
      setClass(b, 'is-on', is);
      if (b.getAttribute('aria-pressed') !== String(is)) b.setAttribute('aria-pressed', String(is));
    }
  };
  vector.editor.onChange(patch);
  new MutationObserver(patch).observe(paint.root, { attributes: true, attributeFilter: ['hidden'] });
  engine.on('projects', patch);
  engine.on('movie', patch);
  patch();
}
