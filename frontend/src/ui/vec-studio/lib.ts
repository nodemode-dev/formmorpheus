import { VECTOR_ICONS, registerExtras, setDirectFalloff, setFontSource, toolList, type Tool } from '@formai/vector';
import { ICONS } from '../icons';
import type { Doc } from '@formai/vector/engine';
import { allNodes } from '@formai/vector/engine/doc';
import { fontsChanged } from '@formai/vector/engine/text';
import { ensureTextFont, fontCatalog, familyFaces } from '../../media/fonts';

const LIB_ICONS: Record<string, string> = {
  ...VECTOR_ICONS,
  swatchAdd: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.5"/><path d="M17 13.5v7M13.5 17h7"/></svg>',
};
registerExtras(LIB_ICONS, { set: 'all', strokeKind: true });
setDirectFalloff(true);

const WEIGHT_NAMES: Record<number, string> = { 100: 'Thin', 200: 'Extra Light', 300: 'Light', 400: 'Regular', 500: 'Medium', 600: 'Semibold', 700: 'Bold', 800: 'Extra Bold', 900: 'Black' };
setFontSource({
  families: () => { const g = fontCatalog(null); return [...g.bundled, ...g.library, ...g.system]; },
  stylesOf: (family) => {
    const f = familyFaces(family), out: string[] = [];
    for (const w of f.weights) { out.push(WEIGHT_NAMES[w] ?? String(w)); if (f.italic) out.push(`${WEIGHT_NAMES[w] ?? w} Italic`); }
    return out.length ? out : ['Regular'];
  },
  aliasesOf: () => '',
});

// A face that finishes loading changes the letters' widths: the library measures its text again.
if (typeof window !== 'undefined') window.addEventListener('fm:fonts', () => fontsChanged());

const asked = new Set<string>();
/** Starts loading FormMorpheus's face for every font and style the drawing's text uses (each once); the movie's
 *  `fm:fonts` event then tells the library to measure again. */
export function loadFaces(doc: Doc | null): void {
  if (!doc) return;
  for (const n of allNodes(doc)) {
    if (n.kind !== 'text') continue;
    for (const s of n.spans) {
      const key = `${s.style.font}|${s.style.style}`;
      if (asked.has(key)) continue;
      asked.add(key);
      const name = s.style.style.replace(/\s*Italic$/i, '').trim() || 'Regular';
      const weight = Number(Object.keys(WEIGHT_NAMES).find((w) => WEIGHT_NAMES[Number(w)] === name) ?? (Number.parseInt(name, 10) || 400));
      void ensureTextFont({ font: s.style.font, weight, italic: /Italic$/i.test(s.style.style), size: 32, text: s.text });
    }
  }
}

export function vicon(name: string, size = 16): string {
  const svg = LIB_ICONS[name] ?? ICONS[name] ?? ICONS.info;
  return `<span class="icon" style="width:${size}px;height:${size}px" aria-hidden="true">${svg}</span>`;
}

export const studioTools = (): Tool[] => toolList();

export function comboOfTool(e: KeyboardEvent): string {
  const k = /^[a-z]$/i.test(e.key) ? e.key.toUpperCase() : e.code.startsWith('Key') ? e.code.slice(3) : e.code === 'Backslash' ? '\\' : e.code === 'Equal' ? '=' : e.code === 'Minus' ? '-' : e.code === 'Backquote' ? '~' : e.key;
  return `${e.altKey ? 'Alt+' : ''}${e.shiftKey ? 'Shift+' : ''}${k}`;
}

export const toolForCombo = (combo: string): Tool | undefined => toolList().find((t) => t.shortcut === combo);
