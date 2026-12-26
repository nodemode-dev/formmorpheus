import type { Engine } from '../engine/engine';
import { content, kindName, locate } from '../engine/model';
import * as flipOps from '../engine/flip-ops';
import * as keyOps from '../engine/key-ops';
import * as ops from '../engine/ops';
import { BLEND_MODES, HIGHLIGHTS, type BlendMode, type Highlight, type MaskMode, type Movie } from '../engine/types';
import { el, q, setClass, setHidden, setText } from './dom';
import { icon } from './icons';
import { KeyClipRows } from './key-clip-rows';
import { Popover, popField, popRow, popSep, type PopRow } from './popover';
import { TrackMenu } from './track-menu';
import { BoilMake } from './boil-make';
import { canConvert } from './flip-convert';
import { canLinkPaths } from '../io/source-api';
import { canSplitLayers, layersToTracks } from '../engine/layer-split-ops';
import { bonesByLayer } from '../engine/bone-parts';
import type { InkOf } from '../engine/ink';
import { ParentPicker } from './parent-picker';
import { TransformRows } from './stage-box-menu';
import { ArrangeRows, EdRows } from './content-menu-ed';
import { pickAt } from './action-picker';
import { groupPicked, groupTargets, ungroupPicked, ungroupTarget } from './group-picked';
import { confirmAction } from './dialogs';
import { loadPrefs } from './prefs';
import '../styles/timeline-menu.css';

const MASKS: Array<[MaskMode, string]> = [['none', 'None'], ['clipping', 'Clipping'], ['alpha', 'Alpha'], ['luminance', 'Luminance']];
const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

