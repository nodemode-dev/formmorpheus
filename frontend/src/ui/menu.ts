import { el, q, setClass, setDisabled, setText, setTitle } from './dom';
import { icon } from './icons';
import type { Commands } from './commands';
import { onLanguage, t } from './i18n';
import { anyDialogOpen } from './dialogs';

/** A command id, a separator, or a submenu of further items. */
export type MenuItem = string | '-' | SubMenu;
export interface SubMenu { label: string; items: MenuItem[] }
const isSub = (i: MenuItem): i is SubMenu => typeof i === 'object';

/** How tall a menu may be when its top is at `top`: three quarters of the window at most, never past its bottom edge. */
const MENU_SHARE = 0.75, MENU_PAD = 4;
export const menuCap = (top: number): number => Math.max(0, Math.min(Math.floor(window.innerHeight * MENU_SHARE), Math.floor(window.innerHeight - top - MENU_PAD)));
/** The line a menu opened at a point may not go above: under the in-window menu bar when one shows, else the window's top. */
export const barFloor = (): number => { const r = document.querySelector('.cv-menubar')?.getBoundingClientRect(); return r && r.height > 0 ? r.bottom + MENU_PAD : MENU_PAD; };

/** An open menu will use this key (PopupMenu.onKey): the studios and the Stage, which hear keys before it, leave it alone. */
export const menuTakes = (e: KeyboardEvent): boolean => !e.ctrlKey && !e.metaKey && !e.altKey
  && (/^(Arrow(Up|Down|Left|Right)|Home|End|Enter|Escape|Tab| )$/.test(e.key) || (e.key.length === 1 && !e.shiftKey))
  && !!document.querySelector('.cv-menu:not([hidden])');

/** Right to left: submenus open to the left, and the sideways arrow keys trade places. */
export const isRtl = (): boolean => document.documentElement.dir === 'rtl';
/** Where a submenu `w` wide goes beside its row: on the reading side when it fits, else on the other, else over the side with more room. */
export function besideX(right: number, left: number, w: number, pad: number): { x: number; toRight: boolean } {
  const fitsRight = right + w <= window.innerWidth - pad, fitsLeft = left >= pad;
  const toRight = fitsRight && fitsLeft ? !isRtl() : fitsRight || (!fitsLeft && window.innerWidth - right > left + w);
  return { x: Math.max(pad, Math.min(toRight ? right : left, window.innerWidth - w - pad)), toRight };
}

let pressedAt: EventTarget | null = null, touchedAt = -Infinity, watching = false;
function watchPresses(): void {
  if (watching) return;
  watching = true;
  const touch = (e: PointerEvent): void => { if (e.pointerType === 'touch') touchedAt = performance.now(); };
  window.addEventListener('pointerdown', (e) => { pressedAt = e.target; touch(e); }, true);
  window.addEventListener('pointerup', touch, true);
}
/** A press counts in a submenu only when it began there: on a narrow window it opens over its row, under the finger that opened it. */
export function ownPresses(panel: HTMLElement): void {
  watchPresses();
  panel.addEventListener('click', (e) => {
    if (e.detail > 0 && !(pressedAt instanceof Node && panel.contains(pressedAt))) { e.preventDefault(); e.stopPropagation(); }
  }, true);
}

/** A row opens its submenu under the pointer or on a click; for a finger on the press, so that a submenu opening under it opens none of its own. */
export function opensSub(row: HTMLElement, show: () => void): void {
  watchPresses();
  // a tap leaves the browser's own mouse where the finger was, and that enters rows too
  row.addEventListener('pointerenter', (e) => { if (e.pointerType !== 'touch' && performance.now() - touchedAt > 1000) show(); });
  row.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') show(); });
  row.addEventListener('click', show);
}

/** Edit > Menus: command ids left out of the menu bar's menus, and the colour name each item is drawn in. */
let hiddenIds = new Set<string>();
let itemColors: Record<string, string> = {};
/** Commands that stay in the menus whatever is hidden, so the way back is never lost. */
export const MENU_KEEP: readonly string[] = ['edit-menus', 'shortcuts', 'settings'];
export function setMenuStyle(hidden: readonly string[], colors: Record<string, string>): void { hiddenIds = new Set(hidden); itemColors = { ...colors }; }

