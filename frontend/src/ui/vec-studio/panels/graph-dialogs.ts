import { COMBINABLE, GRAPH_DEFAULTS, GRAPH_TYPES } from '@formai/vector/engine/graph';
import type { Engine, GraphSeriesType, GraphSpec, GraphType } from '@formai/vector/engine';
import { families } from '@formai/vector';
import { askForm, type Field } from '../form-dialog';

const current = (e: Engine): { id: string | null; spec: Partial<GraphSpec> } => {
  const id = e.graphTargets()[0] ?? null, n = id ? e.nodeById(id) : null;
  return { id, spec: n?.kind === 'group' && n.graph ? n.graph : { ...GRAPH_DEFAULTS, ...(e.options.graph ?? {}) } };
};

export async function graphTypeDialog(e: Engine): Promise<void> {
  const { id, spec: s } = current(e), sel = e.graphSeriesSelected(), series = sel && sel.series.length ? sel.series : [];
  const horizontal = s.type === 'bar' || s.type === 'stackedBar';
  const st = series.length ? s.seriesTypes?.[series[0]] ?? '' : '';
  const fonts = [...new Set([s.font ?? 'Inter', ...families()])].map((f) => [f, f] as const);
  const fields: Field[] = [
    { kind: 'select', key: 'type', label: 'Type', value: s.type ?? 'column', choices: GRAPH_TYPES },
    ...(series.length && s.type && COMBINABLE.has(s.type) ? [{ kind: 'select', key: 'seriesType', label: `Selected series (${series.length})`, value: st, choices: [['', 'Same as the graph'], ['column', 'Column'], ['stacked', 'Stacked Column'], ['line', 'Line'], ['area', 'Area']] } as Field] : []),
    { kind: 'select', key: 'axis', label: 'Value Axis', value: s.axis ?? 'start', choices: horizontal ? [['start', 'On Bottom Side'], ['end', 'On Top Side'], ['both', 'On Both Sides']] : [['start', 'On Left Side'], ['end', 'On Right Side'], ['both', 'On Both Sides']] },
    { kind: 'check', key: 'shadow', label: 'Add Drop Shadow', value: !!s.shadow },
    { kind: 'select', key: 'legend', label: 'Legend', value: s.legend ?? 'right', choices: [['right', 'On the Right'], ['top', 'Across the Top'], ['none', 'No Legend']] },
    { kind: 'note', text: 'Value axis tick values' },
    { kind: 'check', key: 'manual', label: 'Override Calculated Values', value: s.auto === false },
    { kind: 'number', key: 'min', label: 'Min', value: s.min ?? 0 },
    { kind: 'number', key: 'max', label: 'Max', value: s.max ?? 100 },
    { kind: 'number', key: 'divisions', label: 'Divisions', value: s.divisions ?? 5, min: 1, max: 100, step: 1 },
    { kind: 'select', key: 'valueTicks', label: 'Tick Marks', value: s.valueTicks ?? 'short', choices: [['none', 'None'], ['short', 'Short'], ['full', 'Full Width']] },
    { kind: 'text', key: 'prefix', label: 'Prefix', value: s.prefix ?? '' },
    { kind: 'text', key: 'suffix', label: 'Suffix', value: s.suffix ?? '' },
    { kind: 'select', key: 'catTicks', label: 'Category Tick Marks', value: s.catTicks ?? 'short', choices: [['none', 'None'], ['short', 'Short'], ['full', 'Full Width']] },
    { kind: 'note', text: 'Columns and bars' },
    { kind: 'number', key: 'colWidth', label: 'Column Width', value: s.colWidth ?? 90, min: 1, max: 1000, unit: '%' },
    { kind: 'number', key: 'clusterWidth', label: 'Cluster Width', value: s.clusterWidth ?? 80, min: 1, max: 1000, unit: '%' },
    { kind: 'note', text: 'Line, scatter and radar' },
    { kind: 'check', key: 'mark', label: 'Mark Data Points', value: s.mark !== false },
    { kind: 'check', key: 'connect', label: 'Connect Data Points', value: s.connect !== false },
    { kind: 'check', key: 'edgeToEdge', label: 'Edge-to-Edge Lines', value: !!s.edgeToEdge },
    { kind: 'check', key: 'fillLines', label: 'Draw Filled Lines', value: !!s.fillLines },
    { kind: 'number', key: 'lineWidth', label: 'Line Width', value: s.lineWidth ?? 1, min: 0.1, max: 72, unit: 'pt' },
    { kind: 'number', key: 'markerSize', label: 'Marker Size', value: s.markerSize ?? 5, min: 1, max: 72, unit: 'pt' },
    { kind: 'note', text: 'Pie' },
    { kind: 'select', key: 'pieLegend', label: 'Legend', value: s.pieLegend ?? 'standard', choices: [['standard', 'Standard Legend'], ['wedges', 'Legends in Wedges'], ['none', 'No Legend']] },
    { kind: 'select', key: 'pieSort', label: 'Sort', value: s.pieSort ?? 'none', choices: [['none', 'None'], ['all', 'All'], ['first', 'First']] },
    { kind: 'select', key: 'piePosition', label: 'Position', value: s.piePosition ?? 'ratio', choices: [['ratio', 'Ratio'], ['even', 'Even'], ['stacked', 'Stacked']] },
    { kind: 'note', text: 'Labels' },
    { kind: 'select', key: 'font', label: 'Font', value: s.font ?? 'Inter', choices: fonts },
    { kind: 'number', key: 'size', label: 'Size', value: s.size ?? 9, min: 4, max: 72, unit: 'pt' },
  ];
  const v = await askForm(id ? 'Graph Type' : 'Graph Type (new graphs)', fields, { width: 460 });
  if (!v) return;
  const patch: Partial<GraphSpec> = {
    type: v.type as GraphType, axis: v.axis as GraphSpec['axis'], shadow: !!v.shadow, legend: v.legend as GraphSpec['legend'], auto: !v.manual,
    min: Number(v.min), max: Math.max(Number(v.max), Number(v.min) + 1e-6), divisions: Math.max(1, Math.round(Number(v.divisions))), valueTicks: v.valueTicks as GraphSpec['valueTicks'],
    prefix: String(v.prefix), suffix: String(v.suffix), catTicks: v.catTicks as GraphSpec['catTicks'], colWidth: Number(v.colWidth), clusterWidth: Number(v.clusterWidth),
    mark: !!v.mark, connect: !!v.connect, edgeToEdge: !!v.edgeToEdge, fillLines: !!v.fillLines, lineWidth: Number(v.lineWidth), markerSize: Number(v.markerSize),
    pieLegend: v.pieLegend as GraphSpec['pieLegend'], pieSort: v.pieSort as GraphSpec['pieSort'], piePosition: v.piePosition as GraphSpec['piePosition'],
  };
  const changed = (k: keyof GraphSpec): boolean => JSON.stringify(s[k]) !== JSON.stringify(patch[k]);
  const text: Partial<GraphSpec> = {};
  if (String(v.font) !== (s.font ?? 'Inter')) text.font = String(v.font);
  if (Number(v.size) !== (s.size ?? 9)) text.size = Number(v.size);
  const delta = Object.fromEntries(Object.keys(patch).filter((k) => changed(k as keyof GraphSpec)).map((k) => [k, patch[k as keyof GraphSpec]])) as Partial<GraphSpec>;
  if (!id) { e.update({ graph: { ...(e.options.graph ?? {}), ...delta, ...text } }); return; }
  e.beginStep();
  if (Object.keys(delta).length || Object.keys(text).length) e.setGraph({ ...delta, ...text }, [id]);
  if (series.length && 'seriesType' in v && String(v.seriesType) !== st) e.setGraphSeries(series, { type: v.seriesType ? (v.seriesType as GraphSeriesType) : null }, [id]);
  e.endStep();
}

export async function graphSizeDialog(e: Engine, type: GraphType, at: { x: number; y: number }): Promise<string | null> {
  const v = await askForm(`${GRAPH_TYPES.find((t) => t[0] === type)?.[1] ?? 'Column'} Graph`, [{ kind: 'number', key: 'w', label: 'Width', value: 200, min: 4, unit: 'pt' }, { kind: 'number', key: 'h', label: 'Height', value: 150, min: 4, unit: 'pt' }, { kind: 'check', key: 'center', label: 'From the center', value: false }]);
  if (!v) return null;
  const w = Number(v.w), h = Number(v.h);
  return e.addGraph(type, { x: v.center ? at.x - w / 2 : at.x, y: v.center ? at.y - h / 2 : at.y, w, h });
}
