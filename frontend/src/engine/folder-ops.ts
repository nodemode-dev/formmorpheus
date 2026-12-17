// Layer folders: named sets of the movie's own layers that sit together in the Layers panel and the draw order.
// A folder holds no content of its own. Its opacity and color filter are laid over each of its layers as they are
// drawn; hiding, locking and the Timeline box are written on its layers, so every other part of the app sees them.
// Pure, no DOM.
import { OpError } from './ops';
import { uid } from './model';
import { cloneTrack } from './track-ops';
import type { Animated, FxInst } from './keys';
import type { FolderFilter, Highlight, LayerFolder, Movie, Track } from './types';

export const FOLDER_FILTERS: FolderFilter[] = ['red', 'orange', 'yellow', 'green', 'cyan', 'blue', 'magenta', 'gray'];

/** Each filter as the color its layers are multiplied by (0 to 1). */
export const FILTER_RGB: Record<FolderFilter, [number, number, number]> = {
  red: [1, 0.45, 0.45], orange: [1, 0.7, 0.4], yellow: [1, 0.95, 0.45], green: [0.5, 1, 0.55],
  cyan: [0.45, 0.95, 1], blue: [0.5, 0.6, 1], magenta: [1, 0.5, 0.95], gray: [0.62, 0.62, 0.62],
};

export function folderById(m: Movie, id: string): LayerFolder | null {
  return m.folders?.find((f) => f.id === id) ?? null;
}

/** The folder a layer of the movie is in. */
export function folderOf(m: Movie, trackId: string): LayerFolder | null {
  const t = m.tracks.find((x) => x.id === trackId);
  return t?.folder ? folderById(m, t.folder) : null;
}

/** A folder's layers, top to bottom. */
export function folderMembers(m: Movie, id: string): Track[] {
  return m.tracks.filter((t) => t.folder === id);
}

const withFolders = (m: Movie, folders: LayerFolder[]): Movie => {
  if (folders.length) return { ...m, folders };
  const { folders: _f, ...rest } = m;
  return rest as Movie;
};

const setFolderField = (t: Track, folder: string | null): Track => {
  if ((t.folder ?? null) === folder) return t;
  const { folder: _f, ...rest } = t;
  return folder ? { ...rest, folder } : rest;
};

/** Keeps each folder's layers together (at its top layer's place), drops folders with no layers and links to folders that are gone. */
export function tidyFolders(m: Movie): Movie {
  const live = new Set((m.folders ?? []).map((f) => f.id));
  if (!live.size && !m.tracks.some((t) => t.folder)) return m;
  let tracks = m.tracks.map((t) => (t.folder && !live.has(t.folder) ? setFolderField(t, null) : t));
  // a layer put between two layers of one folder (a new layer, a drop from the Library) joins that folder
  tracks = tracks.map((t, i) => {
    const up = tracks[i - 1]?.folder;
    return !t.folder && up && tracks[i + 1]?.folder === up ? setFolderField(t, up) : t;
  });
  const placed = new Set<string>();
  const out: Track[] = [];
  for (const t of tracks) {
    if (placed.has(t.id)) continue;
    if (!t.folder) { out.push(t); placed.add(t.id); continue; }
    for (const x of tracks) if (x.folder === t.folder && !placed.has(x.id)) { out.push(x); placed.add(x.id); }
  }
  const same = out.every((t, i) => t === m.tracks[i]);
  tracks = same ? m.tracks : out;
  const used = new Set(tracks.map((t) => t.folder).filter((x): x is string => !!x));
  const folders = (m.folders ?? []).filter((f) => used.has(f.id));
  if (same && folders.length === (m.folders ?? []).length) return m;
  return withFolders({ ...m, tracks }, folders);
}

/** A new folder holding the movie's layers `ids` (from any folders they were in), placed where the top one of them is. */
export function newFolder(m: Movie, ids: string[], name?: string): { movie: Movie; id: string } {
  const pick = new Set(ids.filter((id) => m.tracks.some((t) => t.id === id)));
  if (!pick.size) throw new OpError('Pick a layer of the movie\'s own to put in a folder; a layer inside a group stays with its group.');
  const id = uid('fd');
  const n = (m.folders?.length ?? 0) + 1;
  const folder: LayerFolder = { id, name: (name ?? '').trim().slice(0, 80) || `Folder ${n}` };
  const first = m.tracks.findIndex((t) => pick.has(t.id));
  const members = m.tracks.filter((t) => pick.has(t.id)).map((t) => setFolderField(t, id));
  const rest = m.tracks.filter((t) => !pick.has(t.id));
  const at = m.tracks.slice(0, first).filter((t) => !pick.has(t.id)).length;
  rest.splice(at, 0, ...members);
  return { movie: tidyFolders(withFolders({ ...m, tracks: rest }, [...(m.folders ?? []), folder])), id };
}

