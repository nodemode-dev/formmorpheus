// A panel of Draw & Paint that can be pulled off its button by the grip at its top, as the Color panel can: it then
// floats over the picture and stays open while you paint, until its close button or a double-click on the grip, which
// docks it again. The panel itself opens, closes and places itself; this adds the grip, the button and the size handle.
import '../styles/panel-float.css';
import { el, setClass, setHidden } from './dom';

export interface FloatHost {
  /** Closes the panel for good (its close button). */
  close(): void;
  /** Puts it back under its button. */
  dock(): void;
  /** The height it may take now, in px; null when it is docked and sizes itself. */
  size(height: number | null): void;
}

/** A floating panel starts this high, and can be made no lower than LOW. */
const START = 420;
const LOW = 200;

export class PanelFloat {
  private readonly shut: HTMLButtonElement;
  private on = false;
  private height = START;

  /** `card`: the part of `root` that carries the grip (the root itself, or the card inside it). */
  constructor(private readonly root: HTMLElement, card: HTMLElement, private readonly host: FloatHost) {
    const grip = el<HTMLElement>('<div class="fm-pf-grip" title="Drag to detach and move the panel; double-click to dock it again"></div>');
    this.shut = el<HTMLButtonElement>('<button type="button" class="fm-pf-x" aria-label="Close" title="Close" hidden><svg viewBox="0 0 12 12" width="10" height="10" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M2 2l8 8M10 2l-8 8"/></svg></button>');
    const foot = el<HTMLElement>('<div class="fm-pf-size" title="Drag to make the panel higher or lower"></div>');
    card.classList.add('fm-pf');
    card.prepend(grip, this.shut);
    card.append(foot);
    grip.addEventListener('dblclick', () => { if (this.on) { this.set(false); host.dock(); } });
    this.shut.addEventListener('click', () => host.close());
    this.drag(grip, (dx, dy, from) => {
      if (!this.on) {
        // it is narrower afloat: the grip stays under the pointer
        const w = root.offsetWidth;
        this.set(true);
        from.left += (w - root.offsetWidth) / 2;
      }
      this.moveTo(from.left + dx, from.top + dy);
    });
    this.drag(foot, (_dx, dy, from) => {
      this.height = Math.max(LOW, from.height + dy);
      this.fit();
    });
    window.addEventListener('resize', () => { if (this.on && !root.hidden) this.fit(); });
  }

  get floating(): boolean { return this.on; }

  /** The panel closes: the next time it opens under its button again. */
  reset(): void { if (this.on) this.set(false); }

  private set(on: boolean): void {
    this.on = on;
    setClass(this.root, 'is-floating', on);
    setHidden(this.shut, !on);
    this.fit();
  }

  private area(): HTMLElement { return (this.root.offsetParent as HTMLElement | null) ?? document.body; }

  private moveTo(left: number, top: number): void {
    const a = this.area(), w = this.root.offsetWidth;
    this.root.style.left = `${Math.round(Math.max(4, Math.min(a.clientWidth - w - 4, left)))}px`;
    this.root.style.top = `${Math.round(Math.max(4, Math.min(a.clientHeight - 60, top)))}px`;
  }

  /** Keeps the panel in the window, and its height within it. */
  private fit(): void {
    if (!this.on) { this.host.size(null); return; }
    this.host.size(Math.max(LOW, Math.min(this.height, this.area().clientHeight - 8)));
    this.moveTo(this.root.offsetLeft, this.root.offsetTop);
  }

  private drag(node: HTMLElement, move: (dx: number, dy: number, from: { left: number; top: number; height: number }) => void): void {
    node.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      const id = e.pointerId, x = e.clientX, y = e.clientY;
      const from = { left: this.root.offsetLeft, top: this.root.offsetTop, height: this.root.offsetHeight };
      let moved = false;
      node.setPointerCapture(id);
      const go = (m: PointerEvent): void => {
        if (m.pointerId !== id || (!moved && Math.hypot(m.clientX - x, m.clientY - y) < 4)) return;
        moved = true;
        move(m.clientX - x, m.clientY - y, from);
      };
      const end = (m: PointerEvent): void => {
        if (m.pointerId !== id) return;
        node.removeEventListener('pointermove', go);
        node.removeEventListener('pointerup', end);
        node.removeEventListener('pointercancel', end);
      };
      node.addEventListener('pointermove', go);
      node.addEventListener('pointerup', end);
      node.addEventListener('pointercancel', end);
    });
  }
}