export class ContentMenu {
  private readonly pop: Popover;
  private ids: string[] = [];
  private readonly tiles: Record<'cut' | 'copy' | 'duplicate' | 'paste', HTMLButtonElement>;
  private readonly keyRows = new KeyClipRows(() => this.pop.hide());
  private readonly range: HTMLInputElement;
  private readonly pct: HTMLElement;
  private readonly volume: HTMLElement;
  private readonly vrange: HTMLInputElement;
  private readonly vpct: HTMLElement;
  private readonly separate: PopRow;
  private readonly name;
  private readonly blend: PopRow;
  private readonly blendRows = new Map<BlendMode, PopRow>();
  private readonly hlRows = new Map<Highlight, PopRow>();
  private readonly maskRows = new Map<MaskMode, PopRow>();
  private readonly invert: PopRow;
  private readonly highlight: PopRow;
  private readonly mask: PopRow;
  private readonly split: PopRow;
  private readonly after: PopRow;
  private readonly reverse: PopRow;
  private readonly toFlip: PopRow;
  private readonly toBoil: PopRow;
  private readonly boilMake: BoilMake;
  private readonly toTracks: PopRow;
  private readonly fill: PopRow;
  private readonly splitLayers: PopRow;
  private readonly lip: PopRow;
  private readonly soundRow: PopRow;
  /** Shape, Solid and Adjustment: opens the Shape panel (ui/shape-panel.ts). */
  private readonly shapeRow: PopRow;
  onSound: (() => void) | null = null;
  /** Opens the lip-sync dialog for the selection (set by the app). */
  onLipsync: (() => void) | null = null;
  /** Converts the selection to a Flipbook (bakes non-Drawing content first); set by the app. */
  onConvert: ((ids: string[]) => void) | null = null;
  private readonly formvis: PopRow;
  onEditInFormvis: ((id: string) => void) | null = null;
  private readonly group: PopRow;
  private readonly ungroup: PopRow;
  private readonly makeChar: PopRow;
  private readonly saveChar: PopRow;
  private readonly mouthChar: PopRow;
  private readonly buildChar: PopRow;
  private readonly srcUpdate: PopRow;
  private readonly srcUnlink: PopRow;
  private readonly srcRelink: PopRow;
  private readonly flipOrder: PopRow;
  private readonly del: PopRow;
  private readonly track: TrackMenu;
  private readonly parents: ParentPicker;
  private readonly xform: TransformRows;
  /** Size, speed, freeze and transition rows (content-menu-ed.ts). */
  private readonly ed: EdRows;
  private readonly opacityBox: HTMLElement;
  /** Apply Action... on a character: the action card opens where the menu was opened. */
  private readonly applyAct: PopRow;
  /** Bring to Front, Bring Forward, Send Backward, Send to Back (content-menu-ed.ts). */
  private readonly arrange: ArrangeRows;
  private openX = 0;
  private openY = 0;
  constructor(private readonly engine: Engine, private readonly ink: InkOf | null = null) {
    this.pop = new Popover('fm-cm', 264, true);
    const body = this.pop.body;

    const tileRow = el<HTMLElement>('<div class="fm-cm-tiles"></div>');
    const tile = (name: 'cut' | 'copy' | 'duplicate' | 'paste', label: string, run: () => void): HTMLButtonElement => {
      const b = el<HTMLButtonElement>(`<button class="fm-cm-tile" type="button">${icon(name, 16)}<span></span></button>`);
      setText(q(b, 'span:last-child'), label);
      b.addEventListener('click', () => { run(); this.pop.hide(); });
      tileRow.appendChild(b);
      return b;
    };
    this.tiles = {
      cut: tile('cut', 'Cut', () => this.engine.copy(true, this.ids)),
      copy: tile('copy', 'Copy', () => this.engine.copy(false, this.ids)),
      duplicate: tile('duplicate', 'Duplicate', () => this.engine.duplicatePicked(this.ids)),
      paste: tile('paste', 'Paste', () => this.engine.paste(false)),
    };

    const opacity = el<HTMLElement>('<div class="fm-cm-opacity"><div class="fm-cm-opacity-head"><span>Opacity</span><span class="fm-cm-pct"></span></div><input class="fm-cm-range" type="range" min="0" max="100" step="1" aria-label="Opacity"></div>');
    this.range = q<HTMLInputElement>(opacity, 'input');
    this.pct = q<HTMLElement>(opacity, '.fm-cm-pct');
    this.range.addEventListener('input', () => {
      const v = this.range.valueAsNumber;
      this.paintRange(v);
      const ids = this.ids;
      this.engine.run('Opacity', (m) => ops.patchContent(m, ids, { opacity: v / 100 }), `opacity-${ids.join()}`);
    });
    this.range.addEventListener('change', () => this.engine.endGesture());

    this.volume = el<HTMLElement>('<div class="fm-cm-opacity fm-cm-volume"><div class="fm-cm-opacity-head"><span>Volume</span><span class="fm-cm-pct"></span></div><input class="fm-cm-range" type="range" min="0" max="200" step="1" aria-label="Volume"></div>');
    this.vrange = q<HTMLInputElement>(this.volume, 'input');
    this.vpct = q<HTMLElement>(this.volume, '.fm-cm-pct');
    this.vrange.addEventListener('input', () => {
      const v = this.vrange.valueAsNumber;
      this.paintVolume(v);
      const ids = this.ids;
      this.engine.run('Volume', (m) => ops.patchContent(m, ids, { volume: v / 100 }), `volume-${ids.join()}`);
    });
    this.vrange.addEventListener('change', () => this.engine.endGesture());

    this.separate = popRow('audio', 'Separate audio and video');
    this.separate.el.addEventListener('click', () => { this.separateAudio(); this.pop.hide(); });

    this.name = popField('rename', 'Rename', (v) => {
      const ids = this.ids;
      this.engine.run('Rename', (m) => ops.patchContent(m, ids, { name: v }));
      this.pop.hide();
    });

    this.highlight = popRow('highlight', 'Highlight', { sub: true });
    const hlPanel = Popover.panel('fm-pop fm-cm-sub fm-pop-sub');
    // the seven colors of the reference (red shows as Coral, orange as Amber); an older movie's teal still draws, it is only not offered
    for (const h of HIGHLIGHTS) {
      if (h === 'teal') continue;
      const r = popRow(null, h === 'red' ? 'Coral' : h === 'orange' ? 'Amber' : cap(h), { check: true });
      r.ico.appendChild(el<HTMLElement>(`<span class="fm-cm-dot" data-hl="${h}"></span>`));
      r.el.addEventListener('click', () => { this.patch({ highlight: h }, 'Highlight'); this.pop.hide(); });
      this.hlRows.set(h, r);
      hlPanel.appendChild(r.el);
    }
    this.pop.attachSub(this.highlight.el, hlPanel);

    this.blend = popRow('blendN', 'Blend mode', { sub: true });
    const blendPanel = Popover.panel('fm-pop fm-cm-sub fm-cm-blend fm-pop-sub');
    for (const b of BLEND_MODES) {
      const r = popRow(null, b.label, { check: true });
      r.setValue(b.short);
      r.el.addEventListener('click', () => { this.patch({ blend: b.id }, 'Blend Mode'); this.pop.hide(); });
      this.blendRows.set(b.id, r);
      blendPanel.appendChild(r.el);
    }
    this.pop.attachSub(this.blend.el, blendPanel);

    this.mask = popRow('mask', 'Mask', { sub: true });
    const maskPanel = Popover.panel('fm-pop fm-cm-sub fm-pop-sub');
    for (const [id, label] of MASKS) {
      const r = popRow(null, label, { check: true });
      r.el.addEventListener('click', () => { this.patch({ mask: id }, 'Mask'); this.pop.hide(); });
      this.maskRows.set(id, r);
      maskPanel.appendChild(r.el);
    }
    this.invert = popRow(null, 'Invert', { check: true });
    this.invert.el.addEventListener('click', () => {
      const on = !this.invert.el.classList.contains('is-checked');
      this.patch({ maskInvert: on }, 'Invert Mask');
      this.pop.hide();
    });
    maskPanel.append(popSep(), this.invert.el);
    this.pop.attachSub(this.mask.el, maskPanel);

    this.split = popRow('split', 'Split at Playhead');
    this.after = popRow('duplicateAfter', 'Duplicate after');
    this.reverse = popRow(null, 'Reverse keyframes');
    this.reverse.el.addEventListener('click', () => {
      const ids = this.ids;
      this.engine.run('Reverse Keyframes', (m) => ids.reduce((acc, id) => ops.updateContent(acc, id, (c) => keyOps.reverseKeys(c, undefined, true)), m));
      this.pop.hide();
    });
    this.toFlip = popRow('flipbook', 'Convert to Flipbook');
    this.toFlip.el.addEventListener('click', () => {
      const ids = this.ids;
      if (this.onConvert) this.onConvert(ids);
      else this.engine.run('Convert to Flipbook', (m) => { const r = flipOps.tracksToFlipbook(m, ids); return { movie: r.movie, select: [r.id] }; });
      this.pop.hide();
    });
    this.boilMake = new BoilMake(engine);
    this.toBoil = popRow('flipbook', 'Make Boil Frames...');
    this.toBoil.el.addEventListener('click', (e) => {
      const id = this.ids[0];
      this.pop.hide();
      if (id) this.boilMake.open(e.clientX, e.clientY, id);
    });
    this.toTracks = popRow('flipbook', 'Convert Flipbook to tracks');
    this.toTracks.el.addEventListener('click', () => {
      const id = this.ids[0];
      this.engine.run('Convert Flipbook to Tracks', (m) => { const r = flipOps.flipbookToTracks(m, id); return { movie: r.movie, select: r.ids }; });
      this.pop.hide();
    });
    this.fill = popRow('fillDuration', 'Fill duration');
    this.splitLayers = popRow('layers', 'Convert Layers to Tracks');
    this.splitLayers.el.addEventListener('click', () => {
      const id = this.ids[0];
      this.engine.run('Convert Layers to Tracks', (m) => {
        const c = m.tracks.flatMap((t) => t.content).find((x) => x.id === id), r = layersToTracks(m, id, c?.rig ? bonesByLayer(m, c, Math.max(0, Math.min(c.duration - 1, this.engine.frame - c.start)), this.ink) : undefined);
        return { movie: r.movie, select: r.ids };
      });
      this.pop.hide();
    });
    this.lip = popRow('audio', 'Lip-sync from Sound...');
    this.lip.el.addEventListener('click', () => { this.pop.hide(); this.onLipsync?.(); });
    this.soundRow = popRow('audio', 'Sound options...');
    this.soundRow.el.addEventListener('click', () => { this.pop.hide(); this.onSound?.(); });
    this.shapeRow = popRow('shape', 'Shape options...');
    this.shapeRow.el.addEventListener('click', () => { this.pop.hide(); document.dispatchEvent(new CustomEvent('fm:command', { detail: 'shape-options' })); });
    this.formvis = popRow('layers', 'Edit in formvis');
    this.formvis.el.addEventListener('click', () => { const id = this.ids[0]; this.pop.hide(); if (id) this.onEditInFormvis?.(id); });
    this.group = popRow('group', 'Group');
    this.ungroup = popRow('ungroup', 'Ungroup');
    this.makeChar = popRow('character', 'Make Character...');
    this.makeChar.el.addEventListener('click', () => { this.pop.hide(); document.dispatchEvent(new CustomEvent('fm:command', { detail: 'character.make' })); });
    this.saveChar = popRow('character', 'Save to Characters');
    this.saveChar.el.addEventListener('click', () => { this.pop.hide(); document.dispatchEvent(new CustomEvent('fm:command', { detail: 'character.save' })); });
    this.mouthChar = popRow('character', 'Use as Mouth Chart...');
    this.mouthChar.el.addEventListener('click', () => { this.pop.hide(); document.dispatchEvent(new CustomEvent('fm:command', { detail: 'character.mouth' })); });
    this.buildChar = popRow('character', 'Edit in Character Builder...');
    this.buildChar.el.addEventListener('click', () => { this.pop.hide(); document.dispatchEvent(new CustomEvent('fm:command', { detail: 'character.builder-edit' })); });
    const cmdRow = (ico: string, label: string, id: string): PopRow => {
      const r = popRow(ico, label);
      r.el.addEventListener('click', () => { this.pop.hide(); document.dispatchEvent(new CustomEvent('fm:command', { detail: id })); });
      return r;
    };
    this.srcUpdate = cmdRow('refresh', 'Update from Source...', 'character.source-update');
    this.srcUnlink = cmdRow('unlink', 'Unlink Source', 'character.source-unlink');
    this.srcRelink = cmdRow('link', 'Relink Source...', 'character.source-relink');
    this.flipOrder = popRow(null, 'Flip Content');
    this.flipOrder.el.addEventListener('click', () => { this.pop.hide(); document.dispatchEvent(new CustomEvent('fm:command', { detail: 'flip-order' })); });
    const trackRow = popRow('track', 'Track options', { sub: true });
    this.del = popRow('trash', 'Delete content', { danger: true });

    this.split.el.addEventListener('click', () => this.splitHere());
    this.after.el.addEventListener('click', () => { this.each('Duplicate After', (m, id) => ops.duplicateAfter(m, id)); this.pop.hide(); });
    this.fill.el.addEventListener('click', () => {
      const ids = this.ids;
      this.engine.run('Fill Duration', (m) => ids.reduce((acc, id) => ops.fillDuration(acc, id), m));
      this.pop.hide();
    });
    this.group.el.addEventListener('click', () => {
      groupPicked(this.engine);
      this.pop.hide();
    });
    this.ungroup.el.addEventListener('click', () => {
      ungroupPicked(this.engine);
      this.pop.hide();
    });
    this.del.el.addEventListener('click', () => {
      const ids = this.ids;
      this.pop.hide();
      // asks first when Settings says so, as the Delete key does
      void (async () => {
        if (loadPrefs().confirmDelete && !(await confirmAction('Delete content', 'Delete the selected content?', 'Delete', true))) return;
        this.engine.run('Delete', (m) => ops.deleteContent(m, ids));
      })();
    });

    this.track = new TrackMenu(engine);
    this.track.embed(this.pop, trackRow.el, () => this.trackOf());

    this.parents = new ParentPicker(engine, this.pop);
    this.xform = new TransformRows(engine, () => this.ids, () => this.pop.hide());
    this.ed = new EdRows(engine, this.pop, () => this.ids, () => this.pop.hide());
    this.opacityBox = opacity;
    this.applyAct = popRow('play', 'Apply Action...');
    this.applyAct.el.addEventListener('click', () => {
      this.pop.hide();
      // the command opens the card at pickAt (app/action-commands.ts), here the pointer that opened this menu
      pickAt.x = this.openX;
      pickAt.y = this.openY;
      document.dispatchEvent(new CustomEvent('fm:command', { detail: 'action-apply' }));
      pickAt.x = pickAt.y = Number.NaN;
    });
    this.arrange = new ArrangeRows(engine, this.pop, () => this.ids, () => this.pop.hide());
    // Sections with submenus keep the menu short: Transform, Time, Convert and More; a section with nothing to offer hides.
    const [sizeRow, speedRow, freezeRow, transitionRow, keyToolsRow] = this.ed.rows;
    const sTransform = this.section('rotate', 'Transform', [...this.xform.rows, sizeRow, this.parents.row.el]);
    const sTime = this.section('fillDuration', 'Time', [speedRow, freezeRow, transitionRow]);
    const sConvert = this.section('flipbook', 'Convert', [this.toFlip.el, this.toBoil.el, this.toTracks.el, this.splitLayers.el, this.separate.el]);
    const sMore = this.section('layers', 'More', [this.lip.el, this.soundRow.el, this.shapeRow.el, this.formvis.el, keyToolsRow]);
    body.append(tileRow, ...this.keyRows.els, popSep(), this.applyAct.el, opacity, this.volume, this.name.el, this.highlight.el, this.blend.el, this.mask.el, popSep(),
      sTransform, this.arrange.row.el, sTime, sConvert, sMore, popSep(),
      this.split.el, this.after.el, this.reverse.el, this.fill.el, this.flipOrder.el, this.group.el, this.ungroup.el, this.makeChar.el, this.saveChar.el, this.mouthChar.el, this.buildChar.el, this.srcUpdate.el, this.srcUnlink.el, this.srcRelink.el);
    // Track options and Delete stay in view under the list, however long it is
    this.foot.append(popSep(), trackRow.el, this.del.el);
    body.after(this.foot);
  }

