import { el, q, setClass, setText } from './dom';
import { icon } from './icons';
import './icons-morph';
import { barFloor, besideX, isRtl, menuCap, opensSub, ownPresses } from './menu';
import { onKeyboard } from './typing';

const MARGIN = 8;
const GAP = 6;

const root = (): HTMLElement => document.getElementById('overlay-root') ?? document.body;

const MORE = '<div class="cv-menu-more" aria-hidden="true"><svg viewBox="0 0 12 8"><path d="M1.5 1.5 6 6l4.5-4.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg></div>';

/** The rows and tiles a key can reach in a card, in order. */
const rowsIn = (panel: HTMLElement): HTMLElement[] => Array.from(panel.querySelectorAll<HTMLElement>('.fm-cm-tile, .fm-pop-row')).filter((n) => n instanceof HTMLButtonElement && !n.disabled && !n.classList.contains('is-disabled') && n.getClientRects().length > 0);

const hinted = new WeakMap<HTMLElement, HTMLElement>();
/** A card that scrolls as a whole (a submenu): the pill stays at its bottom edge while rows remain below. */
function moreBelow(panel: HTMLElement): void {
  const left = (): number => panel.scrollHeight - panel.clientHeight - panel.scrollTop;
  let pill = hinted.get(panel);
  if (!pill) {
    if (left() <= 1 || !/auto|scroll/.test(getComputedStyle(panel).overflowY)) return;
    pill = el<HTMLElement>(MORE);
    hinted.set(panel, pill);
    panel.addEventListener('scroll', () => setClass(panel, 'has-more', left() > 1), { passive: true });
  }
  if (panel.lastElementChild !== pill) panel.appendChild(pill);
  setClass(panel, 'has-more', left() > 1);
}

export class Popover {
  readonly el: HTMLElement;
  readonly body: HTMLElement;
  private anchor: HTMLElement | null = null;
  private readonly subs = new Map<HTMLElement, HTMLElement>();
  private readonly hideFns: Array<() => void> = [];
  private open = false;
  private floor = MARGIN;
  private list: HTMLElement | null = null;
  /** Set by a card that stays open for presses on these targets (it still closes on Escape or any other outside press). */
  keep: ((target: Element) => boolean) | null = null;
  private readonly down =(e: PointerEvent): void => {
    const t = e.target as Node | null;
    if (!t || this.el.contains(t) || this.anchor?.contains(t)) return;
    // the Color panel opened from a popover is part of it
    if (t instanceof Element && t.closest('.fm-col, .fm-cp')) return;
    // the Warp / Distort card stays open while its handles are dragged on the Stage
    if (t instanceof Element && t.closest('.fm-warp-h')) return;
    // a dropdown list opened from a select inside the card sits in the overlay layer, outside the card
    if (t instanceof Element && t.closest('.cv-dd-pop')) return;
    // a card that asked to stay open while the Stage or Timeline is worked (the keyframe parameter card)
    if (t instanceof Element && this.keep?.(t)) return;
    for (const p of this.subs.keys()) if (p.contains(t)) return;
    this.hide();
  };
  private readonly key = (e: KeyboardEvent): void => {
    if (e.key !== 'Escape') { if (this.arrows(e)) { e.preventDefault(); e.stopPropagation(); } return; }
    // Escape in an open dropdown list (dropdown.ts) closes only the list
    if (document.querySelector('.cv-dd-pop:not([hidden])')) return;
    e.preventDefault();
    e.stopPropagation();
    // one Escape closes the menu with any submenu the pointer happens to have open (hide closes them)
    this.hide();
  };
  private readonly blur = (): void => this.hide();

