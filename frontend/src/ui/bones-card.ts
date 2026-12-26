// The Bones card on the Stage, in three parts. Rig: draw bones or lay a ready skeleton, move joints, and set what the
// selected bone does by itself. Pose: how a drag acts, kept poses, and smart poses. Binding: how the bones hold the
// picture, or each drawing or shape in it, how far a bone reaches, and the brush. The skeleton itself is bones-view.ts,
// what is bound how bones-bind.ts, the edits are engine/bone-rig.ts.
import type { Engine } from '../engine/engine';
import * as ops from '../engine/ops';
import { bendsParts, bendsShapes, boneArea, boneRect, holders, MESH_DEFAULT, meshSize, POLYS_MAX, POLYS_MIN, setMesh } from '../engine/bones';
import { layered } from '../engine/drawing-parts';
import { coverOf, drawnCover, onInk } from '../engine/bone-ground';
import { inkBox, inkOf } from '../engine/bone-parts';
import { keyedPose, SQUASH_MAX } from '../engine/bone-pose';
import { bendParts, bendShapes, bindAll, bindAt, boneName, clearPaint, dropPose, dropSmart, flippedPose, hangBone, hangsFrom, hasHand, keepPose, layBones, makeSmart, patchBone, setBind, setStrength, wholePose, type BindAt } from '../engine/bone-rig';
import type { InkOf } from '../engine/ink';
import type { Bone, Content, KeyLane, Pose, Rig } from '../engine/types';
import type { Rect } from '../engine/warp-draw';
import { newKeyState } from './action-menu';
import { bestBone, bestBones, boneOf, holdNow, howOf, layeredAt, pointsIn, polysFor, rowsOf, type How } from './bones-bind';
import { bonesMode, removeSelectedBone, writePose, type BonesTool } from './bones-view';
import { colourSwatch, type ColourSwatch } from './colour/swatch';
import { promptName } from './dialogs';
import { el, q, setClass, setDisabled, setHidden, setText, setValue } from './dom';
import { enhanceSelect } from './dropdown';
import { t } from './i18n';
import { icon } from './icons';
import { toast } from './toast';

const HINT: Record<BonesTool | 'joints', string> = {
  rig: 'Drag on the Stage to draw a bone from the last bone’s tip. Hold Alt to start a new chain. Click a bone to select it.',
  joints: 'Drag a joint to move it, or a bone to move it with all that hangs from it. The picture stays as it is.',
  pose: 'Drag a bone to turn it, or its tip to pull the bones before it along. Each drag writes a keyframe at the Playhead.',
  weights: 'Red moves with the bone, blue does not. Paint on the picture to give the bone more; hold Alt to take away.',
};

/** What each way of binding does. */
const HOW: Record<How, string> = {
  weight: HINT.weights,
  point: 'Every point goes with one bone and nothing is blended: corners stay sharp and it plays fast. Paint over points to give them to the bone; hold Alt to take them away.',
  mesh: 'Every drawing, layer or shape gets a mesh of its own. More polygons bend smoother, fewer play faster.',
  rigid: 'The whole drawing goes with one bone and never bends, which plays fastest. Click a bone on the Stage to choose it.',
};
const EACH_RIGID = 'Every drawing goes with the bone that runs through it and never bends, which plays fastest. Click a drawing on the Stage to give it another bone.';
const PIECE_RIGID = 'Every layer or shape goes with the bone that runs through it and never bends, which plays fastest. Click one on the Stage to give it another bone.';
const DRAWINGS_BEND = 'Every drawing in the group bends by itself and can be bound in a way of its own. Off, the group bends as one picture.';
const SHAPES_BEND = 'A bone moves the shapes it runs through and leaves the others as they are. Off, the drawing bends as one picture.';
const LAYERS_BEND ='Every layer bends by itself and can be bound in a way of its own. Off, the drawing bends as one picture.';

/** The polygon slider's steps, each a twelfth more than the one before. */
const polysAt = (v: number): number => Math.round(POLYS_MIN * (POLYS_MAX / POLYS_MIN) ** (v / 100));
const stepOf = (n: number): number => (100 * Math.log(n / POLYS_MIN)) / Math.log(POLYS_MAX / POLYS_MIN);

const DENSITY: { label: string; px: number }[] = [
  { label: 'Fine', px: 12 },
  { label: 'Normal', px: MESH_DEFAULT },
  { label: 'Coarse', px: 48 },
];

