// A file of Paintbrush brushes, shared with FormPath: a FormPath project (.fpth, a zip whose manifest.json holds the
// document) with nothing drawn in it. FormPath's Save Brushes writes the same, so a set made in one app opens in the
// other. Any other FormPath project opens too, for the brushes in it.
import type { BrushLibrary } from '@formai/vector/engine/brush-libraries';
import type { BrushDef } from '@formai/vector/engine/types';
import type { BrushFiles } from '@formai/vector/ui/kit';
import { zipSync } from 'fflate';
import { safeUnzipOr } from './safe-unzip';

const FORMAT = 'com.nodemode.formpath', NOT_ONE = 'Brush libraries are formpath projects (.fpth).';
const MB = 1024 * 1024;
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isArt = (v: unknown): boolean => isObj(v) && typeof v.kind === 'string';

function isBrush(v: unknown): v is BrushDef {
  if (!isObj(v) || typeof v.name !== 'string' || !isObj(v.brush)) return false;
  return v.brush.type === 'calligraphic' || v.brush.type === 'bristle' || (['scatter', 'art', 'pattern'].includes(String(v.brush.type)) && isArt(v.brush.art));
}

async function read(f: File): Promise<BrushLibrary> {
  if (!/\.fpth$/i.test(f.name)) throw new Error(NOT_ONE);
  const files = safeUnzipOr(new Uint8Array(await f.arrayBuffer()), NOT_ONE, { entry: 64 * MB, total: 64 * MB, count: 8, only: (x) => /(^|\/)manifest\.json$/.test(x.name) });
  const bytes = Object.values(files)[0];
  let raw: unknown = null;
  try { raw = bytes ? JSON.parse(new TextDecoder().decode(bytes)) : null; } catch { /* not one */ }
  if (!isObj(raw) || raw.format !== FORMAT || !isObj(raw.document)) throw new Error(NOT_ONE);
  const list = Array.isArray(raw.document.brushes) ? raw.document.brushes.filter(isBrush) : [], name = f.name.replace(/\.fpth$/i, '');
  return { id: `file_${name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '_')}`, name, user: true, brushes: list.map(({ name: n, brush, colorize }) => ({ name: n, brush, colorize: colorize ?? 'none' })) };
}

async function write(name: string, brushes: BrushDef[]): Promise<Blob> {
  const manifest = { format: FORMAT, version: 1, app: 'formmorpheus', document: { title: name, brushes } };
  return new Blob([zipSync({ 'manifest.json': new TextEncoder().encode(JSON.stringify(manifest)) }, { level: 6 }) as Uint8Array<ArrayBuffer>], { type: 'application/zip' });
}

export const vecBrushFiles: BrushFiles = { accept: '.fpth', ext: '.fpth', read, write };
