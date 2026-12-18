import type { Content } from '../engine/types';
import type { VectorDoc } from '../engine/vector-types';
import { BASE_OBJ, objRows, patchBase, patchObj } from '../engine/vector-objects';
import { el, q, setClass, setText } from './dom';
import { icon } from './icons';
import { t } from './i18n';
import { vecObjects } from './vector-objects-state';

/**
 * The Objects panel of the drawing dock: the open drawing's object layers and groups, top first, with their eye and
 * lock; a click on a layer makes it the one new lines go on. The full Objects tab (items, drag and drop) stays in the
 * Frames dock; this one keeps the layers at hand while drawing. Rows are made once per layer and patched in place.
 */
export class ObjectsPanel {
  readonly root: HTMLElement;
  private readonly list: HTMLElement;
  private readonly rows = new Map<string, HTMLElement>();

  constructor(private readonly content: () => Content | null, private readonly run: (label: string, fn: (d: VectorDoc) => VectorDoc) => boolean) {
    this.root = el(`<div class="fm-vobj"><div class="fm-vobj-bar"><button class="fm-vec-txt" type="button" data-cmd="vobj-new-layer" title="${t('New Object Layer')}">${icon('add', 12)}${t('Layer')}</button><button class="fm-vec-txt" type="button" data-cmd="vobj-new-group" title="${t('New Object Group')}">${icon('folder', 12)}${t('Group')}</button></div><div class="fm-vobj-list" role="list" aria-label="${t('Object layers')}"></div></div>`);
    this.list = q(this.root, '.fm-vobj-list');
    this.list.addEventListener('click', (e) => {
      const row = (e.target as HTMLElement).closest<HTMLElement>('[data-obj]');
      const c = this.content();
      if (!row || !c?.vec) return;
      const id = row.dataset.obj ?? '';
      const act = (e.target as HTMLElement).closest<HTMLElement>('[data-oact]')?.dataset.oact;
      if (act === 'eye' || act === 'lock') {
        const k = act === 'eye' ? 'hidden' : 'locked';
        const now = id === BASE_OBJ ? !!c.vec.base?.[k] : !!c.vec.layers?.find((l) => l.id === id)?.[k];
        const label = act === 'eye' ? (now ? 'Show Object Layer' : 'Hide Object Layer') : (now ? 'Unlock Object Layer' : 'Lock Object Layer');
        this.run(label, (d) => (id === BASE_OBJ ? patchBase(d, { [k]: !now }) : patchObj(d, id, { [k]: !now })));
        return;
      }
      if (!row.classList.contains('is-grp')) vecObjects.setActive(c.id, id);
    });
    vecObjects.on(() => this.patch());
  }

  patch(): void {
    const c = this.content();
    const doc = c?.vec;
    const rows = doc ? objRows(doc) : [];
    const seen = new Set<string>();
    let prev: Element | null = null;
    for (const { layer, depth } of rows) {
      const id = layer?.id ?? BASE_OBJ;
      seen.add(id);
      let row = this.rows.get(id);
      if (!row) {
        row = el(`<div class="fm-vobj-row" role="listitem" data-obj="${id}" tabindex="0"><button class="fm-vec-btn" type="button" data-oact="eye"></button><button class="fm-vec-btn" type="button" data-oact="lock"></button><span class="fm-vobj-ic"></span><span class="fm-vobj-name"></span></div>`);
        this.rows.set(id, row);
      }
      if ((prev ? prev.nextElementSibling : this.list.firstElementChild) !== row) this.list.insertBefore(row, prev ? prev.nextElementSibling : this.list.firstElementChild);
      prev = row;
      const hidden = layer ? !!layer.hidden : !!doc?.base?.hidden, locked = layer ? !!layer.locked : !!doc?.base?.locked;
      const sig = `${hidden}|${locked}|${layer?.group ? 1 : 0}|${depth}`;
      if (row.dataset.sig !== sig) {
        row.dataset.sig = sig;
        const eye = q(row, '[data-oact="eye"]'), lock = q(row, '[data-oact="lock"]');
        eye.innerHTML = icon(hidden ? 'eyeOff' : 'eye', 13);
        lock.innerHTML = icon(locked ? 'lock' : 'unlock', 13);
        eye.title = t(hidden ? 'Show Object Layer' : 'Hide Object Layer');
        lock.title = t(locked ? 'Unlock Object Layer' : 'Lock Object Layer');
        eye.setAttribute('aria-label', eye.title);
        lock.setAttribute('aria-label', lock.title);
        q(row, '.fm-vobj-ic').innerHTML = icon(layer?.group ? 'folder' : 'layers', 13);
        row.style.setProperty('--fm-vobj-depth', String(depth));
        setClass(row, 'is-grp', !!layer?.group);
      }
      setText(q(row, '.fm-vobj-name'), layer ? layer.name : t('Base layer'));
      setClass(row, 'is-on', !!c && vecObjects.active(c.id) === id && !layer?.group);
      setClass(row, 'is-hidden', hidden);
    }
    for (const [id, row] of this.rows) if (!seen.has(id)) { row.remove(); this.rows.delete(id); }
  }
}