/**
 * Puts layer `trackId` of the movie at place `at` of the layer list without it (0 is the top), in folder `folder`
 * (null: in none). A place outside the folder's own stretch is moved to the folder's end.
 */
export function placeLayer(m: Movie, trackId: string, at: number, folder: string | null): Movie {
  const from = m.tracks.findIndex((t) => t.id === trackId);
  if (from < 0) throw new OpError('Only a layer of the movie\'s own goes in a folder.');
  if (folder && !folderById(m, folder)) throw new OpError('That folder no longer exists.');
  const tracks = [...m.tracks];
  const [t] = tracks.splice(from, 1);
  let to = Math.max(0, Math.min(at, tracks.length));
  if (folder) {
    const first = tracks.findIndex((x) => x.folder === folder);
    if (first >= 0) {
      let last = first;
      while (last + 1 < tracks.length && tracks[last + 1].folder === folder) last++;
      if (to < first || to > last + 1) to = last + 1;
    }
  } else {
    // out of a folder: a place inside another folder's stretch moves past its end
    const at2 = tracks[to - 1]?.folder;
    if (at2 && tracks[to]?.folder === at2) { while (to < tracks.length && tracks[to].folder === at2) to++; }
  }
  tracks.splice(to, 0, setFolderField(t, folder));
  return tidyFolders({ ...m, tracks });
}

/** Takes a layer out of its folder, to just under the folder's last layer. */
export function leaveFolder(m: Movie, trackId: string): Movie {
  const t = m.tracks.find((x) => x.id === trackId);
  if (!t?.folder) return m;
  const fid = t.folder;
  const rest = m.tracks.filter((x) => x.id !== trackId);
  let last = -1;
  rest.forEach((x, i) => { if (x.folder === fid) last = i; });
  return placeLayer(m, trackId, last + 1, null);
}

/** Moves a folder and all its layers to place `to` of the layer list without them. */
export function moveFolder(m: Movie, id: string, to: number): Movie {
  const members = folderMembers(m, id);
  if (!members.length) throw new OpError('That folder no longer exists.');
  const rest = m.tracks.filter((t) => t.folder !== id);
  let at = Math.max(0, Math.min(to, rest.length));
  const prev = rest[at - 1]?.folder;
  if (prev && rest[at]?.folder === prev) { while (at < rest.length && rest[at].folder === prev) at++; }
  rest.splice(at, 0, ...members);
  return tidyFolders({ ...m, tracks: rest });
}

/** Removes the folder; its layers stay where they are. */
/** A copy of the folder and of every layer in it, placed above the folder. */
export function duplicateFolder(m: Movie, id: string): { movie: Movie; id: string } {
  const f = folderById(m, id);
  if (!f) throw new OpError('That folder no longer exists.');
  const first = m.tracks.findIndex((t) => t.folder === id);
  if (first < 0) throw new OpError('The folder has no layers to copy.');
  const nid = uid('fd');
  const copies = folderMembers(m, id).map((t) => ({ ...cloneTrack(t), folder: nid }));
  const tracks = [...m.tracks];
  tracks.splice(first, 0, ...copies);
  const name = f.name.endsWith(' copy') ? f.name : `${f.name} copy`;
  return { movie: tidyFolders(withFolders({ ...m, tracks }, [...(m.folders ?? []), { ...f, id: nid, name }])), id: nid };
}

export function ungroupFolder(m: Movie, id: string): Movie {
  if (!folderById(m, id)) throw new OpError('That folder no longer exists.');
  return withFolders({ ...m, tracks: m.tracks.map((t) => (t.folder === id ? setFolderField(t, null) : t)) }, (m.folders ?? []).filter((f) => f.id !== id));
}

/** Removes the folder and every layer in it. */
export function deleteFolder(m: Movie, id: string): Movie {
  if (!folderById(m, id)) throw new OpError('That folder no longer exists.');
  return withFolders({ ...m, tracks: m.tracks.filter((t) => t.folder !== id) }, (m.folders ?? []).filter((f) => f.id !== id));
}

