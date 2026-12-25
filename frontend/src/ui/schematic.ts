import type { Engine } from '../engine/engine';
import { setCameraFollow } from '../engine/camera';
import { setLayerHidden, setLayerLocked } from '../engine/layer-ops';
import { setParent, unparent } from '../engine/parenting';
import { CAMERA, NODE_H, NODE_W, TABLE, fxGraph, schematicGraph, setNodePos, type SchGraph, type SchNode } from '../engine/schematic-ops';
import { moveFx, setFxOff } from '../engine/fx/stack';
import { kindSpec } from '../engine/keys';
import { updateContent } from '../engine/ops';
import { el, q, setClass, setHidden, setText, setTitle } from './dom';
import { t } from './i18n';
import { icon } from './icons';

/** What the Schematic asks of the window: the right-click menus of a node and of a link. */
export interface SchematicHooks {
  /** An empty `id` is a right-click beside every node. */
  nodeMenu(id: string, x: number, y: number): void;
  /** `child` is the block whose parent link it is, or 'camera' for the camera's follow link. */
  wireMenu(child: string, x: number, y: number): void;
}

const SVGNS = 'http://www.w3.org/2000/svg';
/** The wire layer is one large SVG centred on the world's origin, so links far from it still draw and take clicks. */
const HALF = 10000;
const MODE_KEY = 'formmorpheus.schematic.mode';

type Press =
  | { kind: 'pan'; x0: number; y0: number; px: number; py: number; pointer: number }
  | { kind: 'node'; id: string; x0: number; y0: number; nx: number; ny: number; moved: boolean; pointer: number }
  | { kind: 'out' | 'in'; id: string; pointer: number };

/**
 * The Schematic tab of the Timeline panel: the table, every block on the movie's own layers and the camera as nodes,
 * with a link from each block to the block it follows (or to the table) and from the followed block to the camera.
 * Drag from a node's right dot to another node to make that one follow it, or to the camera; drag from a node's left
 * dot to another node to follow that one, or to the table to follow nothing. Nodes are built once and patched in place.
 */
export class SchematicView {
  readonly root: HTMLElement;
  readonly bar: HTMLElement;
  private readonly view: HTMLElement;
  private readonly world: HTMLElement;
  private readonly wires: SVGSVGElement;
  private readonly wireG: SVGGElement;
  private readonly temp: SVGPathElement;
  private readonly nodeEls = new Map<string, HTMLElement>();
  private readonly folderEls = new Map<string, HTMLElement>();
  private readonly wireEls = new Map<string, { hit: SVGPathElement; line: SVGPathElement }>();
  private graph: SchGraph | null = null;
  private zoom = 1;
  private panX = 48;
  private panY = 32;
  private fitted = false;
  private queued = 0;
  private press: Press | null = null;
  /** A node being dragged shows here before it is let go and saved. */
  private dragAt: { id: string; x: number; y: number } | null = null;
  private selWire: string | null = null;
  /** Stage: who follows whom. FX: each block's effects in the order they apply, to the Output. */
  private modeNow: 'stage' | 'fx' = 'stage';
  /** The effect node picked in the FX Schematic (Delete removes that effect). */
  private selNode: string | null = null;
  hooks: SchematicHooks | null = null;

