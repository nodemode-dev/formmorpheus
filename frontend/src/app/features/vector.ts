// Vector drawings (#44 part 2): Create > Vector Drawing, drawing on the Stage with the Vector editor, a new blank or
// copied drawing at the Playhead (F7 and F6 while it is open, or the commands), and SVG in and out.
import type { FeatureKit } from '../feature-kit';
import { docSvg, lowerDoc } from '@formai/vector';
import type { LayerNode } from '@formai/vector/engine/types';
import { docForFrame, drawingIndexAt } from '../../engine/formvector-adapter';
import { BASE_LAYER, drawingItems, editDrawing, insertDrawing, newVectorDoc, withDoc, type VectorDoc } from '../../engine/vector-doc';
import { addLayer as addVecLayer, assignItems, holdsLayers, layerList, nestLayers, nextLayerName, patchLayer, removeLayer, shiftLayer } from '../../engine/vector-layers';
import { srcFrame } from '../../engine/retime';
import type { Content } from '../../engine/types';
import { findContent } from '../../engine/transform';
import { studioHost } from './vector-host';
import { vecObjects } from '../../ui/vector-objects-state';
import { promptName } from '../../ui/dialogs';
import { tf } from '../../ui/i18n-fill';
import { svgToVectorFrame } from '../../io/vector-svg';
import { VecStudio as VectorEditor } from '../../ui/vec-studio/studio';
import { el } from '../../ui/dom';
import { t } from '../../ui/i18n';
import { toast } from '../../ui/toast';
import { platform } from '../../platform';
import '../../styles/vector-dock.css';

export interface VectorKit {
  editor: VectorEditor;
  /** The Vector block the frame commands act on: the picked one under the Playhead. */
  target(): Content | null;
}

