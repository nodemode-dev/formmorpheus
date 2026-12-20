import { Commands } from '../commands';
import { el, q, setClass, setHidden, setStyleVar, setText, setTitle } from '../dom';
import { onLanguage, t } from '../i18n';
import { PopupMenu } from '../menu';

const COLS_KEY = 'formmorpheus.vecStudio.toolColumns';
const FLOAT_KEY = 'formmorpheus.vecStudio.toolsFloat';
const MARGIN = 8;
const read = (k: string): string | null => { try { return localStorage.getItem(k); } catch { return null; } };
const write = (k: string, v: string): void => { try { localStorage.setItem(k, v); } catch { /* not kept */ } };

interface FloatState { on: boolean; x: number; y: number }

/**
 * The Vector Studio's tool rail as FormPath's: one column by default or two (the chevron at its top, kept), and
 * detachable into a floating panel and docked back to its own spot (the grip, the rail's menu, Window). The rail
 * element itself moves between its home and a floating host, so its slots and their state stay as they are.
 */
export class RailDock {
  private readonly home: HTMLElement;
  private readonly next: Node | null;
  private readonly host = el('<div class="fm-vs fm-vs-float-host" hidden></div>');
  private readonly hint = el('<div class="cv-float-hint" hidden></div>');
  private readonly toggle: HTMLButtonElement;
  private readonly grip: HTMLElement;
  private readonly head: HTMLElement;
  private readonly title: HTMLElement;
  private readonly dockBtn: HTMLButtonElement;
  private readonly commands = new Commands();
  private readonly menu: PopupMenu;
  private cols: 1 | 2 = read(COLS_KEY) === '2' ? 2 : 1;
  private float: FloatState = { on: false, x: 120, y: 120 };
  private shown = false;
  onChange: (() => void) | null = null;

  constructor(private readonly rail: HTMLElement, private readonly wrap: HTMLElement) {
    this.home = rail.parentElement as HTMLElement;
    this.next = rail.nextSibling;
    try { const v = JSON.parse(read(FLOAT_KEY) ?? 'null') as Partial<FloatState> | null; if (v && typeof v.x === 'number' && typeof v.y === 'number') this.float = { on: !!v.on, x: v.x, y: v.y }; } catch { /* docked */ }
    const overlay = document.getElementById('overlay-root') ?? document.body;
    overlay.append(this.host, this.hint);
    for (const name of ['cv-pick-color', 'cv-paint-kind']) {
      this.host.addEventListener(name, (e) => { e.stopPropagation(); this.home.dispatchEvent(new CustomEvent(name, { bubbles: true, detail: (e as CustomEvent).detail })); });
    }
    this.head = q(rail, '.fm-vs-rail-head');
    this.toggle = q<HTMLButtonElement>(rail, '.cv-rail-toggle');
    this.grip = q(rail, '.fm-vs-rail-grip');
    this.title = q(rail, '.fm-vs-rail-title');
    this.dockBtn = q<HTMLButtonElement>(rail, '.fm-vs-rail-dock');
    this.toggle.addEventListener('click', () => this.setColumns(this.cols === 2 ? 1 : 2));
    this.dockBtn.addEventListener('click', () => this.setFloating(false));
    this.head.addEventListener('dblclick', (e) => { if (this.float.on && e.target !== this.toggle && !this.toggle.contains(e.target as Node)) this.setFloating(false); });
    this.commands.add(
      { id: 'vs-tools-float', label: 'Float Tools', enabled: () => !this.float.on, run: () => this.setFloating(true) },
      { id: 'vs-tools-dock', label: 'Dock Tools', enabled: () => this.float.on, run: () => this.setFloating(false) },
      { id: 'vs-tools-cols', label: 'Two-Column Toolbar', checked: () => this.cols === 2, run: () => this.setColumns(this.cols === 2 ? 1 : 2) },
    );
    this.menu = new PopupMenu(this.commands, null, true);
    rail.addEventListener('contextmenu', (e) => {
      const tgt = e.target as HTMLElement;
      if (tgt.closest('.cv-tool:not(.cv-rail-more), .cv-fs, .cv-fs-kinds, .cv-mode-btn')) return;
      e.preventDefault();
      this.menu.setItems([this.float.on ? 'vs-tools-dock' : 'vs-tools-float', '-', 'vs-tools-cols']);
      this.menu.openAt(e.clientX, e.clientY);
    });
    this.bindDrag();
    window.addEventListener('resize', () => { if (this.float.on && this.shown) this.place(); });
    onLanguage(() => this.relabel());
    this.relabel();
    this.apply();
  }

  get floating(): boolean { return this.float.on; }

  /** The Studio opened or closed: a floating panel shows only while it is open. */
  setShown(on: boolean): void {
    this.shown = on;
    setHidden(this.host, !(on && this.float.on));
    if (on && this.float.on) this.place();
  }

  setColumns(n: 1 | 2): void {
    if (n === this.cols) return;
    this.cols = n;
    write(COLS_KEY, String(n));
    this.apply();
  }