/** Items without the hidden commands; a submenu left empty goes too, and no separator is left leading, trailing or doubled. */
export function trimMenu(items: MenuItem[]): MenuItem[] {
  if (!hiddenIds.size) return items;
  const out: MenuItem[] = [];
  for (const i of items) {
    if (i === '-') { if (out.length && out[out.length - 1] !== '-') out.push(i); continue; }
    if (isSub(i)) { const inner = trimMenu(i.items); if (inner.some((x) => x !== '-')) out.push({ label: i.label, items: inner }); continue; }
    if (!hiddenIds.has(i) || MENU_KEEP.includes(i)) out.push(i);
  }
  while (out.length && out[out.length - 1] === '-') out.pop();
  return out;
}

export class PopupMenu {
  readonly panel: HTMLElement;
  private readonly list: HTMLElement;
  private rows: Array<{ id: string; node: HTMLButtonElement }> = [];
  private subs: Array<{ sub: SubMenu; node: HTMLButtonElement; menu: PopupMenu }> = [];
  private seps: HTMLElement[] = [];
  private key = '';
  private openSub: PopupMenu | null = null;
  private subTop = 0;
  private floor: number | null = null;
  private at: [number, number] = [0, 0];
  private typed = '';
  private typedAt = 0;
  onClose: (() => void) | null = null;

  constructor(private readonly commands: Commands, private readonly parent: PopupMenu | null = null, standalone = false) {
    this.panel = el<HTMLElement>('<div class="cv-menu" role="menu" hidden><div class="cv-menu-list" role="none"></div><div class="cv-menu-more" aria-hidden="true"><svg viewBox="0 0 12 8"><path d="M1.5 1.5 6 6l4.5-4.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg></div></div>');
    this.list = q(this.panel, '.cv-menu-list');
    document.getElementById('overlay-root')?.appendChild(this.panel);
    this.panel.addEventListener('contextmenu', (e) => e.preventDefault());
    // A scrolled menu moves its rows, so a submenu opened beside one would no longer line up.
    this.list.addEventListener('scroll', () => { if (this.list.scrollTop !== this.subTop) this.closeSub(); this.showMore(); }, { passive: true });
    // A menu opened on its own (the layers' right-click menu) closes on a press anywhere outside it; the menubar's
    // menus are closed by the menubar, which also owns their buttons.
    if (!standalone) return;
    document.addEventListener('pointerdown', (e) => { if (this.isOpen && !this.contains(e.target as Node)) this.close(); }, true);
    window.addEventListener('keydown', (e) => {
      if (!this.isOpen || /^(Shift|Control|Alt|AltGraph|Meta|CapsLock)$/.test(e.key)) return;
      // a shortcut pressed over the menu still runs, and the menu goes
      if (e.ctrlKey || e.metaKey || e.altKey || !this.onKey(e, () => this.close())) this.close();
    }, true);
    // a phone turned while the menu shows
    window.addEventListener('resize', () => { if (this.isOpen) { this.closeSub(); this.openAt(...this.at); } });
  }

  /** The keys of an open menu: the arrows move through it and in and out of its submenus, Enter runs a row, Escape steps
   *  back, and letters jump to the next row that starts with them; `aside` goes to the menu beside it, where there is one.
   *  False for a key that is not the menu's. */
  onKey(e: KeyboardEvent, close: () => void, aside?: (by: 1 | -1) => void): boolean {
    const cur = this.deepest(), items = cur.items(), at = items.findIndex((n) => n === document.activeElement);
    const go = (i: number): void => { if (items.length) items[(i + items.length) % items.length].focus(); };
    const into = (): boolean => { const sub = at >= 0 ? cur.openSubAt(items[at]) : null; sub?.items()[0]?.focus(); return !!sub; };
    const letter = e.key.length === 1 && /\S/.test(e.key) && !e.shiftKey;
    if (e.key === 'ArrowDown') go(at + 1);
    else if (e.key === 'ArrowUp') go(at < 0 ? -1 : at - 1);
    else if (e.key === 'Home') go(0);
    else if (e.key === 'End') go(-1);
    else if (e.key === (isRtl() ? 'ArrowLeft' : 'ArrowRight')) { if (!into()) aside?.(1); }
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { if (!cur.leave()) aside?.(-1); }
    else if (e.key === 'Enter' || e.key === ' ') { if (at >= 0 && !into()) items[at].click(); }
    else if (e.key === 'Escape') { if (!cur.leave()) close(); }
    else if (e.key === 'Tab') close();
    else if (letter) {
      const now = performance.now(), word = now - this.typedAt < 700 ? this.typed + e.key.toLowerCase() : e.key.toLowerCase();
      this.typed = word;
      this.typedAt = now;
      const starts = (n: HTMLElement): boolean => (n.querySelector('.cv-menu-label')?.textContent ?? '').trim().toLowerCase().startsWith(word);
      const from = word.length === 1 ? at + 1 : Math.max(0, at);
      for (let k = 0; k < items.length; k++) { const n = items[(from + k) % items.length]; if (starts(n)) { n.focus(); break; } }
    } else return false;
    e.preventDefault();
    e.stopPropagation();
    return true;
  }

