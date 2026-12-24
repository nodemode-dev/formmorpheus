import { q, setClass, setHidden, setTitle } from './dom';
import { icon } from './icons';

/** Windows and Linux in the desktop app draw FormMorpheus's own title bar: the window is built without the system's frame
 *  (src-tauri/src/titlebar.rs decides before the window exists, and the boot script in index.html marks the page before
 *  the first paint), and the title bar carries the app icon, the menus, the movie's name, and Minimize, Maximize or
 *  Restore and Close at its right end, with a drag on its empty parts, a double click that maximizes and, on Linux, resize
 *  edges. Linux can keep the desktop's title bar instead (Use the Desktop's Titlebar); the menus then sit in a row of
 *  their own under it. macOS keeps its own frame and traffic lights, and its menus are only in the menu bar. Close goes
 *  through the window's close request, so unsaved documents are asked about first. */
export const wantsCustomTitleBar = (): boolean => '__TAURI_INTERNALS__' in window && !/Mac/.test(navigator.platform);
export const onLinuxDesktop = (): boolean => wantsCustomTitleBar() && /Linux/.test(navigator.platform);
export interface TitlebarState { own: boolean; desktop: boolean; setting: boolean }
type Edge = 'North' | 'South' | 'East' | 'West' | 'NorthEast' | 'NorthWest' | 'SouthEast' | 'SouthWest';
const EDGES: Edge[] = ['North', 'South', 'East', 'West', 'NorthEast', 'NorthWest', 'SouthEast', 'SouthWest'];

/** macOS in the desktop app: the window's title bar is an overlay (src-tauri/src/main.rs), so the page's own title bar
 *  row is the window's title row: the traffic lights sit at its left, and its empty parts drag the window and zoom it
 *  on a double click through Tauri's drag regions. */
export const wantsOverlayTitleBar = (): boolean => '__TAURI_INTERNALS__' in window && /Mac/.test(navigator.platform);

type Win = ReturnType<typeof import('@tauri-apps/api/window').getCurrentWindow>;

export class CaptionButtons {
  private readonly box = document.createElement('div');
  private readonly edges = document.createElement('div');
  private readonly icon = document.createElement('img');
  private win: Promise<Win> | null = null;
  private on = document.documentElement.classList.contains('has-own-titlebar');
  private maximized = false;
  readonly state: TitlebarState = { own: this.on, desktop: false, setting: false };

  constructor(private readonly header: HTMLElement) {
    this.box.className = 'cv-caption';
    this.box.hidden = !this.on;
    this.icon.className = 'fm-tb-icon';
    this.icon.src = '/favicon.png';
    this.icon.alt = '';
    this.icon.width = 18;
    this.icon.height = 18;
    this.icon.draggable = false;
    header.prepend(this.icon);
    this.edges.className = 'fm-resize-edges';
    this.edges.setAttribute('aria-hidden', 'true');
    this.edges.innerHTML = EDGES.map((d) => `<div class="fm-resize" data-dir="${d}"></div>`).join('');
    this.edges.addEventListener('mousedown', (e) => {
      const edge = e.target instanceof Element ? e.target.closest<HTMLElement>('[data-dir]') : null;
      if (!edge || e.button !== 0) return;
      e.preventDefault();
      void this.use((w) => w.startResizeDragging(edge.dataset.dir as Edge));
    });
    if (onLinuxDesktop()) document.body.append(this.edges);
    this.box.innerHTML =
      `<button class="cv-caption-btn" type="button" data-cap="min" title="Minimize" aria-label="Minimize">${icon('capMin', 16)}</button>` +
      `<button class="cv-caption-btn" type="button" data-cap="max" title="Maximize" aria-label="Maximize">${icon('capMax', 16)}</button>` +
      `<button class="cv-caption-btn is-close" type="button" data-cap="close" title="Close" aria-label="Close">${icon('close', 16)}</button>`;
    header.append(this.box);
    if (wantsOverlayTitleBar()) {
      document.documentElement.classList.add('has-overlay-titlebar');
      for (const n of [header, ...header.querySelectorAll('.cv-tb-doc, .cv-tb-app, .cv-zoom, .cv-title-tools')]) n.setAttribute('data-tauri-drag-region', '');
    }
    this.box.addEventListener('click', (e) => {
      const b = e.target instanceof Element ? e.target.closest<HTMLElement>('[data-cap]') : null;
      if (b) void this.act(b.dataset.cap ?? '');
    });
    header.addEventListener('mousedown', (e) => {
      if (!this.on || e.button !== 0 || !this.empty(e)) return;
      if (e.detail === 1) void this.use((w) => w.startDragging());
      else if (e.detail === 2) void this.act('max');
    });
    window.addEventListener('resize', () => { if (this.on) void this.look(); });
    if (this.on) void this.look();
    if (wantsCustomTitleBar()) void this.ask('titlebar_get');
  }

  get active(): boolean { return this.on; }

  /** Linux: the desktop's title bar instead of FormMorpheus's own; kept by the shell for the next window it builds. */
  async useDesktopTitlebar(on: boolean): Promise<void> { await this.ask('titlebar_set', { desktop: on }); }

  private async ask(cmd: string, args?: Record<string, unknown>): Promise<void> {
    try {
      const core = await import('@tauri-apps/api/core');
      Object.assign(this.state, await core.invoke<TitlebarState>(cmd, args));
    } catch { return; }
    this.apply(this.state.own);
  }

  private apply(want: boolean): void {
    if (want === this.on) return;
    this.on = want;
    setHidden(this.box, !want);
    const root = document.documentElement;
    setClass(root, 'has-caption-buttons', want);
    setClass(root, 'has-own-titlebar', want);
    setClass(root, 'has-resize-edges', want && onLinuxDesktop());
    if (want) void this.look();
  }

  private empty(e: Event): boolean {
    const t = e.target;
    return t instanceof Element && this.header.contains(t) && !t.closest('button, a, input, select, textarea, [role="button"], [role="menu"], [role="menuitem"], [contenteditable], .cv-tb-doc, .cv-search-pop, .cv-caption');
  }

  private async use<T>(run: (w: Win) => Promise<T>): Promise<T | undefined> {
    try {
      this.win ??= import('@tauri-apps/api/window').then((m) => m.getCurrentWindow());
      return await run(await this.win);
    } catch { return undefined; }
  }

  private async act(what: string): Promise<void> {
    if (what === 'min') await this.use((w) => w.minimize());
    else if (what === 'max') { await this.use((w) => w.toggleMaximize()); await this.look(); }
    else if (what === 'close') await this.use((w) => w.close());
  }

  /** The Maximize button shows Restore while the window is maximized. */
  private async look(): Promise<void> {
    const now = !!(await this.use((w) => w.isMaximized()));
    if (now === this.maximized && this.box.dataset.shown) return;
    this.maximized = now;
    this.box.dataset.shown = '1';
    const b = q<HTMLElement>(this.box, '[data-cap="max"]');
    b.innerHTML = icon(now ? 'capRestore' : 'capMax', 16);
    setTitle(b, now ? 'Restore' : 'Maximize');
    b.setAttribute('aria-label', now ? 'Restore' : 'Maximize');
  }
}
