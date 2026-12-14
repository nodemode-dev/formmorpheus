import { q, setClass, setHidden } from './dom';
import { t } from './i18n';

const KEY = 'fm.vec.bar';
const SECTIONS = ['tool', 'shapes', 'drawings', 'tween'] as const;
type Section = (typeof SECTIONS)[number];
interface Saved { float: boolean; x: number; y: number; w: number; sec: Section }

const load = (): Saved => {
  const base: Saved = { float: false, x: 16, y: 96, w: 0, sec: 'tool' };
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Saved> | null;
    if (!raw) return base;
    return {
      float: raw.float === true,
      x: Number.isFinite(raw.x) ? Number(raw.x) : base.x,
      y: Number.isFinite(raw.y) ? Number(raw.y) : base.y,
      w: Number.isFinite(raw.w) ? Math.max(0, Number(raw.w)) : 0,
      sec: SECTIONS.includes(raw.sec as Section) ? (raw.sec as Section) : 'tool',
    };
  } catch { return base; }
};

/**
 * The vector bar's layout: two rows at most. The second row shows one section at a time behind a switch; the first
 * row (the tools) can float over the Stage, be moved by its grip and made narrower or wider by its corner. Its place,
 * width and the section in view are kept between visits.
 */
export class VecBarLayout {
  readonly row1: HTMLElement;
  private readonly grip: HTMLButtonElement;
  private s = load();
  private shown = false;
  private drag: { id: number; sx: number; sy: number; ox: number; oy: number; moved: boolean } | null = null;
  private readonly ro: ResizeObserver | null;

