import { ApiError } from '../io/api';
import { comfyApi, type ComfyStatus } from '../io/comfy-api';
import { onAndroid } from '../platform/android';
import { el, setDisabled, setText, setValue } from './dom';
import { onLanguage, t } from './i18n';
import '../styles/comfy-generate.css';

export const COMFY_SECTION = 'Comfy';
export const COMFY_CHANGED = 'fm:comfy-changed';

const ADDRESS_LINES = ['Comfy did not answer at {0}. Check that it is running and that the address is right.', 'Comfy answered with error {0}.'];
const comfyText = (s: string): string => {
  for (const line of ADDRESS_LINES) {
    const [head, tail] = line.split('{0}') as [string, string];
    if (s.startsWith(head) && s.endsWith(tail) && s.length > head.length + tail.length) return t(line).replace('{0}', s.slice(head.length, s.length - tail.length));
  }
  return t(s);
};
const message = (e: unknown): string => comfyText(e instanceof ApiError || e instanceof Error ? e.message : String(e));

export class ComfySettingsPage {
  readonly groups: HTMLElement[];
  private st: ComfyStatus | null = null;
  private readonly url = el<HTMLInputElement>('<input class="cv-input" type="url" dir="ltr" spellcheck="false" data-automation-id="comfy-settings-url">');
  private readonly test = el<HTMLButtonElement>('<button class="cv-btn" type="button" data-automation-id="comfy-settings-test"></button>');
  private readonly result = el('<p class="fm-comfy-line" aria-live="polite"></p>');
  private readonly key = el<HTMLInputElement>('<input class="cv-input" type="password" autocomplete="off" spellcheck="false" data-automation-id="comfy-settings-key">');
  private readonly saveKey = el<HTMLButtonElement>('<button class="cv-btn" type="button" data-automation-id="comfy-settings-key-save"></button>');
  private readonly forget = el<HTMLButtonElement>('<button class="cv-btn" type="button" data-automation-id="comfy-settings-key-forget"></button>');
  private readonly keyLine = el('<p class="fm-comfy-line" aria-live="polite"></p>');

  constructor(group: (label: string, ...content: HTMLElement[]) => HTMLElement, note: (text: string) => HTMLElement) {
    const urlRow = el('<div class="fm-comfy-split"></div>');
    urlRow.append(this.url, this.test);
    const keyRow = el('<div class="fm-comfy-split"></div>');
    keyRow.append(this.key, this.saveKey, this.forget);
    this.groups = [
      group('Comfy server', urlRow, this.result, note('Generate sends pictures to this Comfy server and brings the results back. It needs Comfy-FormBridge-Suite in the server\'s custom_nodes folder.')),
      group('Sign-in key', keyRow, this.keyLine, note(onAndroid() ? 'Only for a server that asks for one. It is kept on this device and sent only to that server.' : 'Only for a server that asks for one. It is kept in this computer\'s keychain and sent only to that server.')),
    ];
    this.test.addEventListener('click', () => void this.save());
    this.url.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); void this.save(); } });
    this.key.addEventListener('input', () => this.paint());
    this.saveKey.addEventListener('click', () => void this.storeKey());
    this.forget.addEventListener('click', () => void this.clearKey());
    this.paint();
    onLanguage(() => this.paint());
  }

  show(): void { void this.load(); }

  private async load(): Promise<void> {
    try { this.take(await comfyApi.status()); } catch (e) { setText(this.result, message(e)); }
  }

  private take(st: ComfyStatus): void {
    this.st = st;
    setValue(this.url, st.url);
    const pack = st.pack ? `${st.pack.name} ${st.pack.version}` : '';
    let line: string;
    if (st.installed && st.supported !== false) line = t('Connected') + (st.comfy ? ` · Comfy ${st.comfy.version}` : '') + (pack ? ` · ${pack}` : '') + (st.device ? ` · ${st.device.name}` : '');
    else if (st.message) line = comfyText(st.message);
    else if (st.installed && st.comfy) line = t('This Comfy server is too old. It needs version {v} or newer.').replace('{v}', st.comfy.minimum);
    else line = t('Comfy-FormBridge-Suite is not installed. Put it in the custom_nodes folder of your Comfy server and restart it.');
    setText(this.result, line);
    this.paint();
  }

  private async save(): Promise<void> {
    const url = this.url.value.trim();
    if (!url) return;
    setDisabled(this.test, true);
    setText(this.result, t('Checking...'));
    try {
      this.take(await comfyApi.setServer(url));
      document.dispatchEvent(new CustomEvent(COMFY_CHANGED));
    } catch (e) {
      setText(this.result, message(e));
    } finally {
      setDisabled(this.test, false);
    }
  }

  private async storeKey(): Promise<void> {
    const key = this.key.value.trim();
    if (!key) return;
    try {
      this.take(await comfyApi.setKey(key));
      this.key.value = '';
      document.dispatchEvent(new CustomEvent(COMFY_CHANGED));
    } catch (e) { setText(this.keyLine, message(e)); }
    this.paint();
  }

  private async clearKey(): Promise<void> {
    try {
      this.take(await comfyApi.clearKey());
      document.dispatchEvent(new CustomEvent(COMFY_CHANGED));
    } catch (e) { setText(this.keyLine, message(e)); }
  }

  private paint(): void {
    setText(this.test, t('Test'));
    setText(this.saveKey, t('Save key'));
    setText(this.forget, t('Forget key'));
    this.url.setAttribute('aria-label', t('Comfy server address'));
    this.key.setAttribute('aria-label', t('Sign-in key'));
    const has = !!this.st?.hasKey;
    const canStore = this.st?.canStore ?? true;
    setText(this.keyLine, !canStore ? t('This computer has no keychain FormMorpheus can use, so a key cannot be kept here.') : has ? t('A key is saved.') : t('No key saved.'));
    setDisabled(this.key, !canStore);
    setDisabled(this.saveKey, !canStore || !this.key.value.trim());
    setDisabled(this.forget, !has);
  }
}