  private readonly foot = el<HTMLElement>('<div class="fm-cm-foot"></div>');

  private readonly sections: Array<{ row: PopRow; kids: HTMLElement[] }> = [];
  private readonly added: Array<{ row: PopRow; shown: () => boolean }> = [];

  /** A row another file adds under Apply Action... (app/feature-kit.ts): it runs `run` and shows only while `shown` says so. */
  addRow(iconName: string | null, label: string, shown: () => boolean, run: () => void): void {
    const row = popRow(iconName, label);
    row.el.addEventListener('click', () => { this.pop.hide(); run(); });
    (this.tail ?? this.applyAct.el).after(row.el);
    this.tail = row.el;
    this.added.push({ row, shown });
  }

  /** The last row a feature added at the top level, so later rows follow it and not the inside of a submenu. */
  private tail: HTMLElement | null = null;

  /** A submenu of rows after the rows added before it (Add Effect); it hides when every row in it does. */
  addSubmenu(iconName: string, label: string, rows: Array<{ label: string; shown: () => boolean; run: () => void }>): void {
    const kids = rows.map((r) => {
      const row = popRow(null, r.label);
      row.el.addEventListener('click', () => { this.pop.hide(); r.run(); });
      this.added.push({ row, shown: r.shown });
      return row.el;
    });
    const sub = this.section(iconName, label, kids);
    (this.tail ?? this.applyAct.el).after(sub);
    this.tail = sub;
  }