  constructor(private readonly bar: HTMLElement, private readonly host: HTMLElement, onClick: (e: MouseEvent) => void) {
    this.row1 = q(bar, '.fm-vec-row1');
    this.grip = q<HTMLButtonElement>(this.row1, '[data-dock="grip"]');
    // the tool row handles its own clicks, so they reach the editor once whether it is docked or floating
    this.row1.addEventListener('click', (e) => {
      e.stopPropagation();
      if ((e.target as HTMLElement).closest('[data-dock]')) return;
      onClick(e);
    });
    q(bar, '.fm-vec-tabs').addEventListener('click', (e) => {
      const sec = (e.target as HTMLElement).closest<HTMLElement>('[data-sec]')?.dataset.sec as Section | undefined;
      if (sec) this.section(sec);
    });
    q(bar, '.fm-vec-tabs').addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      e.preventDefault();
      const rtl = getComputedStyle(this.bar).direction === 'rtl';
      const step = (e.key === 'ArrowRight') !== rtl ? 1 : -1;
      const i = SECTIONS.indexOf(this.s.sec);
      this.section(SECTIONS[(i + step + SECTIONS.length) % SECTIONS.length]);
      q<HTMLButtonElement>(this.bar, `.fm-vec-tab[data-sec="${this.s.sec}"]`).focus();
    });
    this.grip.addEventListener('pointerdown', (e) => this.down(e));
    // the row changes parent when it starts to float, which ends a pointer capture, so the drag is followed on the window
    window.addEventListener('pointermove', (e) => this.move(e));
    window.addEventListener('pointerup', (e) => this.up(e));
    window.addEventListener('pointercancel', () => { this.drag = null; });
    this.grip.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); this.setFloat(!this.s.float); } });
    this.ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => this.noteWidth()) : null;
    window.addEventListener('resize', () => { if (this.s.float && this.shown) this.place(); });
    this.patchSections();
    if (this.s.float) this.setFloat(true, false);
  }

  /** Shown with the bar; a floating tool row lives on the Stage, outside the bar, so it is shown on its own. */
  show(on: boolean): void {
    this.shown = on;
    if (this.s.float) { setHidden(this.row1, !on); if (on) this.place(); }
  }

  private section(sec: Section): void {
    if (this.s.sec === sec) return;
    this.s.sec = sec;
    this.patchSections();
    this.save();
  }

  private patchSections(): void {
    for (const b of Array.from(this.bar.querySelectorAll<HTMLElement>('.fm-vec-tab'))) {
      const on = b.dataset.sec === this.s.sec;
      setClass(b, 'is-on', on);
      if (b.getAttribute('aria-selected') !== String(on)) b.setAttribute('aria-selected', String(on));
      b.tabIndex = on ? 0 : -1;
    }
    for (const sec of Array.from(this.bar.querySelectorAll<HTMLElement>('.fm-vec-sec'))) setHidden(sec, sec.dataset.sec !== this.s.sec);
  }

  private setFloat(on: boolean, remember = true): void {
    this.s.float = on;
    setClass(this.row1, 'is-float', on);
    const label = on ? t('Dock the tools') : t('Float the tools');
    this.grip.title = label;
    this.grip.setAttribute('aria-label', label);
    if (on) {
      if (this.row1.parentElement !== this.host) this.host.appendChild(this.row1);
      setHidden(this.row1, !this.shown);
      this.place();
      this.ro?.observe(this.row1);
    } else {
      this.ro?.unobserve(this.row1);
      this.row1.style.removeProperty('left');
      this.row1.style.removeProperty('top');
      this.row1.style.removeProperty('width');
      setHidden(this.row1, false);
      if (this.row1.parentElement !== this.bar) this.bar.insertBefore(this.row1, this.bar.firstChild);
    }
    if (remember) this.save();
  }

  /** The floating row kept inside the Stage, at its saved place and width. */
  private place(): void {
    const hw = this.host.clientWidth, hh = this.host.clientHeight;
    if (hw <= 0 || hh <= 0) return;
    const w = this.s.w > 0 ? Math.min(this.s.w, hw - 8) : 0;
    if (w > 0) this.row1.style.width = `${Math.round(w)}px`;
    const rw = this.row1.offsetWidth || w, rh = this.row1.offsetHeight || 40;
    this.s.x = Math.max(4, Math.min(this.s.x, hw - rw - 4));
    this.s.y = Math.max(4, Math.min(this.s.y, hh - rh - 4));
    this.row1.style.left = `${Math.round(this.s.x)}px`;
    this.row1.style.top = `${Math.round(this.s.y)}px`;
  }

  private noteWidth(): void {
    if (!this.s.float || !this.shown || this.drag) return;
    const w = this.row1.offsetWidth;
    if (w > 0 && Math.abs(w - this.s.w) > 1 && this.row1.style.width) { this.s.w = w; this.save(); }
    this.place();
  }

  private down(e: PointerEvent): void {
    if (e.button !== 0) return;
    e.preventDefault();
    this.drag = { id: e.pointerId, sx: e.clientX, sy: e.clientY, ox: this.s.x, oy: this.s.y, moved: false };
  }

  private move(e: PointerEvent): void {
    const d = this.drag;
    if (!d || d.id !== e.pointerId) return;
    const dx = e.clientX - d.sx, dy = e.clientY - d.sy;
    if (!d.moved && Math.hypot(dx, dy) < 5) return;
    if (!d.moved) {
      d.moved = true;
      if (!this.s.float) {
        // dragged out of the bar: the row floats from where it sat, under the pointer
        const hr = this.host.getBoundingClientRect(), rr = this.row1.getBoundingClientRect();
        d.ox = rr.left - hr.left;
        d.oy = rr.top - hr.top;
        this.s.x = d.ox;
        this.s.y = d.oy;
        this.setFloat(true, false);
      }
    }
    this.s.x = d.ox + dx;
    this.s.y = d.oy + dy;
    this.place();
  }

  private up(e: PointerEvent): void {
    const d = this.drag;
    if (!d || d.id !== e.pointerId) return;
    this.drag = null;
    if (!d.moved) this.setFloat(!this.s.float, false);
    this.save();
  }

  private save(): void {
    try { localStorage.setItem(KEY, JSON.stringify(this.s)); } catch { return; }
  }
}