  /** `list`: the rows go in a list that scrolls inside the card, which keeps its glass and shows the more-below hint. */
  constructor(cls = '', width = 0, list = false) {
    this.el = Popover.panel(`fm-pop ${list ? 'fm-pop-scroll ' : ''}${cls}`.trim());
    if (width) this.el.style.width = `${width}px`;
    this.body = this.el;
    if (list) {
      this.list = el<HTMLElement>('<div class="cv-menu-list" role="none"></div>');
      this.el.append(this.list, el<HTMLElement>(MORE));
      this.body = this.list;
      this.list.addEventListener('scroll', () => this.showMore(), { passive: true });
    }
    onKeyboard(this.el, () => {
      if (!this.open) return;
      if (!this.anchor) this.el.style.maxHeight = `${menuCap(this.floor)}px`;
      this.place(...this.want);
    });
    // a phone turned while a right-click card shows: it stays in the window, and its submenus beside their rows
    window.addEventListener('resize', () => {
      if (!this.open || this.anchor) return;
      this.el.style.maxHeight = `${menuCap(this.floor)}px`;
      this.place(...this.want);
      for (const [p, r] of Array.from(this.subs).filter(([s]) => !s.hidden)) this.openSub(r, p);
    });
    this.el.addEventListener('keydown', (e) => { if (e.key !== 'Escape') e.stopPropagation(); });
    this.el.addEventListener('pointerover', (e) => {
      const row = (e.target as HTMLElement).closest<HTMLElement>('.fm-pop-row, .fm-cm-tile');
      if (row && this.el.contains(row) && !row.hasAttribute('data-sub')) this.closeSubs();
    });
  }

  static panel(cls: string): HTMLElement {
    const p = el<HTMLElement>(`<div class="${cls}" hidden></div>`);
    root().appendChild(p);
    return p;
  }

  get isOpen(): boolean { return this.open; }

  onHide(fn: () => void): void { this.hideFns.push(fn); }

  /** At a point (a right-click, a shortcut): never above the menu bar, at most three quarters of the window tall. */
  showAt(x: number, y: number): void {
    this.anchor = null;
    this.floor = barFloor();
    this.el.style.maxHeight = `${menuCap(this.floor)}px`;
    this.reveal();
    if (this.list) this.list.scrollTop = 0;
    this.place(x, y);
    this.showMore(true);
    if (!this.list) moreBelow(this.el);
  }

  /** A list card: the fade and pill show while rows remain below; `instant` (on opening) sets the state with no fade. */
  private showMore(instant = false): void {
    const l = this.list;
    if (!l) return;
    const more = this.open && l.scrollHeight - l.clientHeight - l.scrollTop > 1;
    if (instant) setClass(this.el, 'no-fade', true);
    setClass(this.el, 'has-more', more);
    if (instant) { void getComputedStyle(this.el.lastElementChild ?? this.el).opacity; setClass(this.el, 'no-fade', false); }
  }

  showFor(anchor: HTMLElement, side: 'above' | 'below'): void {
    this.anchor = anchor;
    this.floor = MARGIN;
    this.el.style.maxHeight = '';
    this.reveal();
    // offset sizes, not getBoundingClientRect: the open animation scales the card, and that must not shift its place
    const r = anchor.getBoundingClientRect(), h = this.el.offsetHeight;
    this.place(r.left, side === 'above' ? r.top - h - GAP : r.bottom + GAP, r.left + r.width / 2, side === 'above' ? r.top : r.bottom);
    this.showMore(true);
  }

  hide(): void {
    if (!this.open) return;
    this.open = false;
    this.closeSubs();
    // a short exit (90 ms): the card is already out of the way of input (pointer-events none) while it fades
    if (!this.el.hidden && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      this.el.classList.add('is-closing');
      this.closeT = window.setTimeout(() => this.finishClose(), 90);
    } else this.el.hidden = true;
    this.anchor = null;
    document.removeEventListener('pointerdown', this.down, true);
    document.removeEventListener('keydown', this.key, true);
    window.removeEventListener('blur', this.blur);
    for (const fn of this.hideFns) fn();
  }

