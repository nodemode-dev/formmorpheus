// The Build panel's Layer FX tab: a card for every layer effect, filed as Add Effect files them. A tap adds the
// effect to the picked block (or the part picked in a group) at the Playhead; a card the block already has reads
// Added and opens or removes it. Built once; a patch only sets classes, text and button states.
import type { Engine } from '../engine/engine';
import { laneOf } from '../engine/keys';
import type { Content } from '../engine/types';
import { el, q, setClass, setDisabled, setHidden, setText, setTitle } from './dom';
import { onLanguage, t } from './i18n';
import { icon } from './icons';
import { isDeform, layerFxGroups, type LayerFx } from './layer-fx-groups';
import { LayerFxThumbs, THUMB_H, THUMB_W } from './layer-fx-thumbs';

export interface LayerFxActions {
  /** The block or part effects go on, or null with what to say. */
  target(): { c: Content; part: boolean } | { c: null; why: string };
  /** Why this deform kind cannot go on the target, or null. */
  deformWhy(fx: LayerFx): string | null;
  add(fx: LayerFx): void;
  open(fx: LayerFx): void;
  remove(fx: LayerFx): void;
}

interface Card { fx: LayerFx; root: HTMLElement; tile: HTMLButtonElement; add: HTMLButtonElement; open: HTMLButtonElement; remove: HTMLButtonElement; badge: HTMLElement }

const PICK = 'Pick a layer or block on the Timeline or the Stage, then tap an effect to add it at the Playhead.';
const PART_OPEN = 'An effect\'s card opens for a whole block. Pick the block itself to set it.';

export class LayerFxPanel {
  readonly root: HTMLElement;
  private readonly who: HTMLElement;
  private readonly whoName: HTMLElement;
  private readonly note: HTMLElement;
  private readonly cards = new Map<string, Card>();
  private readonly thumbs = new LayerFxThumbs();
  private readonly labels: { node: Element; text: string }[] = [];
  private noTarget = PICK;

