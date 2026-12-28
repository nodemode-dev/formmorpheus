// The Mesh card on the Stage, in two parts. Contour: the outline that shows (drawn by hand, or traced from the picture),
// and the points inside it. Deform: the picked points' numbers and keys, and how the picture bends between them. The net
// itself is mesh-view.ts, the edits are engine/mesh-net.ts and engine/mesh-ops.ts, the tracing engine/mesh-trace.ts.
import type { Engine } from '../engine/engine';
import type { Renderer } from '../engine/render';
import { animate, laneOf } from '../engine/keys';
import { updateFree } from '../engine/lock-ops';
import { meshShared } from '../engine/mesh-draw';
import { boxNet, dropPoints, fillNet, freePoints, ringsNet } from '../engine/mesh-net';
import { dropMesh, holdPoints, restPoints } from '../engine/mesh-ops';
import { traceAlpha, type Alpha, type TraceSet } from '../engine/mesh-trace';
import type { Content, MeshNet, Movie } from '../engine/types';
import { warpBoxOf } from '../engine/warp-box';
import { contentRect } from '../engine/warp-draw';
import { newKeyState } from './action-menu';
import { actions, button, Choice, Slide, Toggle } from './bones-card';
import { el, q, setDisabled, setHidden, setText, setValue } from './dom';
import { tf } from './i18n-fill';
import { meshMode, type MeshOverlay, type MeshTab } from './mesh-view';
import { toast } from './toast';

const HINT: Record<MeshTab | 'draft', string> = {
  contour: 'Click on the picture to add a point; the next click joins its point to it with an edge, and Esc ends that. Drag a point to move it, Alt-click takes it out. Nothing bends here.',
  draft: 'Click round the part you want. A click on the first point, or Enter, closes the outline, and Esc gives it up. What lies outside it is hidden.',
  deform: 'Drag points to bend the picture. Shift-click or drag a box for several, then move, turn or size them together. Each drag writes a keyframe at the Playhead.',
};
const OUTSIDE = 'What lies outside the outline shows too, and goes along with its edge. Off, it is hidden.';
const SMOOTH = 'The picture bends smoothly from point to point. Off, every triangle stays flat, with creases between them.';

/** The longest side a picture is traced at, and how many of a block's frames are looked at. */
const TRACE_SIDE = 480, TRACE_FRAMES = 40;

/** What a block shows over all its frames, as the alpha of one picture: the outline then holds every one of them. */
function alphaOf(renderer: Renderer, m: Movie, c: Content, local: number): Alpha | null {
  const r = contentRect(c, m), scale = Math.min(1, TRACE_SIDE / Math.max(r.w, r.h)), w = Math.max(1, Math.ceil(r.w * scale)), h = Math.max(1, Math.ceil(r.h * scale));
  const g = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true });
  if (!g) return null;
  const { mesh: _m, rig: _r, ...plain } = c, last = Math.max(0, c.duration - 1), n = c.kind === 'drawing' || c.kind === 'image' || c.kind === 'video' ? 0 : Math.min(TRACE_FRAMES, c.duration);
  for (const f of new Set([Math.min(last, Math.max(0, local)), ...Array.from({ length: n }, (_, i) => Math.round((last * i) / Math.max(1, n - 1)))])) {
    const a = { ...animate(plain, f), x: 0, y: 0, scaleX: 1, scaleY: 1, skewX: 0, skewY: 0, rotation: 0, flipH: false, flipV: false, px: 0, py: 0, warp: null, distort: null, bones: null };
    g.setTransform(1, 0, 0, 1, 0, 0);
    renderer.drawContent(g, plain, f, { scale, ox: -r.x * scale, oy: -r.y * scale, width: w, height: h }, m, a);
  }
  const px = g.getImageData(0, 0, w, h).data, alpha = new Uint8Array(w * h);
  for (let i = 0; i < alpha.length; i++) alpha[i] = px[i * 4 + 3];
  return { w, h, a: alpha, x: r.x, y: r.y, scale };
}

export class MeshCard {
  readonly root = el('<div class="fm-bc"></div>');
  private readonly note = el('<p class="fm-bc-note"></p>');
  private readonly tab = new Choice<MeshTab>('Mesh', [['contour', 'Contour'], ['deform', 'Deform']], (v) => meshMode.set({ tab: v }));
  private readonly parts: Record<MeshTab, HTMLElement> = { contour: el('<div class="fm-bc"></div>'), deform: el('<div class="fm-bc"></div>') };
  private last: Content | null = null;

