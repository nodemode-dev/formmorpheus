// What FormMorpheus adds to the library's Style Palette panel (0.98.1): Boil Start and Boil Stop under the Line boil
// settings, Remove from Stroke beside Remove from Fill, and a plain name and an answer for the button that selects
// everything drawn with the picked style.
import { extras, type Doc, type Engine as VEngine } from '@formai/vector';
import type { OptionSpec, PanelModule } from '@formai/vector/tools/registry';
import { anyBoils } from '../../engine/vector-boil';
import { t } from '../i18n';
import { tf } from '../i18n-fill';
import { toast } from '../toast';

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
      const lines = (): boolean => { const d = e.doc, id = picked(); return !!d && !!id && extras.isLineStyle(extras.styleById(d, id)); };
      const unstroke: OptionSpec = {
        kind: 'button', label: 'Remove from Stroke', when: lines,
        run: () => {
          const ids = e.targetIds();
          if (ids.length) e.edit('Remove from Stroke', (d: Doc) => extras.applyStyle(d, ids, null, 'line'));
          else e.notice('Select objects first.', 'info');
        },
      };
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
        if (labelled(s, 'Remove from Fill')) return [unstroke, s];
        if (labelled(s, 'Select Styled')) return [find];
        return i === lastBoil ? [s, boilRow(e, boil)] : [s];
      });
    },
  };
}
