// The Mesh effect on the Stage: which block's net is being worked on, and the overlay that shows it. Contour changes the
// net itself over the picture at rest (the Mesh Pen: points, outlines, straight lines, drawn edges), so nothing bends.
// Deform moves, turns and sizes the picked points and writes keys at the Playhead, one undo step a drag; in Perform the
// drag plays the movie and records them. The card beside it is mesh-card.ts, the edits are engine/mesh-ops.ts,
// engine/mesh-net.ts and engine/mesh-lines.ts.
import type { Engine } from '../engine/engine';
import type { Renderer, View } from '../engine/render';
import { animate, kindSpec, laneOf, type Animated } from '../engine/keys';
import { addLane } from '../engine/key-ops';
import { updateFree } from '../engine/lock-ops';
import { dropLines, layLines, moveLines, outlineBox } from '../engine/mesh-lines';
import { addEdge, addPoint, boxesOf, dropEdge, dropPoints, edgeNear, fixedEdges, insideRing, LINE, movePoints, NET_MAX, ON_LINE, onLine, ringsNet } from '../engine/mesh-net';
import { meshId, netPose, netView, type NetView } from '../engine/mesh-draw';
import { REACH_SET, takenAlong, type Reach } from '../engine/mesh-reach';
import type { InkOf } from '../engine/ink';
import { posePoints, startMesh, withNet, type PointTo } from '../engine/mesh-ops';
import { TRACE_SET, type TraceSet } from '../engine/mesh-trace';
import { applyTake, Recorder, roomFor } from '../engine/perform';
import { postMatrix } from '../engine/transform';
import type { Content, MeshNet, Movie } from '../engine/types';
import { warpBoxOf } from '../engine/warp-box';
import { contentRect, localToStage, setStagePost, stageToLocal, warpActive, warpPoint, type Rect } from '../engine/warp-draw';
import { newKeyState } from './action-menu';
import { cameraMode } from './camera-view';
import { carryPanel } from './carry-panel';
import { anyDialogOpen } from './dialogs';
import { el, setText } from './dom';
import { hiddenLanes, setLaneHidden } from './frames-grid';
import { freeKeys } from './free-keys';
import { tf } from './i18n-fill';
import { oneTarget, pickedPart } from './inner-pick';
import { MeshCard } from './mesh-card';
import { perform } from './perform-ui';
import { stageLocal } from './stage-nav';
import { stageMovie } from './stage-world';
import { toast } from './toast';
import '../styles/mesh.css';

export type MeshTab = 'contour' | 'deform';

const REACH_KEY = 'formmorpheus.mesh.reach';

function savedReach(): Reach {
  try {
    const r = JSON.parse(localStorage.getItem(REACH_KEY) ?? 'null') as Partial<Reach> | null, part = (v: unknown): v is number => typeof v === 'number' && v >= 0 && v <= 1;
    if (r && part(r.radius) && ['linear', 'smooth', 'custom'].includes(r.falloff ?? '') && Array.isArray(r.curve) && r.curve.length === 4 && r.curve.every(part)) return { on: r.on === true, radius: r.radius, falloff: r.falloff as Reach['falloff'], curve: r.curve };
  } catch { /* as it comes */ }
  return { ...REACH_SET };
}

/** What the Stage shows of a Mesh: null `id` when none is open. */
class MeshMode {
  id: string | null = null;
  tab: MeshTab = 'deform';
  /** The picked points. */
  picked: ReadonlySet<string> = new Set();
  /** An outline being drawn, in the picture's space; null when none is. */
  draft: Array<[number, number]> | null = null;
  /** The point the next click draws an edge from. */
  from: string | null = null;
  /** The picked straight lines; points and lines are never picked together. */
  lines: ReadonlySet<string> = new Set();
  /** The settings of Generate Lines are open: a change lays the lines anew. */
  lining = false;
  triangles = true;
  dim = false;
  /** Auto-Trace's settings are open: a change traces again. */
  tracing = false;
  trace: TraceSet = { ...TRACE_SET };
  /** How a pull on the picked points takes those round them along; kept for next time. */
  reach: Reach = savedReach();
  private readonly subs = new Set<() => void>();

  private fire(): void { for (const fn of this.subs) fn(); }
  open(id: string | null, tab: MeshTab = 'deform'): void {
    if (id === this.id) return;
    Object.assign(this, { id, tab, picked: new Set(), lines: new Set(), draft: null, from: null, tracing: false, lining: false });
    this.fire();
  }
  pick(ids: Iterable<string>): void { this.picked = new Set(ids); this.lines = new Set(); this.fire(); }
  pickLines(ids: Iterable<string>): void { this.lines = new Set(ids); this.picked = new Set(); this.from = null; this.fire(); }
  set(change: Partial<Pick<MeshMode, 'tab' | 'draft' | 'from' | 'triangles' | 'dim' | 'tracing' | 'trace' | 'lining'>>): void {
    if (change.tab && change.tab !== this.tab) Object.assign(this, { draft: null, from: null, tracing: false, lining: false, lines: new Set() });
    // one row of settings at a time
    if (change.tracing) this.lining = false; else if (change.lining) this.tracing = false;
    Object.assign(this, change);
    this.fire();
  }
  setReach(change: Partial<Reach>, keep = true): void {
    this.reach = { ...this.reach, ...change };
    if (keep) try { localStorage.setItem(REACH_KEY, JSON.stringify(this.reach)); } catch { /* not kept */ }
    this.fire();
  }
  /** The block shown at rest: while its net is changed, the points lie on the picture as it was drawn. */
  get restId(): string | null { return this.tab === 'contour' ? this.id : null; }
  onChange(fn: () => void): void { this.subs.add(fn); }
}

export const meshMode = new MeshMode();

/** Where pictures have ink; the overlay sets it. */
let inkNow: InkOf | null = null;

/** Opens the Mesh card on the Stage for the picked block, with the Playhead on it. One without a Mesh gets one over all that it draws, and starts at its outline. */
export function openMesh(engine: Engine): void {
  const c = oneTarget(engine), m = engine.movie;
  if (!c || !m) return;
  const local = engine.frame - c.start, fresh = !c.mesh;
  if (fresh || !laneOf(c, 'mesh')) {
    const box = warpBoxOf(m, c, inkNow ?? (() => undefined)) ?? contentRect(c, m), ease = newKeyState().lastEase;
    if (hiddenLanes.has('mesh')) setLaneHidden('mesh', false);
    engine.run('Add Mesh', (mv) => updateFree(mv, c.id, (cc) => startMesh(cc, box, local, mv.addKeyAtStart, ease)));
  }
  meshMode.open(c.id, fresh ? 'contour' : 'deform');
}