  private readonly draw = button('New Contour', () => meshMode.set({ draft: meshMode.draft ? null : [], tracing: false, from: null }));
  private readonly auto = button('Auto-Trace', () => this.openTrace());
  private readonly trace = el('<div class="fm-bc fm-bc-own"></div>');
  private readonly slides: Array<[keyof TraceSet, Slide, number]> = ([['detail', 'Detail', 100, '%'], ['concavity', 'Concavity', 100, '%'], ['uniform', 'Uniform', 100, '%'], ['alpha', 'Alpha', 100, '%'], ['padding', 'Padding', 200, ' px']] as const)
    .map(([key, name, max, unit]) => [key, new Slide(name, 0, max, unit, (v, done) => this.retrace(key, v / (key === 'padding' ? 1 : 100), done)), key === 'padding' ? 1 : 100]);
  /** The picture that is traced, kept while the settings are open. */
  private seen: { id: string; alpha: Alpha; /** The block before it was traced: every new outline takes its motion from there. */ base: Content } | null = null;
  private tag = '';
  private readonly more = button('Generate', () => this.on.edit((net) => fillNet(net)));
  private readonly clear = button('Clear Inside', () => this.on.edit((net) => dropPoints(net, new Set(freePoints(net)))));
  private readonly outside = new Toggle('Show What Is Outside', (on) => this.flag('outside', on), OUTSIDE);
  private readonly reset = button('Reset Contour', () => { this.on.edit((net, c) => this.whole(net, c)); meshMode.pick([]); });

  private readonly count = el('<div class="fm-bc-label" data-no-i18n></div>');
  private readonly nums: Record<'x' | 'y' | 'r' | 's', HTMLInputElement>;
  /** What the fields said when they were last filled. */
  private readonly had = { x: 0, y: 0, r: 0, s: 100 };
  private readonly fields = el('<div class="fm-wc-xy fm-mesh-nums"><label><span>X</span><input data-k="x"></label><label><span>Y</span><input data-k="y"></label><label><span>Rotation</span><input data-k="r"></label><label><span>Scale</span><input data-k="s"></label></div>');
  private readonly all = button('Select All', () => meshMode.pick(this.last?.mesh?.points.map((p) => p.id) ?? []));
  private readonly rest = button('Reset Points', () => this.keys('Mesh Keyframe', (c, at, ease) => restPoints(c, at, meshMode.picked.size ? meshMode.picked : null, ease)));
  private readonly keyAll = button('Key All', () => this.keys('Mesh Keyframe', (c, at, ease) => holdPoints(c, at, null, ease)));
  private readonly keyPicked = button('Key Selected', () => this.keys('Mesh Keyframe', (c, at, ease) => holdPoints(c, at, meshMode.picked, ease)));
  private readonly smooth = new Toggle('Smooth Bends', (on) => this.flag('flat', !on), SMOOTH);

  private readonly tris = new Toggle('Show Triangles', (on) => meshMode.set({ triangles: on }));
  private readonly dim = new Toggle('Dim Picture', (on) => meshMode.set({ dim: on }));
  private readonly off = button('Remove Mesh', () => { const c = this.last; if (c) this.engine.run('Remove Mesh', (m) => updateFree(m, c.id, dropMesh)); meshMode.open(null); });

  constructor(private readonly engine: Engine, private readonly renderer: Renderer, private readonly on: MeshOverlay) {
    this.nums = { x: q(this.fields, '[data-k="x"]'), y: q(this.fields, '[data-k="y"]'), r: q(this.fields, '[data-k="r"]'), s: q(this.fields, '[data-k="s"]') };
    for (const [key, n] of Object.entries(this.nums)) { n.type = 'number'; n.step = '1'; n.className = 'fm-wc-num'; n.addEventListener('change', () => this.enter(key as 'x')); }
    for (const [, s] of this.slides) this.trace.appendChild(s.el);
    this.parts.contour.append(actions(this.draw, this.auto), this.trace, actions(this.more, this.clear), this.outside.el, this.reset);
    this.parts.deform.append(this.count, this.fields, actions(this.all, this.rest), actions(this.keyAll, this.keyPicked), this.smooth.el);
    this.root.append(this.tab.el, this.note, this.parts.contour, this.parts.deform, this.tris.el, this.dim.el, actions(this.off, button('Done', () => meshMode.open(null))));
    meshMode.onChange(() => { if (!meshMode.tracing) this.seen = null; });
  }

