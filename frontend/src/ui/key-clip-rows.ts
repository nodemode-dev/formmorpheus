// The Copy Keys and Paste Keys rows of the Sequencer's block menus, under the Cut, Copy and Paste of the block itself.
import type { Content } from '../engine/types';
import { setClass } from './dom';
import { keyClips, keysOf } from './key-clipboard';
import { keyChosen } from './key-state';
import { popRow, type PopRow } from './popover';

export class KeyClipRows {
  private readonly copy: PopRow = popRow('copyKey', 'Copy Keys');
  private readonly paste: PopRow = popRow('pasteKey', 'Paste Keys');
  readonly els = [this.copy.el, this.paste.el];

  /** `hide` closes the menu the rows are in; what is picked says which keys are copied and where they go. */
  constructor(hide: () => void) {
    for (const [row, id] of [[this.copy, 'frames-copy-keys'], [this.paste, 'frames-paste-keys']] as const) row.el.addEventListener('click', () => { hide(); document.dispatchEvent(new CustomEvent('fm:command', { detail: id })); });
  }

  /** For the menu of `blocks`: nothing to copy without a key on them or a chosen one, nothing to paste before a copy; with neither, no rows. */
  patch(blocks: readonly Content[]): void {
    const has = keyChosen.size > 0 || blocks.some((c) => { const k = keysOf(c); return k.keys.length + k.points.length > 0; });
    this.copy.setDisabled(!has);
    this.paste.setDisabled(!keyClips.size);
    for (const e of this.els) setClass(e, 'is-gone', !has && !keyClips.size);
  }
}