const button = (label: string, run: () => void, cls = ''): HTMLButtonElement => {
  const b = el<HTMLButtonElement>(`<button class="fm-bc-btn${cls ? ` ${cls}` : ''}" type="button"></button>`);
  setText(b, label);
  b.addEventListener('click', run);
  return b;
};
const label = (text: string): HTMLElement => { const n = el('<div class="fm-bc-label"></div>'); setText(n, text); return n; };
const actions = (...of: HTMLElement[]): HTMLElement => { const n = el('<div class="fm-bc-actions"></div>'); n.append(...of); return n; };

/** A row of choices, one of them on. */
class Choice<T> {
  readonly el: HTMLElement;
  private readonly of = new Map<T, HTMLButtonElement>();
  constructor(name: string, list: ReadonlyArray<readonly [T, string]>, pick: (v: T) => void) {
    this.el = el('<div class="fm-kc-seg" role="group"></div>');
    this.el.setAttribute('aria-label', name);
    for (const [v, text] of list) {
      const b = el<HTMLButtonElement>('<button class="fm-kc-segbtn" type="button"></button>');
      setText(b, text);
      b.addEventListener('click', () => pick(v));
      this.of.set(v, b);
      this.el.appendChild(b);
    }
  }
  show(v: T, off = false): void { for (const [k, b] of this.of) { setClass(b, 'is-active', k === v); b.setAttribute('aria-pressed', String(k === v)); setDisabled(b, off); } }
  allow(v: T, on: boolean): void { const b = this.of.get(v); if (b) setDisabled(b, !on); }
}

/** A named slider with its number beside it. */
class Slide {
  readonly el: HTMLElement;
  private readonly range: HTMLInputElement;
  private readonly out: HTMLElement;
  constructor(name: string, private readonly lo: number, private readonly hi: number, private readonly unit: string, set: (v: number, done: boolean) => void, private readonly say: ((v: number) => string) | null = null) {
    this.el = el(`<label class="fm-bc-slide"><span></span><input class="fm-kc-range" type="range" min="${lo}" max="${hi}" step="1"><output></output></label>`);
    setText(q(this.el, 'span'), name);
    this.range = q(this.el, 'input');
    this.out = q(this.el, 'output');
    this.range.addEventListener('input', () => { this.mark(Number(this.range.value)); set(Number(this.range.value), false); });
    this.range.addEventListener('change', () => set(Number(this.range.value), true));
  }
  private mark(v: number): void { this.range.style.setProperty('--p', `${((v - this.lo) / (this.hi - this.lo)) * 100}%`); setText(this.out, this.say ? this.say(v) : `${Math.round(v)}${this.unit}`); }
  /** `now`: what to say beside the slider when that is finer than its steps. */
  show(v: number, now?: string): void { setValue(this.range, String(Math.round(v))); this.mark(v); if (now !== undefined) setText(this.out, now); }
}

/** A list to pick from, whose rows are given each time it is shown. */
class Pick {
  readonly el: HTMLElement;
  private readonly sel: HTMLSelectElement;
  private sig = '';
  constructor(name: string, pick: (v: string) => void) {
    this.el = el('<label class="fm-bc-pick"><span></span><select class="cv-input"></select></label>');
    setText(q(this.el, 'span'), name);
    this.sel = q(this.el, 'select');
    this.sel.setAttribute('aria-label', t(name));
    this.sel.addEventListener('change', () => pick(this.sel.value));
    enhanceSelect(this.sel);
  }
  show(rows: ReadonlyArray<readonly [string, string]>, v: string): void {
    const sig = JSON.stringify(rows);
    if (sig !== this.sig) {
      this.sig = sig;
      this.sel.replaceChildren(...rows.map(([id, text]) => { const o = document.createElement('option'); o.value = id; o.textContent = text; return o; }));
    }
    if (this.sel.value !== v) this.sel.value = v;
  }
}

