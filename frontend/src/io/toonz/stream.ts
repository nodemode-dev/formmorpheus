// The text form of Toonz files (.tnz scenes, .tpl palettes, project files): tags around tokens. It looks like XML and is
// not: text is a run of tokens, a quoted token has backslash escapes, and nothing else is escaped. An object is written
// once with a number (`id='4'`) and named by that number after. Pure; no DOM.

export interface TagNode { tag: string; at: Record<string, string>; items: Array<string | TagNode> }

const MAX_NODES = 4_000_000;

const space = (c: number): boolean => c === 32 || c === 10 || c === 13 || c === 9;

/** Reads the whole text into one node (tag '' holding what stands at the top). A tag left open is closed at the end. */
export function parseTags(text: string): TagNode {
  const root: TagNode = { tag: '', at: {}, items: [] };
  const stack: TagNode[] = [root];
  const byId = new Map<string, TagNode>();
  const n = text.length;
  let i = text.charCodeAt(0) === 0xfeff ? 1 : 0, made = 0;
  const quoted = (q: string): string => {
    let out = '';
    i++;
    while (i < n && text[i] !== q) {
      if (text[i] === '\\' && i + 1 < n) i++;
      out += text[i++];
    }
    i++;
    return out;
  };
  while (i < n) {
    const c = text.charCodeAt(i);
    if (space(c)) { i++; continue; }
    if (++made > MAX_NODES) throw new Error('The file is too large to read.');
    const top = stack[stack.length - 1];
    if (c === 34 || c === 39) { top.items.push(quoted(text[i])); continue; }
    if (c !== 60) {
      const from = i;
      while (i < n && !space(text.charCodeAt(i)) && text[i] !== '<') i++;
      top.items.push(text.slice(from, i));
      continue;
    }
    if (text.startsWith('<!--', i)) { const e = text.indexOf('-->', i); i = e < 0 ? n : e + 3; continue; }
    if (text[i + 1] === '/') {
      const e = text.indexOf('>', i), tag = text.slice(i + 2, e < 0 ? n : e).trim();
      i = e < 0 ? n : e + 1;
      for (let k = stack.length - 1; k > 0; k--) if (stack[k].tag === tag) { stack.length = k; break; }
      continue;
    }
    i++;
    let from = i;
    while (i < n && !space(text.charCodeAt(i)) && text[i] !== '>' && text[i] !== '/') i++;
    const node: TagNode = { tag: text.slice(from, i), at: {}, items: [] };
    let open = true;
    while (i < n) {
      while (i < n && space(text.charCodeAt(i))) i++;
      if (text[i] === '/' ) { open = false; i++; continue; }
      if (i >= n || text[i] === '>') { i++; break; }
      from = i;
      while (i < n && text[i] !== '=' && text[i] !== '>' && !space(text.charCodeAt(i))) i++;
      const name = text.slice(from, i);
      if (text[i] !== '=') { if (i === from) i++; continue; }
      i++;
      if (text[i] === '"' || text[i] === "'") node.at[name] = quoted(text[i]);
      else { from = i; while (i < n && !space(text.charCodeAt(i)) && text[i] !== '>' && text[i] !== '/') i++; node.at[name] = text.slice(from, i); }
    }
    // the number is per object: the first tag with it is the object, a later one only names it
    const id = node.at.id, numbered = id !== undefined && /^\d+$/.test(id) && !/^(style|cellMark)$/.test(node.tag);
    const known = numbered && !open ? byId.get(`${node.tag} ${id}`) : undefined;
    if (known) { top.items.push(known); continue; }
    if (numbered && !byId.has(`${node.tag} ${id}`)) byId.set(`${node.tag} ${id}`, node);
    top.items.push(node);
    if (open) stack.push(node);
  }
  return root;
}

export const isNode = (x: string | TagNode | undefined): x is TagNode => typeof x === 'object';
export const child = (n: TagNode | undefined, tag: string): TagNode | undefined => n?.items.find((x): x is TagNode => isNode(x) && x.tag === tag);
export const children = (n: TagNode | undefined, tag?: string): TagNode[] => (n ? n.items.filter((x): x is TagNode => isNode(x) && (!tag || x.tag === tag)) : []);
export const words = (n: TagNode | undefined): string[] => (n ? n.items.filter((x): x is string => typeof x === 'string') : []);
export const nums = (n: TagNode | undefined): number[] => words(n).map(Number).filter(Number.isFinite);
export const num = (n: TagNode | undefined, def: number): number => nums(n)[0] ?? def;
export const word = (n: TagNode | undefined, def = ''): string => words(n)[0] ?? def;
/** The value of the tag inside: `at(n, 'a', 'b')` is n > a > b. */
export const within = (n: TagNode | undefined, ...path: string[]): TagNode | undefined => path.reduce<TagNode | undefined>((x, t) => child(x, t), n);