const SVG = 'http://www.w3.org/2000/svg';
const REACH = 10, REACH_TOUCH = 22, PAD = 16, KNOB = 24, RING = 34;
/** The box's handles, clockwise from the top left corner, as shares of its sides. */
const AT: ReadonlyArray<readonly [number, number]> = [[0, 0], [0.5, 0], [1, 0], [1, 0.5], [1, 1], [0.5, 1], [0, 1], [0, 0.5]];

function svgEl<K extends keyof SVGElementTagNameMap>(tag: K, cls: string): SVGElementTagNameMap[K] {
  const n = document.createElementNS(SVG, tag);
  n.setAttribute('class', cls);
  return n;
}
const hide = (n: Element, off: boolean): void => { if (n.hasAttribute('hidden') !== off) n.toggleAttribute('hidden', off); };
const cls = (n: Element, name: string, on: boolean): void => { if (n.classList.contains(name) !== on) n.classList.toggle(name, on); };
const put = (n: Element, x: number, y: number): void => { n.setAttribute('cx', x.toFixed(1)); n.setAttribute('cy', y.toFixed(1)); };

/** What a net keeps when its outline is made anew. */
export const goesOn = (net: MeshNet): Partial<MeshNet> => ({ ...(net.lines ? { lines: net.lines } : {}), ...(net.outside ? { outside: true } : {}), ...(net.flat ? { flat: true } : {}) });

/** A point when a drag began: where it was, its keys' values, how the bones turn the picture there, and its share of the drag: 1 for a picked one, less for one that is taken along. */
interface Held { x: number; y: number; ox: number; oy: number; r: number; s: number; cs: number; sn: number; f: number }
type Turn = 'move' | 'turn' | 'size';
interface Drag {
  kind: Turn | 'marquee' | 'rest' | 'line' | 'tap';
  id: string;
  pointer: number;
  tag: string;
  /** Where the press was: on the Stage, and in the picture's space. */
  at: [number, number];
  p: [number, number];
  moved: boolean;
  held: Map<string, Held>;
  /** What a turn or a new size goes about, and the box handle that is held. */
  about: [number, number];
  handle: number;
  /** The block when the press began: a point at rest, or a line, moves from there. */
  base: Content;
  /** The point under the press. */
  point: string | null;
  had: ReadonlySet<string>;
  rec?: { rec: Recorder; start: number; last: Record<string, number> | null };
}

export class MeshOverlay {
  readonly root: HTMLElement;
  private readonly svg: SVGSVGElement;
  private readonly hit = svgEl('rect', 'fm-mesh-hit');
  private readonly veil = svgEl('rect', 'fm-mesh-veil');
  private readonly tris = svgEl('path', 'fm-mesh-tris');
  private readonly edges = svgEl('path', 'fm-mesh-edges');
  private readonly rings = svgEl('path', 'fm-mesh-rings');
  private readonly lines = svgEl('path', 'fm-mesh-lines');
  /** The whole length of the lines, across what lies outside the outline too; the picked ones apart. */
  private readonly rules = [svgEl('path', 'fm-mesh-rules'), svgEl('path', 'fm-mesh-rules is-picked')];
  /** What a press here would take: a box, or a line. */
  private readonly over = svgEl('path', 'fm-mesh-over');
  private readonly reach = svgEl('path', 'fm-mesh-reach');
  private readonly ghost = svgEl('path', 'fm-mesh-ghost');
  private readonly dots = svgEl('g', 'fm-mesh-dots');
  private readonly band = svgEl('rect', 'fm-mesh-band');
  private readonly frame = svgEl('g', 'fm-mesh-frame');
  private readonly line = svgEl('polygon', 'fm-mesh-line');
  private readonly arm = svgEl('line', 'fm-mesh-arm');
  private readonly knobs = AT.map((_, i) => { const n = svgEl('rect', 'fm-mesh-knob'); n.setAttribute('width', '9'); n.setAttribute('height', '9'); n.dataset.h = String(i); return n; });
  private readonly turnKnob = svgEl('circle', 'fm-mesh-turn');
  private readonly ring = svgEl('circle', 'fm-mesh-ring');
  private readonly sizeKnob = svgEl('circle', 'fm-mesh-size');
  private readonly pool: SVGCircleElement[] = [];
  private readonly panel: HTMLElement;
  private readonly card: MeshCard;
  private view: View | null = null;
  private box = '';
  private drag: Drag | null = null;
  private offWrap: (() => void) | null = null;
  /** Every point as it shows now: on the Stage and in the picture's space, with the bones' turn. */
  private shown: Array<{ id: string; sx: number; sy: number; x: number; y: number; cs: number; sn: number; v: number[] }> = [];
  private bounds: { x0: number; y0: number; x1: number; y1: number } | null = null;
  private readonly pt = [0, 0];
  private pointer: [number, number] | null = null;