/** A switch with a sentence of what it does. */
class Toggle {
  readonly el: HTMLElement;
  private readonly box: HTMLInputElement;
  constructor(name: string, set: (on: boolean) => void, about = '') {
    this.el = el('<label class="fm-bc-check"><input type="checkbox"><span></span></label>');
    setText(q(this.el, 'span'), name);
    if (about) this.el.title = about;
    this.box = q(this.el, 'input');
    this.box.addEventListener('change', () => set(this.box.checked));
  }
  show(on: boolean): void { if (this.box.checked !== on) this.box.checked = on; }
  say(name: string, about: string): void { setText(q(this.el, 'span'), name); if (this.el.title !== t(about)) this.el.title = about; }
}

const NONE = '';

export class BonesCard {
  readonly root = el('<div class="fm-bc"></div>');
  private readonly note = el('<p class="fm-bc-note"></p>');
  private readonly parts: Record<BonesTool, HTMLElement> = { rig: el('<div class="fm-bc"></div>'), pose: el('<div class="fm-bc"></div>'), weights: el('<div class="fm-bc"></div>') };
  private readonly tool = new Choice<BonesTool>('Bones mode', [['rig', 'Rig'], ['pose', 'Pose'], ['weights', 'Binding']], (v) => bonesMode.setTool(v));
  private readonly bone = new Pick('Bone', (v) => bonesMode.select(v || null));
  private tag = '';
  private last: { c: Content; lane: KeyLane | null } | null = null;

  private readonly draw = new Choice<boolean>('Rig', [[true, 'Draw'], [false, 'Move Joints']], (v) => bonesMode.set({ draw: v }));
  private readonly ready = el('<div class="fm-bc"></div>');
  private readonly own = el('<div class="fm-bc fm-bc-own"></div>');
  private readonly name = el<HTMLInputElement>('<input class="cv-input" type="text" maxlength="40" spellcheck="false">');
  private readonly parent = new Pick('Parent', (v) => this.edit('Parent', (c, b) => hangBone(c, b.id, v || undefined)));
  private readonly free = new Toggle('Keeps Its Own Angle', (on) => this.patch({ free: on || undefined }), 'The bone goes along with its parent but does not turn with it.');
  private readonly limits = new Toggle('Turn Limits', (on) => this.patch(on ? { min: -90, max: 90 } : { min: undefined, max: undefined }));
  private readonly lo = el<HTMLInputElement>('<input class="fm-wc-num" type="number" step="1" aria-label="Min">');
  private readonly hi = el<HTMLInputElement>('<input class="fm-wc-num" type="number" step="1" aria-label="Max">');
  private readonly lims = el('<div class="fm-wc-xy"><label><span>Min</span></label><label><span>Max</span></label></div>');
  private readonly stretch = new Slide('Stretch', 0, 200, '%', (v, done) => this.patch({ stretch: v ? v / 100 : undefined }, done));
  private readonly squash = new Slide('Squash', 0, SQUASH_MAX * 100, '%', (v, done) => this.patch({ squash: v ? v / 100 : undefined }, done));
  private readonly follow = new Pick('Turns With', (v) => this.patch({ follow: v ? { bone: v, turn: this.now()?.b?.follow?.turn ?? 0.5 } : undefined }));
  private readonly share = new Slide('Amount', -200, 200, '%', (v, done) => { const f = this.now()?.b?.follow; if (f) this.patch({ follow: { ...f, turn: v / 100 } }, done); });
  private readonly target = new Pick('Reaches For', (v) => this.patch({ target: v || undefined }));
  private readonly spring = new Toggle('Springs', (on) => this.patch({ spring: on ? { give: 0.5, swing: 0.5, pull: 0 } : undefined }), 'The bone swings behind the motion, as hair and tails do.');
  private readonly springs = el('<div class="fm-bc"></div>');
  private readonly give = new Slide('Looseness', 0, 100, '%', (v, done) => this.springy({ give: v / 100 }, done));
  private readonly swing = new Slide('Swing', 0, 100, '%', (v, done) => this.springy({ swing: v / 100 }, done));
  private readonly pull = new Slide('Pull Down', -100, 100, '%', (v, done) => this.springy({ pull: v / 100 }, done));
  private readonly del = button('Delete bone', () => removeSelectedBone(this.engine));
  private readonly mesh = new Choice<number>('Skin mesh', DENSITY.map((d) => [d.px, d.label] as const), (px) => this.run('Bones mesh', (c) => setMesh(c, px)));
  private readonly meshes = el('<div class="fm-bc"></div>');
  private readonly inner = new Toggle('Drawings Bend One by One', (on) => this.oneByOne(on), DRAWINGS_BEND);

