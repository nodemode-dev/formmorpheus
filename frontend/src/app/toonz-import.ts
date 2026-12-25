// Bringing a Tahoma2D or OpenToonz project in: from the menu, from Import, or from a drop. The project's files are only
// read; every scene picked becomes a movie in the library, the scenes of one project in a stack of their own.
import type { Movie } from '../engine/types';
import { newMovie } from '../engine/model';
import { api, serviceReady } from '../io/api';
import { packMovie } from '../io/fmo';
import { freeName } from '../io/library-name';
import { safeUnzip } from '../io/safe-unzip';
import type { ToonzReport } from '../io/toonz/build';
import type { PickedFile } from '../io/toonz/files';
import { pathOf } from '../io/drop-files';
import { importMedia } from '../media/import';
import { onAndroid } from '../platform/android';
import { el } from '../ui/dom';
import { t } from '../ui/i18n';
import { tf } from '../ui/i18n-fill';
import { toonzDialog, type ReportLine } from '../ui/toonz-dialog';

export interface ToonzDeps {
  /** Opens a movie of the library by its name. */
  openFromLibrary(name: string): Promise<void>;
  /** Opens a movie that has no place in a library (no engine): the first scene only. */
  openLoose(movie: Movie, blobs: Map<string, Blob>): Promise<void>;
  refresh(): void;
}

const isScene = (n: string): boolean => /\.tnz$/i.test(n);
const WANTED = /\.(tnz|pli|tlv|tpl|xml|png|jpe?g|tiff?|tga|bmp|gif|webp|psd|wav|mp3|aiff?|ogg|flac|m4a|mp4|mov|avi|webm|mkv|m4v|mpe?g)$/i;