  get isOpen(): boolean { return !this.panel.hidden; }

  /** Whether `t` is inside this menu or any submenu open from it. */
  contains(t: Node): boolean { return this.panel.contains(t) || !!this.openSub?.contains(t); }

  setItems(items: MenuItem[]): void {
    const key = JSON.stringify(items) + JSON.stringify(itemColors);
    if (key === this.key) return;
    this.key = key;
    const oldRows = this.rows.slice(), oldSubs = this.subs.slice(), oldSeps = this.seps.slice();
    const take = <T>(list: T[], match: (x: T) => boolean): T | null => { const i = list.findIndex(match); return i < 0 ? null : list.splice(i, 1)[0]; };
    const rows: typeof this.rows = [], subs: typeof this.subs = [], seps: HTMLElement[] = [], want: HTMLElement[] = [];
    for (const item of items) {
      if (item === '-') { const sep = oldSeps.shift() ?? el<HTMLElement>('<div class="cv-menu-sep"></div>'); seps.push(sep); want.push(sep); continue; }
      if (isSub(item)) {
        let s = take(oldSubs, (x) => x.sub.label === item.label);
        if (s) s.sub = item;
        else {
          const node = el<HTMLButtonElement>(`<button class="cv-menu-item cv-menu-sub" role="menuitem" aria-haspopup="menu" type="button"><span class="cv-menu-check"></span><span class="cv-menu-label"></span><span class="cv-menu-keys">${icon('chevronRight', 12)}</span></button>`);
          const menu = new PopupMenu(this.commands, this);
          ownPresses(menu.panel);
          opensSub(node, () => this.showSub(menu, node));
          s = { sub: item, node, menu };
        }
        setText(q(s.node, '.cv-menu-label'), t(item.label));
        s.menu.setItems(item.items);
        subs.push(s);
        want.push(s.node);
        continue;
      }
      const cmd = this.commands.get(item);
      if (!cmd) continue;
      let r = take(oldRows, (x) => x.id === item);
      if (!r) {
        const node = el<HTMLButtonElement>(`<button class="cv-menu-item" role="menuitem" type="button"><span class="cv-menu-check">${icon('check', 14)}</span><span class="cv-menu-label"></span><span class="cv-menu-keys"></span></button>`);
        node.addEventListener('pointerenter', () => this.closeSub());
        node.addEventListener('click', () => { this.root().close(); this.commands.run(item); });
        r = { id: item, node };
      }
      setText(q(r.node, '.cv-menu-keys'), this.commands.keyLabel(cmd));
      const color = itemColors[item];
      if (color && r.node.dataset.color !== color) r.node.dataset.color = color;
      else if (!color && r.node.dataset.color !== undefined) delete r.node.dataset.color;
      rows.push(r);
      want.push(r.node);
    }
    for (const s of oldSubs) { if (this.openSub === s.menu) this.closeSub(); s.menu.dispose(); s.node.remove(); }
    for (const r of oldRows) r.node.remove();
    for (const sep of oldSeps) sep.remove();
    let cursor = this.list.firstElementChild;
    for (const n of want) { if (n !== cursor) this.list.insertBefore(n, cursor); else cursor = cursor.nextElementSibling; }
    this.rows = rows;
    this.subs = subs;
    this.seps = seps;
    // rows added while the menu shows need their labels and states now, not at the next open
    if (this.isOpen) this.refresh();
  }

  /** Closes this menu and takes its panel, and those of its submenus, out of the page. */
  private dispose(): void {
    this.close();
    for (const s of this.subs) s.menu.dispose();
    this.panel.remove();
  }

  private root(): PopupMenu { let m: PopupMenu = this; while (m.parent) m = m.parent; return m; }

  /** The rows a key can reach, in order: the enabled commands and submenu rows. */
  items(): HTMLButtonElement[] { return Array.from(this.list.children).filter((n): n is HTMLButtonElement => n instanceof HTMLButtonElement && !n.disabled); }