  /** `picked`: the picked points as they are at the Playhead, each with its move, turn and size. */
  sync(c: Content, picked: ReadonlyArray<{ v: number[] }>): void {
    const net = c.mesh as MeshNet, n = picked.length, mean = (k: number): number => (n ? picked.reduce((s, p) => s + p.v[k], 0) / n : 0);
    this.last = c;
    this.tab.show(meshMode.tab);
    for (const t of ['contour', 'deform'] as const) setHidden(this.parts[t], meshMode.tab !== t);
    setText(this.note, HINT[meshMode.draft ? 'draft' : meshMode.tab]);
    // the settings of the tracing need the room, and say what they are
    setHidden(this.note, meshMode.tracing && meshMode.tab === 'contour');
    this.draw.classList.toggle('is-active', !!meshMode.draft);
    this.auto.classList.toggle('is-active', meshMode.tracing);
    setHidden(this.trace, !meshMode.tracing);
    for (const [key, s, by] of this.slides) s.show(meshMode.trace[key] * by);
    setDisabled(this.clear, !freePoints(net).length);
    this.outside.show(net.outside === true);
    // of a picture that the block's bones share nothing is cut off
    setHidden(this.outside.el, meshShared(c));
    setText(this.count, tf('{n} of {m} points', { n, m: net.points.length }));
    for (const [key, v] of [['x', mean(0)], ['y', mean(1)], ['r', mean(2)], ['s', (1 + mean(3)) * 100]] as const) { this.had[key] = Math.round(v * 10) / 10; setValue(this.nums[key], n ? String(this.had[key]) : ''); this.nums[key].disabled = !n; }
    setDisabled(this.keyPicked, !n);
    this.smooth.show(!net.flat);
    this.tris.show(meshMode.triangles);
    this.dim.show(meshMode.dim);
  }

  /** A number typed: the picked points go, turn or grow by what it differs from what they had. */
  private enter(key: 'x' | 'y' | 'r' | 's'): void {
    const text = this.nums[key].value.trim(), v = Number(text), was = this.had[key];
    if (!text || !Number.isFinite(v)) { setValue(this.nums[key], String(was)); return; }
    this.on.nudge(key === 'x' ? v - was : 0, key === 'y' ? v - was : 0, key === 'r' ? v - was : 0, key === 's' ? Math.max(5, v) / Math.max(1, was) : 1);
  }

  private flag(key: 'outside' | 'flat', on: boolean): void {
    this.on.edit((net) => { const { [key]: _was, ...rest } = net; return on ? { ...rest, [key]: true } : rest; });
  }

  /** The net back to the box round all that the block draws. */
  private whole(net: MeshNet, c: Content): MeshNet {
    const m = this.engine.movie as Movie;
    return { ...boxNet(warpBoxOf(m, c, this.renderer.ink) ?? contentRect(c, m)), ...(net.flat ? { flat: true } : {}) };
  }

  private keys(name: string, fn: (c: Content, at: number, ease: ReturnType<typeof newKeyState>['lastEase']) => Content): void {
    const c = this.on.target(), at = c ? this.engine.frame - c.start : -1;
    if (c && at >= 0 && at < c.duration) this.engine.run(name, (m) => updateFree(m, c.id, (cc) => fn(cc, at, newKeyState().lastEase)));
  }

  private openTrace(): void {
    if (meshMode.tracing) { meshMode.set({ tracing: false }); return; }
    this.seen = null;
    this.tag = `trace-${Date.now()}`;
    if (this.run()) { meshMode.set({ tracing: true, draft: null, from: null }); meshMode.pick([]); }
  }

  private retrace(key: keyof TraceSet, v: number, done: boolean): void {
    meshMode.set({ trace: { ...meshMode.trace, [key]: v } });
    if (!this.tag) this.tag = `trace-${Date.now()}`;
    this.run();
    if (done) { this.engine.endGesture(); this.tag = ''; }
  }

  private run(): boolean {
    const c = this.on.target(), m = this.engine.movie;
    if (!c || !m) return false;
    if (this.seen?.id !== c.id) { const alpha = alphaOf(this.renderer, m, c, this.engine.frame - c.start); this.seen = alpha ? { id: c.id, alpha, base: c } : null; }
    const rings = this.seen ? traceAlpha(this.seen.alpha, meshMode.trace) : [];
    if (!rings.length) { toast('There is nothing to trace at this frame.', 'info'); return false; }
    this.on.edit((net) => fillNet({ ...ringsNet(rings), ...(net.outside ? { outside: true } : {}), ...(net.flat ? { flat: true } : {}) }), this.tag, this.seen?.base);
    return true;
  }
}