export function installVector(kit: FeatureKit): VectorKit {
  const { engine, commands, stage } = kit;
  const editor = new VectorEditor(stage.root, engine, { view: () => stage.currentView, point: (e) => stage.nav.local(e) });
  kit.editKind('vector', (c) => editor.open(c.id));
  stage.onEditVector = (id) => editor.open(id);

  const has = (): boolean => !!engine.movie;
  const target = (): Content | null => {
    const c = engine.selected.find((x) => x.kind === 'vector' && engine.frame >= x.start && engine.frame < x.start + x.duration);
    return c ?? null;
  };
  const drawing = (copy: boolean): void => {
    const c = target();
    if (!c || !c.vec) return;
    const res = insertDrawing(c.vec, srcFrame(c, engine.frame - c.start), copy);
    if (!res) { toast(t('A drawing already starts here. Move the Playhead to where the new one should begin.'), 'info', { ms: 2400 }); return; }
    engine.run(copy ? 'Copy Drawing' : 'New Drawing', (m) => withDoc(m, c.id, () => res.doc));
  };
  editor.host = studioHost(engine, stage, drawing);
  commands.add({ id: 'vs-tools-float', label: () => (editor.toolsFloating ? 'Dock Tools' : 'Float Tools'), group: 'Window', enabled: () => editor.isOpen, description: 'Floats the Vector Studio\'s tool rail in its own panel, or docks it back at the Stage\'s left edge.', run: () => editor.floatTools(!editor.toolsFloating) });

  const picker = el<HTMLInputElement>('<input type="file" hidden accept=".svg,image/svg+xml">');
  document.body.appendChild(picker);
  picker.addEventListener('change', () => {
    const file = picker.files?.[0];
    picker.value = '';
    const m = engine.movie;
    if (!file || !m) return;
    void file.text().then((text) => {
      try {
        const { frame, skipped } = svgToVectorFrame(text, m);
        const name = file.name.replace(/\.svg$/i, '') || t('Vector Drawing');
        const id = engine.insert('vector', { name, vec: { ...newVectorDoc(), frames: [frame] } });
        if (id && skipped) toast(t('Pictures and text in the SVG were left out: a vector drawing holds shapes only.'), 'info', { ms: 3000 });
      } catch (e) {
        toast(e instanceof Error ? t(e.message) : t('This SVG file could not be read.'), 'error');
      }
    });
  });

  commands.add(
    {
      id: 'add-vector', label: 'Vector Drawing', icon: 'penTool', enabled: has, mutates: true, group: 'Create',
      description: 'Adds a vector drawing at the Playhead and opens it for drawing on the Stage.',
      run: () => { const id = engine.insert('vector'); if (id) editor.open(id, 'brush'); return id; },
    },
    {
      id: 'vector-edit', label: 'Draw on Vector Drawing', enabled: () => engine.selected.some((c) => c.kind === 'vector'), group: 'Edit',
      run: () => { const c = engine.selected.find((x) => x.kind === 'vector'); if (c) editor.open(c.id); },
    },
    {
      id: 'vector-blank', label: 'New Blank Drawing', enabled: () => !!target(), mutates: true, group: 'Animate',
      description: 'Starts an empty drawing at the Playhead in the picked Vector drawing; the one before ends there.',
      run: () => drawing(false),
    },
    {
      id: 'vector-copy', label: 'Copy Drawing to Playhead', enabled: () => !!target(), mutates: true, group: 'Animate',
      description: 'Starts a copy of the drawing showing at the Playhead, to change from there.',
      run: () => drawing(true),
    },
    {
      id: 'import-svg-vector', label: 'SVG as Vector Drawing...', enabled: has, group: 'File',
      description: 'Brings an SVG file in as a vector drawing: filled shapes become fills, outlines become strokes.',
      run: () => picker.click(),
    },
    {
      id: 'vector-export-svg', label: 'Drawing as SVG...', enabled: () => !!target(), group: 'File',
      description: 'Saves the drawing of the picked Vector drawing under the Playhead as an SVG file of the movie\'s size.',
      run: () => {
        const c = target(), m = engine.movie;
        if (!c || !c.vec || !m) return;
        const i = drawingIndexAt(m, c.id, engine.frame), doc = docForFrame(m, c.id, engine.frame);
        if (i < 0 || !doc) return;
        // brush strokes and styled lines lowered to plain paths and groups first, so the file holds every one of them
        const blob = new Blob([docSvg(lowerDoc(doc), { width: m.width, height: m.height })], { type: 'image/svg+xml' });
        const name = `${c.name || 'Drawing'} ${i + 1}.svg`;
        platform.files.download(blob, name);
        toast(t('{file} saved.').replace('{file}', name), 'info', { ms: 2000 });
      },
    },
  );
  // object layers and groups of a Vector block (the Objects panel and its row menu)
  vecObjects.open = (id, refs) => { if (refs?.length) editor.pickRefs(id, refs); else editor.open(id, 'select'); };
  const objContent = (): Content | null => {
    const m = engine.movie;
    const id = vecObjects.target?.content ?? editor.editing ?? target()?.id;
    const c = id && m ? findContent(m, id) : null;
    return c?.kind === 'vector' && c.vec ? c : null;
  };
  // the Objects panel names the base layer '' (0.91.0); in the drawing it is the layer BASE_LAYER
  const layerIdOf = (obj: string): string => obj || BASE_LAYER;
  const objId = (c: Content): string => layerIdOf(vecObjects.target?.content === c.id ? vecObjects.target.obj : vecObjects.active(c.id));
  const objLayer = (): { c: Content; l: LayerNode; parent: string | null } | null => {
    const c = objContent();
    const hit = c?.vec ? layerList(c.vec.frames[0]).find((x) => x.layer.id === objId(c)) : undefined;
    return c && hit ? { c, l: hit.layer, parent: hit.parent } : null;
  };
  const docRun = (label: string, c: Content, fn: (d: VectorDoc) => VectorDoc): boolean => engine.run(label, (m) => withDoc(m, c.id, fn));
  const isOn = (l: LayerNode, k: 'hidden' | 'locked' | 'clip'): boolean => (k === 'clip' ? !!l.clipBelow : !!l[k]);
  const flag = (k: 'hidden' | 'locked' | 'clip', label: string, id: string, desc: string) => ({
    id, label, mutates: true, group: 'Edit', description: desc,
    enabled: () => !!objLayer(), checked: () => { const o = objLayer(); return !!o && isOn(o.l, k); },
    run: () => { const o = objLayer(); if (o) docRun(label, o.c, (d) => patchLayer(d, o.l.id, k === 'clip' ? { clipBelow: !isOn(o.l, k) } : { [k]: !isOn(o.l, k) })); },
  });
  const frameOf = (c: Content): number => (engine.movie ? drawingIndexAt(engine.movie, c.id, engine.frame) : -1);
  const hasPick = (c: Content): boolean => vecObjects.chosen(c.id).length > 0 || vecObjects.picked(c.id).length > 0;
  const layerWord = (n: number): string => tf('Object Layer {n}', { n: String(n) });
  const groupWord = (n: number): string => tf('Group {n}', { n: String(n) });
  const groupPicked = (c: Content): void => {
    if (!c.vec) return;
    const layers = vecObjects.chosen(c.id).map(layerIdOf), refs = vecObjects.picked(c.id).map((r) => r.id), i = frameOf(c);
    let made = '';
    const ok = docRun('Group Object Layers', c, (d) => {
      const g = addVecLayer(d, nextLayerName(d, groupWord), layers[layers.length - 1]);
      made = g.id;
      let out = g.doc;
      if (refs.length && i >= 0) { const l = addVecLayer(out, nextLayerName(out, layerWord)); out = assignItems(l.doc, i, refs, l.id); out = nestLayers(out, [l.id], g.id); }
      return layers.length ? nestLayers(out, layers.filter((x) => x !== BASE_LAYER), g.id) : out;
    });
    if (ok && made) {
      vecObjects.setPicked(null, []);
      vecObjects.setChosen(c.id, [made]);
      vecObjects.setFolded(c.id, made, false);
    }
  };
  const addLayer = (group: boolean): void => {
    const c = objContent();
    if (!c?.vec) return;
    if (group && hasPick(c)) { groupPicked(c); return; }
    const at = objLayer()?.l.id;
    let made = '';
    const name = nextLayerName(c.vec, group ? groupWord : layerWord);
    if (docRun(group ? 'New Object Group' : 'New Object Layer', c, (d) => { const r = addVecLayer(d, name, at); made = r.id; return r.doc; }) && made) {
      if (!group) vecObjects.setActive(c.id, made);
      vecObjects.setChosen(c.id, [made]);
    }
  };
  const baseOf = (c: Content | null): LayerNode | undefined => c?.vec ? layerList(c.vec.frames[0]).find((x) => x.layer.id === BASE_LAYER)?.layer : undefined;
  commands.add(
    { id: 'vobj-new-layer', label: 'New Object Layer', mutates: true, group: 'Edit', enabled: () => !!objContent(), description: 'Adds an empty object layer to the Vector drawing, above the chosen one; what you draw next goes on it.', run: () => addLayer(false) },
    { id: 'vobj-new-group', label: 'New Object Group', mutates: true, group: 'Edit', enabled: () => !!objContent(), description: 'Adds an empty object group to the Vector drawing, to hold object layers.', run: () => addLayer(true) },
    {
      id: 'vobj-group', label: 'Group Object Layers', mutates: true, group: 'Edit',
      description: 'Puts what is picked in the Objects panel (Ctrl or Shift picks more) into a new group: object layers and groups, the base layer, and strokes, fills and paths, which go on a new layer inside it.',
      enabled: () => { const c = objContent(); return !!c && hasPick(c); },
      run: () => { const c = objContent(); if (c) groupPicked(c); },
    },
    {
      id: 'vobj-delete-picked', label: 'Delete Picked Objects', mutates: true, group: 'Edit',
      description: 'Deletes what is picked in the Objects panel: object layers and groups (their strokes go to the base layer), or else the picked strokes, fills and paths of this drawing.',
      enabled: () => { const c = objContent(); return !!c && (vecObjects.chosen(c.id).some((id) => id !== '') || vecObjects.picked(c.id).length > 0); },
      run: () => {
        const c = objContent();
        if (!c?.vec) return;
        const ids = vecObjects.chosen(c.id).filter((id) => id !== '' && id !== BASE_LAYER);
        if (ids.length) {
          if (docRun('Delete Object Layer', c, (d) => ids.reduce((x, id) => removeLayer(x, id), d))) {
            vecObjects.setChosen(c.id, []);
            if (ids.includes(vecObjects.active(c.id))) vecObjects.setActive(c.id, '');
          }
          return;
        }
        const refs = new Set(vecObjects.picked(c.id).map((r) => r.id)), i = frameOf(c);
        if (i < 0 || !refs.size) return;
        const drop = (list: LayerNode['children']): LayerNode['children'] => list.filter((n) => !refs.has(n.id)).map((n) => (n.kind === 'layer' ? { ...n, children: drop(n.children) } : n));
        if (engine.run('Delete', (m) => editDrawing(m, c.id, i, (fr) => (drawingItems(fr).some((n) => refs.has(n.id)) ? { ...fr, layers: drop(fr.layers) as LayerNode[] } : fr)))) vecObjects.setPicked(null, []);
      },
    },
    {
      id: 'vobj-base-hide', label: 'Hide Base Layer', mutates: true, group: 'Edit', enabled: () => !!baseOf(objContent()), checked: () => !!baseOf(objContent())?.hidden,
      run: () => { const c = objContent(), b = baseOf(c); if (c && b) docRun(b.hidden ? 'Show Base Layer' : 'Hide Base Layer', c, (d) => patchLayer(d, BASE_LAYER, { hidden: !b.hidden })); },
    },
    {
      id: 'vobj-base-lock', label: 'Lock Base Layer', mutates: true, group: 'Edit', enabled: () => !!baseOf(objContent()), checked: () => !!baseOf(objContent())?.locked,
      run: () => { const c = objContent(), b = baseOf(c); if (c && b) docRun(b.locked ? 'Unlock Base Layer' : 'Lock Base Layer', c, (d) => patchLayer(d, BASE_LAYER, { locked: !b.locked })); },
    },
    { id: 'vobj-ungroup', label: 'Ungroup Objects', mutates: true, group: 'Edit', enabled: () => { const o = objLayer(); return !!o && holdsLayers(o.l); }, run: () => { const o = objLayer(); if (o) docRun('Ungroup Objects', o.c, (d) => removeLayer(d, o.l.id)); } },
    {
      id: 'vobj-rename', label: 'Rename Object Layer...', group: 'Edit', enabled: () => !!objLayer(),
      run: () => { const o = objLayer(); if (o) void promptName('Rename', o.l.name ?? '', 'Rename').then((v) => { if (v) docRun('Rename Object Layer', o.c, (d) => patchLayer(d, o.l.id, { name: v })); }); },
    },
    {
      id: 'vobj-delete', label: 'Delete Object Layer', mutates: true, group: 'Edit', enabled: () => { const o = objLayer(); return !!o && o.l.id !== BASE_LAYER; },
      description: 'Removes the object layer; what was on it goes to the base layer. A group\'s layers move up in its place.',
      run: () => { const o = objLayer(); if (o && docRun('Delete Object Layer', o.c, (d) => removeLayer(d, o.l.id)) && layerIdOf(vecObjects.active(o.c.id)) === o.l.id) vecObjects.setActive(o.c.id, ''); },
    },
    flag('clip', 'Clipping Mask', 'vobj-clip', 'Shows the layer or group only where the one directly below it draws. Nothing in the drawing is cut; turn it off and all of it is back.'),
    flag('locked', 'Lock Object Layer', 'vobj-lock', 'A locked layer cannot be picked, moved or erased in the editor.'),
    flag('hidden', 'Hide Object Layer', 'vobj-hide', 'A hidden layer is not drawn on the Stage or in exports.'),
    { id: 'vobj-up', label: 'Move Object Layer Up', mutates: true, group: 'Edit', enabled: () => !!objLayer(), run: () => { const o = objLayer(); if (o) docRun('Move Object Layer Up', o.c, (d) => shiftLayer(d, o.l.id, 1)); } },
    { id: 'vobj-down', label: 'Move Object Layer Down', mutates: true, group: 'Edit', enabled: () => !!objLayer(), run: () => { const o = objLayer(); if (o) docRun('Move Object Layer Down', o.c, (d) => shiftLayer(d, o.l.id, -1)); } },
    {
      id: 'vobj-out', label: 'Move Out of Group', mutates: true, group: 'Edit', enabled: () => !!objLayer()?.parent,
      run: () => { const o = objLayer(); if (o?.c.vec && o.parent) { const up = layerList(o.c.vec.frames[0]).find((x) => x.layer.id === o.parent)?.parent ?? null; docRun('Move Out of Group', o.c, (d) => nestLayers(d, [o.l.id], up)); } },
    },
    {
      id: 'vobj-move-here', label: 'Move Picked Objects Here', mutates: true, group: 'Edit',
      description: 'Puts the strokes, fills and paths picked in the editor on this object layer.',
      enabled: () => { const c = objContent(); return !!c && vecObjects.picked(c.id).length > 0 && !!objLayer(); },
      run: () => {
        const c = objContent();
        if (!c?.vec) return;
        const refs = vecObjects.picked(c.id).map((r) => r.id), to = objId(c), i = frameOf(c);
        if (i < 0) return;
        docRun('Move Picked Objects Here', c, (d) => assignItems(d, i, refs, to));
      },
    },
  );
  kit.menu('Content', ['-', 'add-vector', 'vector-edit', 'vector-blank', 'vector-copy']);
  kit.menu('File', ['-', 'import-svg-vector', 'vector-export-svg']);
  kit.contentMenu(['vector-edit', 'vector-export-svg']);

  return {
    editor,
    target,
  };
}
