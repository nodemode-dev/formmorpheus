import { el, setClass } from './dom';
import { t } from './i18n';

export type TimelineTab = 'channels' | 'sequencer' | 'graph' | 'schematic';

/**
 * The tabs of the Timeline panel: Channels (the key channels of the active and pinned layers), Sequencer (every
 * layer's blocks as spans, with sound, markers and the camera) and Graph (the curves of the picked block, over the
 * Sequencer). One choice drives any number of copies of the tab strip, so each view can carry its own.
 */
export class TimelineTabs {
  private current: TimelineTab;
  private readonly strips: HTMLElement[] = [];
  onChange: ((tab: TimelineTab, from: TimelineTab) => void) | null = null;

  constructor(private store: string, initial: TimelineTab = 'channels') {
    this.current = TimelineTabs.read(store, initial);
  }

  private static read(store: string, fallback: TimelineTab): TimelineTab {
    let saved: string | null = null;
    try { saved = localStorage.getItem(store); } catch { /* the default */ }
    return saved === 'sequencer' || saved === 'channels' || saved === 'schematic' ? saved : fallback;
  }

  /** Each arrangement keeps its own tab: switching to another reads its choice (without telling onChange). */
  useStore(store: string, fallback: TimelineTab): void {
    if (store === this.store) return;
    this.store = store;
    this.current = TimelineTabs.read(store, fallback);
    for (const s of this.strips) this.patch(s);
  }

  get tab(): TimelineTab { return this.current; }

  /** A new copy of the tab strip, kept in step with the others. */
  make(): HTMLElement {
    const strip = el(`<div class="fm-tlx-tabs" role="tablist" aria-label="${t('Timeline')}">
<button class="fm-tlx-tab" type="button" role="tab" data-tab="channels" title="${t('Channels: the keys of the active layer and the pinned ones')}">${t('Channels')}</button>
<button class="fm-tlx-tab" type="button" role="tab" data-tab="sequencer" title="${t('Sequencer: every layer\'s blocks, sound, markers and the camera')}">${t('Sequencer')}</button>
<button class="fm-tlx-tab" type="button" role="tab" data-tab="graph" title="${t('Graph: the curves of the picked block')}">${t('Graph')}</button>
<button class="fm-tlx-tab" type="button" role="tab" data-tab="schematic" title="${t('Schematic: who follows whom, the table and the camera, as nodes')}">${t('Schematic')}</button>
</div>`);
    strip.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-tab]');
      if (b?.dataset.tab) this.set(b.dataset.tab as TimelineTab);
    });
    this.strips.push(strip);
    this.patch(strip);
    return strip;
  }

  set(tab: TimelineTab): void {
    const from = this.current;
    this.current = tab;
    // Graph opens over the Sequencer; what is kept is the view under it
    try { localStorage.setItem(this.store, tab === 'graph' ? 'sequencer' : tab); } catch { /* not kept */ }
    for (const s of this.strips) this.patch(s);
    this.onChange?.(tab, from);
  }

  private patch(strip: HTMLElement): void {
    for (const b of Array.from(strip.querySelectorAll<HTMLElement>('[data-tab]'))) {
      const on = b.dataset.tab === this.current;
      setClass(b, 'is-on', on);
      if (b.getAttribute('aria-selected') !== String(on)) b.setAttribute('aria-selected', String(on));
    }
  }
}
