// The Assistant tab of the terminal panel (contract C2): a question in words goes to the provider chosen in
// Preferences, Providers with FormMorpheus's own menu commands as its tools; each command the model asks for runs in
// this window through the one command list, so the Assistant can do nothing a menu cannot. Off until turned on.
import { ApiError } from '../io/api';
import { activeProvider, askAssistant, loadProviders, watchProviders, type ProvidersView } from '../io/providers';
import type { Commands } from './commands';
import { el, q, setHidden, setText } from './dom';
import { icon } from './icons';
import { onLanguage, t } from './i18n';
import type { MenuDef, MenuItem } from './menu';
import '../styles/assistant.css';

export const ASSISTANT = { id: 'assistant', label: 'Assistant' } as const;

const STEPS = 12;
const KEEP = 80;
const LEFT_OUT = new Set(['view-terminal', 'assistant', 'search', 'settings', 'shortcuts', 'about', 'help']);
const toolName = (id: string): string => id.replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 64);
const said = (err: unknown): string => (err instanceof ApiError || err instanceof Error ? err.message : t('Something went wrong'));

function walk(items: MenuItem[], path: string, out: Array<{ id: string; where: string }>): void {
  for (const it of items) {
    if (typeof it === 'object') walk(it.items, `${path}, ${it.label}`, out);
    else if (it !== '-' && !it.startsWith('recent:')) out.push({ id: it, where: path });
  }
}

export function mountAssistant(host: HTMLElement, commands: Commands, menus: () => MenuDef[], openSettings: () => void): () => void {
  const root = el(`<div class="fm-assist">
<p class="fm-assist-using cv-note" aria-live="polite">&nbsp;</p>
<div class="fm-assist-off" hidden><p class="cv-note"></p><button class="cv-btn" type="button"></button></div>
<ol class="fm-assist-log" aria-live="polite"></ol>
<form class="fm-assist-ask"><textarea class="cv-input" rows="2" spellcheck="true"></textarea><button class="cv-btn cv-btn-primary" type="submit">${icon('send', 14)}<span></span></button></form>
</div>`);
  host.append(root);
  const using = q(root, '.fm-assist-using');
  const off = q(root, '.fm-assist-off');
  const log = q(root, '.fm-assist-log');
  const form = q<HTMLFormElement>(root, '.fm-assist-ask');
  const input = q<HTMLTextAreaElement>(form, 'textarea');
  const send = q<HTMLButtonElement>(form, 'button');
  const words = (): void => {
    setText(q(off, 'p'), t("The Assistant is off. Turn it on in Preferences, Providers, then ask it here in words: it runs FormMorpheus's own commands, the ones in the menus, and you see each change."));
    setText(q(off, 'button'), t('Open Preferences, Providers'));
    input.placeholder = t('Ask the Assistant to do something in FormMorpheus');
    input.setAttribute('aria-label', input.placeholder);
    setText(q(send, 'span'), t('Send'));
  };
  words();
  let ready = false;
  let busy = false;

  const tools = (): { byName: Map<string, string>; specs: Array<{ name: string; description: string }> } => {
    const listed: Array<{ id: string; where: string }> = [];
    for (const def of menus()) walk(typeof def.items === 'function' ? def.items() : def.items, def.label, listed);
    const byName = new Map<string, string>();
    const specs: Array<{ name: string; description: string }> = [];
    for (const { id, where } of listed) {
      const cmd = commands.get(id);
      const name = toolName(id);
      if (!cmd || LEFT_OUT.has(id) || cmd.risky || byName.has(name)) continue;
      byName.set(name, id);
      specs.push({ name, description: `${where}, ${commands.label(cmd)}${cmd.description ? `: ${cmd.description}` : ''}`.slice(0, 1000) });
    }
    return { byName, specs };
  };

  const line = (who: 'you' | 'it' | 'step' | 'error', text: string): HTMLElement => {
    const li = document.createElement('li');
    li.className = `fm-assist-line is-${who}`;
    li.textContent = text;
    log.append(li);
    while (log.children.length > KEEP) log.firstElementChild?.remove();
    log.scrollTop = log.scrollHeight;
    return li;
  };

  const paintReady = (): void => {
    input.disabled = !ready;
    send.disabled = !ready || busy;
    form.setAttribute('aria-busy', String(busy));
  };

  const paint = (v: ProvidersView): void => {
    const p = activeProvider(v);
    setHidden(off, v.assistant.enabled);
    setText(using, !p ? ' ' : p.model ? `${p.name} · ${p.model}` : t('{name} has no model chosen yet. Choose one in Preferences, Providers.').replace('{name}', p.name));
    ready = v.assistant.enabled && !!p?.model;
    paintReady();
  };

  const ask = async (question: string): Promise<void> => {
    busy = true;
    paintReady();
    line('you', question);
    const wait = line('it', t('Working...'));
    const { byName, specs } = tools();
    try {
      let step = await askAssistant({ question, tools: specs });
      for (let i = 0; step.calls.length && i < STEPS; i += 1) {
        if (step.text) line('it', step.text);
        const results = step.calls.map((c) => {
          const id = byName.get(c.name);
          const cmd = id ? commands.get(id) : undefined;
          const label = cmd ? commands.label(cmd) : c.name;
          const text = !cmd || !id ? t('There is no command called {name}.').replace('{name}', c.name)
            : !commands.enabled(cmd) ? t('{label} is not possible now.').replace('{label}', label)
              : (commands.run(id), t('Ran {label}.').replace('{label}', label));
          line('step', text);
          return { id: c.id, text };
        });
        await new Promise((done) => requestAnimationFrame(done));
        step = await askAssistant({ session: step.session, results });
      }
      setText(wait, step.text || (step.calls.length ? t('Stopped after the most steps one question may take; ask again to go on.') : t('Done.')));
      wait.title = `${step.provider} · ${step.model}`;
      log.append(wait);
    } catch (err) {
      setText(wait, said(err));
      wait.className = 'fm-assist-line is-error';
    } finally {
      busy = false;
      paintReady();
    }
  };

  q(off, 'button').addEventListener('click', openSettings);
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const question = input.value.trim();
    if (!question || busy || !ready) return;
    input.value = '';
    void ask(question);
  });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); form.requestSubmit(); }
  });
  paintReady();
  onLanguage(words);
  const stop = watchProviders(paint);
  void loadProviders().catch((err: unknown) => setText(using, said(err)));
  return () => { stop(); root.remove(); };
}
