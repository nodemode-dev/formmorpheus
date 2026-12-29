// The curve of a pull that lets go with distance, for the Mesh card: full at the left, where the picked points are, and
// nothing at the right, where the radius ends. In Custom its two handles are dragged, or moved with the arrow keys.
import { pullAt, type Reach } from '../engine/mesh-reach';
import { el } from './dom';
import { t } from './i18n';
import '../styles/brush-curves.css';

const SVG = 'http://www.w3.org/2000/svg';
const W = 100, H = 56;

function svgEl<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string>): SVGElementTagNameMap[K] {
  const n = document.createElementNS(SVG, tag);
  for (const k in attrs) n.setAttribute(k, attrs[k]);
  return n;
}
const unit = (v: number): number => Math.min(1, Math.max(0, v));

export class FalloffCurve {
  readonly el = el('<div class="fm-fo-plot"></div>');
  private readonly svg = svgEl('svg', { viewBox: `-5 -5 ${W + 10} ${H + 10}`, class: 'fm-bc-svg', role: 'group' });
  private readonly path = svgEl('path', { class: 'fm-bc-curve' });
  private readonly arms = [0, 1].map(() => svgEl('line', { class: 'fm-fo-arm' }));
  private readonly dots = [0, 1].map(() => svgEl('circle', { r: '4', class: 'fm-bc-node', tabindex: '0', role: 'slider' }));
  private now: Reach['curve'] = [0, 1, 1, 0];
  private held = -1;

  constructor(private readonly set: (curve: Reach['curve'], done: boolean) => void) {
    this.svg.append(svgEl('rect', { x: '0', y: '0', width: String(W), height: String(H), class: 'fm-bc-frame' }), svgEl('line', { x1: '0', y1: '0', x2: String(W), y2: String(H), class: 'fm-bc-diag' }), ...this.arms, this.path, ...this.dots);
    this.el.appendChild(this.svg);
    this.svg.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || this.dots[0].hasAttribute('hidden')) return;
      const [x, y] = this.at(e), far = [0, 1].map((i) => Math.hypot(this.now[i * 2] - x, ((this.now[i * 2 + 1] - y) * H) / W));
      this.held = far[0] <= far[1] ? 0 : 1;
      this.svg.setPointerCapture(e.pointerId);
      e.preventDefault();
      this.put(this.held, x, y, false);
    });
    this.svg.addEventListener('pointermove', (e) => { if (this.held >= 0) { const [x, y] = this.at(e); this.put(this.held, x, y, false); } });
    const end = (e: PointerEvent): void => {
      if (this.held < 0) return;
      this.held = -1;
      if (this.svg.hasPointerCapture(e.pointerId)) this.svg.releasePointerCapture(e.pointerId);
      this.set(this.now, true);
    };
    this.svg.addEventListener('pointerup', end);
    this.svg.addEventListener('pointercancel', end);
    this.svg.addEventListener('keydown', (e) => {
      const i = this.dots.indexOf(e.target as SVGCircleElement), step = e.shiftKey ? 0.1 : 0.02;
      const by = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] }[e.key];
      if (i < 0 || !by) return;
      e.preventDefault();
      e.stopPropagation();
      this.put(i, this.now[i * 2] + by[0], this.now[i * 2 + 1] + by[1], true);
    });
  }

  private at(e: PointerEvent): [number, number] {
    const r = this.svg.getBoundingClientRect(), k = (W + 10) / r.width;
    return [((e.clientX - r.left) * k - 5) / W, 1 - ((e.clientY - r.top) * k - 5) / H];
  }

  private put(i: number, x: number, y: number, done: boolean): void {
    const next: Reach['curve'] = [...this.now];
    next[i * 2] = Math.round(unit(x) * 100) / 100;
    next[i * 2 + 1] = Math.round(unit(y) * 100) / 100;
    this.set(next, done);
  }

  show(r: Reach): void {
    this.now = r.curve;
    let d = '';
    for (let i = 0; i <= 40; i++) d += `${i ? 'L' : 'M'}${((i / 40) * W).toFixed(1)} ${((1 - pullAt(r, i / 40)) * H).toFixed(1)}`;
    if (this.path.getAttribute('d') !== d) this.path.setAttribute('d', d);
    this.svg.setAttribute('aria-label', t('Falloff'));
    const own = r.falloff === 'custom';
    this.svg.classList.toggle('is-own', own);
    [0, 1].forEach((i) => {
      const x = String(r.curve[i * 2] * W), y = String((1 - r.curve[i * 2 + 1]) * H);
      for (const n of [this.dots[i], this.arms[i]]) n.toggleAttribute('hidden', !own);
      this.dots[i].setAttribute('cx', x); this.dots[i].setAttribute('cy', y);
      this.dots[i].setAttribute('aria-valuetext', `${Math.round(r.curve[i * 2] * 100)}%, ${Math.round(r.curve[i * 2 + 1] * 100)}%`);
      this.arms[i].setAttribute('x1', i ? String(W) : '0'); this.arms[i].setAttribute('y1', i ? String(H) : '0'); this.arms[i].setAttribute('x2', x); this.arms[i].setAttribute('y2', y);
    });
  }
}
