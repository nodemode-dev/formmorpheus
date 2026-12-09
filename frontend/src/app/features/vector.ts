// Vector drawings (#44 part 2): Create > Vector Drawing, drawing on the Stage with the Vector editor, a new blank or
// copied drawing at the Playhead (F7 and F6 while it is open, or the commands), and SVG in and out.
import type { FeatureKit } from '../feature-kit';
import { frameSvg, holdLonger, insertDrawing, vecIndexAt, withDoc } from '../../engine/vector';
import { srcFrame } from '../../engine/retime';
import * as ops from '../../engine/ops';
import type { Content } from '../../engine/types';
import { svgToVectorFrame } from '../../io/vector-svg';
import { VectorEditor } from '../../ui/vector-editor';
import { el } from '../../ui/dom';
import { t } from '../../ui/i18n';
import { toast } from '../../ui/toast';
import { platform } from '../../platform';
import '../../styles/vector.css';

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
        const id = engine.insert('vector', { name, vec: { frames: [frame] } });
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
      id: 'vector-blank', label: 'New Blank Drawing', keys: ['F7'], enabled: () => !!target(), mutates: true, group: 'Animate',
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
        const i = vecIndexAt(c.vec, srcFrame(c, engine.frame - c.start));
        if (i < 0) return;
        const blob = new Blob([frameSvg(c.vec.frames[i], m)], { type: 'image/svg+xml' });
        const name = `${c.name || 'Drawing'} ${i + 1}.svg`;
        platform.files.download(blob, name);
        toast(t('{file} saved.').replace('{file}', name), 'info', { ms: 2000 });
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

/** F5 on a Vector drawing: the drawing at the Playhead holds a frame longer and the block grows with it. */
export function vectorHoldLonger(kit: FeatureKit, c: Content): void {
  if (!c.vec) return;
  const local = srcFrame(c, kit.engine.frame - c.start);
  kit.engine.run('Insert Frame', (m) => {
    const grown = ops.trimContent(m, c.id, 'end', 1, true);
    return withDoc(grown, c.id, (doc) => holdLonger(doc, local, 1));
  });
}
