// Bones on the Stage: which block is being rigged or posed (set by the Action menu's Bones card), and the
// overlay that shows its skeleton. Rig mode draws bones (a click-drag from the last bone's tip, Alt for a new
// root) and selects them; Pose mode turns a bone by dragging it and writes a key at the Playhead (one undo step
// per drag); in Perform the drag plays the movie and records that bone's rotation. A Warp on the same block
// bends the skinned picture afterwards, so handles are shown through it (a drag ignores the Warp's bend).
import type { Engine } from '../engine/engine';
import type { View } from '../engine/render';
import * as keyOps from '../engine/key-ops';
import * as ops from '../engine/ops';
import { animate, kindSpec, laneOf, type Animated } from '../engine/keys';
import { applyTake, Recorder, roomFor } from '../engine/perform';
import { addBone, boneTip, nextBoneId, posedBones, segDist } from '../engine/bones';
import { chainOf, dragChannels, draggedPose, keyedPose, settled, wrap } from '../engine/bone-pose';
import { moveJoint, removeBone, setBind, setStrength, type BindAt } from '../engine/bone-rig';
import type { InkOf } from '../engine/ink';
import { postMatrix } from '../engine/transform';
import { contentRect, localToStage, setStagePost, stageToLocal, warpActive, warpPoint, type Rect } from '../engine/warp-draw';
import type { Bone, Content, Ease, Movie, Pose, Rig } from '../engine/types';
import { cameraMode } from './camera-view';
import { stageMovie } from './stage-world';
import { el, setText } from './dom';
import { dabbed, holdNow, howOf, mapsOf, reachNow, under, type Shown } from './bones-bind';
import { BonesCard } from './bones-card';
import { newKeyState } from './action-menu';
import { perform } from './perform-ui';
import '../styles/bones.css';
import { stageLocal } from './stage-nav';

export type BonesTool = 'rig' | 'pose' | 'weights';
type Listener = () => void;

const BONE_COLOR = 'formmorpheus.bones.color';