  private readonly chain = new Toggle('Tips Pull the Chain', (on) => bonesMode.set({ pull: on }));
  private readonly reset = button('Reset pose', () => this.write('Reset Bones', (c) => wholePose(c, {})));
  private readonly flip = button('Flip Pose', () => this.write('Flip Pose', (c, now) => wholePose(c, flippedPose(c.rig as Rig, now))));
  private readonly keep = button('Save Pose', () => { void this.keepPose(); });
  private readonly smart = button('Smart Pose', () => this.makeSmart());
  private readonly poses = el('<div class="fm-bc-list"></div>');
  private posesSig = '';

  private readonly of = new Pick('Drawing', (v) => bonesMode.bindTo(v ? JSON.parse(v) as BindAt : {}));
  private readonly how = new Choice<How>('Binding', [['weight', 'Weights'], ['point', 'By Point'], ['mesh', 'Mesh'], ['rigid', 'Rigid']], (v) => this.bindHow(v));
  private readonly sole = new Pick('Moves With', (v) => this.run('Binding', (c) => setBind(c, bonesMode.at, (b) => ({ ...b, how: 'rigid', bone: v }))));
  private readonly polys = new Slide('Polygons', 0, 100, '', (v, done) => this.gesture((tag) => this.run('Polygons', (c) => setBind(c, bonesMode.at, (b) => ({ ...b, polys: polysAt(v) })), tag), done), (v) => String(polysAt(v)));
  private readonly reach = new Slide('Strength Area', 0, 400, '%', (v, done) => this.gesture((tag) => this.edit('Strength Area', (c, b) => setStrength(c, b.id, v / 100), tag), done));
  private readonly stiff = new Toggle('Moves as One Piece', (on) => this.patch({ stiff: on || undefined }), 'What lies nearest to the bone moves with it without bending.');
  private readonly sign = new Choice<number>('Weights', [[1, 'Add'], [-1, 'Subtract']], (v) => bonesMode.set({ brush: { ...bonesMode.brush, sign: v } }));
  private readonly size = new Slide('Brush size', 4, 120, '', (v) => bonesMode.set({ brush: { ...bonesMode.brush, size: v } }));
  private readonly by = new Slide('Amount', 5, 100, '%', (v) => bonesMode.set({ brush: { ...bonesMode.brush, by: v / 100 } }));
  private readonly wipe = button('Clear Painting', () => { const mine = this.points(); this.edit('Clear Painting', (c, b) => clearPaint(c, b.id, bonesMode.at, mine)); });
  private readonly brush = el('<div class="fm-bc"></div>');
  private readonly tone: ColourSwatch;

