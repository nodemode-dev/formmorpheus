const BAD = /[\\/:*?"<>|\x00-\x1f]/g;

export function libraryKey(name: string): string {
  const stem = name.toLowerCase().endsWith('.fmo') ? name.slice(0, -4) : name;
  return stem.replace(BAD, '-').trim().replace(/^\.+|\.+$/g, '').normalize('NFC').toUpperCase().toLowerCase();
}

export function freeName(base: string, taken: readonly string[]): string {
  const keys = new Set(taken.map(libraryKey));
  if (!keys.has(libraryKey(base))) return base;
  for (let n = 2; ; n++) if (!keys.has(libraryKey(`${base} ${n}`))) return `${base} ${n}`;
}