  constructor(private readonly engine: Engine, private readonly run: (id: string) => void) {
    this.root = el(`<section class="fm-sch" aria-label="${t('Schematic')}">
<div class="fm-sch-bar"><span class="fm-sch-mode" role="group" aria-label="${t('Schematic')}"><button class="fm-sch-seg" type="button" data-mode="stage" title="${t('Stage Schematic: who follows whom, the table and the camera')}">${t('Stage')}</button><button class="fm-sch-seg" type="button" data-mode="fx" title="${t('FX Schematic: each block\'s effects in the order they apply, to the output')}">${t('FX')}</button></span><span class="fm-sch-hint" data-for="stage">${t('Drag from a node\'s right dot to another node to make it follow, or to the Camera; from its left dot to the Table to follow nothing.')}</span><span class="fm-sch-hint" data-for="fx" hidden>${t('Right-click a block to add an effect; drag an effect sideways to change the order; its switch turns it off.')}</span><span class="fm-sch-gap"></span>
<button class="fm-sch-btn" type="button" data-run="sch-focus" title="${t('Focus on Current: the picked block\'s node in the middle')}">${icon('search', 14)}</button>
<button class="fm-sch-btn" type="button" data-run="sch-fit" title="${t('Fit to Window')}">${icon('fitView', 14)}</button>
<button class="fm-sch-btn" type="button" data-run="sch-reset-layout" title="${t('Reset Layout: every node back to its place by its links')}">${icon('refresh', 14)}</button>
</div>
<div class="fm-sch-view" tabindex="0" role="application" aria-label="${t('Schematic')}"><div class="fm-sch-world"></div></div>
</section>`);
    this.bar = q(this.root, '.fm-sch-bar');
    this.view = q(this.root, '.fm-sch-view');
    this.world = q(this.root, '.fm-sch-world');
    this.wires = document.createElementNS(SVGNS, 'svg');
    this.wires.setAttribute('class', 'fm-sch-wires');
    this.wires.setAttribute('width', String(HALF * 2));
    this.wires.setAttribute('height', String(HALF * 2));
    this.wireG = document.createElementNS(SVGNS, 'g');
    this.wireG.setAttribute('transform', `translate(${HALF} ${HALF})`);
    this.temp = document.createElementNS(SVGNS, 'path');
    this.temp.setAttribute('class', 'fm-sch-temp');
    this.temp.style.display = 'none';
    this.wireG.appendChild(this.temp);
    this.wires.appendChild(this.wireG);
    this.world.appendChild(this.wires);
    this.bar.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-run], [data-mode]');
      if (b?.dataset.mode) this.setMode(b.dataset.mode === 'fx' ? 'fx' : 'stage');
      else if (b?.dataset.run) this.run(b.dataset.run);
    });
    try { if (localStorage.getItem(MODE_KEY) === 'fx') this.modeNow = 'fx'; } catch { /* Stage */ }
    this.patchMode();
    this.view.addEventListener('pointerdown', (e) => this.down(e));
    this.view.addEventListener('pointermove', (e) => this.move(e));
    this.view.addEventListener('pointerup', (e) => this.up(e));
    this.view.addEventListener('pointercancel', (e) => this.up(e));
    this.view.addEventListener('wheel', (e) => this.wheel(e), { passive: false });
    this.view.addEventListener('dblclick', (e) => this.dbl(e));
    this.view.addEventListener('contextmenu', (e) => this.context(e));
    this.view.addEventListener('keydown', (e) => this.key(e));
    for (const ev of ['movie', 'selection'] as const) engine.on(ev, () => this.schedule());
    window.addEventListener('resize', () => this.schedule());
  }

  schedule(): void {
    if (this.queued || this.root.offsetParent === null) return;
    this.queued = requestAnimationFrame(() => { this.queued = 0; this.patch(); });
  }

  /** The block whose parent link, or 'camera', is picked. */
  get pickedWire(): string | null { return this.selWire; }

  get mode(): 'stage' | 'fx' { return this.modeNow; }

  /** The picked effect node of the FX Schematic: its block and lane. */
  get pickedFx(): { block: string; lane: string } | null {
    const n = this.selNode && this.modeNow === 'fx' ? this.graph?.byId.get(this.selNode) : null;
    return n?.fx && n.block ? { block: n.block.id, lane: n.fx.lane } : null;
  }

  /** Switches between the Stage and the FX Schematic; the nodes of the other are built afresh, once. */
  setMode(mode: 'stage' | 'fx'): void {
    if (mode === this.modeNow) return;
    this.modeNow = mode;
    try { localStorage.setItem(MODE_KEY, mode); } catch { /* not kept */ }
    for (const row of this.nodeEls.values()) row.remove();
    this.nodeEls.clear();
    for (const w of this.wireEls.values()) { w.hit.remove(); w.line.remove(); }
    this.wireEls.clear();
    this.selWire = null;
    this.selNode = null;
    this.fitted = false;
    this.patchMode();
    this.schedule();
  }

  private patchMode(): void {
    for (const b of Array.from(this.bar.querySelectorAll<HTMLElement>('[data-mode]'))) {
      const on = b.dataset.mode === this.modeNow;
      setClass(b, 'is-on', on);
      b.setAttribute('aria-pressed', String(on));
    }
    for (const h of Array.from(this.bar.querySelectorAll<HTMLElement>('.fm-sch-hint'))) setHidden(h, h.dataset.for !== this.modeNow);
    setClass(this.root, 'is-fx', this.modeNow === 'fx');
  }

  /** Fits every node in the view. */
  fit(): void {
    const g = this.graph;
    const r = this.view.getBoundingClientRect();
    if (!g || !r.width || !r.height) return;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const n of g.nodes) { const p = this.at(n); x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x + NODE_W); y1 = Math.max(y1, p.y + NODE_H); }
    const pad = 40;
    this.zoom = Math.max(0.25, Math.min(1.25, Math.min(r.width / (x1 - x0 + pad * 2), r.height / (y1 - y0 + pad * 2))));
    this.panX = (r.width - (x1 - x0) * this.zoom) / 2 - x0 * this.zoom;
    this.panY = (r.height - (y1 - y0) * this.zoom) / 2 - y0 * this.zoom;
    this.applyView();
  }

  /** Puts the picked block's node in the middle of the view. */
  focus(): void {
    const g = this.graph;
    const id = this.engine.selection.content[0];
    const n = g && id ? g.byId.get(id) : null;
    const r = this.view.getBoundingClientRect();
    if (!n || !r.width) return;
    const p = this.at(n);
    this.panX = r.width / 2 - (p.x + NODE_W / 2) * this.zoom;
    this.panY = r.height / 2 - (p.y + NODE_H / 2) * this.zoom;
    this.applyView();
  }

  private applyView(): void {
    this.world.style.transform = `translate(${Math.round(this.panX)}px, ${Math.round(this.panY)}px) scale(${this.zoom})`;
  }

  private at(n: SchNode): { x: number; y: number } {
    return this.dragAt && this.dragAt.id === n.id ? this.dragAt : n;
  }

  /** World px under a client point. */
  private toWorld(cx: number, cy: number): { x: number; y: number } {
    const r = this.view.getBoundingClientRect();
    return { x: (cx - r.left - this.panX) / this.zoom, y: (cy - r.top - this.panY) / this.zoom };
  }

  private nodeAt(target: EventTarget | null): string | null {
    return (target as HTMLElement | null)?.closest<HTMLElement>('.fm-sch-node')?.dataset.id ?? null;
  }

  private down(e: PointerEvent): void {
    if (e.button !== 0) return;
    const tg = e.target as Element;
    const wire = this.modeNow === 'stage' ? tg.closest<SVGElement>('[data-wire]') : null;
    if (wire) { this.selWire = wire.getAttribute('data-wire'); this.view.focus(); this.patchWires(); return; }
    if (tg.closest('[data-act]')) return;
    const id = this.nodeAt(tg);
    // the FX Schematic's links follow the stacks: its dots are not dragged, a press there picks the node
    const port = this.modeNow === 'fx' ? undefined : (tg as HTMLElement).dataset?.port;
    this.view.focus();
    if (this.selWire) { this.selWire = null; this.patchWires(); }
    if (this.modeNow === 'fx' && this.selNode !== id) { this.selNode = id && this.graph?.byId.get(id)?.kind === 'fx' ? id : null; this.layout(); }
    if (id && port === 'out') this.press = { kind: 'out', id, pointer: e.pointerId };
    else if (id && port === 'in') this.press = { kind: 'in', id, pointer: e.pointerId };
    else if (id) {
      const n = this.graph?.byId.get(id);
      if (!n) return;
      this.press = { kind: 'node', id, x0: e.clientX, y0: e.clientY, nx: n.x, ny: n.y, moved: false, pointer: e.pointerId };
    } else this.press = { kind: 'pan', x0: e.clientX, y0: e.clientY, px: this.panX, py: this.panY, pointer: e.pointerId };
    this.view.setPointerCapture(e.pointerId);
  }

  private move(e: PointerEvent): void {
    const p = this.press;
    if (!p || p.pointer !== e.pointerId) return;
    if (p.kind === 'pan') { this.panX = p.px + e.clientX - p.x0; this.panY = p.py + e.clientY - p.y0; this.applyView(); return; }
    if (p.kind === 'node') {
      // in the FX Schematic only an effect moves, and only along its row
      const fxMode = this.modeNow === 'fx';
      if (fxMode && !this.graph?.byId.get(p.id)?.fx) return;
      const dx = (e.clientX - p.x0) / this.zoom, dy = fxMode ? 0 : (e.clientY - p.y0) / this.zoom;
      if (!p.moved && Math.hypot(dx, dy) * this.zoom < 4) return;
      p.moved = true;
      this.dragAt = { id: p.id, x: p.nx + dx, y: p.ny + dy };
      this.layout();
      return;
    }
    // a link being drawn: from the out dot to the pointer, or from the pointer to the in dot
    const n = this.graph?.byId.get(p.id);
    if (!n) return;
    const a = this.at(n), w = this.toWorld(e.clientX, e.clientY);
    const d = p.kind === 'out' ? wirePath(a.x + NODE_W, a.y + NODE_H / 2, w.x, w.y) : wirePath(w.x, w.y, a.x, a.y + NODE_H / 2);
    this.temp.setAttribute('d', d);
    this.temp.style.display = '';
    const over = this.nodeAt(document.elementFromPoint(e.clientX, e.clientY));
    for (const [id, nodeEl] of this.nodeEls) setClass(nodeEl, 'is-target', id === over && id !== p.id);
  }

  private up(e: PointerEvent): void {
    const p = this.press;
    if (!p || p.pointer !== e.pointerId) return;
    this.press = null;
    if (this.view.hasPointerCapture(e.pointerId)) this.view.releasePointerCapture(e.pointerId);
    this.temp.style.display = 'none';
    for (const nodeEl of this.nodeEls.values()) setClass(nodeEl, 'is-target', false);
    if (e.type === 'pointercancel') { this.dragAt = null; this.layout(); return; }
    if (p.kind === 'pan') return;
    const frame = this.engine.frame;
    if (p.kind === 'node') {
      const at = this.dragAt;
      this.dragAt = null;
      if (this.modeNow === 'fx') {
        // an effect dragged along its row takes the place among its block's effects where it was let go
        const n = this.graph?.byId.get(p.id);
        if (p.moved && at && n?.fx && n.block) {
          const blockId = n.block.id, lane = n.fx.lane;
          const to = (this.graph?.nodes ?? []).filter((x) => x.fx && x.block?.id === blockId && x.id !== n.id && x.x + NODE_W / 2 < at.x + NODE_W / 2).length;
          if (to !== n.fx.index) { this.engine.run('Reorder effects', (m) => updateContent(m, blockId, (c) => moveFx(c, lane, to))); return; }
          this.layout();
          return;
        }
        if (p.moved) { this.layout(); return; }
      } else if (p.moved && at) { this.engine.view((m) => setNodePos(m, p.id, at.x, at.y)); return; }
      const n = this.graph?.byId.get(p.id);
      if ((n?.kind === 'block' || n?.kind === 'fx') && n.track && n.block) this.engine.select([n.block.id], n.track.id);
      return;
    }
    const over = this.nodeAt(document.elementFromPoint(e.clientX, e.clientY));
    if (!over || over === p.id) return;
    if (p.kind === 'out') {
      // the node let go on follows the one the link came from; the camera follows it
      if (over === CAMERA) { const id = p.id; if (id !== TABLE) this.engine.run('Camera Follow', (m) => setCameraFollow(m, { id, amount: 1 })); return; }
      if (over === TABLE || p.id === TABLE) {
        if (p.id === TABLE) { const child = over; if (child !== CAMERA) this.engine.run('Follow Nothing', (m) => unparent(m, child, frame)); }
        return;
      }
      const child = over, parent = p.id;
      this.engine.run('Set Parent', (m) => setParent(m, child, parent, frame));
      return;
    }
    // from an in dot: the node follows the one let go on; the table frees it
    const child = p.id;
    if (child === CAMERA) { if (over !== TABLE) this.engine.run('Camera Follow', (m) => setCameraFollow(m, { id: over, amount: 1 })); else this.engine.run('Camera Follow Off', (m) => setCameraFollow(m, null)); return; }
    if (over === TABLE) { this.engine.run('Follow Nothing', (m) => unparent(m, child, frame)); return; }
    if (over === CAMERA) return;
    this.engine.run('Set Parent', (m) => setParent(m, child, over, frame));
  }

  private wheel(e: WheelEvent): void {
    e.preventDefault();
    const r = this.view.getBoundingClientRect();
    if (e.ctrlKey || e.metaKey || Math.abs(e.deltaY) >= Math.abs(e.deltaX)) {
      const z = Math.max(0.25, Math.min(2.5, this.zoom * Math.exp(-e.deltaY * 0.0015)));
      const mx = e.clientX - r.left, my = e.clientY - r.top;
      this.panX = mx - (mx - this.panX) * (z / this.zoom);
      this.panY = my - (my - this.panY) * (z / this.zoom);
      this.zoom = z;
    } else this.panX -= e.deltaX;
    this.applyView();
  }

  private dbl(e: MouseEvent): void {
    const id = this.nodeAt(e.target);
    const n = id ? this.graph?.byId.get(id) : null;
    if (n?.kind !== 'block' || !n.track || (e.target as HTMLElement).closest('[data-act], [data-port]')) return;
    this.engine.select([n.id], n.track.id);
    this.run('rename-content');
  }

  private context(e: MouseEvent): void {
    const wire = this.modeNow === 'stage' ? (e.target as Element).closest<SVGElement>('[data-wire]') : null;
    if (wire && this.hooks) { e.preventDefault(); this.selWire = wire.getAttribute('data-wire'); this.patchWires(); this.hooks.wireMenu(this.selWire ?? '', e.clientX, e.clientY); return; }
    const id = this.nodeAt(e.target);
    if (!this.hooks || !this.engine.movie) return;
    e.preventDefault();
    if (this.selWire) { this.selWire = null; this.patchWires(); }
    if (!id) { this.hooks.nodeMenu('', e.clientX, e.clientY); return; }
    const n = this.graph?.byId.get(id);
    if ((n?.kind === 'block' || n?.kind === 'fx') && n.track && n.block) {
      // several picked blocks stay picked, the clicked one first: Focus and Duplicate work on the first
      const own = n.block.id, all = this.engine.selection.content;
      this.engine.select(n.kind === 'block' && all.includes(own) ? [own, ...all.filter((x) => x !== own)] : [own], n.track.id);
    }
    if (this.modeNow === 'fx') { this.selNode = n?.kind === 'fx' ? id : null; this.layout(); }
    this.hooks.nodeMenu(id, e.clientX, e.clientY);
  }

  private key(e: KeyboardEvent): void {
    if ((e.key === 'Delete' || e.key === 'Backspace') && (this.selWire || this.pickedFx)) {
      e.preventDefault();
      this.run(this.selWire ? 'sch-delete-link' : 'sch-fx-remove');
    } else if (e.key === 'Escape' && (this.selWire || this.selNode)) { this.selWire = null; this.selNode = null; this.layout(); }
  }

  /** Takes the picked link off: the block follows nothing, or the camera follows nothing. */
  deleteLink(which: string | null = this.selWire): void {
    if (!which) return;
    const frame = this.engine.frame;
    if (which === CAMERA) this.engine.run('Camera Follow Off', (m) => setCameraFollow(m, null));
    else this.engine.run('Follow Nothing', (m) => unparent(m, which, frame));
    this.selWire = null;
  }

  private patch(): void {
    const m = this.engine.movie;
    this.graph = m ? (this.modeNow === 'fx' ? fxGraph(m) : schematicGraph(m)) : null;
    if (this.selWire && this.graph && !this.graph.byId.has(this.selWire)) this.selWire = null;
    if (this.selNode && this.graph && !this.graph.byId.has(this.selNode)) this.selNode = null;
    this.layout();
    if (!this.fitted && this.graph && this.graph.nodes.length) { this.fitted = true; this.fit(); }
    else this.applyView();
  }

  /** Node rows, folder boxes and links, in place. */
  private layout(): void {
    const g = this.graph;
    const seen = new Set<string>();
    const picked = new Set(this.engine.selection.content);
    if (g) {
      for (const n of g.nodes) {
        seen.add(n.id);
        let row = this.nodeEls.get(n.id);
        if (!row) {
          // in the FX Schematic a block has no parent dot (its stack starts there) and the Output no out dot
          const inDot = n.kind !== 'table' && !(this.modeNow === 'fx' && n.kind === 'block');
          const outDot = n.kind !== 'camera' && n.kind !== 'output';
          const toggles = n.kind === 'block' ? '<button class="fm-sch-tg" type="button" data-act="eye"></button><button class="fm-sch-tg" type="button" data-act="lock"></button>' : n.kind === 'fx' ? '<button class="fm-sch-sw" type="button" role="switch" data-act="fxoff"></button>' : '';
          row = el(`<div class="fm-sch-node" data-id="${n.id}" data-kind="${n.kind}">${inDot ? '<span class="fm-sch-port is-in" data-port="in"></span>' : ''}<span class="fm-sch-ic" aria-hidden="true"></span><span class="fm-sch-txt"><span class="fm-sch-name"></span><span class="fm-sch-sub"></span></span>${toggles}${outDot ? '<span class="fm-sch-port is-out" data-port="out"></span>' : ''}</div>`);
          row.addEventListener('click', (e) => this.toggle(e, n.id));
          q(row, '.fm-sch-ic').innerHTML = n.fx ? kindSpec(n.fx.lane).icon : icon(n.kind === 'table' ? 'layers' : n.kind === 'camera' ? 'camera' : n.kind === 'output' ? 'film' : 'shape', 14);
          this.nodeEls.set(n.id, row);
          this.world.appendChild(row);
        }
        this.patchNode(row, n, g, picked);
      }
    }
    for (const [id, row] of this.nodeEls) if (!seen.has(id)) { row.remove(); this.nodeEls.delete(id); }
    this.patchFolders();
    this.patchWires();
  }

  private toggle(e: MouseEvent, id: string): void {
    const act = (e.target as HTMLElement).closest<HTMLElement>('[data-act]')?.dataset.act;
    const node = this.graph?.byId.get(id);
    const tr = node?.track;
    if (!act || !tr) return;
    if (act === 'fxoff' && node?.fx && node.block) {
      const blockId = node.block.id, lane = node.fx.lane, off = !node.fx.off;
      this.engine.run(off ? 'Effect off' : 'Effect on', (m) => updateContent(m, blockId, (c) => setFxOff(c, lane, off)));
      return;
    }
    if (act === 'eye') this.engine.run(tr.hidden ? 'Show Layer' : 'Hide Layer', (m) => setLayerHidden(m, tr.id, !tr.hidden));
    if (act === 'lock') this.engine.run(tr.locked ? 'Unlock Layer' : 'Lock Layer', (m) => setLayerLocked(m, tr.id, !tr.locked));
  }

  private patchNode(row: HTMLElement, n: SchNode, g: SchGraph, picked: Set<string>): void {
    const p = this.at(n);
    const tf = `translate(${Math.round(p.x)}px, ${Math.round(p.y)}px)`;
    if (row.style.transform !== tf) row.style.transform = tf;
    const name = n.kind === 'block' ? n.name : t(n.name);
    setText(q(row, '.fm-sch-name'), name);
    const sub = n.fx ? t(n.fx.off ? 'Off' : 'On')
      : n.kind === 'output' ? t('What the movie shows')
      : n.kind === 'block' && n.track ? (n.folder ? `${n.folder.name} / ${n.track.name}` : n.track.name) : n.kind === 'table' ? t('Follows nothing') : g.follow ? t('Follows a block') : t('Stays put');
    setClass(row, 'is-off', !!n.fx?.off);
    setClass(row, 'is-sel', !!this.selNode && this.selNode === n.id);
    if (n.fx) {
      const sw = q<HTMLButtonElement>(row, '[data-act="fxoff"]');
      const on = String(!n.fx.off);
      if (sw.getAttribute('aria-checked') !== on) sw.setAttribute('aria-checked', on);
      setTitle(sw, t(n.fx.off ? 'Turn the effect on' : 'Turn the effect off'));
    }
    setText(q(row, '.fm-sch-sub'), sub);
    setTitle(row, `${name} · ${sub}`);
    setClass(row, 'is-picked', picked.has(n.id));
    setClass(row, 'is-follow', n.id === g.follow);
    const tr = n.track;
    setClass(row, 'is-hidden', !!tr?.hidden);
    setClass(row, 'is-locked', !!tr?.locked);
    if (tr && n.kind === 'block') {
      const hl = tr.color ?? '';
      if ((row.dataset.hl ?? '') !== hl) { if (hl) row.dataset.hl = hl; else delete row.dataset.hl; }
      const btn = (act: string, on: boolean, ic: string, title: string): void => {
        const b = q<HTMLButtonElement>(row, `[data-act="${act}"]`);
        const s = on ? 'on' : 'off';
        if (b.dataset.state !== s) { b.dataset.state = s; b.innerHTML = icon(ic, 12); }
        setTitle(b, t(title));
        b.setAttribute('aria-pressed', String(on));
      };
      btn('eye', tr.hidden, tr.hidden ? 'eyeOff' : 'eye', tr.hidden ? 'Show Layer' : 'Hide Layer');
      btn('lock', !!tr.locked, tr.locked ? 'lock' : 'unlock', tr.locked ? 'Unlock Layer' : 'Lock Layer');
    }
  }

  /** A box behind the nodes of each folder's layers, with the folder's name. */
  private patchFolders(): void {
    const g = this.graph;
    const seen = new Set<string>();
    if (g) {
      const boxes = new Map<string, { name: string; x0: number; y0: number; x1: number; y1: number }>();
      for (const n of g.nodes) {
        if (!n.folder) continue;
        const p = this.at(n);
        const b = boxes.get(n.folder.id) ?? { name: n.folder.name, x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
        b.x0 = Math.min(b.x0, p.x); b.y0 = Math.min(b.y0, p.y); b.x1 = Math.max(b.x1, p.x + NODE_W); b.y1 = Math.max(b.y1, p.y + NODE_H);
        boxes.set(n.folder.id, b);
      }
      for (const [id, b] of boxes) {
        seen.add(id);
        let box = this.folderEls.get(id);
        if (!box) {
          box = el(`<div class="fm-sch-folder" aria-hidden="true"><span class="fm-sch-folder-name"></span></div>`);
          this.folderEls.set(id, box);
          this.world.insertBefore(box, this.wires);
        }
        setText(q(box, '.fm-sch-folder-name'), b.name);
        const pad = 10, top = 20;
        box.style.transform = `translate(${Math.round(b.x0 - pad)}px, ${Math.round(b.y0 - top)}px)`;
        box.style.width = `${Math.round(b.x1 - b.x0 + pad * 2)}px`;
        box.style.height = `${Math.round(b.y1 - b.y0 + top + pad)}px`;
      }
    }
    for (const [id, box] of this.folderEls) if (!seen.has(id)) { box.remove(); this.folderEls.delete(id); }
  }

  private patchWires(): void {
    const g = this.graph;
    const seen = new Set<string>();
    const link = (key: string, from: SchNode, to: SchNode, cls: string): void => {
      seen.add(key);
      let w = this.wireEls.get(key);
      if (!w) {
        const hit = document.createElementNS(SVGNS, 'path');
        hit.setAttribute('class', 'fm-sch-hit');
        hit.setAttribute('data-wire', key);
        const line = document.createElementNS(SVGNS, 'path');
        line.setAttribute('data-wire', key);
        w = { hit, line };
        this.wireEls.set(key, w);
        this.wireG.insertBefore(hit, this.temp);
        this.wireG.insertBefore(line, this.temp);
      }
      const a = this.at(from), b = this.at(to);
      const d = wirePath(a.x + NODE_W, a.y + NODE_H / 2, b.x, b.y + NODE_H / 2);
      if (w.line.getAttribute('d') !== d) { w.line.setAttribute('d', d); w.hit.setAttribute('d', d); }
      const c = `fm-sch-wire ${cls}${this.selWire === key ? ' is-sel' : ''}`;
      if (w.line.getAttribute('class') !== c) w.line.setAttribute('class', c);
    };
    if (g) {
      for (const l of g.links) {
        const a = g.byId.get(l.from), b = g.byId.get(l.to);
        if (a && b) link(l.key, a, b, l.cls);
      }
    }
    for (const [key, w] of this.wireEls) if (!seen.has(key)) { w.hit.remove(); w.line.remove(); this.wireEls.delete(key); }
    if (this.modeNow === 'stage') setHidden(q(this.root, '.fm-sch-hint[data-for="stage"]'), !!g && g.nodes.some((n) => n.kind === 'block' && n.parent !== TABLE));
  }
}

/** A link's curve from an out dot to an in dot, leaving and arriving level. */
function wirePath(x0: number, y0: number, x1: number, y1: number): string {
  const k = Math.max(40, Math.abs(x1 - x0) / 2);
  const r = (v: number): number => Math.round(v * 10) / 10;
  return `M${r(x0)} ${r(y0)} C${r(x0 + k)} ${r(y0)} ${r(x1 - k)} ${r(y1)} ${r(x1)} ${r(y1)}`;
}
