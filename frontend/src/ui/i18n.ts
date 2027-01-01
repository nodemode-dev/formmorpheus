import { keysAgain, modifierAgain } from './commands';
import { loadPrefs } from './prefs';
import { LANG_NAMES, LANG_PARENT, RTL_LANGS, isLang as isLangCode, type Lang } from './i18n/langs';

export type { Lang } from './i18n/langs';

type Table = Record<string, string>;
// One lazily loaded chunk per language, so English loads nothing extra.
const LOADERS: Partial<Record<Exclude<Lang, 'en'>, () => Promise<Table>>> = {
  es: () => import('./i18n/es').then((m) => m.es), 'es-MX': () => import('./i18n/es-MX').then((m) => m.esMX),
  'pt-BR': () => import('./i18n/pt-BR').then((m) => m.ptBR), fr: () => import('./i18n/fr').then((m) => m.fr),
  'fr-CA': () => import('./i18n/fr-CA').then((m) => m.frCA), it: () => import('./i18n/it').then((m) => m.it),
  de: () => import('./i18n/de').then((m) => m.de), nl: () => import('./i18n/nl').then((m) => m.nl),
  da: () => import('./i18n/da').then((m) => m.da), fi: () => import('./i18n/fi').then((m) => m.fi),
  nb: () => import('./i18n/nb').then((m) => m.nb), sv: () => import('./i18n/sv').then((m) => m.sv),
  ru: () => import('./i18n/ru').then((m) => m.ru), pl: () => import('./i18n/pl').then((m) => m.pl),
  cs: () => import('./i18n/cs').then((m) => m.cs), hu: () => import('./i18n/hu').then((m) => m.hu),
  uk: () => import('./i18n/uk').then((m) => m.uk), 'sr-Latn': () => import('./i18n/sr-Latn').then((m) => m.srLatn),
  tr: () => import('./i18n/tr').then((m) => m.tr), el: () => import('./i18n/el').then((m) => m.el),
  ar: () => import('./i18n/ar').then((m) => m.ar), hi: () => import('./i18n/hi').then((m) => m.hi),
  id: () => import('./i18n/id').then((m) => m.id), th: () => import('./i18n/th').then((m) => m.th),
  vi: () => import('./i18n/vi').then((m) => m.vi), 'zh-CN': () => import('./i18n/zh-CN').then((m) => m.zhCN),
  'zh-TW': () => import('./i18n/zh-TW').then((m) => m.zhTW), ja: () => import('./i18n/ja').then((m) => m.ja),
  ko: () => import('./i18n/ko').then((m) => m.ko),
};
const MORE: Partial<Record<Exclude<Lang, 'en'>, () => Promise<Table>>> = {};
// The strings of the Frames, vector, symbol, Board and HTML work (#44), one chunk per language beside the main one
const pack = (code: string): Promise<Table> => import(`./i18n/animation/${code}.ts`).then((m: { table: Table }) => m.table);
const EXTRA: Partial<Record<Exclude<Lang, 'en'>, () => Promise<Table>>> = Object.fromEntries(
  ['ar', 'cs', 'da', 'de', 'el', 'es', 'fi', 'fr', 'hi', 'hu', 'id', 'it', 'ja', 'ko', 'nb', 'nl', 'pl', 'pt-BR', 'ru', 'sr-Latn', 'sv', 'th', 'tr', 'uk', 'vi', 'zh-CN', 'zh-TW']
    .map((code) => [code, () => pack(code)]),
);
// The strings of the Layers panel, the channel Timeline, the Studio, the path tools and point animation (0.52.0 to 0.58.0)
const layersPack = (code: string): Promise<Table> => import(`./i18n/layers/${code}.ts`).then((m: { table: Table }) => m.table);
const LAYERS: Partial<Record<Exclude<Lang, 'en'>, () => Promise<Table>>> = Object.fromEntries(
  ['ar', 'cs', 'da', 'de', 'el', 'es', 'fi', 'fr', 'hi', 'hu', 'id', 'it', 'ja', 'ko', 'nb', 'nl', 'pl', 'pt-BR', 'ru', 'sr-Latn', 'sv', 'th', 'tr', 'uk', 'vi', 'zh-CN', 'zh-TW']
    .map((code) => [code, () => layersPack(code)]),
);
// The strings of the Timeline fixes, the channel list, layer folders and the Stage and FX Schematic (0.59.0 to 0.63.0)
const timelinePack = (code: string): Promise<Table> => import(`./i18n/timeline/${code}.ts`).then((m: { table: Table }) => m.table);
const TIMELINE: Partial<Record<Exclude<Lang, 'en'>, () => Promise<Table>>> = Object.fromEntries(
  ['ar', 'cs', 'da', 'de', 'el', 'es', 'fi', 'fr', 'hi', 'hu', 'id', 'it', 'ja', 'ko', 'nb', 'nl', 'pl', 'pt-BR', 'ru', 'sr-Latn', 'sv', 'th', 'tr', 'uk', 'vi', 'zh-CN', 'zh-TW']
    .map((code) => [code, () => timelinePack(code)]),
);
// The strings of the vector brush, eraser, fill, select and transform, frame by frame and in-between work (0.64.0 to 0.69.0)
const vectorPack = (code: string): Promise<Table> => import(`./i18n/vector/${code}.ts`).then((m: { table: Table }) => m.table);
const VECTOR: Partial<Record<Exclude<Lang, 'en'>, () => Promise<Table>>> = Object.fromEntries(
  ['ar', 'cs', 'da', 'de', 'el', 'es', 'fi', 'fr', 'hi', 'hu', 'id', 'it', 'ja', 'ko', 'nb', 'nl', 'pl', 'pt-BR', 'ru', 'sr-Latn', 'sv', 'th', 'tr', 'uk', 'vi', 'zh-CN', 'zh-TW']
    .map((code) => [code, () => vectorPack(code)]),
);
// The strings of the vector workspace, shapes, stroke styles, Arrange and Snap, and the pick and part choices (0.76.0)
const workspacePack = (code: string): Promise<Table> => import(`./i18n/workspace/${code}.ts`).then((m: { table: Table }) => m.table);
const WORKSPACE: Partial<Record<Exclude<Lang, 'en'>, () => Promise<Table>>> = Object.fromEntries(
  ['ar', 'cs', 'da', 'de', 'el', 'es', 'fi', 'fr', 'hi', 'hu', 'id', 'it', 'ja', 'ko', 'nb', 'nl', 'pl', 'pt-BR', 'ru', 'sr-Latn', 'sv', 'th', 'tr', 'uk', 'vi', 'zh-CN', 'zh-TW']
    .map((code) => [code, () => workspacePack(code)]),
);
// The strings of the Graph's zoom buttons (0.77.0)
const graphPack = (code: string): Promise<Table> => import(`./i18n/graph/${code}.ts`).then((m: { table: Table }) => m.table);
const GRAPH: Partial<Record<Exclude<Lang, 'en'>, () => Promise<Table>>> = Object.fromEntries(
  ['ar', 'cs', 'da', 'de', 'el', 'es', 'fi', 'fr', 'hi', 'hu', 'id', 'it', 'ja', 'ko', 'nb', 'nl', 'pl', 'pt-BR', 'ru', 'sr-Latn', 'sv', 'th', 'tr', 'uk', 'vi', 'zh-CN', 'zh-TW']
    .map((code) => [code, () => graphPack(code)]),
);
// Packs from 0.79.0 on, one folder each with a file per language (every language has one), loaded after the others
// and losing to them where they share a key: skew and free scaling (transform), stretching keys and retime_keys (keys),
// the providers, the Assistant, the terminal panel's new programs, the titlebar and Android (suite, 0.81.0), Snap that
// joins brush lines (snap, 0.82.0), object layers, groups and clipping in Vector drawings (objects, 0.83.0), effects
// in Properties, key buttons and value drags (fxprops, 0.84.0), the Objects panel's grouping, dragging and folds, the
// panel folds and edges, and the drag bars (panels, 0.88.0), the Board's drawing layout, pictures, sounds, camera
// directions, timeline, animatic and scene links (board, 0.85.0), skew in the Vector studio's box (skew, 0.86.0),
// Duplicate Panel, layer folders in the timelines and point keys picked together (boardfold, 0.89.0), the shared
// colour picker from FormVis (colour, 0.89.0), palette styles, vector fills and strokes and the docked Vector studio
// (palette, 0.89.0), Layer FX and Movie FX in the Build panel's Effects tab (layerfx, 0.90.0), the Palette lane's
// channel names and Refresh From Drawing (paltidy), the Vector studio's Magnet tool and Direct Selection's segments (magnet, 0.91.0),
// the Vector Studio on the shared vector library: its bars, panels and hints (vecstudio, 0.92.0), and its Swatch
// Libraries, Pattern Options and tool dialogs (vecstudio2, 0.92.0), and its tool rail's columns and floating (vecstudio3)
const LATE_PACKS = ['transform', 'keys', 'suite', 'snap', 'objects', 'fxprops', 'board', 'skew', 'panels', 'boardfold', 'colour', 'palette', 'layerfx', 'paltidy', 'magnet', 'vecstudio', 'vecstudio2', 'vecstudio3', 'vecstudio4', 'frames93', 'fm94', 'fm95', 'fm96', 'fm97', 'fm98', 'fm981', 'fm99', 'fm991', 'fm105', 'fm107', 'takeguard', 'fm110', 'fm113', 'fm120', 'fm130', 'fm140', 'fm150', 'fm160', 'fm170', 'fm180', 'fm190', 'fm1100', 'fm1110', 'fm1120', 'fm1160', 'fm1161', 'fm1170', 'ungroup'] as const;
const latePack = (dir: string, code: string): Promise<Table> => import(`./i18n/${dir}/${code}.ts`).then((m: { table: Table }) => m.table).catch(() => ({}));
const tables = new Map<Lang, Table>([['en', {}]]);

