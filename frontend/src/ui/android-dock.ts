// The terminal panel's own tabs on Android (contract C3): Termux agents lists only the agents Termux reports on its PATH
// and starts them there, or shows the two setup steps; Ollama reaches an Ollama server by the address in Preferences,
// Providers, lists its models and makes the one picked the Assistant's. Built once; a check patches only what changed.
import { listModels, loadProviders, providerAnswers, saveProviders, type ProvidersView } from '../io/providers';
import { androidBridge, askShell } from '../platform/android';
import { el, q, setDisabled, setHidden, setText } from './dom';
import { t } from './i18n';
import '../styles/assistant.css';

export const TERMUX = { id: 'termux', label: 'Termux agents' } as const;
export const OLLAMA = { id: 'ollama', label: 'Ollama' } as const;

interface TermuxState { installed: boolean; permitted: boolean; answered: boolean; agents: Array<{ id: string; program: string; label: string }>; steps: string[]; note: string }

export function mountTermux(host: HTMLElement): () => void {
  const root = el(`<div class="fm-termux">
<p class="cv-note"></p>
<p class="fm-termux-said" role="status">&nbsp;</p>
<ol class="fm-termux-steps" hidden></ol>
<div class="fm-termux-acts"><button class="cv-btn" type="button" data-act="allow" hidden></button><button class="cv-btn" type="button" data-act="again"></button></div>
<ul class="fm-termux-agents"></ul>
</div>`);
  host.append(root);
  setText(q(root, '.cv-note'), t('Claude Code, Codex, OpenCode and Grok Build run on this device inside Termux. Each one Termux has gets a Start button here and opens in a Termux session; the Assistant tab works without Termux.'));
  const said = q(root, '.fm-termux-said');
  const steps = q<HTMLOListElement>(root, '.fm-termux-steps');
  const allow = q<HTMLButtonElement>(root, '[data-act="allow"]');
  const again = q<HTMLButtonElement>(root, '[data-act="again"]');
  const list = q<HTMLUListElement>(root, '.fm-termux-agents');
  setText(allow, t('Allow running commands in Termux'));
  setText(again, t('Check again'));
  const b = androidBridge();
  let shown = '';

  const paint = (st: TermuxState | null): void => {
    if (!st) { setText(said, b ? t('Asking Termux which agents it has.') : t('This window is not inside FormMorpheus for Android.')); return; }
    const none = st.answered && !st.agents.length ? t('Termux answered, and none of Claude Code, Codex, OpenCode or Grok Build is installed in it. Install one inside Termux, then Check again.') : ' ';
    setText(said, !st.installed ? t('Termux is not installed. Install it from F-Droid or its GitHub releases, then Check again.') : st.note ? t(st.note) : none);
    setHidden(steps, !st.installed || !st.steps.length);
    const lines = st.steps.join('\n');
    if (steps.dataset.lines !== lines) {
      steps.dataset.lines = lines;
      steps.replaceChildren(...st.steps.map((line) => Object.assign(document.createElement('li'), { textContent: t(line) })));
    }
    setHidden(allow, !st.installed || st.permitted);
    const ids = st.agents.map((a) => a.id).join(',');
    if (ids === shown) return;
    shown = ids;
    list.replaceChildren(...st.agents.map((a) => {
      const li = document.createElement('li');
      const go = Object.assign(document.createElement('button'), { type: 'button', className: 'cv-btn', textContent: t('Start {name}').replace('{name}', a.label) });
      go.addEventListener('click', () => {
        if (b) void askShell((tk) => b.termuxStart(tk, a.id)).then((ok) => setText(said, (ok ? t('{name} opened in Termux.') : t('Termux did not start {name}.')).replace('{name}', a.label)));
      });
      li.append(go);
      return li;
    }));
  };

  const probe = (): void => {
    paint(null);
    if (!b) return;
    void askShell((tk) => b.termuxProbe(tk)).then((text) => {
      try { paint(JSON.parse(text) as TermuxState); } catch { paint({ installed: true, permitted: true, answered: false, agents: [], steps: [], note: t('Termux did not answer.') }); }
    });
  };
  allow.addEventListener('click', () => { if (b) void askShell((tk) => b.termuxAllow(tk)).then(probe); });
  again.addEventListener('click', probe);
  probe();
  return () => root.remove();
}

export function mountOllama(host: HTMLElement): () => void {
  const root = el(`<div class="fm-termux">
<p class="cv-note"></p>
<div class="fm-prov-split"><input class="cv-input" type="url" dir="ltr" spellcheck="false"><button class="cv-btn" type="button"></button></div>
<p class="fm-termux-said" role="status">&nbsp;</p>
<ul class="fm-termux-agents"></ul>
</div>`);
  host.append(root);
  setText(q(root, '.cv-note'), t('Ollama runs models on a computer on your network, or in Termux on this device. Give the address where it answers, check it, and pick a model: the Assistant tab then uses it.'));
  const address = q<HTMLInputElement>(root, 'input');
  const check = q<HTMLButtonElement>(root, 'button');
  const said = q(root, '.fm-termux-said');
  const list = q<HTMLUListElement>(root, '.fm-termux-agents');
  setText(check, t('Check'));
  address.placeholder = 'http://192.168.1.20:11434/v1';
  let view: ProvidersView | null = null;

  const use = async (model: string): Promise<void> => {
    if (!view) return;
    const listed = view.providers.list.map((p) => (p.id === 'ollama' ? { ...p, model } : p));
    try {
      view = await saveProviders({ providers: { active: 'ollama', list: listed } });
      setText(said, t('The Assistant now uses {model} on Ollama.').replace('{model}', model));
    } catch (e) { setText(said, e instanceof Error ? e.message : String(e)); }
  };

  const run = async (): Promise<void> => {
    setDisabled(check, true);
    try {
      view = await loadProviders();
      const typed = address.value.trim();
      const was = view.providers.list.find((p) => p.id === 'ollama');
      if (typed && was && typed !== was.base_url) {
        view = await saveProviders({ providers: { ...view.providers, list: view.providers.list.map((p) => (p.id === 'ollama' ? { ...p, base_url: typed } : p)) } });
      }
      const answer = await providerAnswers('ollama');
      if (!address.value.trim()) address.value = answer.address;
      if (!answer.answers) {
        setText(said, t('No Ollama server answers at {address}.').replace('{address}', answer.address));
        list.replaceChildren();
        return;
      }
      const models = await listModels('ollama');
      setText(said, models.length ? t('Ollama answers at {address}. Pick a model.').replace('{address}', answer.address) : t('Ollama answers, and has no model yet: run ollama pull and a model name where it runs.'));
      list.replaceChildren(...models.map((m) => {
        const li = document.createElement('li');
        const go = Object.assign(document.createElement('button'), { type: 'button', className: 'cv-btn', textContent: m.id });
        go.addEventListener('click', () => void use(m.id));
        li.append(go);
        return li;
      }));
    } catch (e) {
      setText(said, e instanceof Error ? e.message : String(e));
    } finally {
      setDisabled(check, false);
    }
  };
  check.addEventListener('click', () => void run());
  address.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); void run(); } });
  void run();
  return () => root.remove();
}