  constructor(private readonly engine: Engine, private readonly ink: InkOf | null, onDone: () => void) {
    this.smart.title = 'Turn the selected bone and shape the others to go with it, then press this: from then on they do so whenever that bone turns.';
    this.reach.el.title = 'How far around itself the bone moves the picture: the light area around it. Pull the edge of that area on the Stage, or set it here. At 0 the bone moves nothing and only leads other bones.';
    this.of.el.title = 'What the binding and the brush below are for. With nothing picked the brush paints on the top drawing, layer or shape under it. Ctrl+click or Cmd+click on the Stage picks one too.';
    this.target.el.title ='The bones up to this one reach for the head of another bone, so a foot stays on the ground while the body moves.';
    const kind = new Pick('Skeleton', () => undefined), sel = q<HTMLSelectElement>(kind.el, 'select');
    kind.show([['person', t('Person')], ['chain', t('Chain')]], 'person');
    this.ready.append(kind.el, actions(button('Add Skeleton', () => this.lay(sel.value === 'chain' ? 'chain' : 'person'))));

    const named = el('<label class="fm-bc-pick"><span></span></label>');
    setText(q(named, 'span'), 'Name');
    this.name.setAttribute('aria-label', t('Name'));
    named.appendChild(this.name);
    this.name.addEventListener('change', () => this.patch({ name: this.name.value.trim().slice(0, 40) || undefined }));
    const [l0, l1] = this.lims.querySelectorAll('label');
    l0.appendChild(this.lo); l1.appendChild(this.hi);
    const limit = (): void => { const a = Number(this.lo.value), b = Number(this.hi.value); if (Number.isFinite(a) && Number.isFinite(b)) this.patch({ min: Math.min(a, b), max: Math.max(a, b) }); };
    this.lo.addEventListener('change', limit); this.hi.addEventListener('change', limit);
    this.springs.append(this.give.el, this.swing.el, this.pull.el);
    this.own.append(named, this.parent.el, this.free.el, this.limits.el, this.lims, this.stretch.el, this.squash.el, this.follow.el, this.share.el, this.target.el, this.spring.el, this.springs, actions(this.del));
    this.stretch.el.title = 'How much longer and thinner the bone may get when it is pulled.';
    this.squash.el.title = 'How much shorter and thicker the bone may get when it is pushed together.';
    this.del.title = 'What hangs from the bone then hangs from its parent. Shift+Delete takes that out too.';

    // the skeleton's colour, so bones stay visible on a drawing in the accent's colour; Accent goes back to the theme's
    const tone = el('<div class="fm-bc-color"><span></span></div>');
    setText(q(tone, 'span'), 'Bone color');
    const accent = (): string => {
      const v = getComputedStyle(document.documentElement).getPropertyValue('--accent-color').trim();
      return /^#[0-9a-f]{6}$/i.test(v) ? v : '#8b7cf6';
    };
    this.tone = colourSwatch({ value: bonesMode.color ?? accent(), label: 'Bone color', onInput: (v) => bonesMode.setColor(v.slice(0, 7)), onChange: (v) => bonesMode.setColor(v.slice(0, 7)) });
    const theme = button('Accent', () => { bonesMode.setColor(null); this.tone.set(accent(), true); }, 'fm-bc-accent');
    theme.title = 'Bones in the theme’s accent color';
    tone.append(this.tone.el, theme);

    this.meshes.append(label('Skin mesh'), this.mesh.el);
    this.parts.rig.append(this.draw.el, this.ready, this.own, this.meshes, tone);
    this.parts.pose.append(this.chain.el, actions(this.reset, this.flip), actions(this.keep, this.smart), this.poses);
    this.parts.weights.append(this.sole.el, this.polys.el, this.reach.el, this.stiff.el, this.brush);
    this.brush.append(this.sign.el, this.size.el, this.by.el, actions(this.wipe));
    this.root.append(this.tool.el, this.inner.el, this.of.el, this.how.el, this.note, this.bone.el, this.parts.rig, this.parts.pose, this.parts.weights, actions(button('Done', onDone)));
    bonesMode.onChange(() => this.paint());
    this.paint();
  }

  private target0(): { c: Content; local: number } | null {
    const sel = this.engine.selected, c = sel.length === 1 ? sel[0] : null;
    return c ? { c, local: Math.max(0, Math.min(c.duration - 1, this.engine.frame - c.start)) } : null;
  }

  /** The block and its selected bone as they are now. */
  private now(): { c: Content; b: Bone | undefined } | null {
    const at = this.target0();
    return at ? { c: at.c, b: at.c.rig?.bones.find((x) => x.id === bonesMode.selected) } : null;
  }

  /** The points of the shape that is picked, when one is. */
  private points(): ReadonlySet<string> | null {
    const at = this.target0(), m = this.engine.movie;
    return at?.c.rig && m && bonesMode.at.shape ? pointsIn(at.c, m, at.local, this.ink, bonesMode.at) : null;
  }

  private run(what: string, fn: (c: Content) => Content, tag?: string): void {
    const at = this.target0();
    if (at) this.engine.run(what, (m) => ops.updateContent(m, at.c.id, fn), tag);
  }

  private edit(what: string, fn: (c: Content, b: Bone) => Content, tag?: string): void {
    const b = this.now()?.b;
    if (b) this.run(what, (c) => fn(c, b), tag);
  }

  /** The selected bone's settings changed; `done` false while a slider is held, so its whole drag is one undo step. */
  private patch(change: Partial<Bone>, done = true): void {
    this.gesture((tag) => this.edit('Bones', (c, b) => patchBone(c, b.id, change), tag), done);
  }

  private gesture(run: (tag: string) => void, done: boolean): void {
    this.tag ||= `bone-${Date.now()}`;
    run(this.tag);
    if (done) { this.tag = ''; this.engine.endGesture(); }
  }