  attachSub(row: HTMLElement, panel: HTMLElement, onOpen?: () => void): void {
    row.setAttribute('data-sub', '');
    opensSub(row, () => { onOpen?.(); this.openSub(row, panel); });
    ownPresses(panel);
    // as in the card itself: a key pressed in it is not a shortcut of the app
    panel.addEventListener('keydown', (e) => { if (e.key !== 'Escape') e.stopPropagation(); });
  }

  openSub(row: HTMLElement, panel: HTMLElement): void {
    this.subs.set(panel, row);
    // a submenu opened from a row inside another submenu leaves that parent open (Timeline block menu sections)
    for (const [p, r] of this.subs) if (p !== panel && !p.contains(row)) { p.hidden = true; setClass(r, 'is-open', false); }
    const parent = row.closest<HTMLElement>('.fm-pop');
    if (parent && parent !== this.el && !parent.dataset.nest) {
      parent.dataset.nest = '1';
      // hovering a plain row of a submenu closes the submenus opened from it
      parent.addEventListener('pointerover', (e) => {
        const hit = (e.target as HTMLElement).closest<HTMLElement>('.fm-pop-row');
        if (!hit || hit.hasAttribute('data-sub') || !parent.contains(hit)) return;
        for (const [p, r] of this.subs) if (parent.contains(r) && !p.hidden) { p.hidden = true; setClass(r, 'is-open', false); }
      });
    }
    panel.hidden = false;
    setClass(row, 'is-open', true);
    const floor = Math.max(MARGIN, this.floor);
    panel.style.maxHeight = this.floor > MARGIN ? `${menuCap(floor)}px` : '';
    const r = row.getBoundingClientRect(), bw = panel.offsetWidth, bh = panel.offsetHeight;
    const { x, toRight } = besideX(r.right + 2, r.left - bw - 2, bw, MARGIN);
    const y = Math.max(floor, Math.min(r.top - 6, window.innerHeight - bh - MARGIN));
    panel.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
    // the submenu grows from the row it opened beside
    panel.style.setProperty('--fm-ox', toRight ? '0px' : `${bw}px`);
    panel.style.setProperty('--fm-oy', `${Math.round(Math.max(0, Math.min(bh, r.top + r.height / 2 - y)))}px`);
    moreBelow(panel);
  }

  /** `within`: only the submenus opened from a row inside it. */
  closeSubs(within?: HTMLElement): void {
    for (const [p, r] of this.subs) if (!within || within.contains(r)) { p.hidden = true; setClass(r, 'is-open', false); }
  }

  /** The arrow keys of a card opened by a right-click: down and up go into it, the sideways ones in and out of its submenus. */
  private arrows(e: KeyboardEvent): boolean {
    const t = e.target;
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || !(t instanceof Element) || t.closest('input, select, textarea, [contenteditable="true"]')) return false;
    const inside = this.el.contains(t), sub = Array.from(this.subs).find(([p]) => !p.hidden && p.contains(t));
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (inside || sub || this.anchor || this.keep) return false;
      const rows = rowsIn(this.el);
      if (!rows.length) return false;
      rows[e.key === 'ArrowDown' ? 0 : rows.length - 1]?.focus();
      return true;
    }
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight' || !inside && !sub) return false;
    if ((e.key === 'ArrowRight') !== isRtl()) {
      const row = t.closest<HTMLElement>('.fm-pop-row[data-sub]');
      if (!row) return false;
      row.click();
      const panel = Array.from(this.subs).find(([, r]) => r === row)?.[0];
      if (panel) rowsIn(panel)[0]?.focus();
      return true;
    }
    if (!sub) return false;
    const [panel, row] = sub;
    this.closeSubs(panel);
    panel.hidden = true;
    setClass(row, 'is-open', false);
    row.focus();
    return true;
  }

  private closeT = 0;

  private finishClose(): void {
    this.closeT = 0;
    if (this.open) return;
    this.el.classList.remove('is-closing');
    this.el.hidden = true;
  }

  private reveal(): void {
    if (this.closeT) {
      // shown again while the exit runs: carry on from the card as it stands, with no second entry animation
      window.clearTimeout(this.closeT);
      this.closeT = 0;
      this.el.classList.remove('is-closing');
      this.el.classList.add('is-still');
    } else if (this.el.hidden) this.el.classList.remove('is-still');
    this.el.hidden = false;
    if (this.open) return;
    this.open = true;
    document.addEventListener('pointerdown', this.down, true);
    document.addEventListener('keydown', this.key, true);
    window.addEventListener('blur', this.blur);
  }

  private want: [number, number, number, number] = [0, 0, 0, 0];

  /** `ox, oy` is the point the card grows from (the anchor's edge, or the press point); it defaults to `x, y`. */
  private place(x: number, y: number, ox = x, oy = y): void {
    this.want = [x, y, ox, oy];
    const w = this.el.offsetWidth, h = this.el.offsetHeight;
    const nx = Math.round(Math.max(MARGIN, Math.min(x, window.innerWidth - w - MARGIN)));
    const ny = Math.round(Math.max(this.floor, Math.min(y, window.innerHeight - h - MARGIN)));
    this.el.style.transform = `translate(${nx}px, ${ny}px)`;
    this.el.style.setProperty('--fm-ox', `${Math.round(Math.max(0, Math.min(w, ox - nx)))}px`);
    this.el.style.setProperty('--fm-oy', `${Math.round(Math.max(0, Math.min(h, oy - ny)))}px`);
  }
}

