import { el, q, setClass, setValue } from './dom';
import { icon } from './icons';
import { t } from './i18n';
import { colorField } from './vector-color-field';

export type Stop = { at: number; color: string };

const mix = (a: string, b: string, k: number): string => {
  const p = (h: string): number[] => { const v = parseInt(h.replace('#', '').slice(0, 6).padEnd(6, '0'), 16); return [(v >> 16) & 255, (v >> 8) & 255, v & 255]; };
  const A = p(a), B = p(b);
  return `#${A.map((x, i) => Math.round(x + (B[i] - x) * k).toString(16).padStart(2, '0')).join('')}`;
};

/** The color a gradient has at `at` (0 to 1). */
export function colorAt(stops: Stop[], at: number): string {
  if (!stops.length) return '#000000';
  if (at <= stops[0].at) return stops[0].color;
  for (let i = 1; i < stops.length; i++) if (at <= stops[i].at) { const a = stops[i - 1], b = stops[i]; return mix(a.color, b.color, (at - a.at) / Math.max(1e-6, b.at - a.at)); }
  return stops[stops.length - 1].color;
}

/**
 * A gradient's stops on a bar: a click on the bar adds a stop there, a stop drags along it, and dragging one off the
 * bar (or Delete) takes it out while at least two stay. The picked stop's color and its place in percent are edited
 * below the bar. Every change goes to `edit` (`live` while a drag or a color is still moving); `end` closes the step.
 */
export class GradStops {
  readonly root: HTMLElement;
  private readonly bar: HTMLElement;
  private readonly marks: HTMLElement;
  private readonly color: HTMLInputElement;
  private readonly pos: HTMLInputElement;
  private readonly del: HTMLButtonElement;
  private stops: Stop[] = [];
  private sel = 0;
  private drag: { id: number; off: boolean; moved: boolean } | null = null;

