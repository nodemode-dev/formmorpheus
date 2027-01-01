// The Mesh card on the Stage, in two parts. Contour: the outline that shows (drawn by hand, or traced from the picture),
// the straight lines across it, and the points inside it. Deform: the picked points' numbers and keys, and how the picture
// bends between them. The net itself is mesh-view.ts, the edits are engine/mesh-net.ts, engine/mesh-lines.ts and
// engine/mesh-ops.ts, the tracing engine/mesh-trace.ts.
import type { Engine } from '../engine/engine';
import type { Renderer } from '../engine/render';
import { setKeepLines } from '../engine/key-ops';
import { animate, canKeepLines, evenLines, laneOf } from '../engine/keys';
import { updateFree } from '../engine/lock-ops';
import { linesKeep, meshShared } from '../engine/mesh-draw';
import { addLine, byShape, evenly, LINES, linesOf, moveLines, outlineBox, setLines, squarely } from '../engine/mesh-lines';
import { boxNet, dropPoints, fillNet, freePoints, ringsNet } from '../engine/mesh-net';
import { dropMesh, holdPoints, restPoints } from '../engine/mesh-ops';
import type { Falloff } from '../engine/mesh-reach';
import { traceAlpha, type Alpha, type TraceSet } from '../engine/mesh-trace';
import type { Content, MeshNet, Movie } from '../engine/types';
import { warpBoxOf } from '../engine/warp-box';
import { contentRect } from '../engine/warp-draw';
import { newKeyState } from './action-menu';
import { actions, button, Choice, Slide, Toggle } from './bones-card';
import { el, q, setDisabled, setHidden, setText, setValue } from './dom';
import { FalloffCurve } from './falloff-curve';
import { tf } from './i18n-fill';
import { goesOn, meshMode, type MeshOverlay, type MeshTab } from './mesh-view';
import { toast } from './toast';
import { KEEP_LINES, KEEP_LINES_TIP } from './warp-card';

/** How Generate Lines spaces them. */
type Spacing = 'even' | 'square' | 'shape';