function readBoneColor(): string | null {
  try { const v = localStorage.getItem(BONE_COLOR); return v && /^#[0-9a-f]{6}$/i.test(v) ? v : null; } catch { return null; }
}

/** The Stage's bones state: null `id` when no block is being rigged. */
class BonesMode {
  id: string | null = null;
  tool: BonesTool = 'pose';
  selected: string | null = null;
  /** In Rig: a drag draws bones; off, it moves the joints there are. */
  draw = true;
  /** In Pose: a tip pulls the bones before it along; off, it turns its own bone alone. */
  pull = true;
  /** The weight brush: more or less of the bone, its radius in screen pixels and how much one dab gives. */
  brush = { sign: 1, size: 28, by: 0.35 };
  /** What is being bound in Binding: a drawing of the group, a shape of the Vector drawing, or all there is. */
  at: BindAt = {};
  /** The skeleton's colour on the Stage ('#rrggbb'), or null for the theme's accent; kept for the next session. */
  color: string | null = readBoneColor();
  private readonly subs = new Set<Listener>();

  private fire(): void { for (const fn of this.subs) fn(); }

  setColor(c: string | null): void {
    if (c === this.color) return;
    this.color = c;
    try { if (c) localStorage.setItem(BONE_COLOR, c); else localStorage.removeItem(BONE_COLOR); } catch { /* this session only */ }
    this.fire();
  }

  open(id: string | null): void {
    if (id === this.id) return;
    this.id = id;
    this.selected = null;
    this.at = {};
    this.fire();
  }

  bindTo(at: BindAt): void { if (at.part !== this.at.part || at.shape !== this.at.shape) { this.at = at; this.fire(); } }

  setTool(t: BonesTool): void { if (t !== this.tool) { this.tool = t; this.fire(); } }
  select(bone: string | null): void { if (bone !== this.selected) { this.selected = bone; this.fire(); } }
  set(change: Partial<Pick<BonesMode, 'draw' | 'pull' | 'brush'>>): void { Object.assign(this, change); this.fire(); }
  /** The block shown at rest: the one being rigged, so its joints lie on the picture they were drawn on. */
  get restId(): string | null { return this.tool === 'rig' ? this.id : null; }
  onChange(fn: Listener): void { this.subs.add(fn); }
}

export const bonesMode = new BonesMode();

const SVG = 'http://www.w3.org/2000/svg';
const MIN_BONE = 6;

function svgEl<K extends keyof SVGElementTagNameMap>(tag: K, cls: string): SVGElementTagNameMap[K] {
  const n = document.createElementNS(SVG, tag);
  n.setAttribute('class', cls);
  return n;
}

function setHide(node: Element, hidden: boolean): void {
  if (node.hasAttribute('hidden') !== hidden) node.toggleAttribute('hidden', hidden);
}

function setCls(node: Element, cls: string, on: boolean): void {
  if (node.classList.contains(cls) !== on) node.classList.toggle(cls, on);
}

/** One bone's pieces on the overlay: its shape, and above every bone's shape its joint and tip. */
interface Piece { g: SVGGElement; ends: SVGGElement; shape: SVGPolygonElement; tip: SVGCircleElement; joint: SVGCircleElement }

/** What a pose drag does to its bone: turns it, brings its tip to the pointer with the bones before it, moves it, or makes it longer. */
type How = 'turn' | 'reach' | 'move' | 'long';
type Drag =
  | { kind: 'pose'; how: How; id: string; bone: string; /** From the pointer to what is dragged when the press began: degrees for a turn, else pixels. */ off: [number, number]; tag: string; pointer: number; rec?: { rec: Recorder; start: number; last: Pose | null } }
  | { kind: 'draw'; id: string; parent: string | undefined; from: [number, number]; pointer: number }
  | { kind: 'joint'; id: string; bone: string; part: 'head' | 'tip' | 'body'; base: Content; at: [number, number]; tag: string; pointer: number }
  | { kind: 'paint'; id: string; bone: string; last: [number, number] | null; sign: number; tag: string; pointer: number }
  /** `unit`: how far the bone reaches at 100 %; `off`: from the pointer to the edge when the press began. */
  | { kind: 'edge'; id: string; bone: string; unit: number; off: number; tag: string; pointer: number };

/** Weight colour: blue at 0 through green to red at 1 (opaque; the canvas itself is translucent). */
function heat(w: number): string {
  return `hsl(${Math.round(240 * (1 - Math.min(1, Math.max(0, w))))} 85% 50%)`;
}

/** Colour steps of the weights overlay: each step is filled as one path. */
const HEAT_STEPS = 48;
const HEAT = Array.from({ length: HEAT_STEPS }, (_, i) => heat(i / (HEAT_STEPS - 1)));
/** Screen size of one overlay cell (CSS pixels) and the most cells it draws. */
const FINE_PX = 5;
const FINE_MAX = 40000;

export class BonesOverlay {
  readonly root: HTMLElement;
  private readonly svg: SVGSVGElement;
  private readonly hit: SVGRectElement;
  private readonly ghost: SVGLineElement;
  private readonly shapes = svgEl('g', 'fm-bones-shapes');
  private readonly fan: SVGPolygonElement;
  private readonly ground: SVGLineElement;
  private readonly ring: SVGCircleElement;
  /** The two sides of the light area round the selected bone, to pull it wider or narrower. */
  private readonly edges = [svgEl('circle', 'fm-bones-edge'), svgEl('circle', 'fm-bones-edge')];
  private readonly wt: HTMLCanvasElement;
  private readonly pieces: Piece[] = [];
  private drag: Drag | null = null;
  private view: View | null = null;
  private offWrap: (() => void) | null = null;
  private box = '';
  private cw = 0;
  private ch = 0;
  private readonly pt = [0, 0];
  private readonly card: BonesCard;
  private readonly panel: HTMLElement;
  /** The weights overlay's fine grid, reused between draws: screen x, y and weight per point, and the cells by colour step. */
  private fx = new Float32Array(0);
  private fy = new Float32Array(0);
  private fw = new Float32Array(0);
  private readonly steps: number[][] = Array.from({ length: HEAT_STEPS }, () => []);

  constructor(host: HTMLElement, private readonly engine: Engine, private readonly ink: InkOf | null = null) {
    this.root = el('<div class="fm-bones-ov" hidden><canvas class="fm-bones-wt" aria-hidden="true"></canvas><svg class="fm-bones-svg" aria-label="Bones"></svg></div>');
    this.svg = this.root.querySelector('svg') as unknown as SVGSVGElement;
    this.wt = this.root.querySelector('canvas') as HTMLCanvasElement;
    this.hit = svgEl('rect', 'fm-bones-hit');
    this.ghost = svgEl('line', 'fm-bones-ghost');
    this.ghost.setAttribute('hidden', '');
    this.fan = svgEl('polygon', 'fm-bones-fan');
    this.ground = svgEl('line', 'fm-bones-ground');
    this.ring = svgEl('circle', 'fm-bones-ring');
    this.svg.append(this.hit, this.ground, this.fan, this.shapes, this.ghost, ...this.edges, this.ring);
    this.edges.forEach((e) => { e.setAttribute('r', '5'); setHide(e, true); });
    this.svg.addEventListener('pointermove', (e) => this.hover(e));
    this.svg.addEventListener('pointerleave', () => setHide(this.ring, true));
    // the card lives on the Stage, not in the Action menu: that menu closes on any outside press, and the tools must stay at hand
    const panel = el(`<div class="fm-bones-panel" role="group" aria-label="Bones"><div class="fm-ka-title"><span class="fm-ka-tico">${kindSpec('bones').icon}</span><span></span></div></div>`);
    setText(panel.querySelector('.fm-ka-title span:last-child'), 'Bones');
    this.card = new BonesCard(engine, ink, () => bonesMode.open(null));
    panel.appendChild(this.card.root);
    // the card sits on the Stage itself, not in the space that turns with a rotated view
    (host.parentElement ?? host).appendChild(panel);
    this.panel = panel;
    this.carry(panel.querySelector('.fm-ka-title') as HTMLElement);
    host.appendChild(this.root);
    this.svg.addEventListener('pointerdown', (e) => this.down(e));
    this.svg.addEventListener('pointermove', (e) => this.move(e));
    this.svg.addEventListener('pointerup', (e) => this.up(e));
    this.svg.addEventListener('pointercancel', (e) => this.up(e));
    // capture lost w/o a pointerup (the window lost focus): end the drag or take like a lift
    this.svg.addEventListener('lostpointercapture', (e) => this.up(e));
    window.addEventListener('keydown', (e) => this.key(e), true);
    // the skeleton's colour, for a drawing in the accent's own colour (the Bones card sets it)
    const tint = (): void => {
      const want = bonesMode.color ?? '';
      if (this.root.style.getPropertyValue('--fm-bone') !== want) {
        if (want) this.root.style.setProperty('--fm-bone', want); else this.root.style.removeProperty('--fm-bone');
      }
    };
    tint();
    bonesMode.onChange(tint);
    engine.on('selection', () => {
      const sel = engine.selected;
      if (bonesMode.id && !(sel.length === 1 && sel[0].id === bonesMode.id)) bonesMode.open(null);
    });
    engine.on('mode', (m) => { if (m === 'compose') bonesMode.open(null); });
    engine.on('time', () => { const d = this.drag; if (d?.kind === 'pose' && d.rec && d.rec.last !== null && engine.playing) this.sample(d); });
  }

  get dragging(): boolean { return !!this.drag; }

  /** The card is carried by its title, so it can lie clear of the picture; its styles keep it on the Stage. */
  private carry(title: HTMLElement): void {
    let from: { id: number; dx: number; dy: number } | null = null;
    title.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      const r = this.panel.getBoundingClientRect();
      from = { id: e.pointerId, dx: e.clientX - r.left, dy: e.clientY - r.top };
      title.setPointerCapture(e.pointerId);
      e.preventDefault();
    });
    title.addEventListener('pointermove', (e) => {
      const on = this.panel.offsetParent;
      if (!from || e.pointerId !== from.id || !on) return;
      const r = on.getBoundingClientRect();
      this.panel.style.setProperty('--fm-bc-x', `${Math.round(e.clientX - from.dx - r.left)}px`);
      this.panel.style.setProperty('--fm-bc-y', `${Math.round(e.clientY - from.dy - r.top)}px`);
    });
    const drop = (e: PointerEvent): void => { if (from?.id === e.pointerId) from = null; };
    title.addEventListener('pointerup', drop);
    title.addEventListener('pointercancel', drop);
  }

  private piece(i: number): Piece {
    while (this.pieces.length <= i) {
      const g = svgEl('g', 'fm-bone'), ends = svgEl('g', 'fm-bone');
      const shape = svgEl('polygon', 'fm-bone-shape');
      const joint = svgEl('circle', 'fm-bone-joint');
      const tip = svgEl('circle', 'fm-bone-tip');
      joint.setAttribute('r', '4');
      tip.setAttribute('r', '5.5');
      const n = this.pieces.length;
      shape.setAttribute('data-i', String(n));
      joint.setAttribute('data-i', String(n));
      tip.setAttribute('data-i', String(n));
      g.append(shape);
      ends.append(joint, tip);
      this.shapes.append(g);
      this.svg.insertBefore(ends, this.ghost);
      this.pieces.push({ g, ends, shape, tip, joint });
    }
    return this.pieces[i];
  }

  /** Content-space point (before any Warp) to overlay coordinates. */
  private place(a: Animated, m: { width: number; height: number }, rect: Rect, v: View, x: number, y: number): [number, number] {
    const o = this.pt;
    if (warpActive(a)) warpPoint(a, rect, (x - rect.x) / rect.w, (y - rect.y) / rect.h, o);
    else { o[0] = x; o[1] = y; }
    localToStage(a, m.width, m.height, o[0], o[1], o);
    return [v.ox + o[0] * v.scale, v.oy + o[1] * v.scale];
  }

  /** Place the overlay for this draw; true when it is showing (the move box stays hidden then). */
  sync(view: View | null, sel: Content[]): boolean {
    const m = this.engine.movie;
    const c = sel.length === 1 ? sel[0] : null;
    if (!m || !view || !c || bonesMode.id !== c.id || this.engine.mode === 'compose') {
      setHide(this.root, true);
      setHide(this.panel, true);
      this.view = null;
      return false;
    }
    this.view = view;
    setHide(this.root, false);
    setHide(this.panel, false);
    const box = `0 0 ${view.width} ${view.height}`;
    if (box !== this.box) {
      this.svg.setAttribute('viewBox', box);
      this.hit.setAttribute('width', String(view.width));
      this.hit.setAttribute('height', String(view.height));
      this.box = box;
    }
    const rig = c.rig;
    this.card.sync(c, laneOf(c, 'bones'));
    const rigging = bonesMode.tool === 'rig', weighing = bonesMode.tool === 'weights';
    setCls(this.root, 'is-rig', rigging);
    setCls(this.root, 'is-draw', rigging && bonesMode.draw);
    setCls(this.root, 'is-weights', weighing);
    const local = this.engine.frame - c.start;
    const a = animate(c, local);
    // the rest skeleton while rigging, so new bones land where the picture was drawn
    const rot = rigging ? null : a.bones;
    const rect = contentRect(c, m);
    this.above(m, c);
    const posed = rig ? posedBones(rig, rot) : [];
    for (let i = 0; i < Math.max(posed.length, this.pieces.length); i++) {
      if (i >= posed.length) { setHide(this.pieces[i].g, true); setHide(this.pieces[i].ends, true); continue; }
      const p = this.piece(i);
      setHide(p.g, false);
      setHide(p.ends, false);
      const [hx, hy] = this.place(a, m, rect, view, posed[i].head[0], posed[i].head[1]);
      const [tx, ty] = this.place(a, m, rect, view, posed[i].tip[0], posed[i].tip[1]);
      const dx = tx - hx, dy = ty - hy, len = Math.hypot(dx, dy) || 1;
      const wd = Math.min(9, Math.max(3, len * 0.16));
      const nx = (-dy / len) * wd, ny = (dx / len) * wd;
      const bx = hx + dx * 0.2, by = hy + dy * 0.2;
      p.shape.setAttribute('points', `${hx.toFixed(1)},${hy.toFixed(1)} ${(bx + nx).toFixed(1)},${(by + ny).toFixed(1)} ${tx.toFixed(1)},${ty.toFixed(1)} ${(bx - nx).toFixed(1)},${(by - ny).toFixed(1)}`);
      p.joint.setAttribute('cx', hx.toFixed(1)); p.joint.setAttribute('cy', hy.toFixed(1));
      p.tip.setAttribute('cx', tx.toFixed(1)); p.tip.setAttribute('cy', ty.toFixed(1));
      const b = rig!.bones[i], up = b.parent === undefined ? -1 : rig!.bones.findIndex((x) => x.id === b.parent);
      setCls(p.g, 'is-selected', b.id === bonesMode.selected);
      // a joint of its own can be taken: a bone's first joint, or one that does not sit on its parent's tip
      setCls(p.ends, 'is-loose', up < 0 || Math.hypot(posed[i].head[0] - posed[up].tip[0], posed[i].head[1] - posed[up].tip[1]) * view.scale > 5);
    }
    this.marks(c, a, rot, rect, view);
    this.paintWeights(c, a, rot, rect, view);
    setStagePost(null);
    return true;
  }

  /** What goes with the selected bone: how far it may turn, how far it reaches into the picture, and what it reaches for. */
  private marks(c: Content, a: Animated, pose: Pose | null, rect: Rect, view: View): void {
    const m = this.engine.movie, rig = c.rig, b = rig?.bones.find((x) => x.id === bonesMode.selected), i = b && rig ? rig.bones.indexOf(b) : -1;
    const at = (x: number, y: number): string => { const [px, py] = this.place(a, m as Movie, rect, view, x, y); return `${px.toFixed(1)},${py.toFixed(1)}`; };
    const p = rig && b ? posedBones(rig, pose)[i] : null;
    const turns = !!b && !!p && !!m && bonesMode.tool === 'pose' && (b.min !== undefined || b.max !== undefined);
    setHide(this.fan, !turns);
    if (turns && b && p) {
      const zero = p.angle - (pose?.[b.id] ?? 0), lo = b.min ?? -180, hi = b.max ?? 180, r = b.length * 0.7, n = 24, pts = [at(p.head[0], p.head[1])];
      for (let k = 0; k <= n; k++) { const t = ((zero + lo + ((hi - lo) * k) / n) * Math.PI) / 180; pts.push(at(p.head[0] + Math.cos(t) * r, p.head[1] + Math.sin(t) * r)); }
      this.fan.setAttribute('points', pts.join(' '));
    }
    const local = this.engine.frame - c.start;
    const wide = !!b && !!p && !!m && !!rig && bonesMode.tool === 'weights' && b.strength !== 0 && howOf(c, holdNow(c, m, local, this.ink, null), bonesMode.at) !== 'rigid';
    setHide(this.ground, !wide);
    this.edges.forEach((e) => setHide(e, !wide));
    if (wide && b && p && rig && m) {
      const reach = reachNow(c, m, local, this.ink, i, bonesMode.at);
      const [x1, y1] = at(p.head[0], p.head[1]).split(',').map(Number), [x2, y2] = at(p.tip[0], p.tip[1]).split(',').map(Number);
      this.ground.setAttribute('x1', String(x1)); this.ground.setAttribute('y1', String(y1)); this.ground.setAttribute('x2', String(x2)); this.ground.setAttribute('y2', String(y2));
      const far = reach * view.scale * Math.abs(a.scaleX), l = Math.hypot(x2 - x1, y2 - y1) || 1, nx = (-(y2 - y1) / l) * far, ny = ((x2 - x1) / l) * far;
      this.ground.setAttribute('stroke-width', (2 * far).toFixed(1));
      this.edges.forEach((e, k) => { const s = k ? -1 : 1; e.setAttribute('cx', ((x1 + x2) / 2 + nx * s).toFixed(1)); e.setAttribute('cy', ((y1 + y2) / 2 + ny * s).toFixed(1)); });
    }
    if (bonesMode.tool !== 'weights') setHide(this.ring, true);
  }

  /** What the bones move, tinted by the selected bone's weights (blue none, red full), following the pose. */
  private paintWeights(c: Content, a: Animated, rot: Record<string, number> | null, rect: Rect, view: View): void {
    const m = this.engine.movie;
    const on = bonesMode.tool === 'weights' && !!c.rig && !!m;
    setHide(this.wt, !on);
    if (!on || !c.rig || !m) return;
    const dpr = window.devicePixelRatio || 1;
    const pw = Math.round(view.width * dpr), ph = Math.round(view.height * dpr);
    if (this.cw !== pw || this.ch !== ph) { this.wt.width = pw; this.wt.height = ph; this.cw = pw; this.ch = ph; }
    const ctx = this.wt.getContext('2d') as CanvasRenderingContext2D;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, view.width, view.height);
    const bi = Math.max(0, c.rig.bones.findIndex((b) => b.id === bonesMode.selected));
    const maps = mapsOf(c, m, this.engine.frame - c.start, this.ink, bi, bonesMode.at, rot), dots = maps.filter((x) => x.points);
    // meshes are tinted at half strength, points and lines at full
    setCls(this.wt, 'is-points', dots.length > 0);
    for (const x of maps.reverse()) if (x.mesh) this.tint(ctx, x.mesh, a, m, rect, view);
    if (!dots.length) return;
    if (dots.length < maps.length) { ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = 'destination-in'; ctx.globalAlpha = 0.5; ctx.fillRect(0, 0, pw, ph); ctx.restore(); }
    for (const x of dots.reverse()) if (x.points) this.dots(ctx, x.points, a, m, rect, view);
  }

  /** The points of a drawing's shapes and the lines between them, each in the colour of its weight. */
  private dots(ctx: CanvasRenderingContext2D, { q, ends }: NonNullable<Shown['points']>, a: Animated, m: Movie, rect: Rect, view: View): void {
    const n = q.length / 5, at = Array.from({ length: n }, (_, i) => this.place(a, m, rect, view, q[i * 5], q[i * 5 + 1]));
    ctx.lineCap = 'round';
    ctx.lineWidth = 5;
    ctx.globalAlpha = 0.45;
    let from = 0;
    for (const e of ends) {
      const to = Math.abs(e), last = e < 0 ? to : to - 1;
      for (let i = from; i < last; i++) {
        const j = i + 1 < to ? i + 1 : from;
        ctx.strokeStyle = heat((q[i * 5 + 4] + q[j * 5 + 4]) / 2);
        ctx.beginPath(); ctx.moveTo(at[i][0], at[i][1]); ctx.lineTo(at[j][0], at[j][1]); ctx.stroke();
      }
      from = to;
    }
    ctx.globalAlpha = 1;
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgb(0 0 0 / 45%)';
    for (let i = 0; i < n; i++) {
      ctx.beginPath();
      ctx.arc(at[i][0], at[i][1], 3, 0, Math.PI * 2);
      ctx.fillStyle = heat(q[i * 5 + 4]);
      ctx.fill();
      ctx.stroke();
    }
  }

  /** A mesh in the colours of its weights, over what is drawn and nothing else. */
  private tint(ctx: CanvasRenderingContext2D, { skin, pts, weight, on, lines }: NonNullable<Shown['mesh']>, a: Animated, m: Movie, rect: Rect, view: View): void {
    const { cols, rows } = skin, end = skin.rx.length - 1, rw = skin.rx[end] - skin.rx[0], rh = skin.ry[end] - skin.ry[0];
    // each skin cell is split into k x k overlay cells, placed on the skin's own two triangles, so the tint is smooth at any zoom
    let lo = Infinity, hi = -Infinity, top = Infinity, bot = -Infinity;
    for (let v = 0; v < skin.rx.length; v++) {
      const [x, y] = this.place(a, m, rect, view, pts[v * 2], pts[v * 2 + 1]);
      if (x < lo) lo = x; if (x > hi) hi = x; if (y < top) top = y; if (y > bot) bot = y;
    }
    const cellPx = Math.max((hi - lo) / cols, (bot - top) / rows);
    let k = Math.min(16, Math.max(1, Math.ceil(cellPx / FINE_PX)));
    while (k > 1 && cols * rows * k * k > FINE_MAX) k--;
    const fc = cols * k, fr = rows * k, n = (fc + 1) * (fr + 1);
    if (this.fx.length < n) { this.fx = new Float32Array(n); this.fy = new Float32Array(n); this.fw = new Float32Array(n); }
    const fx = this.fx, fy = this.fy, fw = this.fw;
    for (let J = 0; J <= fr; J++) {
      const j = Math.min(rows - 1, Math.floor(J / k)), v = J / k - j;
      for (let I = 0; I <= fc; I++) {
        const i = Math.min(cols - 1, Math.floor(I / k)), u = I / k - i;
        const p0 = j * (cols + 1) + i, p1 = p0 + 1, p2 = p0 + cols + 1, p3 = p2 + 1;
        // the triangles boneQuads draws: (top-left, top-right, bottom-left) and (top-right, bottom-right, bottom-left)
        let o: number, e1: number, e2: number, s: number, t: number;
        if (u + v <= 1) { o = p0; e1 = p1; e2 = p2; s = u; t = v; } else { o = p3; e1 = p2; e2 = p1; s = 1 - u; t = 1 - v; }
        const x = pts[o * 2] + s * (pts[e1 * 2] - pts[o * 2]) + t * (pts[e2 * 2] - pts[o * 2]);
        const y = pts[o * 2 + 1] + s * (pts[e1 * 2 + 1] - pts[o * 2 + 1]) + t * (pts[e2 * 2 + 1] - pts[o * 2 + 1]);
        const wo = weight(o);
        const f = J * (fc + 1) + I;
        const [qx, qy] = this.place(a, m, rect, view, x, y);
        fx[f] = qx; fy[f] = qy;
        fw[f] = wo + s * (weight(e1) - wo) + t * (weight(e2) - wo);
      }
    }
    const steps = this.steps;
    for (const s of steps) s.length = 0;
    for (let J = 0; J < fr; J++) {
      for (let I = 0; I < fc; I++) {
        if (skin.on && !skin.on[Math.floor(J / k) * cols + Math.floor(I / k)]) continue;
        if (on && !on(skin.rx[0] + ((I + 0.5) / fc) * rw, skin.ry[0] + ((J + 0.5) / fr) * rh)) continue;
        const f = J * (fc + 1) + I, g = f + fc + 1;
        const wq = (fw[f] + fw[f + 1] + fw[g] + fw[g + 1]) / 4;
        steps[Math.min(HEAT_STEPS - 1, Math.max(0, Math.round(wq * (HEAT_STEPS - 1))))].push(f);
      }
    }
    ctx.lineWidth = 0.75;
    ctx.lineJoin = 'round';
    for (let h = 0; h < HEAT_STEPS; h++) {
      const list = steps[h];
      if (!list.length) continue;
      ctx.beginPath();
      for (const f of list) {
        const g = f + fc + 1;
        ctx.moveTo(fx[f], fy[f]); ctx.lineTo(fx[f + 1], fy[f + 1]); ctx.lineTo(fx[g + 1], fy[g + 1]); ctx.lineTo(fx[g], fy[g]);
        ctx.closePath();
      }
      ctx.fillStyle = HEAT[h];
      ctx.strokeStyle = HEAT[h];
      ctx.fill();
      ctx.stroke();
    }
    if (!lines || cellPx < 4) return;
    // the polygons themselves, where the binding is about them
    const p = Array.from({ length: skin.rx.length }, (_, v) => { const [x, y] = this.place(a, m, rect, view, pts[v * 2], pts[v * 2 + 1]); return [x, y] as const; });
    ctx.beginPath();
    for (let c = 0; c < cols * rows; c++) {
      if (skin.on && !skin.on[c]) continue;
      const o = c + Math.floor(c / cols), r = o + 1, d = o + cols + 1, e = d + 1;
      ctx.moveTo(...p[r]); ctx.lineTo(...p[o]); ctx.lineTo(...p[d]); ctx.lineTo(...p[r]); ctx.lineTo(...p[e]); ctx.lineTo(...p[d]);
    }
    ctx.strokeStyle = 'rgb(0 0 0 / 70%)';
    ctx.lineWidth = 0.75;
    ctx.stroke();
  }

  private target(): Content | null {
    const sel = this.engine.selected;
    return bonesMode.id && sel.length === 1 && sel[0].id === bonesMode.id ? sel[0] : null;
  }

  /** Pointer to content space (before any Warp), using the block's current move / scale / rotation. */
  private toLocal(e: PointerEvent, c: Content): [number, number] | null {
    const m = this.engine.movie, v = this.view;
    if (!m || !v) return null;
    const [lx, ly] = stageLocal(e);
    const sx = (lx - v.ox) / v.scale, sy = (ly - v.oy) / v.scale;
    const out = [0, 0];
    this.above(m, c);
    stageToLocal(animate(c, this.engine.frame - c.start), m.width, m.height, sx, sy, out);
    setStagePost(null);
    return [out[0], out[1]];
  }

  /** What lies above the block's own move while the overlay is laid out: its parents, its group and the camera. */
  private above(m: Movie, c: Content): void { setStagePost(postMatrix(stageMovie(m, cameraMode.on), c, this.engine.frame, false, 0)); }

  /** The brush's ring under the pointer, in Weights. */
  private hover(e: PointerEvent): void {
    const on = bonesMode.tool === 'weights' && !!this.view && !!this.target()?.rig && !!bonesMode.selected;
    setHide(this.ring, !on);
    if (!on) return;
    const [x, y] = stageLocal(e);
    this.ring.setAttribute('cx', x.toFixed(1)); this.ring.setAttribute('cy', y.toFixed(1)); this.ring.setAttribute('r', String(bonesMode.brush.size));
  }

  /** Moves the joint a drag holds. */
  private pullJoint(d: Extract<Drag, { kind: 'joint' }>, p: [number, number]): void {
    const by: [number, number] = d.part === 'body' ? [p[0] - d.at[0], p[1] - d.at[1]] : [p[0] + d.at[0], p[1] + d.at[1]];
    const next = moveJoint(d.base, d.bone, d.part, by[0], by[1]);
    this.engine.run('Move Bone', (mv) => ops.updateContent(mv, d.id, (c) => ({ ...c, rig: next.rig })), d.tag);
  }

  /** One dab of the weight brush, on the picture as it is posed. */
  private dab(d: Extract<Drag, { kind: 'paint' }>, c: Content, p: [number, number]): void {
    const m = this.engine.movie, v = this.view, rig = c.rig;
    if (!m || !v || !rig) return;
    const a = animate(c, this.engine.frame - c.start), r = bonesMode.brush.size / (v.scale * Math.max(1e-6, Math.abs(a.scaleX)));
    // the next dab a third of the brush on, so a slow and a fast stroke give the same
    if (d.last && Math.hypot(p[0] - d.last[0], p[1] - d.last[1]) < r / 3) return;
    d.last = p;
    const local = this.engine.frame - c.start;
    this.engine.run('Paint Weights', (mv) => ops.updateContent(mv, d.id, (cc) => dabbed(cc, m, local, this.ink, bonesMode.at, d.bone, p[0], p[1], r, bonesMode.brush.by * d.sign)), d.tag);
  }

  /** The edge of the light area round a bone pulled out or in: how far the bone reaches. */
  private pullEdge(d: Extract<Drag, { kind: 'edge' }>, c: Content, p: [number, number]): void {
    const rig = c.rig, i = rig ? rig.bones.findIndex((b) => b.id === d.bone) : -1;
    if (!rig || i < 0) return;
    const q = posedBones(rig, animate(c, this.engine.frame - c.start).bones)[i], dx = q.tip[0] - q.head[0], dy = q.tip[1] - q.head[1];
    const t = Math.min(1, Math.max(0, ((p[0] - q.head[0]) * dx + (p[1] - q.head[1]) * dy) / (dx * dx + dy * dy || 1)));
    const v = Math.round(Math.min(4, Math.max(0.05, (Math.hypot(p[0] - q.head[0] - dx * t, p[1] - q.head[1] - dy * t) + d.off) / d.unit)) * 100) / 100;
    this.engine.run('Strength Area', (mv) => ops.updateContent(mv, d.id, (cc) => setStrength(cc, d.bone, v)), d.tag);
  }

  /** The posed bone nearest to a point of the block's own space, within `reach` of it. */
  private boneNear(c: Content, p: [number, number], reach: number): Bone | undefined {
    let best: Bone | undefined, bd = reach;
    if (c.rig) posedBones(c.rig, animate(c, this.engine.frame - c.start).bones).forEach((q, i) => {
      const d = segDist(p[0], p[1], q.head[0], q.head[1], q.tip[0], q.tip[1]);
      if (d < bd) { bd = d; best = c.rig?.bones[i]; }
    });
    return best;
  }

  private down(e: PointerEvent): void {
    const c = this.target();
    if (!c || e.button !== 0 || this.drag) return;
    const node = e.target as Element;
    const bi = node.hasAttribute('data-i') ? Number(node.getAttribute('data-i')) : -1;
    const bone = bi >= 0 ? c.rig?.bones[bi] : undefined;
    const onTip = !!bone && node.classList.contains('fm-bone-tip'), onJoint = !!bone && node.classList.contains('fm-bone-joint');
    const take = (d: Drag): void => { this.drag = d; node.setPointerCapture(e.pointerId); e.preventDefault(); };
    if (bonesMode.tool === 'weights') {
      const m = this.engine.movie, local = this.engine.frame - c.start;
      if (!m || !c.rig) return;
      const hold = holdNow(c, m, local, this.ink), rigid = howOf(c, hold, bonesMode.at) === 'rigid';
      const p = this.toLocal(e, c), b = c.rig.bones.find((x) => x.id === bonesMode.selected), v = this.view, other = e.ctrlKey || e.metaKey;
      const px = v ? 1 / (v.scale * Math.max(1e-6, Math.abs(animate(c, local).scaleX))) : 1;
      // with a drawing that goes with one bone, a click on a bone, or close beside one, says which
      const give = rigid && (!!bonesMode.at.part || !!bonesMode.at.shape || !hold);
      const at = bone ?? (give && p && !other ? this.boneNear(c, p, (e.pointerType === 'touch' ? 14 : 8) * px) : undefined);
      if (at) {
        if (give) this.engine.run('Binding', (mv) => ops.updateContent(mv, c.id, (cc) => setBind(cc, bonesMode.at, (b) => ({ ...b, how: 'rigid', bone: at.id }))));
        bonesMode.select(at.id);
        e.preventDefault();
        return;
      }
      if (!p || !v) return;
      if (rigid || other) {
        const on = under(c, m, local, this.ink, p[0], p[1], 4 * px);
        if (on || other) bonesMode.bindTo(on ?? {});
        e.preventDefault();
        return;
      }
      if (!b) return;
      if (node.classList.contains('fm-bones-edge')) {
        const i = c.rig.bones.indexOf(b), unit = reachNow(c, m, local, this.ink, i, bonesMode.at) / Math.min(6, Math.max(0.05, b.strength ?? 1));
        const q = posedBones(c.rig, animate(c, local).bones)[i], mx = (q.head[0] + q.tip[0]) / 2, my = (q.head[1] + q.tip[1]) / 2;
        take({ kind: 'edge', id: c.id, bone: b.id, unit, off: unit * Math.min(6, Math.max(0.05, b.strength ?? 1)) - Math.hypot(p[0] - mx, p[1] - my), tag: `reach-${Date.now()}`, pointer: e.pointerId });
        return;
      }
      const d: Drag = { kind: 'paint', id: c.id, bone: b.id, last: null, sign: e.altKey ? -bonesMode.brush.sign : bonesMode.brush.sign, tag: `weights-${Date.now()}`, pointer: e.pointerId };
      take(d);
      this.dab(d, c, p);
      return;
    }
    if (bonesMode.tool === 'rig' && !bonesMode.draw) {
      bonesMode.select(bone?.id ?? null);
      const p = this.toLocal(e, c);
      if (!bone || !p) return;
      const tip = boneTip(bone), part = onTip ? 'tip' : onJoint ? 'head' : 'body';
      take({ kind: 'joint', id: c.id, bone: bone.id, part, base: c, at: part === 'body' ? p : part === 'tip' ? [tip[0] - p[0], tip[1] - p[1]] : [bone.x - p[0], bone.y - p[1]], tag: `joint-${Date.now()}`, pointer: e.pointerId });
      return;
    }
    if (bonesMode.tool === 'rig') {
      if (bone && !onTip) { bonesMode.select(bone.id); e.preventDefault(); return; }
      const p = this.toLocal(e, c);
      if (!p || !(onTip || node.classList.contains('fm-bones-hit'))) return;
      const bones = c.rig?.bones ?? [];
      // a press on a tip grows that bone; elsewhere the new bone hangs from the selected (else the last) bone
      const parent = e.altKey && !onTip ? undefined : onTip ? bone : bones.find((b) => b.id === bonesMode.selected) ?? bones[bones.length - 1];
      this.drag = { kind: 'draw', id: c.id, parent: parent?.id, from: parent ? boneTip(parent) : p, pointer: e.pointerId };
      node.setPointerCapture(e.pointerId);
      e.preventDefault();
      return;
    }
    const rig = c.rig, p = this.toLocal(e, c);
    if (!bone || !rig || !p || !this.engine.isOver(c)) return;
    bonesMode.select(bone.id);
    let held = bone, how: How = onJoint ? 'move' : onTip ? (e.shiftKey ? 'long' : bonesMode.pull ? 'reach' : 'turn') : 'turn';
    // a limb that reaches for another bone goes where that bone goes, so that bone is what the drag moves
    const led = how === 'move' ? undefined : rig.bones.find((b) => b.target && chainOf(rig, b.id).some((k) => rig.bones[k].id === bone.id));
    const lead = led ? rig.bones.find((b) => b.id === led.target) : undefined;
    if (lead) { held = lead; how = 'move'; }
    const at = posedBones(rig, settled(rig, keyedPose(c, this.engine.frame - c.start)))[rig.bones.indexOf(held)];
    const off: [number, number] = how === 'turn' ? [wrap(at.angle - (Math.atan2(p[1] - at.head[1], p[0] - at.head[0]) * 180) / Math.PI), 0]
      : how === 'move' ? [at.head[0] - p[0], at.head[1] - p[1]] : [at.tip[0] - p[0], at.tip[1] - p[1]];
    const d: Extract<Drag, { kind: 'pose' }> = { kind: 'pose', how, id: c.id, bone: held.id, off, tag: `bones-${Date.now()}`, pointer: e.pointerId };
    take(d);
    if (this.engine.mode === 'perform') this.beginRec(d, c);
  }

  /** Perform mode: the drag plays the movie from the Playhead and records what it does to the bones. */
  private beginRec(d: Extract<Drag, { kind: 'pose' }>, c: Content): void {
    d.rec = { rec: new Recorder('bones', dragChannels(c.rig as Rig, d.how, d.bone)), start: c.start, last: null };
    perform.setRecording(true);
    this.offWrap?.();
    this.offWrap = this.engine.on('wrap', () => {
      const { last } = this.engine.playSpan();
      this.engine.stop();
      queueMicrotask(() => this.engine.seek(last));
    });
    this.engine.play();
  }

  private move(e: PointerEvent): void {
    const d = this.drag, v = this.view;
    if (!d || !v || e.pointerId !== d.pointer) return;
    const c = this.engine.selected.find((x) => x.id === d.id);
    if (!c) return;
    const p = this.toLocal(e, c);
    if (!p) return;
    if (d.kind === 'draw') {
      const m = this.engine.movie;
      if (!m) return;
      const a = animate(c, this.engine.frame - c.start), rect = contentRect(c, m);
      this.above(m, c);
      const [x1, y1] = this.place(a, m, rect, v, d.from[0], d.from[1]);
      const [x2, y2] = this.place(a, m, rect, v, p[0], p[1]);
      setStagePost(null);
      this.ghost.removeAttribute('hidden');
      this.ghost.setAttribute('x1', x1.toFixed(1)); this.ghost.setAttribute('y1', y1.toFixed(1));
      this.ghost.setAttribute('x2', x2.toFixed(1)); this.ghost.setAttribute('y2', y2.toFixed(1));
      return;
    }
    if (d.kind === 'joint') { this.pullJoint(d, p); return; }
    if (d.kind === 'paint') { this.dab(d, c, p); return; }
    if (d.kind === 'edge') { this.pullEdge(d, c, p); return; }
    const rig = c.rig, local = this.engine.frame - c.start, bi = rig ? rig.bones.findIndex((b) => b.id === d.bone) : -1;
    if (!rig || bi < 0) return;
    const raw = keyedPose(c, local);
    let to: [number, number] = [p[0] + d.off[0], p[1] + d.off[1]];
    if (d.how === 'turn') {
      const [hx, hy] = posedBones(rig, settled(rig, raw))[bi].head, t = Math.atan2(p[1] - hy, p[0] - hx) + (d.off[0] * Math.PI) / 180;
      to = [hx + Math.cos(t) * 100, hy + Math.sin(t) * 100];
    }
    const values = draggedPose(rig, raw, d.how, d.bone, to[0], to[1]);
    if (d.rec) {
      d.rec.last = values;
      this.sample(d);
      return;
    }
    if (local < 0 || local >= c.duration) return;
    const ease = newKeyState().lastEase;
    this.engine.run('Pose Bone', (mv) => ops.updateContent(mv, d.id, (cc) => writePose(cc, values, local, mv.addKeyAtStart, ease)), d.tag);
  }

  private sample(d: Extract<Drag, { kind: 'pose' }>): void {
    const r = d.rec;
    if (!r || r.last === null) return;
    r.rec.add(this.engine.frame - r.start, r.last);
    this.commit(d, 0);
  }

  private commit(d: Extract<Drag, { kind: 'pose' }>, filtering: number): void {
    const r = d.rec;
    if (!r) return;
    const take = r.rec.finish(filtering);
    if (!take) return;
    this.engine.run('Perform Bone', (mv) => ops.updateContent(mv, d.id, (c) => applyTake(c, take, 'linear', roomFor(mv, d.id))), d.tag);
  }

  private up(e: PointerEvent): void {
    const d = this.drag;
    if (!d || e.pointerId !== d.pointer) return;
    this.drag = null;
    this.ghost.setAttribute('hidden', '');
    if (d.kind === 'draw') {
      const c = this.engine.selected.find((x) => x.id === d.id);
      const p = c && e.type === 'pointerup' ? this.toLocal(e, c) : null;
      if (c && p) {
        const dx = p[0] - d.from[0], dy = p[1] - d.from[1], len = Math.hypot(dx, dy);
        if (len >= MIN_BONE) {
          const id = nextBoneId(c.rig);
          this.engine.run('Add Bone', (mv) => ops.updateContent(mv, d.id, (cc) => addBone(cc, { id, parent: d.parent, x: round(d.from[0]), y: round(d.from[1]), length: round(len), angle: round((Math.atan2(dy, dx) * 180) / Math.PI) })));
          bonesMode.select(id);
        } else bonesMode.select(null);
      }
      this.engine.endGesture();
    } else {
      if (d.kind === 'pose' && d.rec) {
        this.offWrap?.();
        this.offWrap = null;
        if (d.rec.last !== null) d.rec.rec.add(this.engine.frame - d.rec.start, d.rec.last);
        this.engine.stop();
        this.commit(d, perform.filtering);
        perform.setRecording(false);
      }
      this.engine.endGesture();
    }
    try { (e.target as Element).releasePointerCapture(e.pointerId); } catch { /* released */ }
  }

  /** Delete takes the selected bone out while rigging; with Shift, all that hangs from it too. */
  private key(e: KeyboardEvent): void {
    if ((e.key !== 'Delete' && e.key !== 'Backspace') || bonesMode.tool !== 'rig' || !bonesMode.selected || !this.view || !this.target()) return;
    const t = e.target as HTMLElement | null;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
    e.preventDefault();
    e.stopPropagation();
    removeSelectedBone(this.engine, e.shiftKey);
  }
}