  setFloating(on: boolean, at?: { x: number; y: number }): void {
    if (at) { this.float.x = at.x; this.float.y = at.y; }
    if (on === this.float.on && !at) return;
    this.float.on = on;
    this.save();
    this.apply();
  }

  private save(): void { write(FLOAT_KEY, JSON.stringify(this.float)); }

  private relabel(): void {
    setTitle(this.toggle, t('One or two columns of tools'));
    this.toggle.setAttribute('aria-label', t('One or two columns of tools'));
    setTitle(this.grip, this.float.on ? t('Tools') : t('Float Tools'));
    setText(this.title, t('Tools'));
    setTitle(this.dockBtn, t('Dock Tools'));
    this.dockBtn.setAttribute('aria-label', t('Dock Tools'));
  }

  /** Everything in place: the rail's column attribute (FormPath's is-double, which FormMorpheus's own shell would read
   *  for its app rail, is not used), where the rail lives, the Stage's room. */
  private apply(): void {
    const r = this.rail, two = this.cols === 2, on = this.float.on;
    if (r.dataset.cols !== String(this.cols)) r.dataset.cols = String(this.cols);
    setClass(r, 'is-floating', on);
    setClass(r, 'cv-float-panel', on);
    setClass(this.wrap, 'vs-tools-two', two && !on);
    setClass(this.wrap, 'vs-tools-float', on);
    setHidden(this.dockBtn, !on);
    if (on && r.parentElement !== this.host) this.host.appendChild(r);
    if (!on && r.parentElement !== this.home) this.home.insertBefore(r, this.next && this.next.parentNode === this.home ? this.next : null);
    setHidden(this.host, !(on && this.shown));
    if (on) this.place();
    this.relabel();
    this.onChange?.();
  }

  /** Keeps the floating panel inside the window. */
  private place(): void {
    const w = this.rail.offsetWidth || 60;
    const x = Math.round(Math.max(MARGIN, Math.min(window.innerWidth - w - MARGIN, this.float.x)));
    const y = Math.round(Math.max(MARGIN, Math.min(window.innerHeight - 220 - MARGIN, this.float.y)));
    setStyleVar(this.rail, '--vs-fx', `${x}px`);
    setStyleVar(this.rail, '--vs-fy', `${y}px`);
  }

  /** Where the rail sits when docked, for the drop target while a floating panel is dragged. */
  private dockZone(): DOMRect {
    const box = this.home.getBoundingClientRect(), bar = this.home.querySelector('.fm-vs-top')?.getBoundingClientRect();
    const top = bar ? bar.bottom : box.top, w = this.cols === 2 ? 84 : 52;
    return new DOMRect(box.left, top, w, Math.max(80, box.bottom - top));
  }

  private showHint(on: boolean): void {
    if (on) {
      const z = this.dockZone();
      setStyleVar(this.hint, '--vs-hx', `${Math.round(z.left)}px`); setStyleVar(this.hint, '--vs-hy', `${Math.round(z.top)}px`);
      setStyleVar(this.hint, '--vs-hw', `${Math.round(z.width)}px`); setStyleVar(this.hint, '--vs-hh', `${Math.round(z.height)}px`);
    }
    setHidden(this.hint, !on);
  }

  /** The grip (and, floating, the whole title row) drags: off the docked rail's edge it floats; a floating panel moves,
   *  and dropped on the Stage's left edge it docks. */
  private bindDrag(): void {
    let id: number | null = null, start = { x: 0, y: 0 }, off = { x: 0, y: 0 }, moved = false, over = false;
    const down = (e: PointerEvent): void => {
      if (e.button !== 0) return;
      const tgt = e.target as HTMLElement;
      if (tgt.closest('button')) return;
      if (!this.float.on && !this.grip.contains(tgt)) return;
      e.preventDefault();
      id = e.pointerId; moved = false; over = false;
      start = { x: e.clientX, y: e.clientY };
      const r = this.rail.getBoundingClientRect();
      off = { x: e.clientX - r.left, y: e.clientY - r.top };
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up);
      window.addEventListener('pointercancel', up);
    };
    const move = (e: PointerEvent): void => {
      if (id !== e.pointerId) return;
      if (!moved && Math.hypot(e.clientX - start.x, e.clientY - start.y) < 6) return;
      if (!this.float.on) {
        const edge = this.home.getBoundingClientRect().left + (this.cols === 2 ? 84 : 52);
        if (e.clientX < edge + 8 && Math.abs(e.clientY - start.y) < 24) return;
        this.setFloating(true, { x: e.clientX - off.x, y: e.clientY - off.y });
      }
      moved = true;
      this.float.x = e.clientX - off.x; this.float.y = e.clientY - off.y;
      this.place();
      const z = this.dockZone();
      over = e.clientX >= z.left - 12 && e.clientX <= z.right + 24 && e.clientY >= z.top && e.clientY <= z.bottom;
      this.showHint(over);
    };
    const up = (e: PointerEvent): void => {
      if (id !== e.pointerId) return;
      id = null;
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      this.showHint(false);
      if (moved && over) { this.setFloating(false); return; }
      if (moved) this.save();
    };
    this.head.addEventListener('pointerdown', down);
  }
}