  /** One way of binding for what is picked: a drawing, a shape, or the block with all in it. */
  private bindHow(how: How): void {
    const at = this.target0(), m = this.engine.movie, to = bonesMode.at;
    if (!at?.c.rig || !m) return;
    const { c, local } = at, h = holdNow(c, m, local, this.ink, null), all = !to.part && !to.shape;
    const bone = how === 'rigid' && !(all && h) ? bindAt(c, to)?.bone ?? bestBone(c, m, local, this.ink, h, to) : undefined;
    const each = how === 'rigid' && all ? bestBones(c, m, local, this.ink, h) : [];
    this.run('Binding', (x) => {
      if (!all) return setBind(x, to, (b) => ({ ...b, how, bone }));
      const next = bindAll(x, how, each);
      if (bone) return setBind(next, {}, (b) => ({ ...b, how, bone }));
      // the points of a Vector drawing are its own, not those of a mesh over it
      return how === 'point' && x.kind === 'vector' && !next.rig?.shapes ? bendShapes(next, true) : next;
    });
  }

  /** The drawings of a group, the layers of a Drawing or the shapes of a Vector drawing bent one by one; for a Drawing picked in a group its own layers. */
  private oneByOne(on: boolean): void {
    const c = this.target0()?.c, { part, shape } = bonesMode.at;
    if (c?.kind === 'vector') this.run('Bones', (x) => bendShapes(x, on));
    else if (c && layeredAt(c, bonesMode.at)) this.run('Bones', (x) => setBind(x, { part }, (b) => ({ ...b, whole: on ? undefined : true })));
    else this.run('Bones', (x) => bendParts(x, on));
    // what is no longer bound by itself cannot stay picked
    if (!on && shape) bonesMode.bindTo(part ? { part } : {});
  }

  private springy(change: Partial<NonNullable<Bone['spring']>>, done: boolean): void {
    const s = this.now()?.b?.spring;
    if (s) this.patch({ spring: { ...s, ...change } }, done);
  }

  /** A ready skeleton laid into what the block shows at the Playhead. */
  private lay(kind: 'person' | 'chain'): void {
    const at = this.target0(), m = this.engine.movie;
    if (!at || !m) return;
    const cover = at.c.kind === 'vector' ? drawnCover(at.c, m, at.local) : at.c.kind === 'group' ? inkOf(at.c, m, at.local, this.ink) : coverOf(at.c, m, at.local, this.ink);
    const a = boneArea(at.c, m, at.local, this.ink), box: Rect = a ? { x: a[0], y: a[1], w: a[2] - a[0], h: a[3] - a[1] } : at.c.kind === 'group' && cover ? inkBox(cover) : boneRect(at.c, m);
    this.run('Add Skeleton', (c) => layBones(c, kind, box, t, cover && { inside: onInk(cover), step: cover.box.w / cover.mask.w }));
    bonesMode.set({ draw: false });
  }

  /** Writes a pose made from the keyed one, as keys at the Playhead. */
  private write(what: string, make: (c: Content, now: Pose) => Pose): void {
    const at = this.target0();
    if (!at?.c.rig) return;
    const ease = newKeyState().lastEase;
    this.engine.run(what, (m) => ops.updateContent(m, at.c.id, (c) => writePose(c, make(c, keyedPose(c, at.local)), at.local, m.addKeyAtStart, ease)));
  }

  private async keepPose(): Promise<void> {
    const at = this.target0();
    if (!at?.c.rig) return;
    const values = keyedPose(at.c, at.local), name = await promptName(t('Save Pose'), `${t('Pose')} ${(at.c.rig.poses?.length ?? 0) + 1}`);
    if (name?.trim()) this.run('Save Pose', (c) => keepPose(c, name.trim().slice(0, 60), values));
  }

  /** The other bones' part of the pose at the Playhead tied to the selected bone's turn; their own keys there go back to rest, so the picture stays. */
  private makeSmart(): void {
    const at = this.target0(), b = this.now()?.b;
    if (!at) return;
    const now = keyedPose(at.c, at.local);
    if (!b || !now[b.id] || Object.keys(now).length < 2) { toast(t('Select the bone that leads and turn it, shape the other bones to go with it, then make the smart pose.'), 'info', { ms: 4200 }); return; }
    const rest = Object.fromEntries(Object.keys(now).filter((ch) => ch !== b.id).map((ch) => [ch, 0])), ease = newKeyState().lastEase;
    this.engine.run('Smart Pose', (m) => ops.updateContent(m, at.c.id, (c) => writePose(makeSmart(c, b.id, now), rest, at.local, false, ease)));
  }

