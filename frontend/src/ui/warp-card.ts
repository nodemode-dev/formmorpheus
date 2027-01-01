// The Warp and Distort cards of the Action menu: a hint, the mesh size (Warp), Reset and Done. The handles
// themselves live on the Stage (warp-view.ts); this card only chooses the mesh and resets the pose.
import type { Engine } from '../engine/engine';
import * as keyOps from '../engine/key-ops';
import { updateFree } from '../engine/lock-ops';
import { canKeepLines, evalLane, evenLines, laneChannels, laneOf, warpRows, warpSize } from '../engine/keys';
import { linesKeep } from '../engine/mesh-draw';
import { DISTORT_IDS, MESH_LINES_DEFAULT, WARP_MAX, WARP_MIN, meshLinesOf, warpId } from '../engine/warp-draw';
import { colourSwatch, type ColourSwatch } from './colour/swatch';
import type { Content, KeyLane } from '../engine/types';
import { el, setClass, setHidden, setText, setValue } from './dom';

const MAX_HANDLES = WARP_MAX * WARP_MAX;
const CORNERS = ['Top left', 'Top right', 'Bottom right', 'Bottom left'];
import { warpMode, type WarpKind } from './warp-view';
import { ensureLane, newKeyState } from './action-menu';
import { oneTarget } from './inner-pick';

const HINT: Record<WarpKind, string> = {
  warp: 'Drag a node on the Stage to bend the picture. Each drag writes a keyframe at the Playhead.',
  distort: 'Drag a corner on the Stage to skew the picture. Each drag writes a keyframe at the Playhead.',
};

/** The option of the Warp, Distort and Mesh cards for a block that is bent as a picture (engine/even-lines.ts). */
export const KEEP_LINES = 'Keep Line Width';
export const KEEP_LINES_TIP = 'The lines painted in the picture stay as wide as they are while it bends. Off, they are stretched with it. Best with clean lines.';

export class WarpCard {
  readonly root = el('<div class="fm-wc"></div>');
  private readonly sizes = new Map<number, HTMLButtonElement>();
  private readonly adders = new Map<'col' | 'row', HTMLButtonElement>();
  private readonly pick = document.createElement('select');
  private readonly fx = document.createElement('input');
  private readonly fy = document.createElement('input');
  private bilinear!: HTMLButtonElement;
  private even!: HTMLButtonElement;
  private readonly quality = new Map<string, HTMLButtonElement>();
  private linesBtn!: HTMLButtonElement;
  private lineColor!: ColourSwatch;
  private readonly lineCounts = new Map<number, HTMLButtonElement>();
  private last: { c: Content; lane: KeyLane | null } | null = null;

