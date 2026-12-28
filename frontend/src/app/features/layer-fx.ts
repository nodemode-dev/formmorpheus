// The Build panel's Effects tab in two: Movie FX (the scene effects over the whole movie, app/features/scene-effects.ts)
// and Layer FX (the effects Add Effect puts on one block, ui/layer-fx-panel.ts), switched by two large buttons so a
// tablet reaches every effect without a right-click. The choice is kept.
import * as keyOps from '../../engine/key-ops';
import { updateAny } from '../../engine/group-inner-ops';
import { layerName } from '../../engine/character-ops';
import { el, q, setClass, setHidden, setText } from '../../ui/dom';
import { onLanguage, t } from '../../ui/i18n';
import { icon } from '../../ui/icons';
import { isDeform } from '../../ui/layer-fx-groups';
import { LayerFxPanel } from '../../ui/layer-fx-panel';
import type { FeatureKit } from '../feature-kit';
import { deformBlock, effectAddId, effectTarget, openEffectCard } from './effect-add';
import '../../styles/layer-fx.css';

export type EffectsTab = 'movie' | 'layer';

const STORE = 'formmorpheus.effectsTab';
const LAYER_SVG = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3.5l8.5 4.5-8.5 4.5-8.5-4.5z"/><path d="M3.5 12l8.5 4.5 8.5-4.5"/><path d="M3.5 16l8.5 4.5 8.5-4.5" opacity=".55"/></svg>';

let choose: ((tab: EffectsTab) => void) | null = null;

/** Shows the Effects tab of the Build panel on Movie FX or Layer FX. */
export function showEffects(kit: FeatureKit, tab: EffectsTab): void {
  choose?.(tab);
  kit.showBuild('effects');
}

export function installLayerFx(kit: FeatureKit, movieRoot: HTMLElement): void {
  const { engine, commands } = kit;
  const panel = new LayerFxPanel(engine, {
    target: () => {
      const at = effectTarget(engine);
      if (!at) return { c: null, why: 'Pick a layer or block on the Timeline or the Stage, then tap an effect to add it at the Playhead.' };
      if (at.c.kind === 'audio') return { c: null, why: 'A sound has no picture for layer effects. Pick a picture layer or block.' };
      return { c: at.c, name: (engine.movie && layerName(engine.movie, at.c.id)) || at.c.name };
    },
    deformWhy: (fx) => (isDeform(fx.id) ? deformBlock(engine, fx.id).why : null),
    add: (fx) => commands.run(effectAddId(fx.id)),
    open: (fx) => {
      const at = effectTarget(engine);
      if (at) openEffectCard(engine, at.c, fx.kind, false);
    },
    remove: (fx) => {
      const at = effectTarget(engine);
      if (at) engine.run('Remove effect', (m) => updateAny(m, at.c.id, (cc) => keyOps.deleteLane(cc, fx.kind)));
    },
  });

  const bar = el<HTMLElement>(
    '<div class="fm-lfx-switch" role="tablist">' +
      `<button class="fm-lfx-seg" type="button" role="tab" data-tab="movie" aria-controls="fm-lfx-movie">${icon('sun', 18)}<span class="fm-lfx-word"></span></button>` +
      `<button class="fm-lfx-seg" type="button" role="tab" data-tab="layer" aria-controls="fm-lfx-layer">${LAYER_SVG}<span class="fm-lfx-word"></span></button>` +
    '</div>');
  const btn = { movie: q<HTMLButtonElement>(bar, '[data-tab="movie"]'), layer: q<HTMLButtonElement>(bar, '[data-tab="layer"]') };
  const words = (): void => {
    bar.setAttribute('aria-label', t('Effects'));
    setText(q(btn.movie, '.fm-lfx-word'), t('Movie FX'));
    setText(q(btn.layer, '.fm-lfx-word'), t('Layer FX'));
    btn.movie.title = t('Effects over the whole movie: weather, particles and light');
    btn.layer.title = t('Effects on the picked layer or block');
  };
  words();
  onLanguage(words);
  movieRoot.id = 'fm-lfx-movie';
  movieRoot.setAttribute('role', 'tabpanel');
  movieRoot.before(bar);

  let tab: EffectsTab = 'movie';
  try { if (localStorage.getItem(STORE) === 'layer') tab = 'layer'; } catch { /* storage blocked: Movie FX */ }
  const set = (next: EffectsTab): void => {
    tab = next;
    for (const k of ['movie', 'layer'] as const) {
      setClass(btn[k], 'is-on', k === next);
      btn[k].setAttribute('aria-selected', String(k === next));
      btn[k].tabIndex = k === next ? 0 : -1;
    }
    setHidden(movieRoot, next !== 'movie');
    setHidden(panel.root, next !== 'layer');
    if (next === 'layer') panel.show();
    try { localStorage.setItem(STORE, next); } catch { /* storage blocked: kept for this session */ }
  };
  bar.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('.fm-lfx-seg');
    if (b?.dataset.tab === 'movie' || b?.dataset.tab === 'layer') set(b.dataset.tab);
  });
  bar.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight' && e.key !== 'Home' && e.key !== 'End') return;
    e.preventDefault();
    const next: EffectsTab = e.key === 'Home' ? 'movie' : e.key === 'End' ? 'layer' : tab === 'movie' ? 'layer' : 'movie';
    set(next);
    btn[next].focus();
  });
  kit.buildSection('effects', panel.root, () => panel.patch());
  set(tab);
  choose = set;

  commands.add({
    id: 'layer-fx.show', label: 'Layer Effects...', icon: 'sun', enabled: () => !!engine.movie, run: () => showEffects(kit, 'layer'),
    group: 'Animate', description: 'Opens the Layer FX part of the Build panel\'s Effects tab: every effect a layer or block can take, with a tap to add it.',
  });
  kit.menu('Content', ['-', 'layer-fx.show']);
}
