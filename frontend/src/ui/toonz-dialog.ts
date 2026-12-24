// The card that brings in a Tahoma2D or OpenToonz project: where the project is, which of its scenes to bring in, how far
// it is, and what could not come along. One card for all four, so the steps change in place.
import { Dialog } from './dialogs';
import { el, setText } from './dom';
import { t } from './i18n';
import { tf } from './i18n-fill';

export interface SceneRow { path: string; label: string }
export interface ReportLine { title: string; items: string[] }

class ToonzDialog extends Dialog {
  private readonly lead = el('<p class="cv-note"></p>');
  private readonly list = el('<div class="fm-tz-list" role="group"></div>');
  private readonly bar = el('<div class="fm-tz-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100"><span></span></div>');
  private readonly folder: HTMLButtonElement;
  private readonly zip: HTMLButtonElement;
  private readonly all: HTMLButtonElement;
  private readonly cancel: HTMLButtonElement;
  private readonly go: HTMLButtonElement;
  private boxes: HTMLInputElement[] = [];
  private done: ((v: number[] | null) => void) | null = null;
  private pickFolder: () => void = () => undefined;
  private pickZip: () => void = () => undefined;
  private step: 'start' | 'scenes' | 'work' | 'report' = 'start';
  stopped = false;

  constructor() {
    super('Tahoma2D or OpenToonz Project', 520);
    this.scrim.classList.add('fm-tz');
    this.body.append(this.lead, this.list, this.bar);
    this.all = this.button('Select all', 'ghost', () => { const on = this.boxes.some((b) => !b.checked); for (const b of this.boxes) b.checked = on; this.count(); });
    this.cancel = this.button('Cancel', 'ghost', () => this.close());
    this.zip = this.button('Choose .zip...', 'ghost', () => this.pickZip());
    this.folder = this.button('Choose Folder...', 'primary', () => this.pickFolder());
    this.go = this.button('Import', 'primary', () => { if (this.step === 'report') this.close(); else this.finish(this.boxes.flatMap((b, i) => (b.checked ? [i] : []))); });
    this.list.addEventListener('change', () => this.count());
    this.onClose = () => { this.stopped = true; this.finish(null); };
  }

  private show(step: ToonzDialog['step']): void {
    this.step = step;
    this.list.hidden = step === 'start' || step === 'work';
    this.bar.hidden = step !== 'work';
    this.folder.hidden = this.zip.hidden = step !== 'start';
    this.all.hidden = step !== 'scenes';
    this.cancel.hidden = step === 'report';
    this.go.hidden = step === 'start' || step === 'work';
    setText(this.go, t(step === 'report' ? 'Done' : 'Import'));
  }

  /** `folders`: whether this window can hand over a whole folder. */
  start(folder: (() => void) | null, zip: () => void, note?: string): void {
    this.pickFolder = folder ?? zip;
    this.pickZip = zip;
    this.show('start');
    this.folder.hidden = !folder;
    setText(this.lead, note ?? t(folder
      ? 'Choose the project folder, the one with the scenes and drawings folders in it. Each scene becomes a movie in your library, and the project itself is not changed.'
      : 'Choose a .zip of the project folder. Each scene becomes a movie in your library.'));
    if (!this.isOpen) this.open(folder ? this.folder : this.zip);
  }

  scenes(rows: SceneRow[]): Promise<number[] | null> {
    this.show('scenes');
    setText(this.lead, t('Each scene you tick becomes a movie in your library.'));
    this.boxes = [];
    this.list.replaceChildren(...rows.map((r) => {
      const row = el<HTMLLabelElement>('<label class="fm-tz-row"><input type="checkbox" checked><span></span></label>');
      setText(row.lastElementChild as HTMLElement, r.label);
      row.title = r.path;
      this.boxes.push(row.firstElementChild as HTMLInputElement);
      return row;
    }));
    this.count();
    if (!this.isOpen) this.open(this.go);
    return new Promise((ok) => { this.done = ok; });
  }

  work(): void {
    this.stopped = false;
    this.show('work');
    this.progress(0, '');
    if (!this.isOpen) this.open(this.cancel);
  }

  progress(share: number, what: string): void {
    const pct = Math.round(Math.max(0, Math.min(1, share)) * 100);
    (this.bar.firstElementChild as HTMLElement).style.transform = `scaleX(${pct / 100})`;
    this.bar.setAttribute('aria-valuenow', String(pct));
    if (what) setText(this.lead, tf('Importing {name}...', { name: what }));
  }

  report(lead: string, lines: ReportLine[]): void {
    this.show('report');
    setText(this.lead, lead);
    this.list.replaceChildren(...lines.map((l) => {
      const box = el('<div class="fm-tz-line"><b></b><ul></ul></div>');
      setText(box.firstElementChild as HTMLElement, l.title);
      const shown = l.items.slice(0, 40);
      for (const s of l.items.length > 40 ? [...shown, tf('and {n} more', { n: l.items.length - 40 })] : shown) { const li = document.createElement('li'); li.textContent = s; box.lastElementChild!.append(li); }
      return box;
    }));
    this.list.hidden = !lines.length;
    if (!this.isOpen) this.open(this.go);
  }

  private count(): void { this.go.disabled = this.step === 'scenes' && !this.boxes.some((b) => b.checked); }
  private finish(v: number[] | null): void { const d = this.done; this.done = null; d?.(v); }
}

let dlg: ToonzDialog | null = null;
export const toonzDialog = (): ToonzDialog => (dlg ??= new ToonzDialog());