  /** A submenu row holding `kids`; hidden by syncSections when every child is gone. */
  private section(iconName: string, label: string, kids: HTMLElement[]): HTMLElement {
    const row = popRow(iconName, label, { sub: true });
    const panel = Popover.panel('fm-pop fm-cm-sub fm-pop-sub');
    panel.append(...kids);
    this.pop.attachSub(row.el, panel);
    this.sections.push({ row, kids });
    return row.el;
  }

  private syncSections(): void {
    for (const s of this.sections) setClass(s.row.el, 'is-gone', s.kids.every((k) => k.classList.contains('is-gone') || k.hidden));
  }

  open(x: number, y: number): void {
    this.openX = x;
    this.openY = y;
    this.patchAll();
    this.pop.showAt(x, y);
    this.pop.el.style.setProperty('--fm-foot', `${this.foot.offsetHeight}px`);
  }

  private trackOf(): string | null {
    const m = this.engine.movie, first = this.engine.selected[0];
    return m && first ? locate(m, first.id)?.track.id ?? null : this.engine.selection.track;
  }

  private paintRange(v: number): void {
    setText(this.pct, `${v}%`);
    this.range.style.setProperty('--fm-pct', `${v}%`);
  }

  private paintVolume(v: number): void {
    setText(this.vpct, `${v}%`);
    this.vrange.style.setProperty('--fm-pct', `${v / 2}%`);
  }