  /** Patch the card to the mode and the block's rig. */
  sync(c: Content, lane: KeyLane | null): void {
    this.last = { c, lane };
    this.paint();
  }

  private paint(): void {
    const c = this.last?.c, rig = c?.rig, tool = bonesMode.tool, b = rig?.bones.find((x) => x.id === bonesMode.selected);
    setText(this.note, HINT[tool === 'rig' && !bonesMode.draw ? 'joints' : tool]);
    this.tool.show(tool);
    for (const k of Object.keys(this.parts) as BonesTool[]) setHidden(this.parts[k], k !== tool);
    setHidden(this.bone.el, !rig);
    if (rig) {
      const deep = (x: Bone): number => { let n = 0, p = x.parent; while (p !== undefined && n < 12) { n++; const up = p; p = rig.bones.find((y) => y.id === up)?.parent; } return n; };
      this.bone.show([[NONE, t('None')], ...rig.bones.map((x) => [x.id, `${'  '.repeat(deep(x))}${boneName(x)}`] as const)], b?.id ?? NONE);
    }
    if (c) this.paintBinding(c, rig);
    if (tool === 'rig') this.paintRig(rig, b);
    else if (tool === 'pose') this.paintPose(rig, b);
    else this.paintWeights(rig, b);
  }

  private paintRig(rig: Rig | undefined, b: Bone | undefined): void {
    this.draw.show(bonesMode.draw);
    const c = this.last?.c, each = !!c && bendsShapes(c);
    setHidden(this.meshes, each || (c?.kind === 'vector' && !rig));
    this.mesh.show(rig ? meshSize(rig) : MESH_DEFAULT, !rig);
    setHidden(this.ready, !!rig);
    setHidden(this.own, !b);
    if (!rig || !b) return;
    const others = (not: (x: Bone) => boolean): [string, string][] => [[NONE, t('None')], ...rig.bones.filter((x) => x.id !== b.id && !not(x)).map((x) => [x.id, boneName(x)] as [string, string])];
    if (document.activeElement !== this.name) setValue(this.name, boneName(b));
    this.parent.show(others((x) => hangsFrom(rig, x.id, b.id)), b.parent ?? NONE);
    this.free.show(!!b.free);
    const held = b.min !== undefined || b.max !== undefined;
    this.limits.show(held);
    setHidden(this.lims, !held);
    if (document.activeElement !== this.lo) setValue(this.lo, String(b.min ?? -180));
    if (document.activeElement !== this.hi) setValue(this.hi, String(b.max ?? 180));
    this.stretch.show((b.stretch ?? 0) * 100);
    this.squash.show((b.squash ?? 0) * 100);
    this.follow.show(others(() => false), b.follow?.bone ?? NONE);
    setHidden(this.share.el, !b.follow);
    this.share.show((b.follow?.turn ?? 0) * 100);
    this.target.show(others((x) => hangsFrom(rig, b.id, x.id)), b.target ?? NONE);
    this.spring.show(!!b.spring);
    setHidden(this.springs, !b.spring);
    if (b.spring) { this.give.show(b.spring.give * 100); this.swing.show(b.spring.swing * 100); this.pull.show(b.spring.pull * 100); }
  }

  private paintPose(rig: Rig | undefined, _b: Bone | undefined): void {
    this.chain.show(bonesMode.pull);
    for (const n of [this.reset, this.flip, this.keep, this.smart]) setDisabled(n, !rig);
    const sig = JSON.stringify([rig?.poses?.map((p) => [p.id, p.name]), rig?.smart?.map((s) => [s.id, s.at, rig.bones.find((x) => x.id === s.bone)?.name])]);
    if (sig === this.posesSig) return;
    this.posesSig = sig;
    const row = (text: string, use: (() => void) | null, drop: () => void): HTMLElement => {
      const n = el(`<div class="fm-bc-item"><button class="fm-bc-use" type="button"></button><button class="fm-bc-x" type="button">${icon('close', 12)}</button></div>`);
      const go = q<HTMLButtonElement>(n, '.fm-bc-use'), x = q<HTMLButtonElement>(n, '.fm-bc-x');
      setText(go, text);
      if (use) go.addEventListener('click', use); else setDisabled(go, true);
      x.title = t('Delete');
      x.setAttribute('aria-label', `${t('Delete')} ${text}`);
      x.addEventListener('click', drop);
      return n;
    };
    this.poses.replaceChildren(
      ...(rig?.poses ?? []).map((p) => row(p.name, () => this.write(p.name, (c) => wholePose(c, p.values)), () => this.run('Delete', (c) => dropPose(c, p.id)))),
      ...(rig?.smart?.length ? [label('Smart Pose')] : []),
      ...(rig?.smart ?? []).map((s) => { const lead = rig?.bones.find((x) => x.id === s.bone); return row(`${lead ? boneName(lead) : s.bone} ${Math.round(s.at)}°`, null, () => this.run('Delete', (c) => dropSmart(c, s.id))); }),
    );
  }

