// The options of one block inside an expanded group: cut, copy, duplicate, paste, show or hide, split at the Playhead, take it out of the group, delete.
import type { Engine } from '../engine/engine';
import * as groupInner from '../engine/group-inner-ops';
import { groupCtx } from '../engine/group-ctx';
import { end, locate } from '../engine/model';
import { localFrame } from '../engine/span';
import type { Content } from '../engine/types';
import { confirmAction } from './dialogs';
import { el, q, setClass, setText } from './dom';
import { groupPicked, ungroupPicked } from './group-picked';
import { icon } from './icons';
import { KeyClipRows } from './key-clip-rows';
import { Popover, popRow, popSep } from './popover';
import { loadPrefs } from './prefs';
import { toast } from './toast';

export class InnerMenu {
  private readonly pop = new Popover('fm-tm', 248);
  private readonly cutT: HTMLButtonElement;
  private readonly pasteT: HTMLButtonElement;
  private readonly hide = popRow(null, 'Hide');
  private readonly split = popRow(null, 'Split at Playhead');
  private readonly out = popRow(null, 'Move out of group');
  private readonly make = popRow('group', 'Group');
  private readonly undo = popRow('ungroup', 'Ungroup');
  private readonly del = popRow('trash', 'Delete content', { danger: true });
  private readonly keys = new KeyClipRows(() => this.pop.hide());
  private item: Content | null = null;
  private group: Content | null = null;

  constructor(private readonly engine: Engine) {
    this.hide.el.addEventListener('click', () => {
      const c = this.item;
      if (!c) return;
      this.engine.run(c.hidden ? 'Show Content' : 'Hide Content', (m) => groupInner.updateInner(m, c.id, (x) => { const n: Content = { ...x }; if (x.hidden) delete n.hidden; else n.hidden = true; return n; }));
      this.pop.hide();
    });
    this.split.el.addEventListener('click', () => {
      const c = this.item, m = this.engine.movie;
      if (!c || !m) return;
      // the part's own frame for the Playhead, through every group around it (not only the nearest)
      const local = localFrame(m, c.id, this.engine.frame);
      this.pop.hide();
      if (local <= c.start || local >= end(c)) { toast('Put the Playhead inside the content to split it', 'info'); return; }
      this.engine.run('Split at Playhead', (mv) => groupInner.splitInner(mv, c.id, local));
    });
    this.out.el.addEventListener('click', () => {
      const c = this.item, g = this.group;
      if (!c || !g) return;
      // it lands above the track of the outermost group, also from a group inside another one
      const m = this.engine.movie, at = m ? locate(m, groupInner.outerGroup(m.tracks, c.id)?.id ?? g.id) : null;
      this.pop.hide();
      if (!m || !at) return;
      const frame = Math.max(0, c.start + this.engine.frame - localFrame(m, c.id, this.engine.frame));
      this.engine.run('Move out of group', (mv) => groupInner.moveOutOfGroup(mv, c.id, at.trackIndex, true, frame));
      groupCtx.picked = null;
    });
    this.del.el.addEventListener('click', () => {
      const c = this.item;
      if (!c) return;
      this.pop.hide();
      void (async () => {
        if (loadPrefs().confirmDelete && !(await confirmAction('Delete content', 'Delete the selected content?', 'Delete', true))) return;
        this.engine.run('Delete Content', (m) => groupInner.deleteInner(m, [c.id]));
        groupCtx.picked = null;
      })();
    });
    this.make.el.addEventListener('click', () => { this.pop.hide(); groupPicked(this.engine); });
    this.undo.el.addEventListener('click', () => { this.pop.hide(); ungroupPicked(this.engine); });
    // the clipboard row the block menu has, on this part alone
    const tiles = el<HTMLElement>('<div class="fm-cm-tiles"></div>');
    const tile = (name: 'cut' | 'copy' | 'duplicate' | 'paste', label: string, run: (id: string) => void): HTMLButtonElement => {
      const b = el<HTMLButtonElement>(`<button class="fm-cm-tile" type="button">${icon(name, 16)}<span></span></button>`);
      setText(q(b, 'span:last-child'), label);
      b.addEventListener('click', () => { const c = this.item; this.pop.hide(); if (c) run(c.id); });
      tiles.appendChild(b);
      return b;
    };
    this.cutT = tile('cut', 'Cut', (id) => this.engine.copy(true, [id]));
    tile('copy', 'Copy', (id) => this.engine.copy(false, [id]));
    tile('duplicate', 'Duplicate', (id) => { this.engine.duplicatePicked([id]); });
    this.pasteT = tile('paste', 'Paste', () => this.engine.paste());
    this.pop.body.append(tiles, ...this.keys.els, popSep(), this.hide.el,this.split.el, this.out.el, popSep(), this.make.el, this.undo.el, popSep(), this.del.el);
  }

  open(x: number, y: number, item: Content, group: Content): void {
    this.item = item;
    this.group = group;
    this.keys.patch([item]);
    this.hide.setLabel(item.hidden ? 'Show' : 'Hide');
    setClass(this.undo.el, 'is-gone', item.kind !== 'group');
    setClass(this.cutT, 'is-disabled', this.engine.editLocked);
    setClass(this.pasteT, 'is-disabled', !this.engine.hasClipboard || this.engine.pasteLocked);
    this.pop.showAt(x, y);
  }
}