  constructor(private readonly engine: Engine, private readonly kind: WarpKind, private readonly onDone: () => void) {
    const note = el('<p class="fm-wc-note"></p>');
    setText(note, HINT[kind]);
    this.root.appendChild(note);
    if (kind === 'warp') {
      const label = el('<div class="fm-wc-label"></div>');
      setText(label, 'Mesh size');
      const seg = el('<div class="fm-kc-seg" role="group" aria-label="Mesh size"></div>');
      for (let n = WARP_MIN; n <= WARP_MAX; n++) {
        const b = el<HTMLButtonElement>('<button class="fm-kc-segbtn" type="button"></button>');
        setText(b, `${n}x${n}`);
        b.addEventListener('click', () => this.resize(n));
        this.sizes.set(n, b);
        seg.appendChild(b);
      }
      this.root.append(label, seg);
      // finer control on one axis: one more node column or row, the bend so far kept
      const add = el('<div class="fm-kc-seg" role="group" aria-label="Add nodes"></div>');
      for (const [axis, label2, tip] of [['col', 'Add column', 'One more column of nodes'], ['row', 'Add row', 'One more row of nodes']] as const) {
        const b = el<HTMLButtonElement>('<button class="fm-kc-segbtn" type="button"></button>');
        setText(b, label2);
        b.title = tip;
        b.addEventListener('click', () => this.grow(axis));
        this.adders.set(axis, b);
        add.appendChild(b);
      }
      this.root.appendChild(add);
    }
    // numeric entry: pick a node (or corner), then type its offset from rest in px
    const nl = el('<div class="fm-wc-label"></div>');
    setText(nl, kind === 'warp' ? 'Node' : 'Corner');
    this.pick.className = 'fm-wc-pick';
    this.pick.setAttribute('aria-label', kind === 'warp' ? 'Node' : 'Corner');
    for (let i = 0; i < MAX_HANDLES; i++) this.pick.appendChild(document.createElement('option')).value = String(i);
    this.pick.addEventListener('change', () => warpMode.pick(Number(this.pick.value)));
    const fields = el('<div class="fm-wc-xy"><label><span>X</span></label><label><span>Y</span></label></div>');
    const labels = fields.querySelectorAll('label');
    for (const [i, inp] of [this.fx, this.fy].entries()) {
      inp.type = 'number';
      inp.step = '1';
      inp.className = 'fm-wc-num';
      inp.setAttribute('aria-label', i ? 'Y' : 'X');
      inp.addEventListener('change', () => this.enter());
      labels[i].appendChild(inp);
    }
    this.root.append(nl, this.pick, fields);
    warpMode.onChange(() => this.fill());
    const bil = el<HTMLButtonElement>('<button class="fm-wc-btn fm-wc-toggle" type="button" aria-pressed="false"></button>');
    setText(bil, 'Bilinear');
    bil.title = kind === 'warp' ? 'Straight blend between nodes instead of the smooth surface' : 'Straight blend of the corners instead of perspective';
    bil.addEventListener('click', () => this.toggleBilinear());
    this.bilinear = bil;
    this.root.appendChild(bil);
    const ql = el('<div class="fm-wc-label"></div>');
    setText(ql, 'Quality');
    const qs = el('<div class="fm-kc-seg" role="group" aria-label="Quality"></div>');
    for (const [id, label] of [['smooth', 'Smooth'], ['nearest', 'Nearest'], ['high', 'High']] as const) {
      const b = el<HTMLButtonElement>('<button class="fm-kc-segbtn" type="button"></button>');
      setText(b, label);
      b.addEventListener('click', () => this.setResample(id));
      this.quality.set(id, b);
      qs.appendChild(b);
    }
    this.root.append(ql, qs);
    const even = el<HTMLButtonElement>('<button class="fm-wc-btn fm-wc-toggle" type="button" aria-pressed="false"></button>');
    setText(even, KEEP_LINES);
    even.title = KEEP_LINES_TIP;
    even.addEventListener('click', () => this.toggleEven());
    this.even = even;
    this.root.appendChild(even);
    // Mesh lines: a grid drawn on the picture before the bend, so it shows the bend as contour lines
    const ml = el('<div class="fm-wc-lines"></div>');
    const mlOn = el<HTMLButtonElement>('<button class="fm-wc-btn fm-wc-toggle" type="button" aria-pressed="false"></button>');
    setText(mlOn, 'Mesh lines');
    mlOn.title = 'Lines on the picture that follow the bend, on the Stage and in exports';
    mlOn.addEventListener('click', () => this.setLines(this.last?.lane?.options.lines ? null : this.lineColor.value));
    this.linesBtn = mlOn;
    this.lineColor = colourSwatch({ value: '#ffffff', label: 'Mesh line color', onChange: (v) => this.setLines(v.slice(0, 7)) });
    ml.append(mlOn, this.lineColor.el);
    const ds = el('<div class="fm-kc-seg" role="group" aria-label="Mesh line count"></div>');
    for (const n of [16, MESH_LINES_DEFAULT, 64]) {
      const b = el<HTMLButtonElement>('<button class="fm-kc-segbtn" type="button"></button>');
      setText(b, String(n));
      b.addEventListener('click', () => this.setLineCount(n));
      this.lineCounts.set(n, b);
      ds.appendChild(b);
    }
    this.root.append(ml, ds);
    const actions = el('<div class="fm-wc-actions"></div>');
    const reset = el<HTMLButtonElement>('<button class="fm-wc-btn" type="button"></button>');
    const done = el<HTMLButtonElement>('<button class="fm-wc-btn" type="button"></button>');
    setText(reset, 'Reset');
    setText(done, 'Done');
    reset.addEventListener('click', () => this.reset());
    done.addEventListener('click', () => { warpMode.set(null); this.onDone(); });
    actions.append(reset, done);
    this.root.appendChild(actions);
  }