const saved = loadPrefs().language;
let current: Lang = 'en';
let wanted: Lang = saved;
const listeners = new Set<() => void>();

/** The language codes with their own names, for a picker. */
export const languages = (): ReadonlyArray<readonly [Lang, string]> => LANG_NAMES;

export const language = (): Lang => current;

/** Whether `v` is a language code (for validating a stored preference). */
export const isLang = isLangCode;

/** Loads `l`'s table and its parent's, once each. */
async function load(l: Lang): Promise<void> {
  for (const code of [LANG_PARENT[l], l]) {
    if (!code || tables.has(code) || code === 'en') continue;
    const base = LOADERS[code], more = MORE[code], extra = EXTRA[code], layers = LAYERS[code], timeline = TIMELINE[code], vector = VECTOR[code], ws = WORKSPACE[code], graph = GRAPH[code];
    const [a, b, c, d, e, g, h, k] = await Promise.all([base ? base() : Promise.resolve({}), more ? more() : Promise.resolve({}), extra ? extra() : Promise.resolve({}), layers ? layers() : Promise.resolve({}), timeline ? timeline() : Promise.resolve({}), vector ? vector() : Promise.resolve({}), ws ? ws() : Promise.resolve({}), graph ? graph() : Promise.resolve({})]);
    const late = await Promise.all(LATE_PACKS.map((dir) => latePack(dir, code)));
    // the shared vector library's strings (the Vector Studio's tools, options and hints) lose to every table of the app's own
    const shared = await import('./vec-studio/strings').then((m) => m.sharedVectorStrings(code)).catch(() => ({}));
    tables.set(code, { ...shared, ...Object.assign({}, ...late.reverse()), ...k, ...h, ...g, ...e, ...d, ...c, ...b, ...a });   // the first part wins where parts share a key
  }
}