export interface PopRow {
  readonly el: HTMLButtonElement;
  readonly ico: HTMLElement;
  setLabel(text: string): void;
  setValue(text: string): void;
  setDisabled(on: boolean): void;
  setChecked(on: boolean): void;
}

export interface PopRowOptions { sub?: boolean; danger?: boolean; check?: boolean }

export function popRow(iconName: string | null, label: string, opts: PopRowOptions = {}): PopRow {
  const tail = opts.sub ? icon('chevronRight', 14) : opts.check ? icon('check', 14) : '';
  const node = el<HTMLButtonElement>(
    `<button class="fm-pop-row" type="button"><span class="fm-pop-ico">${iconName ? icon(iconName, 16) : ''}</span>` +
    `<span class="fm-pop-label"></span><span class="fm-pop-val"></span><span class="fm-pop-tail">${tail}</span></button>`);
  const ico = q<HTMLElement>(node, '.fm-pop-ico');
  const lab = q<HTMLElement>(node, '.fm-pop-label');
  const val = q<HTMLElement>(node, '.fm-pop-val');
  setText(lab, label);
  if (opts.danger) node.classList.add('is-danger');
  if (opts.check) node.classList.add('has-check');
  return {
    el: node,
    ico,
    setLabel: (text) => setText(lab, text),
    setValue: (text) => setText(val, text),
    setDisabled: (on) => { setClass(node, 'is-disabled', on); node.tabIndex = on ? -1 : 0; },
    setChecked: (on) => setClass(node, 'is-checked', on),
  };
}

export function popSep(): HTMLElement {
  return el<HTMLElement>('<div class="fm-pop-sep" role="separator"></div>');
}

export interface PopField {
  readonly el: HTMLElement;
  readonly input: HTMLInputElement;
  set(text: string): void;
  setDisabled(on: boolean): void;
}

export function popField(iconName: string, placeholder: string, commit: (value: string) => void): PopField {
  const node = el<HTMLElement>(`<div class="fm-pop-row fm-pop-fieldrow"><span class="fm-pop-ico">${icon(iconName, 16)}</span><input class="fm-pop-input" type="text" spellcheck="false" autocomplete="off"></div>`);
  const input = q<HTMLInputElement>(node, 'input');
  input.placeholder = placeholder;
  input.setAttribute('aria-label', placeholder);
  input.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    commit(input.value);
  });
  node.addEventListener('click', () => input.focus());
  return {
    el: node,
    input,
    set: (text) => { if (input.value !== text) input.value = text; },
    setDisabled: (on) => setClass(node, 'is-disabled', on),
  };
}
