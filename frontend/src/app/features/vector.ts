// Vector drawings (#44 part 2): Create > Vector Drawing, drawing on the Stage with the Vector editor, a new blank or
// copied drawing at the Playhead (F7 and F6 while it is open, or the commands), and SVG in and out.
import type { FeatureKit } from '../feature-kit';
import { docSvg, lowerDoc } from '@formai/vector';
import { autoDrawingMode, setAutoDrawingMode, type AutoDrawing } from '../../engine/auto-drawing';
import { docForFrame, drawingIndexAt } from '../../engine/formvector-adapter';
import { insertDrawing, newVectorDoc, withDoc } from '../../engine/vector-doc';
import { srcFrame } from '../../engine/retime';
import { groupCtx } from '../../engine/group-ctx';
import { localFrame } from '../../engine/span';
import { findContent } from '../../engine/transform';
import type { Content } from '../../engine/types';
import { studioHost } from './vector-host';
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
  /** The picked Vector drawing, in a group or not, wherever the Playhead is. */
  const chosen = (): Content | null => {
    const m = engine.movie, part = groupCtx.picked;
    const c = m && part ? findContent(m, part) : engine.selected.find((x) => x.kind === 'vector');
    return c?.kind === 'vector' ? c : null;
  };
  /** The Playhead in the frames `c` starts in: its group's when it is in one. */
  const frameOf = (c: Content): number => (engine.movie ? localFrame(engine.movie, c.id, engine.frame) : engine.frame);
  const target = (): Content | null => {
    const c = chosen(), f = c ? frameOf(c) : 0;
    return c && f >= c.start && f < c.start + c.duration ? c : null;
  };
  const drawing = (copy: boolean): void => {
    const c = target();
    if (!c || !c.vec) return;
    const res = insertDrawing(c.vec, srcFrame(c, frameOf(c) - c.start), copy);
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
      id: 'vector-edit', label: 'Draw on Vector Drawing', enabled: () => !!chosen(), group: 'Edit',
      run: () => { const c = chosen(); if (c) editor.open(c.id); },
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
      run: async () => {
        const c = target(), m = engine.movie;
        if (!c || !c.vec || !m) return;
        const i = drawingIndexAt(m, c.id, engine.frame), doc = docForFrame(m, c.id, engine.frame);
        if (i < 0 || !doc) return;
        // brush strokes and styled lines lowered to plain paths and groups first, so the file holds every one of them
        const blob = new Blob([docSvg(lowerDoc(doc), { width: m.width, height: m.height })], { type: 'image/svg+xml' });
        const name = await platform.files.download(blob, `${c.name || 'Drawing'} ${i + 1}.svg`);
        if (name) toast(t('{file} saved.').replace('{file}', name), 'info', { ms: 2000 });
      },
    },
  );
  // a Vector drawing's layers, groups and objects live in the Vector Studio's Objects panel, the library's own
  commands.add({
    id: 'vector-objects', label: 'Edit Objects in the Vector Studio', group: 'Edit', enabled: () => !!chosen(),
    description: 'Opens the picked Vector drawing in the Vector Studio at its Objects panel: layers, groups, masks, locks and order.',
    run: () => { const c = chosen(); if (c) editor.openObjects(c.id); },
  });
  const auto = (id: string, label: string, mode: AutoDrawing, description: string) => ({ id, label, group: 'Animate', description, checked: () => autoDrawingMode() === mode, run: () => setAutoDrawingMode(mode) });
  commands.add(
    auto('auto-drawing-off', 'Auto Drawing Off', 'off', 'Auto Drawing off: drawing goes into the drawing that shows at the Playhead, and never adds one.'),
    auto('auto-drawing-empty', 'Auto Drawing on Empty Frames', 'empty', 'Drawing before or after a Vector drawing\'s block adds a new drawing at the Playhead.'),
    auto('auto-drawing-held', 'Auto Drawing on Empty and Held Frames', 'held', 'Drawing in the middle of a held drawing, or before or after the block, adds a new drawing at the Playhead.'),
  );
  kit.menu('Content', ['-', 'add-vector', 'vector-edit', 'vector-blank', 'vector-copy', { label: 'Auto Drawing', items: ['auto-drawing-off', 'auto-drawing-empty', 'auto-drawing-held'] }]);
  kit.menu('File', ['-', 'import-svg-vector', 'vector-export-svg']);
  kit.contentMenu(['vector-edit', 'vector-export-svg']);

  return {
    editor,
    target,
  };
}