  constructor(private readonly edit: (stops: Stop[], live: boolean) => void, private readonly end: () => void) {
    this.root = el(`<div class="fm-grad"><div class="fm-grad-bar" role="group" aria-label="${t('Gradient stops: click the bar to add one, drag one off to take it out')}" title="${t('Gradient stops: click the bar to add one, drag one off to take it out')}"><div class="fm-grad-marks"></div></div><div class="fm-grad-row"><span class="fm-grad-sw"></span><label class="fm-vec-num" title="${t('Stop position')}"><span>${t('Position')}</span><input class="fm-vec-numin" type="number" min="0" max="100" step="1" data-v="stoppos"></label><button class="fm-vec-btn" type="button" data-act="stopdel" title="${t('Delete stop')}" aria-label="${t('Delete stop')}">${icon('delete', 14)}</button></div></div>`);
    this.bar = q(this.root, '.fm-grad-bar');
    this.marks = q(this.root, '.fm-grad-marks');
    const cf = colorField('#000000', t('Stop color'));
    q(this.root, '.fm-grad-sw').replaceWith(cf.root);
    this.color = cf.input;
    this.pos = q<HTMLInputElement>(this.root, '[data-v="stoppos"]');
    this.del = q<HTMLButtonElement>(this.root, '[data-act="stopdel"]');
    this.color.addEventListener('input', () => this.put({ color: this.color.value }, true));
    this.color.addEventListener('change', () => this.end());
    this.pos.addEventListener('change', () => { const v = Number(this.pos.value); if (Number.isFinite(v)) { this.put({ at: Math.max(0, Math.min(100, v)) / 100 }, false); this.end(); } });
    this.del.addEventListener('click', () => this.remove());
    this.bar.addEventListener('pointerdown', (e) => this.down(e));
    this.bar.addEventListener('pointermove', (e) => this.move(e));
    this.bar.addEventListener('pointerup', (e) => this.up(e));
    this.bar.addEventListener('pointercancel', (e) => this.up(e));
    this.bar.addEventListener('keydown', (e) => {
      if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); e.stopPropagation(); this.remove(); }
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); e.stopPropagation(); this.put({ at: Math.max(0, Math.min(1, this.stops[this.sel].at + (e.key === 'ArrowLeft' ? -0.01 : 0.01))) }, false); this.end(); }
    });
  }

  /** Shows `stops` (sorted), patching the marks in place. */
  set(stops: Stop[]): void {
    this.stops = stops.map((s) => ({ ...s })).sort((a, b) => a.at - b.at);
    if (this.sel >= this.stops.length) this.sel = this.stops.length - 1;
    this.paint();
  }

  private paint(): void {
    const css = `linear-gradient(to right, ${this.stops.map((s) => `${s.color} ${Math.round(s.at * 1000) / 10}%`).join(', ')})`;
    if (this.bar.style.getPropertyValue('--fm-grad') !== css) this.bar.style.setProperty('--fm-grad', css);
    const kids = this.marks.children;
    while (kids.length < this.stops.length) {
      const b = el<HTMLButtonElement>(`<button class="fm-grad-stop" type="button"></button>`);
      b.setAttribute('aria-label', t('Gradient stop'));
      this.marks.appendChild(b);
    }
    while (kids.length > this.stops.length) kids[kids.length - 1].remove();
    this.stops.forEach((s, i) => {
      const b = kids[i] as HTMLElement;
      b.dataset.i = String(i);
      const left = `${s.at * 100}%`;
      if (b.style.left !== left) b.style.left = left;
      if (b.style.getPropertyValue('--fm-stop') !== s.color) b.style.setProperty('--fm-stop', s.color);
      setClass(b, 'is-on', i === this.sel);
      setClass(b, 'is-off', !!this.drag?.off && i === this.sel);
    });
    const cur = this.stops[this.sel];
    if (cur) { setValue(this.color, cur.color); setValue(this.pos, String(Math.round(cur.at * 100))); }
    if (this.del.disabled !== this.stops.length <= 2) this.del.disabled = this.stops.length <= 2;
  }

  private put(patch: Partial<Stop>, live: boolean): void {
    const cur = this.stops[this.sel];
    if (!cur) return;
    Object.assign(cur, patch);
    this.stops.sort((a, b) => a.at - b.at);
    this.sel = this.stops.indexOf(cur);
    this.paint();
    this.edit(this.stops.map((s) => ({ ...s })), live);
  }

  private remove(): void {
    if (this.stops.length <= 2) return;
    this.stops.splice(this.sel, 1);
    this.sel = Math.max(0, this.sel - 1);
    this.paint();
    this.edit(this.stops.map((s) => ({ ...s })), false);
    this.end();
  }

  private atOf(e: PointerEvent): number {
    const r = this.marks.getBoundingClientRect();
    return Math.max(0, Math.min(1, (e.clientX - r.left) / Math.max(1, r.width)));
  }

  private down(e: PointerEvent): void {
    if (e.button !== 0) return;
    const mark = (e.target as HTMLElement).closest<HTMLElement>('.fm-grad-stop');
    if (mark) {
      this.sel = Number(mark.dataset.i) || 0;
      this.drag = { id: e.pointerId, off: false, moved: false };
      this.bar.setPointerCapture(e.pointerId);
      mark.focus();
      this.paint();
      return;
    }
    const at = this.atOf(e);
    const s = { at, color: colorAt(this.stops, at) };
    this.stops.push(s);
    this.stops.sort((a, b) => a.at - b.at);
    this.sel = this.stops.indexOf(s);
    this.paint();
    this.edit(this.stops.map((x) => ({ ...x })), false);
    this.end();
  }

  private move(e: PointerEvent): void {
    const d = this.drag;
    if (!d || d.id !== e.pointerId) return;
    const r = this.bar.getBoundingClientRect();
    const off = this.stops.length > 2 && (e.clientY < r.top - 28 || e.clientY > r.bottom + 28);
    if (off !== d.off) { d.off = off; this.paint(); }
    if (!off) { d.moved = true; this.put({ at: this.atOf(e) }, true); }
  }

  private up(e: PointerEvent): void {
    const d = this.drag;
    if (!d || d.id !== e.pointerId) return;
    this.drag = null;
    if (d.off) { this.remove(); return; }
    this.paint();
    if (d.moved) this.end();
  }
}