  constructor(private readonly engine: Engine, private readonly act: LayerFxActions) {
    this.root = el<HTMLElement>('<div class="fm-lfx" role="tabpanel" id="fm-lfx-layer" hidden></div>');
    this.who = el<HTMLElement>('<div class="fm-lfx-who"><span class="fm-lfx-wholabel"></span><span class="fm-lfx-whoname" data-no-i18n></span></div>');
    this.label(q(this.who, '.fm-lfx-wholabel'), 'Adds to');
    this.whoName = q(this.who, '.fm-lfx-whoname');
    this.note = el<HTMLElement>('<p class="fm-build-note fm-lfx-note"></p>');
    this.root.append(this.who, this.note);
    for (const g of layerFxGroups()) {
      const sec = el<HTMLElement>('<div class="fm-build-sec"></div>');
      this.label(sec, g.title);
      const tiles = el<HTMLElement>('<div class="fm-build-tiles is-wide fm-lfx-tiles" role="group"></div>');
      tiles.setAttribute('aria-label', t(g.title));
      for (const fx of g.items) tiles.append(this.card(fx));
      this.root.append(sec, tiles);
    }
    this.root.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button');
      const id = b?.closest<HTMLElement>('.fm-lfx-card')?.dataset.id;
      const card = id ? this.cards.get(id) : undefined;
      if (!b || !card || b.disabled) return;
      const tgt = this.act.target();
      if (!tgt.c) { this.engine.notice(tgt.why); return; }
      const why = isDeform(card.fx.id) ? this.act.deformWhy(card.fx) : null;
      const has = !!laneOf(tgt.c, card.fx.kind);
      const what = b.dataset.do ?? (has ? 'open' : 'add');
      if (what === 'remove') { if (has) this.act.remove(card.fx); return; }
      if (why) { this.engine.notice(why, 'info', { kind: t(card.fx.label) }); return; }
      if (what === 'open') {
        if (tgt.part && !isDeform(card.fx.id)) this.engine.notice(PART_OPEN);
        else if (has) this.act.open(card.fx);
        return;
      }
      if (!has) this.act.add(card.fx);
    });
    onLanguage(() => { for (const l of this.labels) setText(l.node, t(l.text)); for (const c of this.cards.values()) this.name(c); this.patch(); });
    // the pictures are made the first time the tab is on screen, not at start-up
    new IntersectionObserver((es) => { if (es.some((x) => x.isIntersecting)) { this.thumbs.start(); this.patch(); } }).observe(this.root);
  }

  /** The tab is switched on: it reads the target. */
  show(): void {
    this.patch();
  }

  private label(node: Element, text: string): void {
    this.labels.push({ node, text });
    setText(node, t(text));
  }

  private card(fx: LayerFx): HTMLElement {
    const root = el<HTMLElement>(
      `<div class="fm-lfx-card" data-id="${fx.id}">` +
        '<button class="fm-build-tile fm-lfx-tile" type="button">' +
          `<span class="fm-build-thumb"><canvas width="${THUMB_W}" height="${THUMB_H}" aria-hidden="true"></canvas><span class="fm-lfx-badge" hidden>${icon('check', 12)}<span class="fm-lfx-word"></span></span></span>` +
          `<span class="fm-lfx-name"><span class="fm-lfx-ico" aria-hidden="true">${fx.icon}</span><span class="fm-build-name"></span></span>` +
        '</button>' +
        '<div class="fm-lfx-acts">' +
          `<button class="fm-lfx-act is-add" type="button" data-do="add">${icon('plus', 14)}<span class="fm-lfx-word"></span></button>` +
          `<button class="fm-lfx-act" type="button" data-do="open" hidden>${icon('sliders', 14)}<span class="fm-lfx-word"></span></button>` +
          `<button class="fm-lfx-act is-remove" type="button" data-do="remove" hidden>${icon('delete', 14)}<span class="fm-lfx-word"></span></button>` +
        '</div>' +
      '</div>');
    const card: Card = {
      fx, root, tile: q<HTMLButtonElement>(root, '.fm-lfx-tile'), badge: q(root, '.fm-lfx-badge'),
      add: q<HTMLButtonElement>(root, '[data-do="add"]'), open: q<HTMLButtonElement>(root, '[data-do="open"]'), remove: q<HTMLButtonElement>(root, '[data-do="remove"]'),
    };
    this.name(card);
    this.thumbs.add(q<HTMLCanvasElement>(root, 'canvas'), fx.id);
    this.cards.set(fx.id, card);
    return root;
  }

  private name(c: Card): void {
    const name = t(c.fx.label);
    setText(q(c.root, '.fm-build-name'), name);
    setText(q(c.badge, '.fm-lfx-word'), t('Added'));
    setText(q(c.add, '.fm-lfx-word'), t('Add'));
    setText(q(c.open, '.fm-lfx-word'), t('Open'));
    setText(q(c.remove, '.fm-lfx-word'), t('Remove'));
    c.add.setAttribute('aria-label', `${t('Add')}: ${name}`);
    c.open.setAttribute('aria-label', `${t('Open')}: ${name}`);
    c.remove.setAttribute('aria-label', `${t('Remove')}: ${name}`);
    setTitle(c.remove, t('Remove'));
  }

  patch(): void {
    if (this.root.hidden) return;
    const tgt = this.act.target();
    const c = tgt.c;
    setClass(this.who, 'is-none', !c);
    setText(this.whoName, c ? c.name || t('Untitled') : t('Nothing picked'));
    if (!c) this.noTarget = tgt.why;
    setText(this.note, c ? t('Tap an effect to add it at the Playhead. Tap an added one to set it.') : t(this.noTarget));
    const part = !!c && tgt.part;
    for (const card of this.cards.values()) {
      const has = !!c && !!laneOf(c, card.fx.kind);
      const why = c && isDeform(card.fx.id) ? this.act.deformWhy(card.fx) : null;
      setClass(card.root, 'is-added', has);
      setClass(card.root, 'is-off', !c || !!why);
      setHidden(card.badge, !has);
      setHidden(card.add, has);
      setHidden(card.open, !has);
      setHidden(card.remove, !has);
      // the card of an effect opens on the Action menu, which works on a whole block: a part's effects open from its block
      setDisabled(card.open, !!why);
      setTitle(card.open, part && !isDeform(card.fx.id) ? t(PART_OPEN) : '');
      setTitle(card.tile, why ? t(why).replace('{kind}', t(card.fx.label)) : has ? t('Open') : c ? t('Add') : '');
      card.tile.setAttribute('aria-pressed', String(has));
    }
  }
}
