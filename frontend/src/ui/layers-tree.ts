import type { Engine } from '../engine/engine';
import type { Content, Movie, Track } from '../engine/types';
import { groupCtx } from '../engine/group-ctx';
import { ownerGroup } from '../engine/group-inner-ops';
import { groupsOn, layerKind, layerTree, listOf, moveLayer, moveLayerTo, renameLayer, setLayerHidden, setLayerLocked, setLayerPinned, updateTrack, type LayerKind, type LayerNode } from '../engine/layer-ops';
import { FILTER_RGB, folderById, folderCount, moveFolder, placeLayer, renameFolder, setFolderLayers } from '../engine/folder-ops';
import type { LayerFolder } from '../engine/types';
import { el, q, setClass, setHidden, setTitle } from './dom';
import { promptName } from './dialogs';
import { layerPick } from './layer-pick';
import { folderFold } from './folder-fold';
import { t, tn } from './i18n';
import { icon } from './icons';
import { openGroups } from './group-open';
import { followPick } from './follow-pick';

/** What the Layers panel asks of the window: a layer's right-click menu, and a Library row let go on it. */
export interface LayersTreeHooks {
  /** The + button: what kind of layer to add. */
  addMenu(anchor: HTMLElement): void;
  layerMenu(trackId: string, x: number, y: number, inner: boolean): void;
  /** A folder's right-click menu. */
  folderMenu(folderId: string, x: number, y: number): void;
  /** `raw` is the dragged row's value; `on` a layer to put it on at the Playhead, or `newAt` where a new layer goes first. */
  drop(raw: string, target: { on: string } | { newAt: number; parent: string | null }): void;
}

/** The drag types the panel takes from the Library. */
export const LT_DROP_TYPES = ['application/x-formmorpheus-lib', 'application/x-formmorpheus-symbol'];

export const KIND_ICON: Record<LayerKind, string> = {
  empty: 'layers', vector: 'penTool', fbf: 'penTool', flipbook: 'flipbook', drawing: 'brush', image: 'image', video: 'film', sound: 'play',
  text: 'typeTool', shape: 'shape', group: 'folder', character: 'folderOpen', symbol: 'smartObject', mixed: 'layers',
};
export const KIND_LABEL: Record<LayerKind, string> = {
  empty: 'Empty layer', vector: 'Vector layer', fbf: 'Frame-by-frame layer', flipbook: 'Frame-by-frame layer', drawing: 'Drawing layer', image: 'Picture layer', video: 'Video layer',
  sound: 'Sound layer', text: 'Text layer', shape: 'Shape layer', group: 'Group', character: 'Character', symbol: 'Symbol', mixed: 'Layer of clips',
};

const STORE_H = 'formmorpheus.layers.height';

/**
 * The Layers panel: the movie's layers top to bottom (the top one draws over the others), and inside an opened group
 * or character its own layers, indented. Each row has its fold, a glyph for what it holds, its name and color, and
 * buttons to pin it to the Timeline, show or hide it and lock it. A click makes a layer the active one and picks its
 * block at the Playhead; a drag re-orders layers among their neighbours; a Library row let go on a layer goes there at
 * the Playhead, and between layers onto a new layer. Rows are built once per layer and patched in place.
 */
export class LayersTree {
  readonly root: HTMLElement;
  private readonly list: HTMLElement;
  private readonly line: HTMLElement;
  private readonly rows = new Map<string, HTMLElement>();
  private readonly nodes = new Map<string, LayerNode>();
  /** Opened groups: shared with the Dream Timeline and Objects. */
  private readonly open = openGroups;
  /** Folders whose layers are folded away (the panel's own view, not saved). */
  private readonly shutFolders = folderFold.shut;
  private queued = 0;
  /** A row being dragged: a layer's id, or `f:` and a folder's. `to.at` is the place in the target list without the dragged rows; `folder` the folder a top-level place is in. */
  private drag: { id: string; y0: number; pointer: number; on: boolean; to: { parent: string | null; at: number; folder?: string | null } | null } | null = null;
  private dropAt: { on: string } | { newAt: number; parent: string | null } | null = null;
  hooks: LayersTreeHooks | null = null;