  /** The video goes silent and a new audio block on the same asset takes over, on a new track directly above; each selected video gets its own. */
  private separateAudio(): void {
    const vids = this.engine.selected.filter((c) => c.kind === 'video' && c.asset);
    if (!vids.length) return;
    const ids = vids.map((c) => c.id);
    this.engine.run('Separate Audio and Video', (m) => {
      let acc = m;
      const made: string[] = [];
      for (const id of ids) {
        const cur = locate(acc, id);
        if (!cur || !cur.content.asset) continue;
        const item = content('audio', cur.content.start, cur.content.duration, { name: `${cur.content.name} audio`, asset: cur.content.asset, offset: cur.content.offset, volume: cur.content.volume });
        const muted = ops.patchContent(acc, [id], { volume: 0 });
        acc = ops.placeContent(muted, null, item, cur.trackIndex).movie;
        made.push(item.id);
      }
      if (!made.length) throw new ops.OpError('That content no longer exists.');
      return { movie: acc, select: made };
    });
  }

  private patch(p: ops.ContentPatch, label: string): void {
    const ids = this.ids;
    this.engine.run(label, (m) => ops.patchContent(m, ids, p));
  }

  private each(label: string, fn: (m: Movie, id: string) => { movie: Movie; copy: string }): void {
    const ids = this.ids;
    this.engine.run(label, (m) => {
      let acc = m;
      const made: string[] = [];
      for (const id of ids) { const r = fn(acc, id); acc = r.movie; made.push(r.copy); }
      return { movie: acc, select: made };
    });
  }