/** Names the engine builds from a number (the channels of a Palette lane and of a Mesh, engine/keys.ts paletteSpec and meshSpec), found by their template. */
const NUMBERED = new Set(['Point {n} X', 'Point {n} Y', 'Point {n} Rotation', 'Point {n} Scale','Style {n} red', 'Style {n} green', 'Style {n} blue', 'Gradient stop {n}', 'Gradient stop {n} red', 'Gradient stop {n} green', 'Gradient stop {n} blue']);

function numbered(text: string, look: (k: string) => string | undefined): string | undefined {
  const m = /\d+/.exec(text);
  const key = m ? text.replace(m[0], '{n}') : '';
  const found = m && NUMBERED.has(key) ? look(key) : undefined;
  return found && m ? found.replace('{n}', m[0]) : undefined;
}

/** The text for `english` in the current language: its own table, then its parent's, then English. A trailing "..."
 *  is set aside before the lookup and put back after, so "Save As..." and "Save As" share one entry. */
export function t(english: string): string {
  if (current === 'en') return english;
  // A trailing "..." or ":" (a label before its control) is set aside too, so "Size:" shares "Size"'s entry (36.32b).
  const tail = english.endsWith('...') ? '...' : english.endsWith(':') && !english.endsWith('::') ? ':' : '';
  const base = tail ? english.slice(0, -tail.length) : english;
  const parent = LANG_PARENT[current];
  const look = (k: string): string | undefined => tables.get(current)?.[k] ?? (parent ? tables.get(parent)?.[k] : undefined);
  const found = look(base) ?? (tail ? look(english) : undefined);
  if (found === undefined) return numbered(base, look) ?? english;
  return tail && look(base) !== undefined ? `${found}${tail}` : found;
}