  /** This menu or, following the open submenus, the innermost one showing. */
  deepest(): PopupMenu { let m: PopupMenu = this; while (m.openSub?.isOpen) m = m.openSub; return m; }

  /** Opens the submenu behind `row`, if it is one. */
  openSubAt(row: HTMLElement): PopupMenu | null {
    const s = this.subs.find((x) => x.node === row);
    if (!s) return null;
    this.showSub(s.menu, row);
    return s.menu;
  }

  /** Closes this submenu and puts focus back on its row in the menu above; false for a menu with none above. */
  leave(): boolean {
    const p = this.parent;
    if (!p) return false;
    const row = p.subs.find((x) => x.menu === this)?.node;
    p.closeSub();
    row?.focus();
    return true;
  }

  private showSub(menu: PopupMenu, row: HTMLElement): void {
    if (this.openSub === menu && menu.isOpen) return;
    this.closeSub();
    this.openSub = menu;
    this.subTop = this.list.scrollTop;
    setClass(row, 'is-open', true);
    menu.onClose = () => setClass(row, 'is-open', false);
    const r = row.getBoundingClientRect();
    menu.openBeside(r);
  }

  private closeSub(): void {
    const s = this.openSub;
    this.openSub = null;
    s?.close();
  }

  /** Refreshes labels, checks and enabled states, then shows the menu at `x, y`, kept within the window and never above
   *  the menu bar; at most three quarters of the window tall, the rest scrolls. */
  openAt(x: number, y: number): void {
    this.at = [x, y];
    this.floor = barFloor();
    this.refresh();
    this.panel.style.visibility = 'hidden';
    this.panel.hidden = false;
    this.panel.style.maxHeight = `${menuCap(this.floor)}px`;
    this.list.scrollTop = 0;
    // offset sizes: the open animation scales the panel, and the placement must not follow that
    const w = this.panel.offsetWidth, h = this.panel.offsetHeight;
    // As native menus: below and right of the pointer when it fits, otherwise above or to the left of it, so the
    // pointer sits at a corner and never over an item (clamping alone could put a submenu under it, opening it).
    const toRight = isRtl() ? x - w < 4 : x + w <= window.innerWidth - 4, fitsBelow = y + h <= window.innerHeight - 4;
    const left = Math.max(4, Math.min(toRight ? x : x - w, window.innerWidth - w - 4));
    const top = Math.max(this.floor, Math.min(fitsBelow ? y : y - h, window.innerHeight - h - 4));
    this.panel.style.left = `${Math.round(left)}px`;
    this.panel.style.top = `${Math.round(top)}px`;
    // the menu grows from the point it was opened at (a corner of it)
    this.panel.style.setProperty('--fm-ox', `${Math.round(Math.max(0, Math.min(w, x - left)))}px`);
    this.panel.style.setProperty('--fm-oy', `${Math.round(Math.max(0, Math.min(h, y - top)))}px`);
    this.showMore(true);
    this.panel.style.visibility = '';
  }

  /** A menubar menu hanging from `x` (its button's leading edge): its top on `y` just under the bar, never moved up over it; capped like `openAt`, the rest scrolls. */
  openUnder(x: number, y: number): void {
    this.floor = y;
    this.refresh();
    this.panel.style.visibility = 'hidden';
    this.panel.hidden = false;
    this.panel.style.maxHeight = `${menuCap(y)}px`;
    this.list.scrollTop = 0;
    const w = this.panel.offsetWidth;
    const left = Math.max(MENU_PAD, Math.min(isRtl() ? x - w : x, window.innerWidth - w - MENU_PAD));
    this.panel.style.left = `${Math.round(left)}px`;
    this.panel.style.top = `${Math.round(y)}px`;
    this.panel.style.setProperty('--fm-ox', `${Math.round(Math.max(0, Math.min(w, x - left)))}px`);
    this.panel.style.setProperty('--fm-oy', '0px');
    this.showMore(true);
    this.panel.style.visibility = '';
  }

  /** A submenu beside its row: to the right (right to left: to the left), or to the other side when that has no room; below the floor of the menu it
   *  hangs from and to the same cap. */
  private openBeside(row: DOMRect): void {
    this.refresh();
    this.panel.style.visibility = 'hidden';
    this.panel.hidden = false;
    const floor = this.root().floor, pad = MENU_PAD;
    this.panel.style.maxHeight = floor === null ? '' : `${menuCap(floor)}px`;
    this.list.scrollTop = 0;
    const w = this.panel.offsetWidth, h = this.panel.offsetHeight;
    const { x } = besideX(row.right - 2, row.left - w + 2, w, pad);
    const y = Math.max(floor ?? pad, Math.min(row.top - pad, window.innerHeight - h - pad));
    this.panel.style.left = `${Math.round(x)}px`;
    this.panel.style.top = `${Math.round(y)}px`;
    this.showMore(true);
    this.panel.style.visibility = '';
  }

