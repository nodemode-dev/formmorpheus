// Preferences, Providers: the language model the Assistant uses (contract C2) and whether the Assistant is on. Built
// once; a change patches only the fields, options and lines that differ.
import { ApiError } from '../io/api';
import { activeProvider, listModels, loadProviders, saveKey, saveProviders, watchProviders, type Provider, type ProvidersView } from '../io/providers';
import { el, q, setDisabled, setHidden, setText, setValue } from './dom';
import { onLanguage, t } from './i18n';
import '../styles/assistant.css';

export const PROVIDERS_SECTION = 'Providers';

const said = (e: unknown): string => (e instanceof ApiError || e instanceof Error ? e.message : String(e));

export class ProvidersSettingsPage {
  readonly groups: HTMLElement[];
  private view: ProvidersView | null = null;
  private readonly enabled = el<HTMLInputElement>('<input type="checkbox">');
  private readonly enabledLabel = el('<span></span>');
  private readonly pick = el<HTMLSelectElement>('<select class="cv-input"></select>');
  private readonly name = el<HTMLInputElement>('<input class="cv-input" type="text" spellcheck="false" maxlength="80">');
  private readonly address = el<HTMLInputElement>('<input class="cv-input" type="url" dir="ltr" spellcheck="false">');
  private readonly model = el<HTMLInputElement>('<input class="cv-input" type="text" dir="ltr" spellcheck="false" list="fm-provider-models">');
  private readonly models = el('<datalist id="fm-provider-models"></datalist>');
  private readonly listBtn = el<HTMLButtonElement>('<button class="cv-btn" type="button"></button>');
  private readonly key = el<HTMLInputElement>('<input class="cv-input" type="password" autocomplete="off" spellcheck="false">');
  private readonly saveKeyBtn = el<HTMLButtonElement>('<button class="cv-btn" type="button"></button>');
  private readonly forgetBtn = el<HTMLButtonElement>('<button class="cv-btn" type="button"></button>');
  private readonly addBtn = el<HTMLButtonElement>('<button class="cv-btn" type="button"></button>');
  private readonly removeBtn = el<HTMLButtonElement>('<button class="cv-btn cv-btn-danger" type="button"></button>');
  private readonly nameRow = el('<label class="cv-field"><span></span></label>');
  private readonly line = el('<p class="fm-prov-line" aria-live="polite"></p>');
  private readonly kept = el('<p class="cv-note"></p>');