/** A phrase with a number in it, in the form the language's plural rules pick for `n`. `one` and `other` are the English
 *  forms with `{n}` where the number goes ("{n} record", "{n} records"). A language's table may hold a form for each
 *  category its rules use, under the English `other` plus "#" and the category ("{n} records#few"); a category it does not
 *  list falls back to the translation of `other`, then to the English forms. The number is written in the language's own
 *  digits and grouping. */
export function tn(n: number, one: string, other: string): string {
  const lang = current;
  let cat: Intl.LDMLPluralRule = n === 1 ? 'one' : 'other';
  try { if (lang !== 'en') cat = new Intl.PluralRules(lang).select(n); } catch { /* keep the English rule */ }
  const hit = (key: string): string | undefined => { const f = t(key); return f === key ? undefined : f; };
  const form = lang === 'en' ? (n === 1 ? one : other) : hit(`${other}#${cat}`) ?? hit(cat === 'one' ? one : other) ?? hit(other) ?? (n === 1 ? one : other);
  let shown = String(n);
  try { shown = new Intl.NumberFormat(lang === 'en' ? 'en' : lang).format(n); } catch { /* keep plain digits */ }
  return form.replace('{n}', shown);
}

/** A date in the app language (not the browser's). */
export function dateText(ms: number): string {
  try { return new Intl.DateTimeFormat(current, { dateStyle: 'medium' }).format(new Date(ms)); } catch { return new Date(ms).toLocaleDateString(); }
}

let kitText: ((english: string) => string) | null = null;
/** The vector kit's own table (formvector's), set by the Vector Studio. Inside the kit's UI (`.cv-kit`) the kit's row
 *  for English it left wins over FormMorpheus's row for the same English with another meaning: the perspective grid's
 *  "Release" is not the audio compressor's (German Ausklingzeit, Danish kept as Release). */
export function setKitText(fn: ((english: string) => string) | null): void { kitText = fn; }

const elementOf = (at: Node | null): Element | null => (at instanceof Element ? at : at?.parentElement ?? null);
/** A modifier on a keycap of its own (Home's, the shortcuts list's): Strg, Ctrl or the Command glyph, as the language has it. */
const capAgain = (text: string, at: Node | null): string | undefined => (elementOf(at)?.closest('kbd') ? modifierAgain(text) : undefined);

/** `tp` for text in node `at`: in the kit's UI, the kit's row first, then FormMorpheus's. */
function tpAt(text: string, at: Node | null): string {
  const cap = capAgain(text, at);
  if (cap !== undefined) return cap;
  // the H key beside a menu row is not the H of width and height, and the Delete key is not the verb
  if (/^(?:.|Delete|Home|End)$/u.test(text) && elementOf(at)?.closest('kbd, .cv-menu-keys')) return text;
  if (kitText && current !== 'en') {
    if (elementOf(at)?.closest('.cv-kit')) { const kit = kitText(text); if (kit !== text) return kit; }
  }
  return tp(text);
}
/** Whether `text` has an entry in the current language where it stands (the page translator only touches text that does). */
const knownAt = (text: string, at: Node | null): boolean => current !== 'en' && (tpAt(text, at) !== text || holdsKeys(text) || capAgain(text, at) !== undefined);