  /** The fade and pill at the bottom show while rows remain below; `instant` (on opening) sets the state with no fade. */
  private showMore(instant = false): void {
    const l = this.list;
    const more = this.root().floor !== null && !this.panel.hidden && l.scrollHeight - l.clientHeight - l.scrollTop > 1;
    if (instant) setClass(this.panel, 'no-fade', true);
    setClass(this.panel, 'has-more', more);
    if (instant) { void getComputedStyle(this.panel.lastElementChild ?? this.panel).opacity; setClass(this.panel, 'no-fade', false); }
  }

  private refresh(): void {
    for (const r of this.rows) {
      const cmd = this.commands.get(r.id);
      if (!cmd) continue;
      setText(q(r.node, '.cv-menu-label'), t(this.commands.label(cmd)));
      setDisabled(r.node, !this.commands.enabled(cmd));
      const why = t(this.commands.why(cmd));
      if (why || r.node.dataset.why) { setTitle(r.node, why); r.node.dataset.why = why; }
      setClass(r.node, 'is-checked', !!cmd.checked?.());
    }
  }

  /** Re-labels every row and submenu in place after a language change; only text changes, no node is rebuilt. */
  relabel(): void {
    this.refresh();
    for (const s of this.subs) { setText(q(s.node, '.cv-menu-label'), t(s.sub.label)); s.menu.relabel(); }
  }

  close(): void {
    this.closeSub();
    if (this.panel.hidden) return;
    this.panel.hidden = true;
    this.onClose?.();
  }
}

/** A menubar menu: its label and its items; a function is called afresh each time the menu opens. */
export interface MenuDef { label: string; items: MenuItem[] | (() => MenuItem[]) }

const itemsOf = (def: MenuDef): MenuItem[] => trimMenu(typeof def.items === 'function' ? def.items() : def.items);

export class MenuBar {
  private readonly bars: Array<{ btn: HTMLButtonElement; menu: PopupMenu; def: MenuDef }> = [];
  private openIndex = -1;

