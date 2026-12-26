const BAD = /[\\/:*?"<>|\x00-\x1f]/g;

/** The name as the engine writes it to disk (library.clean_name there). */
export function cleanName(name: string): string {
  const stem = name.toLowerCase().endsWith('.fmo') ? name.slice(0, -4) : name;
  return stem.replace(BAD, '-').trim().replace(/^\.+|\.+$/g, '');
}

export function libraryKey(name: string): string {
  return cleanName(name).normalize('NFC').toUpperCase().toLowerCase();
}

export function freeName(base: string, taken: readonly string[]): string {
  const keys = new Set(taken.map(libraryKey));
  if (!keys.has(libraryKey(base))) return base;
  for (let n = 2; ; n++) if (!keys.has(libraryKey(`${base} ${n}`))) return `${base} ${n}`;
}