/** The files with their paths, a .zip with a scene in it unpacked; null when there is no Toonz scene among them. */
export async function toonzFiles(files: File[]): Promise<PickedFile[] | null> {
  if (files.some((f) => isScene(f.name))) return files.map((file) => ({ path: pathOf(file), file }));
  const zip = files.length === 1 && /\.zip$/i.test(files[0].name) ? files[0] : null;
  if (!zip) return null;
  const bytes = new Uint8Array(await zip.arrayBuffer());
  let scenes = 0;
  try { safeUnzip(bytes, { only: (f) => { if (isScene(f.name)) scenes++; return false; } }); } catch { return null; }
  if (!scenes) return null;
  const got = safeUnzip(bytes, { only: (f) => !f.name.endsWith('/') && !/(^|\/)__MACOSX\//.test(f.name) && WANTED.test(f.name) });
  return Object.entries(got).map(([path, b]) => ({ path, file: new File([b as Uint8Array<ArrayBuffer>], path.split('/').pop() ?? path) }));
}

export function createToonzImport(d: ToonzDeps): { choose(): void; run(files: PickedFile[]): Promise<void> } {
  const folderPick = el<HTMLInputElement>('<input type="file" hidden multiple webkitdirectory>'), zipPick = el<HTMLInputElement>('<input type="file" hidden accept=".zip,application/zip">');
  document.body.append(folderPick, zipPick);
  const canFolder = 'webkitdirectory' in folderPick && !matchMedia('(pointer: coarse)').matches && !onAndroid();
  const picked = async (input: HTMLInputElement): Promise<void> => {
    const files = Array.from(input.files ?? []);
    input.value = '';
    if (!files.length) return;
    let list: PickedFile[] | null = null, why = '';
    try { list = await toonzFiles(files); } catch (e) { why = e instanceof Error ? e.message : ''; }
    if (list) await run(list);
    else choose(why || t('No scene was found there. Choose the folder that holds the project: its scenes are .tnz files.'));
  };
  for (const i of [folderPick, zipPick]) i.addEventListener('change', () => { void picked(i); });

  function choose(note?: string): void { toonzDialog().start(canFolder ? () => folderPick.click() : null, () => zipPick.click(), note); }

  async function run(list: PickedFile[]): Promise<void> {
    // the readers are fetched when they are first needed
    const [{ ProjectFiles }, { buildScene }] = await Promise.all([import('../io/toonz/files'), import('../io/toonz/build')]);
    const files = await ProjectFiles.of(list), scenes = files.scenes(), box = toonzDialog();
    if (!scenes.length) { choose(t('No scene was found there. Choose the folder that holds the project: its scenes are .tnz files.')); return; }
    if (list.length === scenes.length) { choose(t('A scene file does not hold its drawings. Choose the whole project folder instead.')); return; }
    const root = shared(scenes.map((s) => s.path)), label = (p: string): string => p.slice(root.length).replace(/\.tnz$/i, '');
    let want = scenes.map((_, i) => i);
    if (scenes.length > 1) {
      const got = await box.scenes(scenes.map((s) => ({ path: s.path, label: label(s.path) })));
      if (!got) return;
      want = got;
    }
    box.work();
    const keep = await serviceReady(), names: string[] = [], reports: ToonzReport[] = [], failed: string[] = [], blank = newMovie();
    const taken = keep ? (await api.library().catch(() => [])).map((x) => x.name) : [];
    const host = {
      async png(rgba: Uint8ClampedArray<ArrayBuffer>, width: number, height: number): Promise<Blob> {
        const cv = new OffscreenCanvas(width, height);
        cv.getContext('2d')!.putImageData(new ImageData(rgba, width, height), 0, 0);
        return cv.convertToBlob({ type: 'image/png' });
      },
      async media(file: File) {
        const r = await importMedia(file, blank, 0);
        if (r.assets.length !== 1) throw new Error();
        return r.assets[0];
      },
    };
    let loose: { movie: Movie; blobs: Map<string, Blob> } | null = null;
    for (const [n, i] of want.entries()) {
      if (box.stopped) break;
      const s = scenes[i], name = freeName(label(s.path).replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'Scene', [...taken, ...names]);
      box.progress(n / want.length, name);
      try {
        const made = await buildScene(await s.file.text(), s.path, files, host, (x) => box.progress((n + x) / want.length, name));
        if (box.stopped) break;
        const movie: Movie = { ...made.movie, name };
        reports.push(made.report);
        if (keep) { await api.writeMovie(name, await packMovie(movie, [], [], made.blobs, null, false)); names.push(name); }
        else { loose = { movie, blobs: made.blobs }; names.push(name); break; }
      } catch (e) { failed.push(`${label(s.path)}${e instanceof Error && e.message ? `: ${e.message}` : ''}`); }
    }
    if (keep && names.length > 1) await api.createStack(names, root.split('/').filter((x) => x && !/^scenes$/i.test(x)).pop() || 'Toonz').catch(() => undefined);
    if (names.length) d.refresh();
    if (!names.length && !failed.length) return;   // stopped before the first was done
    const lines = summary(reports, failed);
    const lead = !names.length ? t('No scene could be imported.')
      : loose ? tf('{name} is open. Without the engine, only one scene can be imported at a time.', { name: names[0] })
        : tf('Scenes added to your library: {n}.', { n: names.length }) + (box.stopped && names.length < want.length ? ' ' + t('The import was stopped before the rest.') : '');
    // out of the way of the question about unsaved changes
    if (box.isOpen) box.close();
    if (loose) await d.openLoose(loose.movie, loose.blobs);
    else if (names.length) await d.openFromLibrary(names[0]);
    box.report(lead, lines);
  }

  return { choose: () => choose(), run };
}

/** The folder path every one of these starts with, up to and with its last slash. */
function shared(paths: string[]): string {
  let p = paths[0] ?? '';
  p = p.slice(0, p.lastIndexOf('/') + 1);
  while (p && !paths.every((x) => x.startsWith(p))) p = p.slice(0, p.lastIndexOf('/', p.length - 2) + 1);
  return p;
}

function summary(reports: ToonzReport[], failed: string[]): ReportLine[] {
  const all = (of: (r: ToonzReport) => Iterable<string>): string[] => [...new Set(reports.flatMap((r) => [...of(r)]))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  const part: Record<string, string> = {
    hooks: 'Layers linked at a hook are linked at the center instead.',
    bones: 'Plastic mesh deformation is not brought over: those drawings do not bend.',
    ik: 'Layers posed with the Skeleton tool keep their place but not their pinned joints.',
    expressions: 'Values made by an expression or a data file hold still.',
    styles: 'Textures and special brushes are drawn in their main color.',
  };
  const kept = all((r) => r.partly).map((k) => t(part[k] ?? k)), effects = all((r) => r.effects), missing = all((r) => r.missing), bad = [...failed, ...all((r) => r.failed)];
  return [
    ...(bad.length ? [{ title: t('Could not be read'), items: bad }] : []),
    ...(missing.length ? [{ title: t('Not found in the project folder'), items: missing }] : []),
    ...(effects.length ? [{ title: t('Effects left out'), items: effects }] : []),
    ...(kept.length ? [{ title: t('Kept only in part'), items: kept }] : []),
  ];
}