  constructor(host: HTMLElement, private readonly engine: Engine, renderer: Renderer) {
    inkNow = renderer.ink;
    this.root = el('<div class="fm-mesh-ov" hidden></div>');
    this.svg = svgEl('svg', 'fm-mesh-svg');
    this.svg.setAttribute('aria-label', 'Mesh');
    this.frame.append(this.line, this.arm, ...this.knobs);
    this.svg.append(this.hit, this.veil, this.reach, this.over, this.tris, ...this.rules, this.lines, this.edges, this.rings, this.ghost, this.ring, this.frame, this.dots, this.turnKnob, this.sizeKnob, this.band);
    this.turnKnob.setAttribute('r', '6');
    this.sizeKnob.setAttribute('r', '5');
    this.root.appendChild(this.svg);
    host.appendChild(this.root);
    // the card sits on the Stage itself, not in the space that turns with a rotated view, and looks as the Bones card does
    this.panel = el(`<div class="fm-bones-panel fm-mesh-panel" role="group" aria-label="Mesh" hidden><div class="fm-ka-title"><span class="fm-ka-tico">${kindSpec('mesh').icon}</span><span></span></div></div>`);
    setText(this.panel.querySelector('.fm-ka-title span:last-child'), 'Mesh');
    this.card = new MeshCard(engine, renderer, this);
    this.panel.appendChild(this.card.root);
    (host.parentElement ?? host).appendChild(this.panel);
    carryPanel(this.panel, this.panel.querySelector('.fm-ka-title') as HTMLElement);
    freeKeys(this.panel);
    this.svg.addEventListener('pointerdown', (e) => this.down(e));
    this.svg.addEventListener('pointermove', (e) => this.move(e));
    this.svg.addEventListener('pointerup', (e) => this.up(e));
    this.svg.addEventListener('pointercancel', (e) => this.up(e));
    this.svg.addEventListener('lostpointercapture', (e) => this.up(e));
    this.svg.addEventListener('pointerleave', () => { this.pointer = null; this.drawGhost(); this.drawOver(); });
    this.svg.addEventListener('dblclick', () => { if (meshMode.draft && meshMode.draft.length > 2) this.closeRing(); });
    window.addEventListener('keydown', (e) => this.key(e), true);
    engine.on('selection', () => {
      const sel = engine.selected, id = pickedPart(engine)?.part.id ?? (sel.length === 1 ? sel[0].id : null);
      if (meshMode.id && id !== meshMode.id) meshMode.open(null);
    });
    engine.on('mode', (m) => { if (m === 'compose') meshMode.open(null); });
    engine.on('time', () => { const d = this.drag; if (d?.rec?.last && engine.playing) this.sample(d); });
  }

  /** The block whose net is open, with the Playhead on it. */
  target(): Content | null {
    const c = oneTarget(this.engine);
    return c && c.id === meshMode.id && c.mesh ? c : null;
  }

  private above(m: Movie, c: Content): void { setStagePost(postMatrix(stageMovie(m, cameraMode.on), c, this.engine.frame, false, 0)); }

  /** A place in the picture's space (before any Warp) on the overlay. */
  private place(a: Animated, m: Movie, rect: Rect, v: View, x: number, y: number): [number, number] {
    const o = this.pt;
    if (warpActive(a)) warpPoint(a, rect, (x - rect.x) / rect.w, (y - rect.y) / rect.h, o); else { o[0] = x; o[1] = y; }
    localToStage(a, m.width, m.height, o[0], o[1], o);
    return [v.ox + o[0] * v.scale, v.oy + o[1] * v.scale];
  }

  private toLocal(lx: number, ly: number, c: Content): [number, number] | null {
    const m = this.engine.movie, v = this.view;
    if (!m || !v) return null;
    const out = [0, 0];
    this.above(m, c);
    stageToLocal(animate(c, this.engine.frame - c.start), m.width, m.height, (lx - v.ox) / v.scale, (ly - v.oy) / v.scale, out);
    setStagePost(null);
    return [out[0], out[1]];
  }

  /** Place the overlay for this draw; true when it is showing (the move box stays hidden then). */
  sync(view: View | null, sel: Content[]): boolean {
    const m = this.engine.movie, c = sel.length === 1 ? sel[0] : null, net = c?.mesh;
    if (!m || !view || !c || !net || meshMode.id !== c.id || this.engine.mode === 'compose') {
      hide(this.root, true);
      hide(this.panel, true);
      this.view = null;
      // the Mesh was taken off, or its adding undone
      if (c && !net && meshMode.id === c.id) queueMicrotask(() => { if (meshMode.id === c.id) meshMode.open(null); });
      return false;
    }
    this.view = view;
    hide(this.root, false);
    hide(this.panel, false);
    const size = `0 0 ${view.width} ${view.height}`;
    if (size !== this.box) {
      this.svg.setAttribute('viewBox', size);
      for (const n of [this.hit, this.veil]) { n.setAttribute('width', String(view.width)); n.setAttribute('height', String(view.height)); }
      this.box = size;
    }
    const contour = meshMode.tab === 'contour', rest = contour && !this.engine.playing, local = this.engine.frame - c.start, a = animate(c, local), rect = contentRect(c, m);
    const v = netPose(c, net, rest ? null : laneOf(c, 'mesh'), local, rest ? null : a.bones), look = netView(v, rect);
    cls(this.root, 'is-contour', contour);
    cls(this.root, 'is-drawing', !!meshMode.draft);
    hide(this.veil, !meshMode.dim);
    this.above(m, c);
    const at = (x: number, y: number): [number, number] => this.place(a, m, rect, view, x, y);
    this.shown = net.points.map((p, i) => { const [sx, sy] = at(look.at[i * 4], look.at[i * 4 + 1]); return { id: p.id, sx, sy, x: look.at[i * 4], y: look.at[i * 4 + 1], cs: look.at[i * 4 + 2], sn: look.at[i * 4 + 3], v: [v.v[i * 4], v.v[i * 4 + 1], v.v[i * 4 + 2], v.v[i * 4 + 3]] }; });
    this.drawNet(net, look, at, !v.moved && !v.rig && !warpActive(a));
    this.drawRules(contour && !meshMode.draft && !this.engine.playing ? net : null, at, warpActive(a));
    this.drawReach(net, at);
    this.drawDots(net);
    this.drawFrame(at);
    setStagePost(null);
    this.drawGhost();
    this.drawOver();
    this.card.sync(c, this.shown.filter((p) => meshMode.picked.has(p.id)));
    return true;
  }

  private drawNet(net: MeshNet, look: NetView, at: (x: number, y: number) => [number, number], straight: boolean): void {
    const id = new Map(net.points.map((p, i) => [p.id, i])), kept = new Map<string, number>();
    for (const e of fixedEdges(net)) { const i = id.get(e.a.id) as number, j = id.get(e.b.id) as number; kept.set(i < j ? `${i},${j}` : `${j},${i}`, e.ring); }
    const d = ['', '', '', ''], off = !!meshMode.draft, boxed = !!net.lines && !!net.whole;
    for (const s of look.sides) {
      const ring = kept.get(`${s.a},${s.b}`), to = ring === undefined ? 0 : ring === LINE ? 3 : ring < 0 ? 1 : 2, l = s.line, n = l.length / 2;
      if (off || (to === 0 && !meshMode.triangles)) continue;
      // a line goes straight from point to point however the picture bends, and so does the box it ends at
      for (let i = 0; i < n; i += straight || to === 3 || (to === 2 && boxed) ? n - 1 : 1) { const [x, y] = at(l[i * 2], l[i * 2 + 1]); d[to] += `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`; }
    }
    [this.tris, this.edges, this.rings, this.lines].forEach((n, i) => { if (n.getAttribute('d') !== d[i]) n.setAttribute('d', d[i]); });
  }

