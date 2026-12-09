// Convert to Symbol: the symbol's name and its type. Button is offered only when Preferences turns Button symbols on.
import type { SymbolType } from '../engine/types';
import { SYMBOL_TYPE_NAMES } from '../engine/symbols';
import { Dialog } from './dialogs';
import { el, setText } from './dom';
import { t } from './i18n';
import { buttonSymbols } from './symbol-pref';

const NOTE: Record<SymbolType, string> = {
  graphic: 'A Graphic follows the time of the movie it is placed in: it can loop, play once, or show a single frame.',
  clip: 'A Movie Clip runs its own frames over and over, whatever the movie around it does.',
  button: 'A Button has Up, Over, Down and Hit frames. The HTML export makes it answer the pointer; elsewhere it shows its Up frame.',
};

class SymbolDialog extends Dialog {
  private readonly name = el<HTMLInputElement>('<input class="cv-input" type="text" spellcheck="false" maxlength="80">');
  private readonly type = el<HTMLSelectElement>('<select class="cv-input"></select>');
  private readonly note = el('<p class="cv-note"></p>');
  private readonly ok: HTMLButtonElement;
  private resolve: ((v: { name: string; type: SymbolType } | null) => void) | null = null;

  constructor() {
    super('Convert to Symbol', 420);
    this.field('Name', this.name);
    this.field('Type', this.type);
    this.body.appendChild(this.note);
    this.button('Cancel', 'ghost', () => this.finish(null));
    this.ok = this.button('Convert', 'primary', () => this.finish({ name: this.name.value.trim() || t('Symbol'), type: this.type.value as SymbolType }));
    this.name.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); this.ok.click(); } });
    this.type.addEventListener('change', () => setText(this.note, t(NOTE[this.type.value as SymbolType] ?? NOTE.graphic)));
    this.onClose = () => this.finish(null);
  }

  ask(name: string): Promise<{ name: string; type: SymbolType } | null> {
    const types: SymbolType[] = buttonSymbols() ? ['graphic', 'clip', 'button'] : ['graphic', 'clip'];
    const keep = types.includes(this.type.value as SymbolType) ? this.type.value : 'graphic';
    this.type.replaceChildren(...types.map((v) => { const o = document.createElement('option'); o.value = v; o.textContent = t(SYMBOL_TYPE_NAMES[v]); return o; }));
    this.type.value = keep;
    setText(this.note, t(NOTE[keep as SymbolType]));
    this.name.value = name;
    this.open(this.name);
    this.name.select();
    return new Promise((r) => { this.resolve = r; });
  }

  private finish(v: { name: string; type: SymbolType } | null): void {
    const r = this.resolve;
    this.resolve = null;
    if (this.isOpen) this.close();
    r?.(v);
  }
}

let dlg: SymbolDialog | null = null;
export function askSymbol(name: string): Promise<{ name: string; type: SymbolType } | null> {
  dlg ??= new SymbolDialog();
  return dlg.ask(name);
}