  private splitHere(): void {
    const hit = this.engine.selected.filter((c) => this.engine.isOver(c));
    if (hit.length !== 1) return;
    const id = hit[0].id, frame = this.engine.frame;
    this.engine.run('Split at Playhead', (m) => { const r = ops.splitContent(m, id, frame); return { movie: r.movie, select: [r.right] }; });
    this.pop.hide();
  }

  private patchAll(): void {
    const sel = this.engine.selected, first = sel[0], none = sel.length === 0;
    this.ids = sel.map((c) => c.id);
    for (const k of ['cut', 'copy', 'duplicate'] as const) setClass(this.tiles[k], 'is-disabled', none);
    setClass(this.tiles.paste, 'is-disabled', !this.engine.hasClipboard);
    this.keyRows.patch(sel);
    const pct = first ? Math.round(first.opacity * 100) : 100;
    this.range.value = String(pct);
    this.range.disabled = none;
    this.paintRange(pct);
    const sound = !none && sel.every((c) => c.kind === 'audio' || c.kind === 'video');
    setHidden(this.volume, !sound);
    const vol = first ? Math.round(first.volume * 100) : 100;
    this.vrange.value = String(vol);
    this.paintVolume(vol);
    const m = this.engine.movie;
    const sep = sel.length === 1 && first.kind === 'video' && first.volume > 0 && !!first.asset && !!m?.assets[first.asset]?.hasAudio;
    setClass(this.separate.el, 'is-gone', !sep);
    this.name.set(sel.length === 1 && first ? first.name : '');
    this.name.input.placeholder = sel.length > 1 ? `${sel.length} items` : sel.length === 1 ? kindName(first.kind) : 'Rename';
    this.name.setDisabled(none);
    this.highlight.setDisabled(none);
    this.blend.setDisabled(none);
    this.mask.setDisabled(none);
    const hl = first?.highlight ?? 'none';
    for (const [h, r] of this.hlRows) r.setChecked(h === hl);
    const bl = BLEND_MODES.find((b) => b.id === (first?.blend ?? 'normal')) ?? BLEND_MODES[0];
    this.blend.ico.textContent = bl.short;
    setClass(this.blend.ico, 'is-glyph', true);
    for (const [id, r] of this.blendRows) { r.setChecked(id === bl.id); if (id === 'passthrough') setClass(r.el, 'is-gone', !sel.some((c) => c.kind === 'group')); }
    const mk = first?.mask ?? 'none';
    for (const [id, r] of this.maskRows) r.setChecked(id === mk);
    this.invert.setChecked(!!first?.maskInvert);
    this.invert.setDisabled(mk !== 'alpha' && mk !== 'luminance');
    const over = sel.filter((c) => this.engine.isOver(c));
    this.split.setDisabled(over.length !== 1 || this.engine.frame <= over[0].start);
    this.after.setDisabled(none);
    this.reverse.setDisabled(!sel.some((c) => c.keys.length > 0));
    this.fill.setDisabled(none);
    setClass(this.toFlip.el, 'is-gone', none || !sel.every((c) => canConvert(c)));
    setClass(this.toBoil.el, 'is-gone', !(sel.length === 1 && first.kind === 'drawing'));
    setClass(this.toTracks.el, 'is-gone', !(sel.length === 1 && first.kind === 'flipbook'));
    setClass(this.splitLayers.el, 'is-gone', !(sel.length === 1 && canSplitLayers(first)));
    const lipOk = sel.length === 1 && m !== null && (first.kind === 'flipbook' || (first.kind === 'group' && !!first.character?.mouth) || (!!first.asset && (first.kind === 'audio' || (first.kind === 'video' && !!m.assets[first.asset]?.hasAudio))));
    setClass(this.lip.el, 'is-gone', !lipOk);
    setClass(this.soundRow.el, 'is-gone', !(sel.length === 1 && first.kind === 'audio'));
    setClass(this.shapeRow.el, 'is-gone', !(sel.length === 1 && (first.kind === 'shape' || first.kind === 'solid' || first.kind === 'adjust')));
    this.shapeRow.setLabel(sel.length === 1 && first.kind === 'adjust' ? 'Adjustment options...' : 'Shape options...');
    setClass(this.formvis.el, 'is-gone', !(sel.length === 1 && first.kind === 'drawing'));
    // the reference keeps Ungroup off while Multi-select is on
    const multiOn = document.querySelector('[data-act="multi"]')?.getAttribute('aria-pressed') === 'true';
    const isGroup = !!ungroupTarget(this.engine) && !multiOn;
    setClass(this.group.el, 'is-gone', groupTargets(this.engine).ids.length < 2);
    setClass(this.flipOrder.el, 'is-gone', sel.length < 2);
    this.parents.patch(this.ids);
    this.xform.patch();
    this.ed.patch();
    // a sound has no picture: no opacity, blend, mask, parent or flip rows
    const audioOnly = sel.length > 0 && sel.every((c) => c.kind === 'audio');
    setHidden(this.opacityBox, audioOnly);
    for (const n of [this.blend.el, this.mask.el, this.highlight.el, this.parents.row.el, ...this.xform.rows]) setClass(n, 'is-gone', audioOnly);
    setClass(this.ungroup.el, 'is-gone', !isGroup);
    setClass(this.makeChar.el, 'is-gone', !(sel.length === 1 && first.kind === 'group'));
    const isChar = sel.length === 1 && first.kind === 'group' && !!first.character;
    setClass(this.saveChar.el, 'is-gone', !isChar);
    setClass(this.mouthChar.el, 'is-gone', !isChar);
    setClass(this.buildChar.el, 'is-gone', !(isChar && !!first.character?.build));
    setClass(this.srcUpdate.el, 'is-gone', !isChar);
    setClass(this.srcUnlink.el, 'is-gone', !(isChar && canLinkPaths() && !!first.character?.source));
    setClass(this.srcRelink.el, 'is-gone', !(isChar && canLinkPaths()));
    setClass(this.applyAct.el, 'is-gone', !isChar);
    for (const x of this.added) setClass(x.row.el, 'is-gone', !x.shown());
    this.arrange.patch();
    this.del.setDisabled(none);
    this.syncSections();
  }
}