function updateFolder(m: Movie, id: string, fn: (f: LayerFolder) => LayerFolder): Movie {
  if (!folderById(m, id)) throw new OpError('That folder no longer exists.');
  return { ...m, folders: (m.folders ?? []).map((f) => (f.id === id ? fn(f) : f)) };
}

export function renameFolder(m: Movie, id: string, name: string): Movie {
  const clean = name.trim().slice(0, 80);
  if (!clean) throw new OpError('A folder needs a name.');
  return updateFolder(m, id, (f) => ({ ...f, name: clean }));
}

/** Opacity 0 to 1 laid over each of the folder's layers (1 takes it off). */
export function setFolderOpacity(m: Movie, id: string, opacity: number): Movie {
  const v = Math.max(0, Math.min(1, Number.isFinite(opacity) ? opacity : 1));
  return updateFolder(m, id, (f) => {
    const { opacity: _o, ...rest } = f;
    return v < 1 ? { ...rest, opacity: v } : rest;
  });
}

export function setFolderFilter(m: Movie, id: string, filter: FolderFilter | null): Movie {
  return updateFolder(m, id, (f) => {
    const { filter: _f, ...rest } = f;
    return filter ? { ...rest, filter } : rest;
  });
}

export function setFolderColor(m: Movie, id: string, color: Exclude<Highlight, 'none'> | null): Movie {
  return updateFolder(m, id, (f) => {
    const { color: _c, ...rest } = f;
    return color ? { ...rest, color } : rest;
  });
}

/** Hides, locks or ticks the Timeline box of every layer of the folder at once (or clears it). */
export function setFolderLayers(m: Movie, id: string, field: 'hidden' | 'locked' | 'pinned', on: boolean): Movie {
  if (!folderById(m, id)) throw new OpError('That folder no longer exists.');
  return {
    ...m,
    tracks: m.tracks.map((t) => {
      if (t.folder !== id) return t;
      if (field === 'hidden') return t.hidden === on ? t : { ...t, hidden: on };
      const { [field]: _x, ...rest } = t;
      return on ? { ...rest, [field]: true } : (rest as Track);
    }),
  };
}

/** How many of a folder's layers have `field` set, and how many layers it has. */
export function folderCount(m: Movie, id: string, field: 'hidden' | 'locked' | 'pinned'): { on: number; all: number } {
  const ms = folderMembers(m, id);
  return { on: ms.filter((t) => !!t[field]).length, all: ms.length };
}

/** The folder's look laid over one of its layers' values as it is drawn: its opacity, and its color filter as the last effect. */
export function folderLook(m: Movie, t: Track, a: Animated): Animated {
  if (!t.folder || !m.folders) return a;
  const f = folderById(m, t.folder);
  if (!f || (f.opacity === undefined && !f.filter)) return a;
  if (f.opacity !== undefined) a.opacity *= f.opacity;
  if (f.filter) {
    const [r, g, b] = FILTER_RGB[f.filter];
    const inst: FxInst = { id: 'colorfilter', p: { amount: 1, tintR: r, tintG: g, tintB: b }, o: {} };
    a.fx = [...(a.fx ?? []), inst];
  }
  return a;
}

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

/** A file's folders made sound: each with an id and a name, opacity 0 to 1, a known filter; layers linked to a missing folder let go. */
export function tidyFolderFile(m: Obj, highlights: readonly string[]): void {
  const raw = Array.isArray(m.folders) ? m.folders : [];
  const seen = new Set<string>();
  const folders = raw.filter(isObj).filter((f) => typeof f.id === 'string' && f.id && !seen.has(f.id as string) && (seen.add(f.id as string), true)).map((f) => {
    const out: Obj = { id: f.id, name: typeof f.name === 'string' && f.name.trim() ? (f.name as string).slice(0, 80) : 'Folder' };
    if (typeof f.opacity === 'number' && Number.isFinite(f.opacity) && f.opacity < 1) out.opacity = Math.max(0, f.opacity);
    if (typeof f.filter === 'string' && (FOLDER_FILTERS as string[]).includes(f.filter)) out.filter = f.filter;
    if (typeof f.color === 'string' && f.color !== 'none' && highlights.includes(f.color)) out.color = f.color;
    return out;
  });
  if (folders.length) m.folders = folders;
  else delete m.folders;
  const movie = tidyFolders(m as unknown as Movie);
  if (movie !== (m as unknown as Movie)) {
    m.tracks = movie.tracks;
    if (movie.folders) m.folders = movie.folders; else delete m.folders;
  }
}