  /** The lines from one end to the other, where Contour moves them. */
  private drawRules(net: MeshNet | null, at: (x: number, y: number) => [number, number], bent: boolean): void {
    const d = ['', ''], b = net?.lines ? outlineBox(net) : null;
    if (b) for (const l of net?.lines ?? []) {
      const n = bent ? 12 : 1;
      for (let i = 0; i <= n; i++) { const [x, y] = l.up ? at(l.at, b.y + (b.h * i) / n) : at(b.x + (b.w * i) / n, l.at); d[meshMode.lines.has(l.id) ? 1 : 0] += `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`; }
    }
    this.rules.forEach((n, i) => { if (n.getAttribute('d') !== d[i]) n.setAttribute('d', d[i]); });
  }

  private drawDots(net: MeshNet): void {
    const onRing = new Set(net.rings.flat()), off = !!meshMode.draft, xs = this.shown.map((p) => p.sx), ys = this.shown.map((p) => p.sy);
    // a close net has smaller marks, so that it does not hide the picture
    const most = Math.max(2, Math.min(5, 0.14 * Math.sqrt(((Math.max(...xs) - Math.min(...xs)) * (Math.max(...ys) - Math.min(...ys))) / Math.max(1, xs.length)))), r = [most, Math.min(4, most)].map((v) => v.toFixed(1));
    // the points a drag would take along, by their share; while one goes on, by the share they have in it
    const along = meshMode.tab !== 'deform' || this.engine.playing || !meshMode.picked.size ? null : this.drag?.held.size ? new Map([...this.drag.held].map(([id, q]) => [id, q.f])) : takenAlong(this.shown, meshMode.picked, meshMode.reach, this.reachOf(net));
    for (let i = 0; i < Math.max(this.shown.length, this.pool.length); i++) {
      if (i >= this.shown.length || off) { if (this.pool[i]) hide(this.pool[i], true); continue; }
      const n = this.pool[i] ?? (this.pool[i] = this.dots.appendChild(svgEl('circle', 'fm-mesh-dot'))), p = this.shown[i];
      hide(n, false);
      put(n, p.sx, p.sy);
      n.setAttribute('r', onRing.has(p.id) ? r[0] : r[1]);
      cls(n, 'is-picked', meshMode.picked.has(p.id));
      cls(n, 'is-inner', !onRing.has(p.id));
      const f = along?.get(p.id) ?? 0, share = f > 0 && f < 1 ? `${Math.round(f * 100)}%` : '';
      if (n.style.getPropertyValue('--share') !== share) n.style.setProperty('--share', share);
      cls(n, 'is-along', !!share);
    }
  }

  /** The ground the influence of the picked points covers. */
  private drawReach(net: MeshNet, at: (x: number, y: number) => [number, number]): void {
    let d = '';
    if (meshMode.reach.on && meshMode.tab === 'deform' && !this.engine.playing) {
      const r = this.reachOf(net);
      for (const p of this.shown) if (meshMode.picked.has(p.id)) {
        for (let i = 0; i < 32; i++) { const a = (i * Math.PI) / 16, [x, y] = at(p.x + r * Math.cos(a), p.y + r * Math.sin(a)); d += `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`; }
        d += 'Z';
      }
    }
    if (this.reach.getAttribute('d') !== d) this.reach.setAttribute('d', d);
  }