  constructor(group: (label: string, ...content: HTMLElement[]) => HTMLElement, note: (text: string) => HTMLElement) {
    const toggle = el('<label class="cv-field cv-check"></label>');
    toggle.append(this.enabledLabel, this.enabled);
    const field = (label: string, ...content: HTMLElement[]): HTMLElement => {
      const row = el('<label class="cv-field"><span></span></label>');
      const span = q<HTMLElement>(row, 'span');
      setText(span, t(label));
      onLanguage(() => setText(span, t(label)));
      row.append(...content);
      return row;
    };
    this.nameRow.append(this.name);
    const modelRow = el('<div class="fm-prov-split"></div>');
    modelRow.append(this.model, this.listBtn, this.models);
    const keyRow = el('<div class="fm-prov-split"></div>');
    keyRow.append(this.key, this.saveKeyBtn, this.forgetBtn);
    const own = el('<div class="fm-prov-split"></div>');
    own.append(this.addBtn, this.removeBtn);
    this.groups = [
      group('Assistant', toggle, note(t("Off by default. On, the Assistant tab in the terminal panel (Window, Assistant) asks the provider chosen here in words and runs FormMorpheus's own menu commands, the ones you see, one at a time."))),
      group('Provider', field('Provider', this.pick), this.nameRow, field('Address', this.address), field('Model', modelRow), field('Key', keyRow), this.line, own, this.kept,
        note(t('OpenCode, OpenCode Go, Anthropic, OpenAI, xAI, Google and OpenRouter need a key of your own. Ollama and LM Studio run on your computer or your network; give the address where one answers. Your own provider is any server that speaks the OpenAI chat completions protocol.'))),
    ];
    this.enabled.addEventListener('change', () => void this.patch({ assistant: { enabled: this.enabled.checked } }));
    this.pick.addEventListener('change', () => { const v = this.view; if (v) void this.patch({ providers: { ...v.providers, active: this.pick.value } }); });
    for (const input of [this.name, this.address, this.model]) input.addEventListener('change', () => void this.saveFields());
    this.listBtn.addEventListener('click', () => void this.fillModels());
    this.key.addEventListener('input', () => this.paintButtons());
    this.key.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); void this.storeKey(); } });
    this.saveKeyBtn.addEventListener('click', () => void this.storeKey());
    this.forgetBtn.addEventListener('click', () => void this.forgetKey());
    this.addBtn.addEventListener('click', () => void this.addOwn());
    this.removeBtn.addEventListener('click', () => void this.removeOwn());
    this.paintWords();
    onLanguage(() => { this.paintWords(); if (this.view) this.paint(this.view); });
    watchProviders((v) => this.paint(v));
  }

  show(): void { void loadProviders().catch((e: unknown) => setText(this.line, said(e))); }

  private paintWords(): void {
    setText(this.enabledLabel, t('Turn on the Assistant'));
    setText(q<HTMLElement>(this.nameRow, 'span'), t('Name'));
    setText(this.listBtn, t('List Models'));
    setText(this.saveKeyBtn, t('Save Key'));
    setText(this.forgetBtn, t('Forget Key'));
    setText(this.addBtn, t('Add Your Own Provider'));
    setText(this.removeBtn, t('Remove This Provider'));
    this.key.placeholder = t('Paste a key');
    this.model.placeholder = t('Type a model, or List Models');
  }

  private current(): Provider | undefined { return this.view ? activeProvider(this.view) : undefined; }

  private paint(v: ProvidersView): void {
    this.view = v;
    if (this.enabled.checked !== v.assistant.enabled) this.enabled.checked = v.assistant.enabled;
    const ids = v.providers.list.map((p) => `${p.id}:${p.name}`).join('|');
    if (this.pick.dataset.ids !== ids) {
      this.pick.dataset.ids = ids;
      this.pick.replaceChildren(...v.providers.list.map((p) => Object.assign(document.createElement('option'), { value: p.id, textContent: p.name || p.id })));
    }
    if (this.pick.value !== v.providers.active) this.pick.value = v.providers.active;
    const p = activeProvider(v);
    const preset = v.presets.find((x) => x.id === p?.id);
    setHidden(this.nameRow, p?.kind !== 'custom');
    setValue(this.name, p?.name ?? '');
    setValue(this.address, p?.base_url ?? '');
    this.address.readOnly = !!preset && !preset.local;
    setValue(this.model, p?.model ?? '');
    setHidden(this.removeBtn, p?.kind !== 'custom');
    const k = v.keys.find((x) => x.id === p?.id);
    setText(this.line, k?.error ?? (k?.present ? `${t('A key is saved')}${k.last4 ? ` (... ${k.last4})` : ''}` : t('No key is saved')));
    setText(this.kept, v.kept);
    this.paintButtons();
  }

  private paintButtons(): void {
    const k = this.view?.keys.find((x) => x.id === this.current()?.id);
    setDisabled(this.saveKeyBtn, !this.key.value.trim());
    setDisabled(this.forgetBtn, !k?.present);
  }

  private async patch(body: Parameters<typeof saveProviders>[0]): Promise<void> {
    try { await saveProviders(body); } catch (e) { setText(this.line, said(e)); if (this.view) this.paint(this.view); }
  }

  private async saveFields(): Promise<void> {
    const v = this.view, p = this.current();
    if (!v || !p) return;
    const list = v.providers.list.map((x) => (x.id === p.id ? { ...x, name: x.kind === 'custom' ? this.name.value.trim() : x.name, base_url: this.address.value.trim(), model: this.model.value.trim() } : x));
    await this.patch({ providers: { ...v.providers, list } });
  }

  private async fillModels(): Promise<void> {
    const p = this.current();
    if (!p) return;
    setDisabled(this.listBtn, true);
    try {
      const found = await listModels(p.id);
      this.models.replaceChildren(...found.map((m) => Object.assign(document.createElement('option'), { value: m.id })));
      setText(this.line, found.length ? t('{n} models: pick one in Model.').replace('{n}', String(found.length)) : t('The provider listed no models.'));
      this.model.focus();
    } catch (e) {
      setText(this.line, said(e));
    } finally {
      setDisabled(this.listBtn, false);
    }
  }

  private async storeKey(): Promise<void> {
    const p = this.current(), value = this.key.value.trim();
    if (!p || !value) return;
    try {
      await saveKey(p.id, value);
      this.key.value = '';
    } catch (e) { setText(this.line, said(e)); }
    this.paintButtons();
  }

  private async forgetKey(): Promise<void> {
    const p = this.current();
    if (!p) return;
    try { await saveKey(p.id, ''); } catch (e) { setText(this.line, said(e)); }
  }

  private async addOwn(): Promise<void> {
    const v = this.view;
    if (!v) return;
    let n = 1;
    while (v.providers.list.some((p) => p.id === `custom-${n}`)) n += 1;
    const id = `custom-${n}`;
    const mine: Provider = { id, kind: 'custom', name: `${t('My provider')} ${n}`, base_url: '', model: '', key_ref: `provider:${id}` };
    await this.patch({ providers: { active: id, list: [...v.providers.list, mine] } });
    this.address.focus();
  }

  private async removeOwn(): Promise<void> {
    const v = this.view, p = this.current();
    if (!v || !p || p.kind !== 'custom') return;
    if (v.keys.find((k) => k.id === p.id)?.present) await this.forgetKey();
    const list = v.providers.list.filter((x) => x.id !== p.id);
    await this.patch({ providers: { active: list[0]?.id ?? '', list } });
  }
}