  sync(c: Content, lane: KeyLane | null): void {
    this.last = { c, lane };
    if (this.kind === 'warp') {
      const cur = warpSize(lane), rows = warpRows(lane);
      for (const [n, b] of this.sizes) setClass(b, 'is-active', n === cur && n === rows);
      this.adders.get('col')!.disabled = !lane || cur >= WARP_MAX;
      this.adders.get('row')!.disabled = !lane || rows >= WARP_MAX;
    }
    setClass(this.bilinear, 'is-active', lane?.options.bilinear === true);
    this.bilinear.setAttribute('aria-pressed', String(lane?.options.bilinear === true));
    // a block drawn with paths keeps its lines as they are by itself, and bones take the picture as it is
    setHidden(this.even, !lane || !canKeepLines(c) || linesKeep(c, lane));
    setClass(this.even, 'is-active', evenLines(c));
    this.even.setAttribute('aria-pressed', String(evenLines(c)));
    const rs = lane?.options.resample === 'nearest' || lane?.options.resample === 'high' ? lane.options.resample : 'smooth';
    for (const [id, b] of this.quality) setClass(b, 'is-active', id === rs);
    const ml = meshLinesOf(lane);
    setClass(this.linesBtn, 'is-active', !!ml);
    this.linesBtn.setAttribute('aria-pressed', String(!!ml));
    if (ml && this.lineColor.value.slice(0, 7) !== ml.color) this.lineColor.set(ml.color, true);
    for (const [n, b] of this.lineCounts) { setClass(b, 'is-active', !!ml && n === ml.count); b.disabled = !ml; }
    this.fill();
  }

  /** Mesh lines on in `color`, or off with null; one undo step. */
  private setLines(color: string | null): void {
    const t = this.target();
    if (!t || !laneOf(t.c, this.kind)) return;
    this.engine.run('Mesh lines', (m) => updateFree(m, t.c.id, (cc) => (color ? keyOps.setLaneOption(cc, this.kind, 'lines', color) : keyOps.clearLaneOption(cc, this.kind, 'lines'))));
  }

  /** The default count leaves no field in the file. */
  private setLineCount(n: number): void {
    const t = this.target();
    if (!t || !laneOf(t.c, this.kind)) return;
    this.engine.run('Mesh lines', (m) => updateFree(m, t.c.id, (cc) => (n === MESH_LINES_DEFAULT ? keyOps.clearLaneOption(cc, this.kind, 'lineCount') : keyOps.setLaneOption(cc, this.kind, 'lineCount', n))));
  }

  /** Smooth is the default and leaves no field in the file; the other two are written on the lane. */
  private setResample(id: 'smooth' | 'nearest' | 'high'): void {
    const t = this.target();
    const lane = t ? laneOf(t.c, this.kind) : null;
    if (!t || !lane) return;
    this.engine.run('Resample quality', (m) => updateFree(m, t.c.id, (cc) => (id === 'smooth' ? keyOps.clearLaneOption(cc, this.kind, 'resample') : keyOps.setLaneOption(cc, this.kind, 'resample', id))));
  }

  private count(): number { return this.kind === 'distort' ? 4 : warpSize(this.last?.lane ?? null) * warpRows(this.last?.lane ?? null); }

  private grow(axis: 'col' | 'row'): void {
    const t = this.target();
    if (!t) return;
    const lane = laneOf(t.c, 'warp');
    if (!lane) return;
    const cols = warpSize(lane) + (axis === 'col' ? 1 : 0), rows = warpRows(lane) + (axis === 'row' ? 1 : 0);
    this.engine.run(axis === 'col' ? 'Add warp column' : 'Add warp row', (m) => updateFree(m, t.c.id, (cc) => keyOps.setWarpGrid(cc, cols, rows)));
  }