/** Whether `text` is, or ends in a group holding, a shortcut `formatKeys` wrote: kept by the translator even while it
 *  reads the same, so the next language writes it again. */
function holdsKeys(text: string): boolean {
  if (keysAgain(text) !== undefined) return true;
  const m = /^(.*\S) \(([^()]+)\)$/.exec(text);
  return !!m && m[2]!.split(', ').some((part) => keysAgain(part) !== undefined);
}

/** Walks the page again, for a table that arrived after the language did (the kit's). */
export function refreshPageText(): void { if (observer && current !== 'en') translatePage(); }

/** `t` for translator text: a trailing " (group)" (a shortcut, a hint) is split off, its label and its group each looked
 *  up, and the group kept as it is when it has no entry ("Undo (Ctrl+Z)", "Theme (right-click to add to favorites)").
 *  A group of comma-separated parts is looked up part by part, and a shortcut `formatKeys` wrote is written again for
 *  the current language ("Undo (Strg+Z, two-finger tap)"), English included. */
function tp(text: string): string {
  const whole = t(text);
  if (whole !== text) return whole;
  const keys = keysAgain(text);
  if (keys !== undefined) return keys;
  const m = /^(.*\S) \(([^()]+)\)$/.exec(text);
  if (current === 'en') { const g = m ? groupText(m[2]!) : ''; return m && g !== m[2] ? `${m[1]} (${g})` : text; }
  if (!m) {
    // "<label> value": the name of a number box beside a slider, composed from its translated parts.
    const v = /^(.*\S) value$/.exec(text);
    if (v) { const head = tp(v[1]!), tail = t('value'); if (tail !== 'value') return `${head} ${tail}`; }
    return text;
  }
  const head = t(m[1]!), own = t(m[2]!), group = own !== m[2] ? own : groupText(m[2]!);
  return head === m[1] && group === m[2] ? text : `${head} (${group})`;
}

function groupText(group: string): string {
  return group.split(', ').map((part) => keysAgain(part) ?? t(part)).join(', ');
}

/** Switches language once its table has loaded, then tells every listener, which re-label their text in place. A later
 *  call wins over an earlier one still loading. */
export async function setLanguage(l: Lang): Promise<void> {
  wanted = l;
  try { await load(l); } catch { return; }   // a table that cannot load leaves the language as it was
  if (wanted !== l || l === current) return;
  current = l;
  document.documentElement.lang = l;
  document.documentElement.dir = RTL_LANGS.has(l) ? 'rtl' : 'ltr';
  for (const fn of listeners) fn();
  translatePage();
}

/** At start, before the interface is built: the saved language's table loaded and made current (English on failure). */
export async function startLanguage(): Promise<void> {
  if (saved === 'en') return;
  try { await load(saved); } catch { return; }
  if (wanted !== saved) return;
  current = saved;
  document.documentElement.lang = saved;
  document.documentElement.dir = RTL_LANGS.has(saved) ? 'rtl' : 'ltr';
}

/** Calls `fn` whenever the language changes; returns the way to stop. */
export function onLanguage(fn: () => void): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

/* The page translator (36.32): interface text that is not set through t() (panel bodies, dialog notes, buttons built
 * once, tooltips) is translated where it lands, by exact match on the English. Each touched text node or attribute keeps
 * its English, so a later language change, or English again, puts the right text back. It runs from a MutationObserver,
 * whose callbacks run before the browser paints, so English is never shown first. Text the person owns is never
 * touched: inputs, text areas, editable text, the canvas, and anything inside [data-no-i18n] (layer, document, channel,
 * path and preset names). */
