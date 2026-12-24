// The files of a Toonz project as they were picked: which of them is the one a scene names. A scene names its files by the
// project's folders (+drawings, +extras) or beside itself ($scenefolder), and a project may keep those folders anywhere, so
// a path is looked for where the project file says, then where projects usually keep it, then by its ending. Pure; no DOM.
import { child, children, parseTags } from './stream';

export interface PickedFile { path: string; file: File }

const clean = (p: string): string => p.replace(/\\+/g, '/').replace(/\/{2,}/g, '/').replace(/^\.?\//, '');
const key = (p: string): string => p.normalize('NFC').toLowerCase();
const dir = (p: string): string => (p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '');
const join = (...a: string[]): string => {
  const out: string[] = [];
  for (const s of clean(a.filter(Boolean).join('/')).split('/')) { if (s === '..') out.pop(); else if (s && s !== '.') out.push(s); }
  return out.join('/');
};

const PROJECT = /(^|\/)(tahomaproject|[^/]*_(otprj|prj\d*))\.xml$/i;

export class ProjectFiles {
  private byPath = new Map<string, PickedFile>();
  private byName = new Map<string, PickedFile[]>();
  private byDir = new Map<string, PickedFile[]>();
  private projects: Array<{ dir: string; folders: Map<string, string> }> = [];

  private constructor(readonly all: PickedFile[]) {
    for (const f of all) {
      this.byPath.set(key(f.path), f);
      const n = key(f.path.split('/').pop() ?? ''), d = key(dir(f.path));
      this.byName.set(n, [...(this.byName.get(n) ?? []), f]);
      this.byDir.set(d, [...(this.byDir.get(d) ?? []), f]);
    }
  }

  static async of(files: PickedFile[]): Promise<ProjectFiles> {
    const p = new ProjectFiles(files.map((f) => ({ path: clean(f.path), file: f.file })));
    for (const f of p.all) {
      if (!PROJECT.test(f.path) || f.file.size > 8 << 20) continue;
      try {
        const folders = new Map(children(child(child(parseTags(await f.file.text()), 'project'), 'folders'), 'folder').map((x) => [x.at.name ?? '', clean(x.at.path ?? '')]));
        p.projects.push({ dir: dir(f.path), folders });
      } catch { /* a project file that cannot be read leaves the usual folders */ }
    }
    p.projects.sort((a, b) => b.dir.length - a.dir.length);
    return p;
  }

  /** The scenes among the files, backups and autosaves left out. */
  scenes(): PickedFile[] {
    return this.all.filter((f) => /\.tnz$/i.test(f.path) && !/(^|\/)(backups|sceneIcons|trash)\//i.test(f.path) && !/_autosave/i.test(f.path)).sort((a, b) => a.path.localeCompare(b.path, undefined, { numeric: true }));
  }

  /** Every place the path could mean, best first. */
  private places(path: string, scene: string): string[] {
    const at = dir(scene), name = scene.split('/').pop()!.replace(/\.tnz$/i, ''), p = clean(path), [head, ...rest] = p.split('/'), tail = rest.join('/'), out: string[] = [];
    if (head === '$scenefolder') out.push(join(at, tail));
    else if (head.startsWith('+')) {
      const folder = head.slice(1), project = this.projects.find((x) => !x.dir || key(at) === key(x.dir) || key(at).startsWith(`${key(x.dir)}/`));
      const root = project?.dir ?? (/(^|\/)scenes(\/|$)/i.test(at) ? at.replace(/(^|\/)scenes(\/.*)?$/i, '') : at);
      const scenes = join(root, project?.folders.get('scenes') || 'scenes'), inner = key(at).startsWith(key(scenes)) ? join(at.slice(scenes.length), name) : name;
      const set = project?.folders.get(folder);
      if (set) out.push(join(...(/^([a-z]:|\/)/i.test(set) ? [] : [root]), set.replaceAll('$scenepath', inner).replaceAll('$scenename', name), tail));
      out.push(join(root, folder, tail), join(at, name, folder, tail), join(at, `${name}_files`, tail), join(at, folder, tail), join(at, tail), join(root, folder, name, tail));
    } else out.push(p, join(at, p));
    return out;
  }

  /** Of several files with the same ending, the one nearest the scene. */
  private near(list: PickedFile[], path: string, scene: string): PickedFile | null {
    const want = key(clean(path)).split('/'), home = key(dir(scene)).split('/');
    const score = (f: PickedFile): number => {
      const p = key(f.path).split('/');
      let tail = 0, up = 0;
      while (tail < Math.min(p.length, want.length) && p[p.length - 1 - tail] === want[want.length - 1 - tail]) tail++;
      while (up < Math.min(p.length, home.length) && p[up] === home[up]) up++;
      return tail * 1000 + up * 10 - p.length;
    };
    return list.reduce<PickedFile | null>((a, b) => (!a || score(b) > score(a) ? b : a), null);
  }

  find(path: string, scene: string): File | null {
    for (const p of this.places(path, scene)) { const f = this.byPath.get(key(p)); if (f) return f.file; }
    const list = this.byName.get(key(clean(path).split('/').pop() ?? '')) ?? [];
    return this.near(list, path.replace(/^(\+[^/\\]*|\$scenefolder)/, ''), scene)?.file ?? null;
  }

  /** The numbered pictures of `name..png`: by number and letter. Empty for a single picture. */
  sequence(path: string, scene: string): Map<string, File> {
    const m = /^(.*\/)?([^/]*?)\.\.([a-z0-9]+)$/i.exec(clean(path)), out = new Map<string, File>();
    if (!m) return out;
    const esc = m[2].replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), re = new RegExp(`^${esc}[._]?0*(\\d+)([a-z]?)\\.${m[3]}$`, 'i');
    const take = (list: PickedFile[]): void => { for (const f of list) { const h = re.exec(f.path.split('/').pop()!.normalize('NFC')); if (h) out.set(`${h[1]}${h[2]}`, f.file); } };
    for (const p of this.places(path, scene)) { take(this.byDir.get(key(dir(p))) ?? []); if (out.size) return out; }
    const hits = this.all.filter((f) => re.test(f.path.split('/').pop()!.normalize('NFC')));
    const best = this.near(hits, `${m[1] ?? ''}x`.replace(/^(\+[^/]*|\$scenefolder)/, ''), scene);
    if (best) take(this.byDir.get(key(dir(best.path))) ?? []);
    return out;
  }
}