  constructor(private readonly engine: Engine, private readonly run: (id: string) => void) {
    this.root = el(`<section class="fm-lt" aria-label="${t('Layers')}">
<header class="fm-lt-head"><button class="fm-lt-hb fm-lt-foldall" type="button" aria-expanded="true" title="${t('Collapse Layers')}" aria-label="${t('Collapse Layers')}">${icon('chevronDown', 14)}</button><span class="fm-lt-title">${t('Layers')}</span><span class="fm-lt-gap"></span>
<button class="fm-lt-hb" type="button" data-run="folder-new" title="${t('New Folder: the active layer and the picked ones')}">${icon('folder', 14)}</button>
<button class="fm-lt-hb" type="button" data-add aria-haspopup="menu" title="${t('New Layer')}">${icon('plus', 15)}</button>
<button class="fm-lt-hb" type="button" data-run="frames-delete-layer" title="${t('Delete Layer')}">${icon('delete', 15)}</button>
</header>
<div class="fm-lt-list" role="tree" aria-label="${t('Layers')}"><div class="fm-lt-line" hidden></div></div>
<p class="fm-lt-empty" hidden>${t('No layers yet. Press New Layer, or drop something from the Library here.')}</p>
<div class="fm-lt-size" role="separator" aria-orientation="horizontal" aria-label="${t('Resize the Layers panel')}"></div>
</section>`);
    this.list = q(this.root, '.fm-lt-list');
    this.line = q(this.root, '.fm-lt-line');
    try { const h = Number(localStorage.getItem(STORE_H)); if (h >= 96) this.root.style.setProperty('--fm-lt-h', `${Math.round(h)}px`); } catch { /* the default height */ }
    const foldBtn = q<HTMLButtonElement>(this.root, '.fm-lt-foldall');
    const fold = (on: boolean): void => {
      this.root.classList.toggle('is-folded', on);
      const word = t(on ? 'Expand Layers' : 'Collapse Layers');
      foldBtn.title = word;
      foldBtn.setAttribute('aria-label', word);
      foldBtn.setAttribute('aria-expanded', String(!on));
      foldBtn.innerHTML = icon(on ? 'chevronRight' : 'chevronDown', 14);
    };
    try { if (localStorage.getItem(STORE_H + '.folded') === '1') fold(true); } catch { /* open */ }
    foldBtn.addEventListener('click', () => {
      const on = !this.root.classList.contains('is-folded');
      fold(on);
      try { localStorage.setItem(STORE_H + '.folded', on ? '1' : '0'); } catch { /* not kept */ }
    });
    q(this.root, '.fm-lt-head').addEventListener('click', (e) => {
      const add = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-add]');
      if (add) { this.hooks?.addMenu(add); return; }
      const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-run]');
      if (b && !b.disabled && b.dataset.run) this.run(b.dataset.run);
    });
    this.list.addEventListener('click', (e) => this.click(e));
    this.list.addEventListener('dblclick', (e) => this.rename(e));
    this.list.addEventListener('contextmenu', (e) => {
      const fid = this.folderAt(e.target);
      if (fid && this.hooks) { e.preventDefault(); this.hooks.folderMenu(fid, e.clientX, e.clientY); return; }
      const n = this.nodeOf(e.target);
      if (!n || !this.hooks) return;
      e.preventDefault();
      if (e.ctrlKey && e.button === 0) { this.click(e); return; }
      const inPick = layerPick.size > 0 && (n.track.id === this.activeId() || layerPick.has(n.track.id));
      if (!inPick) { layerPick.clear(); this.activate(n); }
      this.hooks.layerMenu(n.track.id, e.clientX, e.clientY, !!n.group);
    });
    this.list.addEventListener('pointerdown', (e) => this.down(e));
    window.addEventListener('pointermove', (e) => this.move(e));
    window.addEventListener('pointerup', (e) => this.up(e));
    window.addEventListener('pointercancel', (e) => this.up(e));
    this.list.addEventListener('dragover', (e) => this.dragOver(e));
    this.list.addEventListener('dragleave', (e) => { if (!this.list.contains(e.relatedTarget as Node)) this.clearDrop(); });
    this.list.addEventListener('drop', (e) => this.dropped(e));
    this.list.addEventListener('keydown', (e) => this.key(e));
    this.sizer();
    for (const ev of ['movie', 'selection', 'time', 'projects'] as const) engine.on(ev, () => this.schedule());
    layerPick.on(() => this.schedule());
    folderFold.on(() => this.schedule());
    openGroups.on(() => this.schedule());
  }

  schedule(): void {
    if (this.queued || this.root.offsetParent === null) return;
    this.queued = requestAnimationFrame(() => { this.queued = 0; this.patch(); });
  }

  isOpen(groupId: string): boolean { return this.open.has(groupId); }

  /** Opens or closes a group's own layers. */
  toggle(groupId: string): void {
    if (this.open.has(groupId)) this.open.delete(groupId); else this.open.add(groupId);
    this.schedule();
  }

  /** Opens every group around block `id`, so its layer shows. */
  reveal(m: Movie, id: string): void {
    let g = ownerGroup(m.tracks, id);
    let changed = false;
    while (g) { if (!this.open.has(g.id)) { this.open.add(g.id); changed = true; } g = ownerGroup(m.tracks, g.id); }
    if (changed) this.schedule();
  }

  /** The layer that is active: the one holding the part picked inside a group, else the current layer. */
  activeId(): string | null {
    const m = this.engine.movie;
    if (!m) return null;
    const p = groupCtx.picked;
    if (p) {
      const g = ownerGroup(m.tracks, p);
      const hit = g?.tracks.find((tr) => tr.content.some((c) => c.id === p));
      if (hit) return hit.id;
    }
    return this.engine.selection.track;
  }

  /** The folder of a folder row under `target`. */
  private folderAt(target: EventTarget | null): string | null {
    return (target as HTMLElement | null)?.closest<HTMLElement>('.fm-lt-row')?.dataset.folder ?? null;
  }

  /** Folder row clicks: the fold, and the eye, lock and Timeline box of all its layers at once. */
  private folderClick(e: MouseEvent, fid: string): void {
    const m = this.engine.movie;
    if (!m || !folderById(m, fid)) return;
    const act = (e.target as HTMLElement).closest<HTMLElement>('[data-act]')?.dataset.act;
    const flip = (field: 'hidden' | 'locked' | 'pinned'): boolean => { const c = folderCount(m, fid, field); return c.on < c.all; };
    if (act === 'eye') { const on = flip('hidden'); this.engine.run(on ? 'Hide Folder' : 'Show Folder', (mv) => setFolderLayers(mv, fid, 'hidden', on)); return; }
    if (act === 'lock') { const on = flip('locked'); this.engine.run(on ? 'Lock Folder' : 'Unlock Folder', (mv) => setFolderLayers(mv, fid, 'locked', on)); return; }
    if (act === 'pin') { const on = flip('pinned'); this.engine.view((mv) => setFolderLayers(mv, fid, 'pinned', on)); this.schedule(); return; }
    folderFold.toggle(fid);
  }

  private nodeOf(target: EventTarget | null): LayerNode | null {
    const id = (target as HTMLElement | null)?.closest<HTMLElement>('.fm-lt-row')?.dataset.id;
    return id ? this.nodes.get(id) ?? null : null;
  }

  /** The block on a layer at the Playhead (its own frames), else its first. */
  private blockAt(n: LayerNode): Content | null {
    const f = this.engine.frame - n.base;
    return n.track.content.find((c) => f >= c.start && f < c.start + c.duration) ?? n.track.content[0] ?? null;
  }

  /** The layer and what is on it are one choice: its block at the Playhead is picked with it. */
  private activate(n: LayerNode): void {
    // the Playhead comes to the layer first (Settings, Timeline), so the block at the Playhead is the one shown
    followPick(this.engine, null, n.track.id);
    const c = this.blockAt(n);
    if (n.group) {
      if (c) this.engine.select([c.id]);
      else this.engine.select([n.group.id]);
      return;
    }
    // a movie layer is the layer itself: a part still picked inside its group lets go, so the group can be chosen
    // again straight after one of its own layers
    this.engine.selectOwn(c ? [c.id] : [], n.track.id);
  }

  private click(e: MouseEvent): void {
    if (this.suppressClick) { this.suppressClick = false; return; }
    const fid = this.folderAt(e.target);
    if (fid) { this.folderClick(e, fid); return; }
    const n = this.nodeOf(e.target);
    if (!n) return;
    const act = (e.target as HTMLElement).closest<HTMLElement>('[data-act]')?.dataset.act;
    const tr = n.track;
    if (act === 'fold') { const g = groupsOn(tr)[0]; if (g) { for (const x of groupsOn(tr)) this.toggleQuiet(x.id, !this.open.has(g.id)); this.schedule(); } return; }
    if (act === 'eye') { this.engine.run(tr.hidden ? 'Show Layer' : 'Hide Layer', (m) => setLayerHidden(m, tr.id, !tr.hidden)); return; }
    if (act === 'lock') { this.engine.run(tr.locked ? 'Unlock Layer' : 'Lock Layer', (m) => setLayerLocked(m, tr.id, !tr.locked)); return; }
    if (act === 'pin') { this.engine.view((m) => setLayerPinned(m, tr.id, !tr.pinned)); this.schedule(); return; }
    // Ctrl or Cmd picks a layer too (or lets it go) without moving the active one; Shift picks every layer from the
    // active one to this one. Picked layers show their channels in the Timeline with the active and the ticked ones
    if (e.ctrlKey || e.metaKey) { if (tr.id !== this.activeId()) { layerPick.toggle(tr.id); this.selectPicked(); } return; }
    if (e.shiftKey) {
      const order = Array.from(this.nodes.keys());
      const a = order.indexOf(this.activeId() ?? ''), b = order.indexOf(tr.id);
      if (a >= 0 && b >= 0) { layerPick.set(order.slice(Math.min(a, b), Math.max(a, b) + 1).filter((id) => id !== order[a])); this.selectPicked(); return; }
    }
    layerPick.clear();
    this.activate(n);
  }

  /** The blocks at the Playhead of the active layer and every picked one, selected together on the Stage. */
  private selectPicked(): void {
    // inside a group the active part stays the selection; Group takes it with the layers picked beside it (group-picked.ts)
    if (groupCtx.picked) return;
    const ids: string[] = [];
    for (const id of [this.activeId(), ...layerPick.ids()]) {
      const n = id ? this.nodes.get(id) : null;
      const c = n && !n.group ? this.blockAt(n) : null;
      if (c && !ids.includes(c.id)) ids.push(c.id);
    }
    if (ids.length) this.engine.select(ids, this.engine.selection.track);
  }

  private toggleQuiet(id: string, on: boolean): void { if (on) this.open.add(id); else this.open.delete(id); }

  private rename(e: MouseEvent): void {
    const fid = this.folderAt(e.target);
    const f = fid && this.engine.movie ? folderById(this.engine.movie, fid) : null;
    if (f && !(e.target as HTMLElement).closest('[data-act]')) {
      // the first click of the double-click folded it: open it again
      folderFold.set(f.id, false);
      void promptName(t('Rename Folder'), f.name).then((name) => { if (name) this.engine.run('Rename Folder', (m) => renameFolder(m, f.id, name)); });
      return;
    }
    const n = this.nodeOf(e.target);
    if (!n || (e.target as HTMLElement).closest('[data-act]')) return;
    const tr = n.track;
    void promptName(t('Rename Layer'), tr.name).then((name) => { if (name) this.engine.run('Rename Layer', (m) => renameLayer(m, tr.id, name)); });
  }

  /** Up and Down make the layer above or below active; F2 renames it. */
  private key(e: KeyboardEvent): void {
    const id = this.activeId();
    const order = Array.from(this.nodes.keys());
    const i = id ? order.indexOf(id) : -1;
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      const j = Math.max(0, Math.min(order.length - 1, i + (e.key === 'ArrowUp' ? -1 : 1)));
      const n = this.nodes.get(order[j]);
      if (n) { e.preventDefault(); this.activate(n); this.rows.get(n.track.id)?.focus(); }
    } else if (e.key === 'F2' && id) {
      const row = this.rows.get(id);
      if (row) { e.preventDefault(); row.dispatchEvent(new MouseEvent('dblclick', { bubbles: true })); }
    }
  }

  // re-ordering by dragging a row among its neighbours

  private suppressClick = false;

  private down(e: PointerEvent): void {
    if (e.button !== 0 || (e.target as HTMLElement).closest('[data-act]')) return;
    const fid = this.folderAt(e.target);
    if (fid) { this.drag = { id: `f:${fid}`, y0: e.clientY, pointer: e.pointerId, on: false, to: null }; return; }
    const n = this.nodeOf(e.target);
    if (!n || n.track.locked) return;
    this.drag = { id: n.track.id, y0: e.clientY, pointer: e.pointerId, on: false, to: null };
  }

  /** Siblings of a layer: the rows that share its parent list, in order. */
  private siblings(id: string): HTMLElement[] {
    const n = this.nodes.get(id);
    if (!n) return [];
    const parent = n.group?.id ?? '';
    return Array.from(this.list.querySelectorAll<HTMLElement>('.fm-lt-row[data-id]')).filter((r) => (this.nodes.get(r.dataset.id ?? '')?.group?.id ?? '') === parent);
  }

  private move(e: PointerEvent): void {
    const d = this.drag;
    if (!d || e.pointerId !== d.pointer) return;
    if (!d.on && Math.abs(e.clientY - d.y0) < 5) return;
    d.on = true;
    setClass(this.rows.get(d.id) ?? null, 'is-dragging', true);
    // the row under the pointer: its middle on a layer that holds a group puts the layer inside that group (at its
    // top); above or below the middle puts it before or after that row, among that row's own neighbours
    const m = this.engine.movie;
    if (!m) return;
    const dragFolder = d.id.startsWith('f:') ? d.id.slice(2) : null;
    // a dragged folder carries its layers and what is open under them
    const carried = (r: HTMLElement): boolean => {
      if (!dragFolder) return r.dataset.id === d.id || this.inside(r.dataset.id ?? '', d.id);
      if (r.dataset.folder === dragFolder) return true;
      const top = this.topOf(r.dataset.id ?? '');
      return !!top && top.folder === dragFolder;
    };
    const rows = Array.from(this.list.querySelectorAll<HTMLElement>('.fm-lt-row')).filter((r) => !carried(r));
    let hit: HTMLElement | null = null;
    let b: DOMRect | null = null;
    for (const r of rows) {
      const rb = r.getBoundingClientRect();
      if (e.clientY < rb.top || e.clientY > rb.bottom) continue;
      hit = r; b = rb;
      break;
    }
    for (const r of this.rows.values()) setClass(r, 'is-drop', false);
    // the movie's own layers without the dragged ones: the places a top-level drop counts in
    const rest = m.tracks.filter((x) => (dragFolder ? x.folder !== dragFolder : x.id !== d.id));
    if (!hit || !b) {
      // past the last row: the bottom of the movie's own layers, out of any folder
      d.to = { parent: null, at: rest.length, folder: null };
      const last = rows[rows.length - 1];
      if (last) this.showLine(last.getBoundingClientRect().bottom, undefined); else setHidden(this.line, true);
      return;
    }
    const mid = e.clientY > b.top + b.height / 4 && e.clientY < b.bottom - b.height / 4;
    const after = e.clientY > b.top + b.height / 2;
    const fid = hit.dataset.folder;
    if (fid) {
      const first = rest.findIndex((x) => x.folder === fid);
      let last = first;
      while (first >= 0 && rest[last + 1]?.folder === fid) last++;
      // the middle of a folder row (or under it while it is open) puts a layer at the top of that folder
      if (!dragFolder && (mid || (after && !this.shutFolders.has(fid)))) {
        d.to = { parent: null, at: first >= 0 ? first : rest.length, folder: fid };
        setClass(hit, 'is-drop', true);
        setHidden(this.line, true);
        return;
      }
      if (first < 0) { d.to = null; setHidden(this.line, true); return; }
      d.to = { parent: null, at: after ? last + 1 : first, folder: null };
      this.showLine(after ? b.bottom : b.top, hit);
      return;
    }
    const n = this.nodes.get(hit.dataset.id ?? '');
    if (!n) { d.to = null; setHidden(this.line, true); return; }
    const g = groupsOn(n.track)[0];
    if (n.group || (g && mid && !dragFolder)) {
      if (dragFolder) { d.to = null; setHidden(this.line, true); return; }
      // into a group (the middle of a layer that holds one), or among a group's own layers
      if (g && mid) { d.to = { parent: g.id, at: 0 }; setClass(hit, 'is-drop', true); setHidden(this.line, true); return; }
      const parent = n.group?.id ?? null;
      const sib = rows.filter((r) => (this.nodes.get(r.dataset.id ?? '')?.group?.id ?? null) === parent && !!r.dataset.id);
      const i = sib.indexOf(hit);
      d.to = { parent, at: after ? i + 1 : i };
      this.showLine(after ? b.bottom : b.top, hit);
      return;
    }
    // among the movie's own layers: a layer of a folder takes the dropped layer into that folder
    const i = rest.findIndex((x) => x.id === n.track.id);
    d.to = { parent: null, at: after ? i + 1 : i, folder: dragFolder ? null : n.track.folder ?? null };
    this.showLine(after ? b.bottom : b.top, hit);
  }

  /** The movie's own layer a row belongs to: itself, or the top layer it is opened under. */
  private topOf(id: string): import('../engine/types').Track | null {
    let n = this.nodes.get(id);
    while (n?.group) {
      const gid = n.group.id;
      n = [...this.nodes.values()].find((x) => x.track.content.some((c) => c.id === gid));
    }
    return n?.track ?? null;
  }

  /** Whether row `id` is a layer inside one of layer `of`'s groups (shown under it). */
  private inside(id: string, of: string): boolean {
    let n = this.nodes.get(id);
    while (n?.group) {
      const gid = n.group.id;
      const holder = [...this.nodes.values()].find((x) => x.track.content.some((c) => c.id === gid));
      if (!holder) return false;
      if (holder.track.id === of) return true;
      n = holder;
    }
    return false;
  }

  private up(e: PointerEvent): void {
    const d = this.drag;
    if (!d || e.pointerId !== d.pointer) return;
    this.drag = null;
    setHidden(this.line, true);
    setClass(this.rows.get(d.id) ?? null, 'is-dragging', false);
    for (const r of this.rows.values()) setClass(r, 'is-drop', false);
    if (!d.on) return;
    this.suppressClick = true;
    setTimeout(() => { this.suppressClick = false; }, 0);
    const m = this.engine.movie;
    const to = d.to;
    if (!m || !to || e.type === 'pointercancel') return;
    if (d.id.startsWith('f:')) {
      const fid = d.id.slice(2);
      const from = m.tracks.findIndex((x) => x.folder === fid);
      if (from !== to.at) this.engine.run('Move Folder', (mv) => moveFolder(mv, fid, to.at));
      return;
    }
    const own = listOf(m.tracks, d.id);
    if (!own) return;
    // `to.at` already leaves the dragged layer out of its list
    const from = own.list.findIndex((x) => x.id === d.id);
    const same = (own.group?.id ?? null) === to.parent;
    if (!to.parent) {
      const folder = to.folder ?? null;
      if (same && to.at === from && (own.list[from].folder ?? null) === folder) return;
      if (folder) folderFold.set(folder, false);
      this.engine.run('Move Layer', (mv) => (same ? placeLayer(mv, d.id, to.at, folder) : placeLayer(moveLayerTo(mv, d.id, null, to.at), d.id, to.at, folder)));
      return;
    }
    if (same && to.at === from) return;
    if (to.parent !== own.group?.id) this.open.add(to.parent);
    // a layer put inside a group leaves its folder: folders hold the movie's own layers only
    const loose = (mv: Movie): Movie => updateTrack(mv, d.id, (x) => { const { folder: _f, ...r } = x; return r; });
    this.engine.run('Move Layer', (mv) => loose(same ? moveLayer(mv, d.id, to.at) : moveLayerTo(mv, d.id, to.parent, to.at)));
  }

  private showLine(clientY: number, indentFrom: HTMLElement | undefined): void {
    const lr = this.list.getBoundingClientRect();
    const indent = indentFrom ? Number(indentFrom.style.getPropertyValue('--depth') || '0') : 0;
    this.line.style.top = `${Math.round(clientY - lr.top + this.list.scrollTop - 1)}px`;
    this.line.style.setProperty('--depth', String(indent));
    setHidden(this.line, false);
  }

  // Library rows dropped on the panel

  private dragOver(e: DragEvent): void {
    const types = e.dataTransfer?.types ?? [];
    if (!LT_DROP_TYPES.some((x) => types.includes(x))) return;
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
    const row = (e.target as HTMLElement).closest<HTMLElement>('.fm-lt-row');
    const n = row ? this.nodes.get(row.dataset.id ?? '') : null;
    let target: { on: string } | { newAt: number; parent: string | null };
    if (n && row) {
      const r = row.getBoundingClientRect();
      const band = Math.min(6, r.height / 4);
      // a place among the movie's own layers counts in the movie's list, folded folders and all
      const i = n.group ? this.siblings(n.track.id).indexOf(row) : (this.engine.movie?.tracks.findIndex((x) => x.id === n.track.id) ?? 0);
      if (e.clientY < r.top + band) { target = { newAt: i, parent: n.group?.id ?? null }; this.showLine(r.top, row); }
      else if (e.clientY > r.bottom - band) { target = { newAt: i + 1, parent: n.group?.id ?? null }; this.showLine(r.bottom, row); }
      else { target = { on: n.track.id }; setHidden(this.line, true); }
    } else if (row?.dataset.folder) {
      // on a folder row: a new layer just above the folder
      const fid = row.dataset.folder;
      target = { newAt: Math.max(0, this.engine.movie?.tracks.findIndex((x) => x.folder === fid) ?? 0), parent: null };
      this.showLine(row.getBoundingClientRect().top, row);
    } else {
      const top = Array.from(this.list.querySelectorAll<HTMLElement>('.fm-lt-row')).filter((r2) => !this.nodes.get(r2.dataset.id ?? '')?.group);
      target = { newAt: this.engine.movie?.tracks.length ?? top.length, parent: null };
      const last = top[top.length - 1];
      if (last) this.showLine(last.getBoundingClientRect().bottom, last); else setHidden(this.line, true);
    }
    this.dropAt = target;
    for (const [id, r] of this.rows) setClass(r, 'is-drop', 'on' in target && target.on === id);
  }

  private clearDrop(): void {
    this.dropAt = null;
    setHidden(this.line, true);
    for (const r of this.rows.values()) setClass(r, 'is-drop', false);
  }

  private dropped(e: DragEvent): void {
    const dt = e.dataTransfer;
    const at = this.dropAt;
    this.clearDrop();
    if (!dt || !at || !this.hooks) return;
    const sym = dt.getData(LT_DROP_TYPES[1]);
    const raw = sym ? `sym:${sym}` : dt.getData(LT_DROP_TYPES[0]);
    if (!raw) return;
    e.preventDefault();
    e.stopPropagation();
    this.hooks.drop(raw, at);
  }

  private sizer(): void {
    const handle = q(this.root, '.fm-lt-size');
    let start: { y: number; h: number; id: number } | null = null;
    handle.addEventListener('pointerdown', (e) => {
      start = { y: e.clientY, h: this.root.getBoundingClientRect().height, id: e.pointerId };
      handle.setPointerCapture(e.pointerId);
    });
    handle.addEventListener('pointermove', (e) => {
      if (!start || e.pointerId !== start.id) return;
      const h = Math.max(96, Math.min(window.innerHeight * 0.75, start.h + e.clientY - start.y));
      this.root.style.setProperty('--fm-lt-h', `${Math.round(h)}px`);
    });
    const end = (): void => {
      if (!start) return;
      start = null;
      try { localStorage.setItem(STORE_H, String(Math.round(this.root.getBoundingClientRect().height))); } catch { /* not kept */ }
    };
    handle.addEventListener('pointerup', end);
    handle.addEventListener('pointercancel', end);
  }

  private patch(): void {
    const m = this.engine.movie;
    const nodes = m ? layerTree(m, (id) => this.open.has(id)) : [];
    setHidden(q(this.root, '.fm-lt-empty'), !m || nodes.length > 0);
    this.nodes.clear();
    const seen = new Set<string>();
    const active = this.activeId();
    // the bin takes the picked layers too, and says how many
    const many = m && layerPick.size && active ? new Set([active, ...layerPick.ids()].filter((id) => listOf(m.tracks, id))).size : 1;
    setTitle(q(this.root, '[data-run="frames-delete-layer"]'), many > 1 ? tn(many, 'Delete Layer', 'Delete {n} Layers') : t('Delete Layer'));
    let prev: Element | null = null;
    const place = (row: HTMLElement): void => {
      const want: Element | null = prev ? prev.nextElementSibling : this.list.firstElementChild;
      if (want !== row) this.list.insertBefore(row, want);
      prev = row;
    };
    // a folder's row comes before its first layer; its layers (and what is opened under them) sit one step in
    let inFolder: LayerFolder | null = null;
    for (const n of nodes) {
      const id = n.track.id;
      if (!n.group) {
        const f = m && n.track.folder ? folderById(m, n.track.folder) : null;
        if (f && f !== inFolder) {
          const key = `f:${f.id}`;
          seen.add(key);
          let frow = this.rows.get(key);
          if (!frow) {
            frow = el(`<div class="fm-lt-row fm-lt-folder" role="treeitem" tabindex="-1"><button class="fm-lt-ic fm-lt-fold" type="button" data-act="fold"></button><button class="fm-lt-ic fm-lt-tl" type="button" role="checkbox" data-act="pin"></button><span class="fm-lt-kind" aria-hidden="true">${icon('folder', 13)}</span><span class="fm-lt-name"></span><span class="fm-lt-look" aria-hidden="true"></span><span class="fm-lt-chip" aria-hidden="true"></span><button class="fm-lt-ic" type="button" data-act="eye"></button><button class="fm-lt-ic" type="button" data-act="lock"></button></div>`);
            frow.dataset.folder = f.id;
            this.rows.set(key, frow);
          }
          place(frow);
          this.patchFolderRow(frow, f, m!);
        }
        inFolder = f;
      }
      if (inFolder && this.shutFolders.has(inFolder.id)) continue;
      seen.add(id);
      this.nodes.set(id, n);
      let row = this.rows.get(id);
      if (!row) {
        row = el(`<div class="fm-lt-row" role="treeitem" tabindex="-1"><button class="fm-lt-ic fm-lt-fold" type="button" data-act="fold"></button><button class="fm-lt-ic fm-lt-tl" type="button" role="checkbox" data-act="pin"></button><span class="fm-lt-kind" aria-hidden="true"></span><span class="fm-lt-name"></span><span class="fm-lt-chip" aria-hidden="true"></span><button class="fm-lt-ic" type="button" data-act="eye"></button><button class="fm-lt-ic" type="button" data-act="lock"></button></div>`);
        row.dataset.id = id;
        this.rows.set(id, row);
      }
      place(row);
      this.patchRow(row, n, active, inFolder ? 1 : 0);
      // a folder's layers carry its color as a band at their start, as in Channels and the Sequencer
      const fhl = inFolder ? inFolder.color ?? 'plain' : '';
      if ((row.dataset.fhl ?? '') !== fhl) { if (fhl) row.dataset.fhl = fhl; else delete row.dataset.fhl; }
    }
    for (const [id, row] of this.rows) if (!seen.has(id)) { row.remove(); this.rows.delete(id); }
    // the drop line stays the list's last child, after every row
    if (this.list.lastElementChild !== this.line) this.list.appendChild(this.line);
  }

  /** A folder's row: its fold, the Timeline box, eye and lock of all its layers (a dash when only some), its name and look. */
  private patchFolderRow(row: HTMLElement, f: LayerFolder, m: Movie): void {
    const name = q(row, '.fm-lt-name');
    if (name.textContent !== f.name) name.textContent = f.name;
    setTitle(name, f.name);
    const shut = this.shutFolders.has(f.id);
    const fold = q<HTMLButtonElement>(row, '[data-act="fold"]');
    const fs = shut ? 'shut' : 'open';
    if (fold.dataset.state !== fs) { fold.dataset.state = fs; fold.innerHTML = icon(shut ? 'chevronRight' : 'chevronDown', 12); }
    setTitle(fold, t(shut ? 'Show its layers' : 'Hide its layers'));
    const k = q(row, '.fm-lt-kind');
    const ks = shut ? 'shut' : 'open';
    if (k.dataset.state !== ks) { k.dataset.state = ks; k.innerHTML = icon(shut ? 'folder' : 'folderOpen', 13); }
    setTitle(k, t('Folder'));
    const state = (field: 'hidden' | 'locked' | 'pinned'): 'all' | 'some' | 'none' => {
      const c = folderCount(m, f.id, field);
      return c.on === 0 ? 'none' : c.on === c.all ? 'all' : 'some';
    };
    const pin = state('pinned');
    const tl = q<HTMLButtonElement>(row, '[data-act="pin"]');
    if (tl.dataset.state !== pin) {
      tl.dataset.state = pin;
      tl.innerHTML = `<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><rect x="2.5" y="2.5" width="11" height="11" rx="2.5" fill="none" stroke="currentColor" stroke-width="1.4"/>${pin === 'all' ? '<path d="M5 8.2l2 2 4-4.4" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>' : pin === 'some' ? '<path d="M5.5 8h5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>' : ''}</svg>`;
    }
    tl.setAttribute('aria-checked', pin === 'all' ? 'true' : pin === 'some' ? 'mixed' : 'false');
    setTitle(tl, t(pin === 'all' ? 'Its layers show in the Timeline: click to clear them all' : 'Show all its layers in the Timeline'));
    const btn = (act: string, s: 'all' | 'some' | 'none', on: string, off: string, title: string): void => {
      const b = q<HTMLButtonElement>(row, `[data-act="${act}"]`);
      if (b.dataset.state !== s) { b.dataset.state = s; b.innerHTML = icon(s === 'all' ? on : off, 13); }
      setTitle(b, t(title));
      b.setAttribute('aria-pressed', s === 'all' ? 'true' : s === 'some' ? 'mixed' : 'false');
    };
    const hid = state('hidden'), lock = state('locked');
    btn('eye', hid, 'eyeOff', 'eye', hid === 'all' ? 'Show Its Layers' : 'Hide Its Layers');
    btn('lock', lock, 'lock', 'unlock', lock === 'all' ? 'Unlock Its Layers' : 'Lock Its Layers');
    // its opacity and color filter, when set, as a small swatch and a percent after the name
    const look = q(row, '.fm-lt-look');
    const rgb = f.filter ? FILTER_RGB[f.filter].map((v) => Math.round(v * 255)).join(',') : '';
    const pct = f.opacity !== undefined ? `${Math.round(f.opacity * 100)}%` : '';
    const sig = `${rgb}|${pct}`;
    if (look.dataset.sig !== sig) {
      look.dataset.sig = sig;
      look.innerHTML = `${rgb ? `<i style="background: rgb(${rgb})"></i>` : ''}${pct ? `<b>${pct}</b>` : ''}`;
    }
    setClass(row, 'is-hidden', hid === 'all');
    setClass(row, 'is-locked', lock === 'all');
    setClass(row, 'is-shut', shut);
    const hl = f.color ?? '';
    if ((row.dataset.hl ?? '') !== hl) { if (hl) row.dataset.hl = hl; else delete row.dataset.hl; }
  }

  private patchRow(row: HTMLElement, n: LayerNode, active: string | null, step = 0): void {
    const tr: Track = n.track;
    const depth = String(n.depth + step);
    if (row.style.getPropertyValue('--depth') !== depth) row.style.setProperty('--depth', depth);
    const kind = layerKind(tr);
    const k = q(row, '.fm-lt-kind');
    if (k.dataset.kind !== kind) { k.dataset.kind = kind; k.innerHTML = icon(KIND_ICON[kind], 13); }
    setTitle(k, t(KIND_LABEL[kind]));
    const name = q(row, '.fm-lt-name');
    if (name.textContent !== tr.name) name.textContent = tr.name;
    setTitle(name, tr.name);
    const groups = groupsOn(tr);
    const fold = q<HTMLButtonElement>(row, '[data-act="fold"]');
    const fstate = !groups.length ? 'none' : this.open.has(groups[0].id) ? 'open' : 'shut';
    if (fold.dataset.state !== fstate) {
      fold.dataset.state = fstate;
      fold.innerHTML = fstate === 'none' ? '' : icon(fstate === 'open' ? 'chevronDown' : 'chevronRight', 12);
      fold.disabled = fstate === 'none';
    }
    setTitle(fold, fstate === 'none' ? '' : t(fstate === 'open' ? 'Hide its layers' : 'Show its layers'));
    const hl = tr.color ?? '';
    if ((row.dataset.hl ?? '') !== hl) { if (hl) row.dataset.hl = hl; else delete row.dataset.hl; }
    const btn = (act: string, state: string, ic: string, title: string): void => {
      const b = q<HTMLButtonElement>(row, `[data-act="${act}"]`);
      if (b.dataset.state !== state) { b.dataset.state = state; b.innerHTML = icon(ic, 13); }
      setTitle(b, t(title));
      b.setAttribute('aria-pressed', String(state === 'on'));
    };
    // the Timeline box before the name: ticked, the layer's channels show in the Timeline whichever layer is active
    const tl = q<HTMLButtonElement>(row, '[data-act="pin"]');
    const now = tr.id === active || layerPick.has(tr.id);
    const shown = tr.pinned || now ? 'on' : 'off';
    const tlState = `${tr.pinned ? 'pin' : 'free'}-${shown}`;
    if (tl.dataset.state !== tlState) {
      tl.dataset.state = tlState;
      tl.innerHTML = `<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><rect x="2.5" y="2.5" width="11" height="11" rx="2.5" fill="none" stroke="currentColor" stroke-width="1.4"/>${tr.pinned ? '<path d="M5 8.2l2 2 4-4.4" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>' : now ? '<rect x="6" y="6" width="4" height="4" rx="1" fill="currentColor"/>' : ''}</svg>`;
    }
    setClass(row, 'is-picked', layerPick.has(tr.id));
    setTitle(tl, t(tr.pinned ? 'Shown in the Timeline: click to show it only while it is active' : 'Show in the Timeline: its channels stay in the Timeline whichever layer is active'));
    if (tl.getAttribute('aria-checked') !== String(!!tr.pinned)) tl.setAttribute('aria-checked', String(!!tr.pinned));
    btn('eye', tr.hidden ? 'off' : 'on', tr.hidden ? 'eyeOff' : 'eye', tr.hidden ? 'Show Layer' : 'Hide Layer');
    btn('lock', tr.locked ? 'on' : 'off', tr.locked ? 'lock' : 'unlock', tr.locked ? 'Unlock Layer' : 'Lock Layer');
    setClass(row, 'is-active', tr.id === active);
    setClass(row, 'is-hidden', !!tr.hidden);
    setClass(row, 'is-locked', !!tr.locked);
    setClass(row, 'is-pinned', !!tr.pinned);
    setClass(row, 'is-inner', !!n.group);
    const sel = String(tr.id === active);
    if (row.getAttribute('aria-selected') !== sel) row.setAttribute('aria-selected', sel);
  }
}