  /** Round one picked point a ring to turn and size it, round several a box. */
  private drawFrame(at: (x: number, y: number) => [number, number]): void {
    const on = meshMode.tab === 'deform' && !this.engine.playing ? this.shown.filter((p) => meshMode.picked.has(p.id)) : [], one = on.length === 1 ? on[0] : null;
    hide(this.ring, !one); hide(this.sizeKnob, !one); hide(this.frame, on.length < 2); hide(this.turnKnob, !on.length);
    this.bounds = null;
    if (one) {
      const up = at(one.x, one.y - 10), base = Math.atan2(up[1] - one.sy, up[0] - one.sx) + (one.v[2] * Math.PI) / 180 + Math.atan2(one.sn, one.cs), r = Math.min(120, Math.max(16, RING * (1 + one.v[3])));
      put(this.ring, one.sx, one.sy);
      this.ring.setAttribute('r', r.toFixed(1));
      put(this.turnKnob, one.sx + Math.cos(base) * r, one.sy + Math.sin(base) * r);
      put(this.sizeKnob, one.sx + Math.cos(base + Math.PI / 2) * r, one.sy + Math.sin(base + Math.PI / 2) * r);
      return;
    }
    if (on.length < 2) return;
    const o = at(on[0].x, on[0].y), e = at(on[0].x + 100, on[0].y), pad = (PAD * 100) / (Math.hypot(e[0] - o[0], e[1] - o[1]) || 100);
    const b = { x0: Math.min(...on.map((p) => p.x)) - pad, y0: Math.min(...on.map((p) => p.y)) - pad, x1: Math.max(...on.map((p) => p.x)) + pad, y1: Math.max(...on.map((p) => p.y)) + pad };
    this.bounds = b;
    const k = AT.map(([x, y]) => at(b.x0 + (b.x1 - b.x0) * x, b.y0 + (b.y1 - b.y0) * y)), mid = at((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2);
    this.line.setAttribute('points', [0, 2, 4, 6].map((i) => k[i].map((n) => n.toFixed(1)).join(',')).join(' '));
    this.knobs.forEach((n, i) => { n.setAttribute('x', (k[i][0] - 4.5).toFixed(1)); n.setAttribute('y', (k[i][1] - 4.5).toFixed(1)); });
    const l = Math.hypot(k[1][0] - mid[0], k[1][1] - mid[1]) || 1, tx = k[1][0] + ((k[1][0] - mid[0]) / l) * KNOB, ty = k[1][1] + ((k[1][1] - mid[1]) / l) * KNOB;
    put(this.turnKnob, tx, ty);
    for (const [n, q] of [['x1', k[1][0]], ['y1', k[1][1]], ['x2', tx], ['y2', ty]] as const) this.arm.setAttribute(n, q.toFixed(1));
  }

  /** The outline being drawn, or the edge the next click draws, out to the pointer. */
  private drawGhost(): void {
    const c = this.target(), m = this.engine.movie, v = this.view, from = meshMode.tab === 'contour' ? this.shown.find((p) => p.id === meshMode.from) : undefined;
    let d = '';
    if (c && m && v && meshMode.draft) {
      const a = animate(c, this.engine.frame - c.start), rect = contentRect(c, m);
      this.above(m, c);
      meshMode.draft.forEach(([x, y], i) => { const [px, py] = this.place(a, m, rect, v, x, y); d += `${i ? 'L' : 'M'}${px.toFixed(1)} ${py.toFixed(1)}`; });
      setStagePost(null);
      if (d && this.pointer) d += `L${this.pointer[0].toFixed(1)} ${this.pointer[1].toFixed(1)}`;
      const first = this.draftAt(0);
      if (first) d += `M${(first[0] - 5).toFixed(1)} ${first[1].toFixed(1)}a5 5 0 1 0 10 0a5 5 0 1 0 -10 0`;
    } else if (from && this.pointer && !this.drag) d = `M${from.sx.toFixed(1)} ${from.sy.toFixed(1)}L${this.pointer[0].toFixed(1)} ${this.pointer[1].toFixed(1)}`;
    if (this.ghost.getAttribute('d') !== d) this.ghost.setAttribute('d', d);
  }

  private draftAt(i: number): [number, number] | null {
    const c = this.target(), m = this.engine.movie, v = this.view, p = meshMode.draft?.[i];
    if (!c || !m || !v || !p) return null;
    this.above(m, c);
    const at = this.place(animate(c, this.engine.frame - c.start), m, contentRect(c, m), v, p[0], p[1]);
    setStagePost(null);
    return at;
  }

  /** The lines under a place of the overlay, in Contour: one, or the two that cross there. */
  private linesAt(c: Content, x: number, y: number, touch: boolean): string[] {
    const net = c.mesh, p = net?.lines ? this.toLocal(x, y, c) : null;
    if (!net?.lines || !p) return [];
    const reach = (touch ? 14 : 6) * this.unit(c, x, y), b = outlineBox(net), out: string[] = [];
    if (p[0] < b.x - reach || p[0] > b.x + b.w + reach || p[1] < b.y - reach || p[1] > b.y + b.h + reach) return [];
    for (const up of [false, true]) {
      let best: string | null = null, bd = reach;
      for (const l of net.lines) { const d = !!l.up === up ? Math.abs(p[up ? 0 : 1] - l.at) : Infinity; if (d < bd) { bd = d; best = l.id; } }
      if (best) out.push(best);
    }
    return out;
  }

  /** What a click beside the points picks in Deform: every point of the line under it, or the four of the box round it. `d` draws it. */
  private boxAt(net: MeshNet, x: number, y: number): { ids: string[]; d: string } | null {
    const at = new Map(this.shown.map((p) => [p.id, p])), way = (ids: readonly string[]): string => ids.map((id, i) => { const p = at.get(id); return p ? `${i ? 'L' : 'M'}${p.sx.toFixed(1)} ${p.sy.toFixed(1)}` : ''; }).join('');
    if (!net.lines?.length) return null;
    let line: string[] = [], bd = 6;
    for (const e of fixedEdges(net)) {
      const a = at.get(e.a.id), b = at.get(e.b.id), level = Math.abs(e.a.y - e.b.y) < ON_LINE;
      // the sides of the box round it all are taken as lines are
      if (!a || !b || (e.ring !== LINE && !(net.whole && e.ring >= 0 && (level || Math.abs(e.a.x - e.b.x) < ON_LINE)))) continue;
      const dx = b.sx - a.sx, dy = b.sy - a.sy, l2 = dx * dx + dy * dy, t = l2 ? Math.min(1, Math.max(0, ((x - a.sx) * dx + (y - a.sy) * dy) / l2)) : 0, d = Math.hypot(x - a.sx - t * dx, y - a.sy - t * dy);
      if (d < bd) { bd = d; line = onLine(net, e.ring === LINE ? net.lines[e.at] : { id: '', at: level ? e.a.y : e.a.x, ...(level ? {} : { up: true as const }) }).map((p) => p.id); }
    }
    if (line.length) return { ids: line, d: way(line) };
    const box = boxesOf(net).find((ids) => insideRing(ids.map((id) => { const p = at.get(id); return { x: p?.sx ?? 0, y: p?.sy ?? 0 }; }), x, y));
    return box ? { ids: box, d: `${way(box)}Z` } : null;
  }

  /** Marks what a press at the pointer would take, and has the pointer say which way a line goes. */
  private drawOver(): void {
    const c = this.pointer && !this.drag && !this.engine.playing && !meshMode.draft ? this.target() : null, net = c?.mesh, [x, y] = this.pointer ?? [0, 0];
    let d = '', way = '';
    if (c && net?.lines) {
      const contour = meshMode.tab === 'contour', point = this.near(x, y, false, contour ? net : null);
      if (contour) {
        const on = point ? [] : this.linesAt(c, x, y, false), ups = on.map((id) => !!net.lines?.find((l) => l.id === id)?.up);
        way = ups.length > 1 ? 'is-cross' : ups.length ? (ups[0] ? 'is-upright' : 'is-level') : '';
      } else if (!point) d = this.boxAt(net, x, y)?.d ?? '';
    }
    for (const w of ['is-cross', 'is-upright', 'is-level']) cls(this.root, w, w === way);
    if (this.over.getAttribute('d') !== d) this.over.setAttribute('d', d);
  }

  /** The point nearest to a place of the overlay. In Contour (`own`) those of the lines are left out: there the lines are taken instead. */
  private near(x: number, y: number, touch: boolean, own: MeshNet | null = null): string | null {
    const no = new Set(own?.points.filter((p) => p.on).map((p) => p.id));
    let best: string | null = null, bd = touch ? REACH_TOUCH : REACH;
    for (const p of this.shown) { const d = no.has(p.id) ? Infinity : Math.hypot(p.sx - x, p.sy - y); if (d < bd) { bd = d; best = p.id; } }
    return best;
  }

  /**
   * A new net for the open block, with the points of its lines laid over it; the motion stays as it is, or as `base` has it:
   * the block before a gesture that changes the net many times. False when nothing came of it.
   */
  edit(fn: (net: MeshNet, c: Content) => MeshNet | null, tag?: string, base?: Content): boolean {
    const c = this.target(), made = c?.mesh && fn(c.mesh, c);
    if (!c || !made || made === c.mesh) return false;
    const net = layLines(made);
    if (!net) { toast(tf('A Mesh has room for {n} points.', { n: NET_MAX }), 'info'); return false; }
    this.engine.run('Edit Mesh', (mv) => updateFree(mv, c.id, (cc) => { const next = withNet(base ?? cc, net); return { ...cc, mesh: next.mesh, keys: next.keys }; }), tag);
    return true;
  }

  private closeRing(): void {
    const ring = meshMode.draft;
    meshMode.set({ draft: null });
    if (!ring || ring.length < 3) return;
    this.edit((net) => ({ ...ringsNet([ring]), ...goesOn(net) }));
    meshMode.pick([]);
  }

  private down(e: PointerEvent): void {
    const c = this.target(), v = this.view;
    if (!c || !v || !c.mesh || e.button !== 0 || this.drag) return;
    const [x, y] = stageLocal(e), p = this.toLocal(x, y, c), touch = e.pointerType === 'touch', node = e.target as SVGElement;
    if (!p) return;
    e.preventDefault();
    const point = this.near(x, y, touch, meshMode.tab === 'contour' ? c.mesh : null), take = (kind: Drag['kind'], more: Partial<Drag> = {}): void => {
      this.drag = { kind, id: c.id, pointer: e.pointerId, tag: `mesh-${Date.now()}`, at: [x, y], p, moved: false, held: new Map(), about: p, handle: -1, base: c, point, had: e.shiftKey ? meshMode.picked : new Set(), ...more };
      this.svg.setPointerCapture(e.pointerId);
    };
    if (meshMode.tab === 'contour') {
      if (meshMode.draft) {
        const first = this.draftAt(0);
        if (first && meshMode.draft.length > 2 && Math.hypot(first[0] - x, first[1] - y) < (touch ? REACH_TOUCH : REACH)) this.closeRing();
        else meshMode.set({ draft: [...meshMode.draft, p] });
        return;
      }
      const on = point ? [] : this.linesAt(c, x, y, touch);
      if (e.altKey && on.length === 1) { this.removeLines(new Set(on)); return; }
      if (point && e.altKey) { this.remove(new Set([point])); return; }
      const reach = 6 * this.unit(c, x, y), edge = !point && (e.ctrlKey || e.metaKey) ? edgeNear(c.mesh, p[0], p[1], reach * 1.5) : null;
      if (edge) { if (edge.ring < 0) this.edit((net) => dropEdge(net, edge.a.id, edge.b.id)); return; }
      if (on.length) {
        const had = meshMode.lines, all = on.every((id) => had.has(id)), from = meshMode.from;
        if (e.shiftKey) { meshMode.pickLines(all ? [...had].filter((id) => !on.includes(id)) : [...had, ...on]); return; }
        if (!all) meshMode.pickLines(on);
        // with an edge begun, a click on a crossing still draws it there
        if (from) meshMode.set({ from });
        take('line');
        return;
      }
      if (point) {
        // a click on a second point draws an edge to it; a drag moves the points at rest
        if (e.shiftKey) { this.toggle(point); return; }
        if (!meshMode.picked.has(point)) meshMode.pick([point]);
        take('rest');
        return;
      }
      if (meshMode.lines.size) { meshMode.pickLines([]); return; }
      const made = addPoint(c.mesh, p[0], p[1], reach), from = meshMode.from;
      if (!made) return;
      const drawn = from && !e.shiftKey ? addEdge(made.net, from, made.id) : null, tag = `mesh-${Date.now()}`;
      this.edit(() => drawn ?? made.net, tag);
      meshMode.pick([made.id]);
      meshMode.set({ from: made.id });
      // the new point goes with the pointer until it is let go
      take('rest', { point: made.id, base: this.target() ?? c, moved: true, tag });
      return;
    }
    if (this.engine.playing) return;
    const h = node.dataset.h, picked = this.shown.filter((q) => meshMode.picked.has(q.id)), b = this.bounds;
    const about: [number, number] = b ? [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2] : picked.length ? [picked[0].x, picked[0].y] : p;
    if (node === this.turnKnob) { take('turn', { about, held: this.hold() }); this.record(c); return; }
    if (node === this.sizeKnob) { take('size', { about, held: this.hold() }); this.record(c); return; }
    if (h !== undefined && b) {
      const i = Number(h), [ax, ay] = AT[(i + 4) % 8];
      take('size', { handle: i, about: e.altKey ? about : [b.x0 + (b.x1 - b.x0) * ax, b.y0 + (b.y1 - b.y0) * ay], held: this.hold() });
      this.record(c);
      return;
    }
    if (point) {
      if (e.shiftKey) { this.toggle(point); return; }
      if (!meshMode.picked.has(point)) meshMode.pick([point]);
      take('move', { held: this.hold() });
      this.record(c);
      return;
    }
    if (b && !e.shiftKey && p[0] > b.x0 && p[0] < b.x1 && p[1] > b.y0 && p[1] < b.y1) { take('move', { held: this.hold() }); this.record(c); return; }
    take('marquee');
  }

  /** How long one screen pixel is in the picture's space, at a place of the overlay. */
  private unit(c: Content, x: number, y: number): number {
    const q = this.toLocal(x + 10, y, c), o = this.toLocal(x, y, c);
    return q && o ? Math.hypot(q[0] - o[0], q[1] - o[1]) / 10 : 1;
  }

  private toggle(id: string): void { const s = new Set(meshMode.picked); if (!s.delete(id)) s.add(id); meshMode.pick(s); }

  /** How far the influence of the picked points goes, in the picture's space. */
  private reachOf(net: MeshNet): number { const b = outlineBox(net); return meshMode.reach.radius * Math.max(b.w, b.h); }

  /** The points a drag takes: the picked ones, and with Influence on those round them. */
  private hold(): Map<string, Held> {
    const net = this.target()?.mesh, along = net ? takenAlong(this.shown, meshMode.picked, meshMode.reach, this.reachOf(net)) : new Map<string, number>();
    return new Map(this.shown.flatMap((q): Array<[string, Held]> => { const f = meshMode.picked.has(q.id) ? 1 : along.get(q.id); return f ? [[q.id, { x: q.x, y: q.y, ox: q.v[0], oy: q.v[1], r: q.v[2], s: q.v[3], cs: q.cs, sn: q.sn, f }]] : []; }));
  }

  /** Where the held points go when each is taken by `to`, turned by `turn` degrees and sized `size` times, all as far as its share `f` says. */
  private static carried(held: ReadonlyMap<string, Held>, to: (x: number, y: number, f: number) => [number, number], turn = 0, size = 1): Map<string, PointTo> {
    const out = new Map<string, PointTo>();
    for (const [id, q] of held) {
      const [x, y] = to(q.x, q.y, q.f), dx = x - q.x, dy = y - q.y, k = q.cs * q.cs + q.sn * q.sn || 1;
      out.set(id, { x: q.ox + (q.cs * dx + q.sn * dy) / k, y: q.oy + (q.cs * dy - q.sn * dx) / k, r: q.r + turn * q.f, s: Math.max(-0.95, (1 + q.s) * (1 + (size - 1) * q.f) - 1) });
    }
    return out;
  }

  /** A turn of `deg` degrees and a size `size` about a place, by shares. */
  private static about(ax: number, ay: number, deg: number, size = 1): (x: number, y: number, f: number) => [number, number] {
    return (x, y, f) => { const a = (deg * f * Math.PI) / 180, k = 1 + (size - 1) * f, cs = Math.cos(a) * k, sn = Math.sin(a) * k; return [ax + cs * (x - ax) - sn * (y - ay), ay + sn * (x - ax) + cs * (y - ay)]; };
  }

  /** The picked points moved, turned or sized together from the card's numbers. */
  nudge(dx: number, dy: number, turn: number, size: number): void {
    const c = this.target(), held = this.hold(), b = this.bounds;
    if (!c || !held.size) return;
    const q = [...held.values()].find((p) => p.f === 1);
    if (!q) return;
    const go = MeshOverlay.about(b ? (b.x0 + b.x1) / 2 : q.x, b ? (b.y0 + b.y1) / 2 : q.y, turn, size);
    this.write(c, MeshOverlay.carried(held, (x, y, f) => { const [u, w] = go(x, y, f); return [u + dx * f, w + dy * f]; }, turn, size));
  }

  private write(c: Content, to: ReadonlyMap<string, PointTo>, tag?: string): void {
    const local = this.engine.frame - c.start;
    if (local < 0 || local >= c.duration) return;
    const ease = newKeyState().lastEase;
    this.engine.run('Mesh Keyframe', (mv) => updateFree(mv, c.id, (cc) => posePoints(laneOf(cc, 'mesh') ? cc : addLane(cc, 'mesh', local, mv.addKeyAtStart, ease), local, to, ease)), tag);
  }

  /** Perform mode: the drag plays the movie from the Playhead and records the points it holds. */
  private record(c: Content): void {
    const d = this.drag;
    if (!d || this.engine.mode !== 'perform' || !d.held.size) return;
    const parts: Array<'x' | 'y' | 'r' | 's'> = d.kind === 'turn' ? ['x', 'y', 'r'] : d.kind === 'size' ? ['x', 'y', 's'] : ['x', 'y'];
    d.rec = { rec: new Recorder('mesh', [...d.held.keys()].flatMap((id) => parts.map((q) => meshId(id, q)))), start: c.start, last: null };
    perform.setRecording(true);
    this.offWrap?.();
    this.offWrap = this.engine.on('wrap', () => {
      const { last } = this.engine.playSpan();
      this.engine.stop();
      queueMicrotask(() => this.engine.seek(last));
    });
    this.engine.play();
  }

  private sample(d: Drag): void {
    const r = d.rec;
    if (!r?.last) return;
    r.rec.add(this.engine.frame - r.start, r.last);
    this.commit(d, 0);
  }

  private commit(d: Drag, filtering: number): void {
    const take = d.rec?.rec.finish(filtering);
    if (take) this.engine.run('Perform Mesh', (mv) => updateFree(mv, d.id, (c) => applyTake(c, take, 'linear', roomFor(mv, d.id))), d.tag);
  }

  private move(e: PointerEvent): void {
    const [x, y] = stageLocal(e), d = this.drag;
    this.pointer = [x, y];
    if (!d) { this.drawGhost(); this.drawOver(); return; }
    if (e.pointerId !== d.pointer) return;
    const c = this.target();
    if (!c) return;
    if (!d.moved && Math.hypot(x - d.at[0], y - d.at[1]) < 3) return;
    d.moved = true;
    if (d.kind === 'marquee') { this.sweep(d, x, y); return; }
    const p = this.toLocal(x, y, c);
    if (!p) return;
    let dx = p[0] - d.p[0], dy = p[1] - d.p[1];
    if (e.shiftKey && (d.kind === 'move' || d.kind === 'rest' || d.kind === 'line')) { if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0; }
    if (d.kind === 'line') { this.edit(() => (d.base.mesh ? moveLines(d.base.mesh, meshMode.lines, dx, dy) : null), d.tag, d.base); return; }
    if (d.kind === 'rest') {
      const net = d.base.mesh, ids = meshMode.picked;
      if (net) this.edit(() => movePoints(net, new Map(net.points.filter((q) => ids.has(q.id)).map((q) => [q.id, [q.x + dx, q.y + dy] as const]))), d.tag, d.base);
      return;
    }
    const [ax, ay] = d.about;
    let to: Map<string, PointTo>;
    if (d.kind === 'turn') {
      let turn = ((Math.atan2(p[1] - ay, p[0] - ax) - Math.atan2(d.p[1] - ay, d.p[0] - ax)) * 180) / Math.PI;
      turn = ((turn + 540) % 360) - 180;
      if (e.shiftKey) turn = Math.round(turn / 15) * 15;
      to = MeshOverlay.carried(d.held, MeshOverlay.about(ax, ay, turn), turn);
    } else if (d.kind === 'size') {
      const [hx, hy] = d.handle < 0 ? [2, 2] : AT[d.handle], side = d.handle >= 0 && d.handle % 2 === 1;
      const kx = (p[0] - ax) / (d.p[0] - ax || 1e-6), ky = (p[1] - ay) / (d.p[1] - ay || 1e-6);
      const wide = (fx: number, fy: number) => (u: number, w: number, f: number): [number, number] => [ax + (u - ax) * (1 + (fx - 1) * f), ay + (w - ay) * (1 + (fy - 1) * f)];
      if (side) to = MeshOverlay.carried(d.held, wide(hx === 0.5 ? 1 : kx, hy === 0.5 ? 1 : ky));
      else if (e.shiftKey && d.handle >= 0) to = MeshOverlay.carried(d.held, wide(kx, ky));
      else { const k = Math.max(0.02, Math.hypot(p[0] - ax, p[1] - ay) / (Math.hypot(d.p[0] - ax, d.p[1] - ay) || 1)); to = MeshOverlay.carried(d.held, wide(k, k), 0, k); }
    } else to = MeshOverlay.carried(d.held, (u, w, f) => [u + dx * f, w + dy * f]);
    if (d.rec) {
      d.rec.last = Object.fromEntries([...to].flatMap(([id, q]) => [[meshId(id, 'x'), q.x], [meshId(id, 'y'), q.y], ...(d.kind === 'turn' ? [[meshId(id, 'r'), q.r ?? 0]] : []), ...(d.kind === 'size' ? [[meshId(id, 's'), q.s ?? 0]] : [])]));
      this.sample(d);
      return;
    }
    this.write(c, to, d.tag);
  }

  private sweep(d: Drag, x: number, y: number): void {
    const x0 = Math.min(x, d.at[0]), y0 = Math.min(y, d.at[1]), x1 = Math.max(x, d.at[0]), y1 = Math.max(y, d.at[1]);
    hide(this.band, false);
    for (const [n, q] of [['x', x0], ['y', y0], ['width', x1 - x0], ['height', y1 - y0]] as const) this.band.setAttribute(n, q.toFixed(1));
    meshMode.pick([...d.had, ...this.shown.filter((p) => p.sx >= x0 && p.sx <= x1 && p.sy >= y0 && p.sy <= y1).map((p) => p.id)]);
  }

  private up(e: PointerEvent): void {
    const d = this.drag;
    if (!d || e.pointerId !== d.pointer) return;
    this.drag = null;
    hide(this.band, true);
    if (d.rec) {
      this.offWrap?.();
      this.offWrap = null;
      if (d.rec.last) d.rec.rec.add(this.engine.frame - d.rec.start, d.rec.last);
      this.engine.stop();
      this.commit(d, perform.filtering);
      perform.setRecording(false);
    }
    this.engine.endGesture();
    if (e.type === 'pointerup' && !d.moved) {
      const net = this.target()?.mesh, box = net && (d.kind === 'marquee' || (d.kind === 'move' && !d.point)) ? this.boxAt(net, d.at[0], d.at[1]) : null;
      // a click on a box or a line picks its points, with Shift beside those picked before
      if (box) meshMode.pick(d.had.size && box.ids.every((id) => d.had.has(id)) ? [...d.had].filter((id) => !box.ids.includes(id)) : [...d.had, ...box.ids]);
      else if (d.kind === 'marquee' && !d.had.size) meshMode.pick([]);
      if (d.kind === 'line') {
        const from = meshMode.from, to = this.near(d.at[0], d.at[1], e.pointerType === 'touch');
        if (from && to) this.edit((n) => addEdge(n, from, to));
        if (from) meshMode.set({ from: null });
      } else if (d.kind === 'rest' && d.point) {
        const from = meshMode.from, to = d.point;
        if (from && from !== to) this.edit((net) => addEdge(net, from, to));
        meshMode.pick([to]);
        meshMode.set({ from: to });
      } else if (d.kind === 'move' && d.point && meshMode.picked.size > 1) meshMode.pick([d.point]);
    } else if ((d.kind === 'rest' || d.kind === 'line') && d.moved && d.point !== meshMode.from) meshMode.set({ from: null });
    try { this.svg.releasePointerCapture(e.pointerId); } catch { /* released */ }
  }

  remove(ids: ReadonlySet<string>): void {
    if (!this.edit((net) => dropPoints(net, ids)) && this.target()?.mesh?.points.some((p) => p.on && ids.has(p.id))) { toast('A point of a line goes with the line: take the line out in Contour.', 'info'); return; }
    if (meshMode.from && ids.has(meshMode.from)) meshMode.set({ from: null });
    meshMode.pick([...meshMode.picked].filter((id) => !ids.has(id)));
  }

  removeLines(ids: ReadonlySet<string>): void {
    this.edit((net) => dropLines(net, ids));
    meshMode.pickLines([...meshMode.lines].filter((id) => !ids.has(id)));
  }

  private key(e: KeyboardEvent): void {
    const c = this.view ? this.target() : null, t = e.target as HTMLElement | null;
    if (!c?.mesh || anyDialogOpen() || (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable))) return;
    const done = (): void => { e.preventDefault(); e.stopPropagation(); };
    if (e.key === 'Escape') {
      if (meshMode.draft) meshMode.set({ draft: null }); else if (meshMode.from) meshMode.set({ from: null }); else if (meshMode.picked.size || meshMode.lines.size) meshMode.pick([]); else return;
      done();
    } else if (e.key === 'Enter' && meshMode.draft) { this.closeRing(); done(); } else if ((e.key === 'Delete' || e.key === 'Backspace') && (meshMode.picked.size || meshMode.lines.size || meshMode.draft)) {
      if (meshMode.draft) meshMode.set({ draft: meshMode.draft.slice(0, -1) }); else if (meshMode.lines.size) this.removeLines(meshMode.lines); else this.remove(meshMode.picked);
      done();
    } else if (e.key.toLowerCase() === 'a' && (e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey) { meshMode.pick(c.mesh.points.map((p) => p.id)); done(); }
  }
}