  constructor(host: HTMLElement, commands: Commands, defs: MenuDef[]) {
    for (const def of defs) {
      const btn = el<HTMLButtonElement>('<button class="cv-menu-btn" type="button" aria-haspopup="menu"></button>');
      setText(btn, t(def.label));
      host.appendChild(btn);
      const menu = new PopupMenu(commands);
      menu.setItems(itemsOf(def));
      const idx = this.bars.length;
      menu.onClose = () => {
        if (this.openIndex === idx) {
          const inside = !!document.activeElement?.closest('.cv-menu'), back = this.returnTo;
          this.openIndex = -1; setClass(btn, 'is-open', false);
          this.returnTo = null;
          if (inside && back?.isConnected) back.focus();
        }
      };
      btn.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        if (this.openIndex === idx) this.close(); else this.open(idx);
      });
      btn.addEventListener('pointerenter', () => { if (this.openIndex >= 0 && this.openIndex !== idx) this.open(idx); });
      this.bars.push({ btn, menu, def });
    }
    document.addEventListener('pointerdown', (e) => {
      if (this.openIndex < 0) return;
      const m = this.bars[this.openIndex];
      const t = e.target as Node;
      if (!m.menu.contains(t) && !m.btn.contains(t)) this.close();
    }, true);
    window.addEventListener('blur', () => this.close());
    window.addEventListener('resize', () => this.close());
    document.addEventListener('keydown', (e) => this.key(e), true);
    document.addEventListener('keyup', (e) => this.altUp(e), true);
    document.addEventListener('pointerdown', () => { this.altLone = false; }, true);
    window.addEventListener('blur', () => { this.altLone = false; setClass(document.documentElement, 'is-menu-mnemonics', false); });
    onLanguage(() => { for (const b of this.bars) { setText(b.btn, t(b.def.label)); b.menu.relabel(); } });
  }

  get isOpen(): boolean { return this.openIndex >= 0; }

  private returnTo: HTMLElement | null = null;
  private altLone = false;
  private barBack: HTMLElement | null = null;

  /** Alt pressed and released alone puts focus on the first menu, ready for the arrows; Alt held underlines the first letters. */
  private altUp(e: KeyboardEvent): void {
    if (e.key !== 'Alt') return;
    setClass(document.documentElement, 'is-menu-mnemonics', false);
    if (!this.altLone) return;
    this.altLone = false;
    if (this.openIndex >= 0 || anyDialogOpen() || !this.bars.length) return;
    e.preventDefault();
    const from = document.activeElement;
    this.barBack = from instanceof HTMLElement && !this.bars.some((b) => b.btn === from) ? from : this.barBack;
    this.bars[0].btn.focus();
  }

  /** Focus leaves the menu bar for where it was before Alt. */
  private leaveBar(): void {
    const back = this.barBack;
    this.barBack = null;
    if (back?.isConnected && back !== document.body) back.focus(); else (document.activeElement as HTMLElement | null)?.blur();
  }

  /** Keyboard: F10, or Alt with a menu's first letter, opens a menu; the arrows move through it and across the bar, Enter
   *  runs a row, Escape steps back, and letters jump to the next row that starts with them. */
  private key(e: KeyboardEvent): void {
    const stop = (): void => { e.preventDefault(); e.stopPropagation(); };
    const mac = /Mac/.test(navigator.platform);
    if (e.key === 'Alt') {
      if (!e.repeat && !mac && this.openIndex < 0 && !anyDialogOpen() && !e.ctrlKey && !e.metaKey && !e.shiftKey) { this.altLone = true; setClass(document.documentElement, 'is-menu-mnemonics', true); }
      return;
    }
    this.altLone = false;
    if (this.openIndex < 0) {
      if (anyDialogOpen() || e.ctrlKey || e.metaKey) return;
      const at = this.bars.findIndex((b) => b.btn === document.activeElement);
      if (at >= 0 && !e.altKey && !e.shiftKey) {
        const focus = (i: number): void => this.bars[(i + this.bars.length) % this.bars.length].btn.focus();
        if (e.key === 'ArrowRight') { stop(); focus(isRtl() ? at - 1 : at + 1); return; }
        if (e.key === 'ArrowLeft') { stop(); focus(isRtl() ? at + 1 : at - 1); return; }
        if (e.key === 'Home') { stop(); focus(0); return; }
        if (e.key === 'End') { stop(); focus(-1); return; }
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter' || e.key === ' ') { stop(); this.open(at, true); return; }
        if (e.key === 'Escape') { stop(); this.leaveBar(); return; }
        if (e.key.length === 1 && /\S/.test(e.key)) {
          const hit = this.bars.findIndex((b) => (b.btn.textContent ?? '').trim().charAt(0).toLowerCase() === e.key.toLowerCase());
          if (hit >= 0) { stop(); this.open(hit, true); }
          return;
        }
      }
      if (e.key === 'F10' && !e.altKey && !e.shiftKey) { stop(); this.open(0, true); return; }
      if (!e.altKey || e.shiftKey || mac || !/^Key[A-Z]$/.test(e.code)) return;
      const letter = e.code.slice(3).toLowerCase(), hits = this.bars.map((b, i) => (b.btn.textContent ?? '').trim().charAt(0).toLowerCase() === letter ? i : -1).filter((i) => i >= 0);
      if (!hits.length) return;
      stop();
      this.open(hits[0], true);
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    this.bars[this.openIndex].menu.onKey(e,() => this.close(), (by) => this.open((this.openIndex + by + this.bars.length) % this.bars.length, true));
  }

  open(i: number, keyboard = false): void {
    const from = document.activeElement, keep = this.returnTo;
    this.shut();
    this.returnTo = keep ?? (keyboard && from instanceof HTMLElement && !from.closest('.cv-menu') ? from : null);
    const b = this.bars[i];
    b.menu.setItems(itemsOf(b.def));
    this.openIndex = i;
    setClass(b.btn, 'is-open', true);
    const r = b.btn.getBoundingClientRect();
    b.menu.openUnder(isRtl() ? r.right : r.left, r.bottom + 4);
    if (keyboard) b.menu.items()[0]?.focus();
  }

  private shut(): void {
    if (this.openIndex < 0) return;
    const b = this.bars[this.openIndex];
    this.openIndex = -1;
    setClass(b.btn, 'is-open', false);
    b.menu.close();
  }

  close(): void {
    const inside = !!document.activeElement?.closest('.cv-menu');
    this.shut();
    const back = this.returnTo;
    this.returnTo = null;
    if (inside && back && back.isConnected) back.focus();
  }
}
