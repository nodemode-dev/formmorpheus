// What Cut, Copy, Paste, Duplicate and Delete mean now: the picked block, unless a view on show has something of its own
// picked. Each such view adds a target; app.ts asks here in the five commands, so their keys and the Edit menu agree.
import type { Engine } from '../engine/engine';
import type { Commands } from '../ui/commands';

export type EditAct = 'cut' | 'copy' | 'paste' | 'duplicate' | 'delete';
export interface EditRun { can: () => boolean; run: () => void; label?: string }
/**
 * What `act` does in a view: a command id or a run; null for nothing at all; undefined when it is not the view's to say.
 * `at` is the element last pressed or focused, menus and dialogs left out; null once other blocks were picked since.
 * `last` is that element also when the press itself picked another block, as a press on a key of one does.
 */
export type EditTarget = (act: EditAct, at: Element | null, last: Element | null) => string | EditRun | null | undefined;

export class EditTargets {
  private readonly targets: EditTarget[] = [];
  private at: Element | null = null;
  private last: Element | null = null;
  private picked = '';

  constructor(engine: Engine, private readonly commands: Commands) {
    const note = (e: Event): void => {
      const n = e.target instanceof Element ? e.target : null;
      if (n && !n.closest('#overlay-root, .cv-menubar')) this.at = this.last = n;
    };
    window.addEventListener('pointerdown', note, true);
    window.addEventListener('focusin', note, true);
    engine.on('selection', () => {
      const now = engine.selection.content.join();
      if (now && now !== this.picked) this.at = null;
      this.picked = now;
    });
  }

  add(target: EditTarget): void { this.targets.push(target); }

  /** Who takes `act`: null for nobody, undefined for the picked block. */
  taker(act: EditAct): EditRun | null | undefined {
    for (const target of this.targets) {
      const r = target(act, this.at, this.last);
      if (r === undefined) continue;
      const cmd = typeof r === 'string' ? this.commands.get(r) : undefined;
      if (typeof r !== 'string' || !cmd) return typeof r === 'string' ? null : r;
      return { can: () => this.commands.enabled(cmd), run: () => { this.commands.run(cmd.id); }, label: this.commands.label(cmd) };
    }
    return undefined;
  }

  /** The `enabled` and `run` of one of the five commands; `can` and `run` are what it does to the picked block. */
  command(act: EditAct, can: () => boolean, run: () => void): { enabled: () => boolean; run: () => void } {
    return {
      enabled: () => { const by = this.taker(act); return by === undefined ? can() : !!by && by.can(); },
      run: () => { const by = this.taker(act); if (by === undefined) run(); else by?.run(); },
    };
  }
}