function round(n: number): number { return Math.round(n * 10) / 10; }

/** Write the bones' values at a content-local frame; a fresh channel also gets a rest key at 0 when "key at start" is on. */
export function writePose(c: Content, values: Pose, local: number, keyAtStart: boolean, ease: Ease): Content {
  const lane = laneOf(c, 'bones');
  let out = c;
  for (const ch in values) {
    const empty = !lane?.channels[ch]?.length;
    // a channel that is at rest and stays there needs no key
    if (empty && values[ch] === 0) continue;
    if (empty && keyAtStart && local > 0) out = keyOps.setKeys(out, 'bones', 0, { [ch]: 0 }, ease);
    out = keyOps.setKeys(out, 'bones', local, { [ch]: values[ch] }, empty ? ease : undefined);
  }
  return !lane && out !== c ? keyOps.setExpanded(out, 'bones', false) : out;
}

/** Take the selected bone of the selected block out, or with `whole` all that hangs from it too (one undo step). */
export function removeSelectedBone(engine: Engine, whole = false): void {
  const id = bonesMode.id, bone = bonesMode.selected;
  if (!id || !bone) return;
  engine.run('Delete Bone', (mv) => ops.updateContent(mv, id, (c) => removeBone(c, bone, whole)));
  bonesMode.select(null);
}