const HINT: Record<MeshTab | 'draft' | 'lines' | 'boxes', string> = {
  lines: 'Drag a line to move it, or a crossing to move both. Shift-click picks more, Alt-click or Delete takes one out. A click beside the lines adds a point. Nothing bends here.',
  boxes: 'Drag points to bend the picture. Click a box or a line to pick all its points, Shift-click for more, then move, turn or size them together. Each drag writes a keyframe at the Playhead.',
  contour: 'Click on the picture to add a point; the next click joins its point to it with an edge, and Esc ends that. Drag a point to move it, Alt-click takes it out. Nothing bends here.',
  draft: 'Click round the part you want. A click on the first point, or Enter, closes the outline, and Esc gives it up. What lies outside it is hidden.',
  deform: 'Drag points to bend the picture. Shift-click or drag a box for several, then move, turn or size them together. Each drag writes a keyframe at the Playhead.',
};
const OUTSIDE = 'What lies outside the outline shows too, and goes along with its edge. Off, it is hidden.';
const ALONG = 'The points round the picked ones go along when you drag, turn or size them, less the farther away they are. They get keyframes too.';
const SMOOTH ='The picture bends smoothly from point to point. Off, every triangle stays flat, with creases between them.';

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
  private readonly linesName = el('<div class="fm-bc-label"></div>');
  private readonly level = button('Add Horizontal', () => this.add(false));
  private readonly upright = button('Add Vertical', () => this.add(true));
  private readonly many = button('Generate Lines', () => this.openLines());
  private readonly none = button('Clear Lines', () => { const net = this.last?.mesh; if (net) this.on.removeLines(new Set((net.lines ?? []).map((l) => l.id))); });
  private readonly grid = el('<div class="fm-bc fm-bc-own"></div>');
  private spacing: Spacing = 'even';
  private readonly spaced = new Choice<Spacing>('Spacing', [['even', 'Even'], ['square', 'Square'], ['shape', 'By Shape']], (v) => { this.spacing = v; this.lay({}, true); });
  private readonly levels = new Slide('Horizontal', 0, LINES, '', (v, done) => this.lay({ level: v }, done));
  private readonly ups = new Slide('Vertical', 0, LINES, '', (v, done) => this.lay({ up: v }, done));
  /** The block when the lines began to change under a slider: every new set takes its motion from there. */
  private from: Content | null = null;
  /** The one picked line: where it lies from the side of the outline, and a button that takes it out. */
  private readonly one = el('<div class="fm-mesh-one"><label><span>Position</span><input class="fm-wc-num" type="number" step="1"></label></div>');
  private readonly where = q<HTMLInputElement>(this.one, 'input');
  private readonly drop = button('Remove Line', () => this.on.removeLines(meshMode.lines));
  private readonly more = button('Generate Points', () => this.on.edit((net) => fillNet(net)));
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
  private readonly even = new Toggle(KEEP_LINES, (on) => { const c = this.last; if (c) this.engine.run(KEEP_LINES, (m) => updateFree(m, c.id, (cc) => setKeepLines(cc, 'mesh', on))); }, KEEP_LINES_TIP);
  private readonly along = new Toggle('Influence Neighbors', (on) => meshMode.setReach({ on }), ALONG);
  private readonly reach = el('<div class="fm-bc fm-bc-own"></div>');
  private readonly radius = new Slide('Radius', 5, 100, '%', (v, done) => meshMode.setReach({ radius: v / 100 }, done));
  private readonly falloff = new Choice<Falloff>('Falloff', [['linear', 'Linear'], ['smooth', 'Smooth'], ['custom', 'Custom']], (v) => meshMode.setReach({ falloff: v }));
  private readonly curve = new FalloffCurve((curve, done) => meshMode.setReach({ curve }, done));

  private readonly tris = new Toggle('Show Triangles', (on) => meshMode.set({ triangles: on }));
  private readonly dim = new Toggle('Dim Picture', (on) => meshMode.set({ dim: on }));
  private readonly off = button('Remove Mesh', () => { const c = this.last; if (c) this.engine.run('Remove Mesh', (m) => updateFree(m, c.id, dropMesh)); meshMode.open(null); });

  constructor(private readonly engine: Engine, private readonly renderer: Renderer, private readonly on: MeshOverlay) {
    this.nums = { x: q(this.fields, '[data-k="x"]'), y: q(this.fields, '[data-k="y"]'), r: q(this.fields, '[data-k="r"]'), s: q(this.fields, '[data-k="s"]') };
    for (const [key, n] of Object.entries(this.nums)) { n.type = 'number'; n.step = '1'; n.className = 'fm-wc-num'; n.addEventListener('change', () => this.enter(key as 'x')); }
    for (const [, s] of this.slides) this.trace.appendChild(s.el);
    setText(this.linesName, 'Straight Lines');
    this.where.addEventListener('change', () => this.shift());
    this.one.appendChild(this.drop);
    this.grid.append(this.spaced.el, this.levels.el, this.ups.el);
    this.parts.contour.append(actions(this.draw, this.auto), this.trace, this.linesName, actions(this.level, this.upright), actions(this.many, this.none), this.grid, this.one, actions(this.more, this.clear), this.outside.el, this.reset);
    this.reach.append(this.radius.el, this.falloff.el, this.curve.el);
    this.parts.deform.append(this.count, this.fields, this.along.el, this.reach, actions(this.all, this.rest), actions(this.keyAll, this.keyPicked), this.smooth.el, this.even.el);
    this.root.append(this.tab.el, this.note, this.parts.contour, this.parts.deform, this.tris.el, this.dim.el, actions(this.off, button('Done', () => meshMode.open(null))));
    meshMode.onChange(() => { if (!meshMode.tracing && !meshMode.lining) this.seen = null; });
  }

  /** `picked`: the picked points as they are at the Playhead, each with its move, turn and size. */
  sync(c: Content, picked: ReadonlyArray<{ v: number[] }>): void {
    const net = c.mesh as MeshNet, n = picked.length, mean = (k: number): number => (n ? picked.reduce((s, p) => s + p.v[k], 0) / n : 0);
    this.last = c;
    this.tab.show(meshMode.tab);
    for (const t of ['contour', 'deform'] as const) setHidden(this.parts[t], meshMode.tab !== t);
    const lines = net.lines ?? [], picked1 = meshMode.lines.size === 1 ? lines.find((l) => meshMode.lines.has(l.id)) : undefined;
    setText(this.note, HINT[meshMode.draft ? 'draft' : !lines.length ? meshMode.tab : meshMode.tab === 'contour' ? 'lines' : 'boxes']);
    // the settings of the tracing and of the lines need the room, and say what they are
    setHidden(this.note, (meshMode.tracing || meshMode.lining) && meshMode.tab === 'contour');
    this.many.classList.toggle('is-active', meshMode.lining);
    setHidden(this.grid, !meshMode.lining);
    this.spaced.show(this.spacing);
    this.levels.show(linesOf(net, false).length);
    this.ups.show(linesOf(net, true).length);
    setDisabled(this.none, !lines.length);
    setHidden(this.one, !meshMode.lines.size);
    this.where.disabled = !picked1;
    if (picked1) { const b = outlineBox(net); this.at = Math.round((picked1.at - (picked1.up ? b.x : b.y)) * 10) / 10; }
    setValue(this.where, picked1 ? String(this.at) : '');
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
    this.even.show(evenLines(c));
    setHidden(this.even.el, !canKeepLines(c) || linesKeep(c, null));
    this.along.show(meshMode.reach.on);
    setHidden(this.reach, !meshMode.reach.on);
    this.radius.show(meshMode.reach.radius * 100);
    this.falloff.show(meshMode.reach.falloff);
    this.curve.show(meshMode.reach);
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
    return { ...boxNet(warpBoxOf(m, { ...c, mesh: undefined }, this.renderer.ink) ?? contentRect(c, m)), ...(net.flat ? { flat: true } : {}) };
  }

  private keys(name: string, fn: (c: Content, at: number, ease: ReturnType<typeof newKeyState>['lastEase']) => Content): void {
    const c = this.on.target(), at = c ? this.engine.frame - c.start : -1;
    if (c && at >= 0 && at < c.duration) this.engine.run(name, (m) => updateFree(m, c.id, (cc) => fn(cc, at, newKeyState().lastEase)));
  }

  /** What the Position field said when it was last filled. */
  private at = 0;

  /** A number typed: the picked line goes there. */
  private shift(): void {
    const text = this.where.value.trim(), d = Number(text) - this.at;
    if (!text || !Number.isFinite(d)) { setValue(this.where, String(this.at)); return; }
    this.on.edit((net) => moveLines(net, meshMode.lines, d, d));
  }

  private add(up: boolean): void {
    const net = this.on.target()?.mesh, made = net && addLine(net, up);
    if (!made) { if (net) toast('There is no room for one more line.', 'info'); return; }
    if (this.on.edit(() => made.net)) meshMode.pickLines([made.id]);
  }

  /** Generate Lines: its settings open, and a net that has no lines gets some at once. */
  private openLines(): void {
    if (meshMode.lining) { meshMode.set({ lining: false }); return; }
    meshMode.set({ lining: true, draft: null, from: null });
    if (!this.on.target()?.mesh?.lines?.length) this.lay({ level: 3, up: 3 }, true);
  }

  /** The lines laid anew by the settings, over the outline as it is. */
  private lay(change: { level?: number; up?: number }, done: boolean): void {
    const c = this.on.target(), m = this.engine.movie, net = c?.mesh;
    if (!c || !m || !net) return;
    if (!this.from) { this.from = c; this.tag = `lines-${Date.now()}`; }
    const b = outlineBox(net), n = { level: linesOf(net, false).length, up: linesOf(net, true).length, ...change };
    let level = evenly(b.y, b.h, n.level), up = evenly(b.x, b.w, n.up);
    if (this.spacing === 'square') {
      // the slider that is moved sets the size of the boxes, and the other lines go by it
      const step = change.up === undefined ? b.h / (n.level + 1) : b.w / (n.up + 1);
      if (change.up === undefined) up = squarely(b.x, b.w, step); else level = squarely(b.y, b.h, step);
    } else if (this.spacing === 'shape') {
      const seen = this.see(c, m);
      if (seen) { level = byShape(seen.alpha, b, n.level, false); up = byShape(seen.alpha, b, n.up, true); }
    }
    this.on.edit((was) => setLines(was, level, up), this.tag, this.from);
    if (done) { this.engine.endGesture(); this.from = null; this.tag = ''; }
  }

  /** The picture of the block, looked at once while the settings that need it are open. */
  private see(c: Content, m: Movie): NonNullable<MeshCard['seen']> | null {
    if (this.seen?.id !== c.id) { const alpha = alphaOf(this.renderer, m, c, this.engine.frame - c.start); this.seen = alpha ? { id: c.id, alpha, base: c } : null; }
    return this.seen;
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
    const seen = this.see(c, m), rings = seen ? traceAlpha(seen.alpha, meshMode.trace) : [];
    if (!rings.length) { toast('There is nothing to trace at this frame.', 'info'); return false; }
    // lines go on across the new outline, and put the points inside it
    this.on.edit((net) => { const made = { ...ringsNet(rings), ...goesOn(net) }; return net.lines ? made : fillNet(made); }, this.tag, seen?.base);
    return true;
  }
}
