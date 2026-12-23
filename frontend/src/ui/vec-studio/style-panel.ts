// What FormMorpheus adds to the library's Style Palette panel (0.98.1): Boil Start and Boil Stop under the Line boil
// settings, and a plain name and an answer for the button that selects everything drawn with the picked style. Since
// 1.0.7 the styles of the selected objects show first, and Apply to Stroke and Apply to Fill light up where the picked
// style is on the selection; a click on a lit one takes it off.
import { extras, type Engine as VEngine } from '@formai/vector';
import type { OptionSpec, PanelModule } from '@formai/vector/tools/registry';
import { anyBoils } from '../../engine/vector-boil';
import { t } from '../i18n';
import { tf } from '../i18n-fill';
import { toast } from '../toast';
import { clearStamps, selectedStyles, styleIsOn, toggleStyle, type Side } from './style-use';

export interface BoilKeys { at(): 'start' | 'stop' | null; set(start: boolean): void }

const labelled = (s: OptionSpec, label: string): boolean => 'label' in s && s.label === label;

/** The key at the Playhead is the one that is on; a click on it sets the key again. */
function boilRow(e: VEngine, boil: BoilKeys): OptionSpec {
  return {
    kind: 'segment',
    choices: [{ id: 'start', label: 'Boil Start' }, { id: 'stop', label: 'Boil Stop' }],
    when: () => anyBoils(extras.stylesOf(e.doc)),
    get: () => boil.at() ?? '',
    set: (v) => boil.set(v === 'start'),
  };
}

export function studioStylePanel(p: PanelModule, boil: BoilKeys): PanelModule {
  return {
    ...p,
    options: (e) => {
      const specs = p.options(e), tiles = specs.find((s) => labelled(s, 'Document styles'));
      const picked = (): string => (tiles?.kind === 'tiles' ? tiles.get() : '');
      const used: OptionSpec = {
        kind: 'tiles', label: 'Selected Object Styles', when: () => extras.stylesOf(e.doc).length > 0,
        items: () => selectedStyles(e).map((x) => ({
          id: x.style.id, svg: extras.styleThumb(x.style),
          label: `${x.style.name} · ${[x.line ? t('Stroke') : '', x.fill ? t('Fill') : ''].filter(Boolean).join(', ')}`,
        })),
        get: picked,
        set: (id) => { if (tiles?.kind === 'tiles' && id !== picked()) tiles.set(id); },
        empty: 'The styles of the objects you select show here.',
      };
      const side = (s: OptionSpec, label: string, at: Side): OptionSpec => ({
        kind: 'segment', choices: [{ id: 'on', label }], when: s.when,
        get: () => (picked() && styleIsOn(e, picked(), at) ? 'on' : ''),
        set: () => toggleStyle(e, picked(), at),
      });
      const find: OptionSpec = {
        kind: 'button', label: 'Select Objects with This Style', when: () => !!picked(),
        run: () => {
          const d = e.doc, ids = d ? extras.nodesUsingStyle(d, picked()) : [];
          if (ids.length) e.select(ids);
          toast(ids.length ? tf('Objects selected: {n}', { n: ids.length }) : t('Nothing in this drawing uses this style.'), 'info', { ms: 2400 });
        },
      };
      const lastBoil = specs.map((s) => labelled(s, 'Boil every (frames)')).lastIndexOf(true);
      return specs.flatMap((s, i) => {
        if (s === tiles) return [used, s];
        if (labelled(s, 'Apply to Stroke')) return [side(s, 'Apply to Stroke', 'line')];
        if (labelled(s, 'Apply to Fill')) return [side(s, 'Apply to Fill', 'fill')];
        if (labelled(s, 'Remove from Fill')) return [];
        if (labelled(s, 'Select Styled')) return [find];
        if (s.kind === 'tiles' && labelled(s, 'Kinds')) return [{ ...s, set: (k: string) => { s.set(k); clearStamps(e, picked(), 'New Custom Style'); } }];
        return i === lastBoil ? [s, boilRow(e, boil)] : [s];
      });
    },
  };
}