  private ids(i: number): [string, string] {
    if (this.kind === 'distort') return [DISTORT_IDS[i * 2], DISTORT_IDS[i * 2 + 1]];
    const n = warpSize(this.last?.lane ?? null);
    return [warpId(Math.floor(i / n), i % n, 'x'), warpId(Math.floor(i / n), i % n, 'y')];
  }

  /** Patches the picker and the two numbers to the handle in `warpMode.handle` at the Playhead. */
  private fill(): void {
    const l = this.last;
    if (!l) return;
    const total = this.count();
    const n = warpSize(l.lane);
    for (let i = 0; i < MAX_HANDLES; i++) {
      const o = this.pick.options[i];
      o.hidden = i >= total;
      o.disabled = i >= total;
      if (i < total) o.textContent = this.kind === 'distort' ? CORNERS[i] : `R${Math.floor(i / n) + 1} C${(i % n) + 1}`;
    }
    const h = Math.min(warpMode.handle, total - 1);
    setValue(this.pick, String(h));
    const vals = l.lane ? evalLane(l.c, l.lane, this.engine.frame - l.c.start) : {};
    const [ix, iy] = this.ids(h);
    setValue(this.fx, String(Math.round((vals[ix] ?? 0) * 10) / 10));
    setValue(this.fy, String(Math.round((vals[iy] ?? 0) * 10) / 10));
  }

  /** Typed offsets become a key at the Playhead for that node, like a drag does. */
  private enter(): void {
    const t = this.target();
    if (!t) return;
    const lane = laneOf(t.c, this.kind);
    const [ix, iy] = this.ids(Math.min(warpMode.handle, this.count() - 1));
    const x = Number(this.fx.value), y = Number(this.fy.value);
    if (!Number.isFinite(x) || !Number.isFinite(y)) { this.fill(); return; }
    const { c, local } = t;
    if (local < 0 || local >= c.duration) return;
    const vals = { ...(lane ? evalLane(c, lane, local) : {}), [ix]: x, [iy]: y };
    const ease = newKeyState().lastEase;
    // one commit, one undo step; a card opened before any drag makes the lane first
    this.engine.run(this.kind === 'warp' ? 'Warp Keyframe' : 'Distort Keyframe', (m) => updateFree(m, c.id, (cc) => keyOps.setKeys(laneOf(cc, this.kind) ? cc : ensureLane(cc, this.kind, local, m.addKeyAtStart, ease), this.kind, local, vals)));
  }

  private toggleBilinear(): void {
    const t = this.target();
    const lane = t ? laneOf(t.c, this.kind) : null;
    if (!t || !lane) return;
    const on = lane.options.bilinear !== true;
    this.engine.run('Bilinear', (m) => updateFree(m, t.c.id, (cc) => keyOps.setLaneOption(cc, this.kind, 'bilinear', on)));
  }

  private toggleEven(): void {
    const t = this.target();
    if (!t || !laneOf(t.c, this.kind)) return;
    const on = !evenLines(t.c);
    this.engine.run(KEEP_LINES, (m) => updateFree(m, t.c.id, (cc) => keyOps.setKeepLines(cc, this.kind, on)));
  }

  private target(): { c: Content; local: number } | null {
    const c = oneTarget(this.engine);
    return c ? { c, local: this.engine.frame - c.start } : null;
  }

  /** Every node (or corner) back to rest at the Playhead, as a key. */
  private reset(): void {
    const t = this.target();
    const lane = t ? laneOf(t.c, this.kind) : null;
    if (!t || !lane) return;
    const zero: Record<string, number> = {};
    for (const s of laneChannels(lane)) zero[s.id] = 0;
    const { c, local } = t;
    this.engine.run(this.kind === 'warp' ? 'Reset Warp' : 'Reset Distort', (m) => updateFree(m, c.id, (cc) => keyOps.setKeys(cc, this.kind, local, zero)));
  }

  private resize(n: number): void {
    const t = this.target();
    if (!t) return;
    const { c } = t;
    this.engine.run('Warp mesh size', (m) => updateFree(m, c.id, (cc) => keyOps.setWarpSize(cc, n)));
  }
}