const ATTRS = ['title', 'aria-label', 'placeholder'] as const;
const SKIP = 'textarea, input, script, style, canvas, [contenteditable], [data-no-i18n], .cv-type-editor, .cv-layer-label, .cv-tab-name, .cv-comp-name, .cv-path-name, .cv-style-name, .cv-home-name, .cv-vtl-clip-name, .cv-vtl-lane-name, .cv-vtl-head-name, .cv-hf-name, .cv-th-stackname';
const textEn = new WeakMap<Text, { en: string; shown: string }>();
const attrEn = new WeakMap<Element, Map<string, { en: string; shown: string }>>();
let observer: MutationObserver | null = null;

const skipped = (n: Node | null): boolean => {
  const e = n instanceof Element ? n : n?.parentElement ?? null;
  return !e || !!e.closest(SKIP);
};

function translateText(node: Text): void {
  const raw = node.data, rec = textEn.get(node);
  if (rec && raw === rec.shown) {   // ours: shown in an earlier language, the English kept
    const next = tpAt(rec.en, node);
    if (next !== raw) { rec.shown = next; node.data = next; }
    if (current === 'en' || next === rec.en) textEn.delete(node);
    return;
  }
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 200 || !knownAt(trimmed, node) || skipped(node)) { if (rec) textEn.delete(node); return; }
  const next = raw.replace(trimmed, tpAt(trimmed, node));
  textEn.set(node, { en: raw, shown: next });
  node.data = next;
}

function translateAttrs(el: Element): void {
  for (const a of ATTRS) {
    const v = el.getAttribute(a);
    if (v === null) continue;
    let recs = attrEn.get(el);
    const rec = recs?.get(a);
    if (rec && v === rec.shown) {
      const next = tpAt(rec.en, el);
      if (next !== v) { rec.shown = next; el.setAttribute(a, next); }
      continue;
    }
    if (!knownAt(v, el) || skippedAttr(el)) { recs?.delete(a); continue; }
    if (!recs) { recs = new Map(); attrEn.set(el, recs); }
    const next = tpAt(v, el);
    recs.set(a, { en: v, shown: next });
    el.setAttribute(a, next);
  }
}

/** Attributes follow a narrower rule than text (36.32c): a field's placeholder, title and label are interface text even
 *  though its value is the person's, so inputs and text areas are not skipped for them. */
const SKIP_ATTR = SKIP.replace('textarea, input, ', '').replace('canvas, ', '');   // a canvas keeps its aria-label translatable
const skippedAttr = (e: Element): boolean => !!e.closest(SKIP_ATTR);

function walk(root: Node): void {
  if (root instanceof Text) { translateText(root); return; }
  if (!(root instanceof Element)) return;
  if (root.closest(SKIP)) { if (root.matches('input, textarea, canvas')) translateAttrs(root); return; }
  translateAttrs(root);
  const it = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
    acceptNode: (n) => {
      if (!(n instanceof Element) || !n.matches(SKIP)) return NodeFilter.FILTER_ACCEPT;
      if (n.matches('input, textarea, canvas')) translateAttrs(n);   // its attributes, never its value
      return NodeFilter.FILTER_REJECT;
    },
  });
  for (let n = it.nextNode(); n; n = it.nextNode()) {
    if (n instanceof Text) translateText(n);
    else if (n instanceof Element) translateAttrs(n);
  }
}

/** The whole page translated (at a language change, and once when the translator starts). */
function translatePage(): void {
  if (typeof document === 'undefined') return;
  observer?.disconnect();
  walk(document.body);
  observer?.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: [...ATTRS] });
}

/** Starts the page translator; called once the interface exists. Idle in English until a language is chosen. */
export function startPageTranslator(): void {
  if (observer || typeof MutationObserver === 'undefined') return;
  observer = new MutationObserver((records) => {
    if (current === 'en') return;   // English: nothing to translate; a switch back walks the page once
    observer?.disconnect();
    for (const r of records) {
      if (r.type === 'childList') r.addedNodes.forEach((n) => walk(n));
      else if (r.type === 'characterData' && r.target instanceof Text) translateText(r.target);
      else if (r.type === 'attributes' && r.target instanceof Element) translateAttrs(r.target);
    }
    observer?.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: [...ATTRS] });
  });
  translatePage();
}