  /** What is picked in Binding and how it is bound: the rows above the rest of the card. */
  private paintBinding(c: Content, rig: Rig | undefined): void {
    const m = this.engine.movie, on = !!rig && !!m && bonesMode.tool === 'weights';
    setHidden(this.how.el, !on);
    // the switch is for the group, for the layers or shapes of the block, or for the layers of a Drawing picked in the group
    const picked = layeredAt(c, bonesMode.at), layers = layered(c) || !!picked, shapes = c.kind === 'vector';
    setHidden(this.inner.el, !on || (c.kind !== 'group' && !layers && !shapes));
    this.inner.say(shapes ? 'Shapes Bend One by One' : layers ? 'Layers Bend One by One' : 'Drawings Bend One by One', shapes ? SHAPES_BEND : layers ? LAYERS_BEND : DRAWINGS_BEND);
    this.inner.show(shapes ? !!rig?.shapes && rig.bend === 'arc' : picked ? bendsParts(c) && !picked.bind?.whole && picked.bind?.how !== 'rigid' : bendsParts(c));
    if (!on || !rig || !m) { setHidden(this.of.el, true); return; }
    const local = Math.max(0, Math.min(c.duration - 1, this.engine.frame - c.start)), at = bonesMode.at, h = holdNow(c, m, local, this.ink, null), rows = rowsOf(c, local, at), how = howOf(c, h, at);
    const key = (x: BindAt): string => JSON.stringify(x), kind = c.kind === 'vector' ? 'Shape' : c.kind === 'group' ? 'Drawing' : 'Layer', all = !at.part && !at.shape;
    setHidden(this.of.el, !rows.length);
    if (rows.length) {
      setText(q(this.of.el, 'span'), kind);
      this.of.show([[NONE, t(`All ${kind}s`)], ...rows.map((r) => [key(r.at), `${'\u00a0'.repeat(4 * r.deep)}${r.name}`] as const)], all ? NONE : key(at));
    }
    this.how.show(how);
    const rigid = how === 'rigid', each = rigid && all && (!!h || Object.values(rig.bind?.shapes ?? {}).some((s) => s.how === 'rigid'));
    setText(this.note, each ? (c.kind === 'group' ? EACH_RIGID : PIECE_RIGID) : HOW[how]);
    setHidden(this.bone.el, rigid);
    setHidden(this.sole.el, !rigid || each);
    if (rigid) this.sole.show(rig.bones.map((x) => [x.id, boneName(x)] as const), boneOf(c, h, at) ?? NONE);
    setHidden(this.polys.el, how !== 'mesh');
    if (how === 'mesh') { const n = polysFor(c, at); this.polys.show(stepOf(n), String(n)); }
    for (const n of [this.reach.el, this.stiff.el, this.brush]) setHidden(n, rigid);
    setHidden(this.by.el, how === 'point');
  }

  private paintWeights(rig: Rig | undefined, b: Bone | undefined): void {
    this.reach.show((b?.strength ?? (rig && b && !holders(rig)[rig.bones.indexOf(b)] ? 0 : 1)) * 100);
    this.stiff.show(!!b?.stiff);
    this.sign.show(bonesMode.brush.sign, !b);
    this.size.show(bonesMode.brush.size);
    this.by.show(bonesMode.brush.by * 100);
    setDisabled(this.wipe, !b || !this.last || !hasHand(this.last.c, bonesMode.at, b.id, this.points()));
    for (const n of [this.reach.el, this.stiff.el]) setClass(n, 'is-disabled', !b);
  }
}
