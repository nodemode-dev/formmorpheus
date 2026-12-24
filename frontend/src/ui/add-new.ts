// The "Add new" list: one place for what the Build panel's Create tab and the Layers panel's + offer, each a command id
// with its icon, so a kind added here shows in both.
import type { Commands } from './commands';
import { t } from './i18n';
import { Popover, popRow, type PopRow } from './popover';

export const ADD_NEW: ReadonlyArray<readonly [string, string]> = [
  ['add-drawing', 'drawing'], ['add-vector', 'penTool'], ['add-flipbook', 'flipbook'], ['add-text', 'text'], ['add-track', 'track'],
];

/** The list as a menu under a button. `instead` swaps a command for the one that fits where the button is. */
export class AddNewMenu {
  private readonly pop = new Popover('fm-add-new', 208);
  private readonly rows: Array<{ id: string; row: PopRow }> = [];

  constructor(private readonly commands: Commands, instead: Readonly<Record<string, string>>, run: (id: string) => void) {
    for (const [id, ic] of ADD_NEW) {
      const cmd = instead[id] ?? id, row = popRow(ic, id);
      row.el.addEventListener('click', () => { if (row.el.classList.contains('is-disabled')) return; this.pop.hide(); run(cmd); });
      this.rows.push({ id: cmd, row });
      this.pop.body.append(row.el);
    }
  }

  toggle(anchor: HTMLElement): void {
    if (this.pop.isOpen) { this.pop.hide(); return; }
    for (const { id, row } of this.rows) {
      const c = this.commands.get(id);
      row.el.hidden = !c;
      if (!c) continue;
      row.setLabel(t(this.commands.label(c)));
      row.setDisabled(!this.commands.enabled(c));
    }
    this.pop.showFor(anchor, 'below');
  }
}
