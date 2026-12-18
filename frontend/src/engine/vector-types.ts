// Model of a Vector drawing (Content.kind 'vector'). Pure types. Coordinates are movie pixels from the movie's
// top-left, the space a Drawing's canvas uses, before the block's own move, scale and turn.

/** One brush stroke as drawn: its pen samples and the brush it was drawn with; its outline is worked out from these. */
export interface VecStroke {
  id: string;
  /** Pen samples, flat: x, y and pressure (0 to 1) for each. */
  pts: number[];
  color: string;
  alpha?: number;
  /** Width in movie pixels at full pressure. */
  size: number;
  /** How much the pressure thins the line, 0 (not at all) to 1 (down to nothing). Absent: 0.85. */
  thin?: number;
  /** How far each end narrows to a point, as fractions of the length (start, end). Absent: no taper. */
  taper?: [number, number];
  /** The line ends where it began: a ring with no caps (engine/vector-brush.ts). Absent: open. */
  closed?: true;
  /** A gap line: never drawn on the Stage or exported, it only closes an area for Fill (engine/vector-erase.ts). Absent: a line. */
  guide?: true;
  /** The object layer it is on (VectorDoc.layers). Absent, or a layer that is gone: the base layer. */
  obj?: string;
  /** The palette style it is painted with (VecStyle.n); `color` then stays as its last plain color. Absent: `color`. */
  style?: number;
}

/** A filled area: an SVG path in movie pixels, drawn behind the strokes. */
export interface VecFill {
  id: string;
  d: string;
  color: string;
  alpha?: number;
  /** Absent: even-odd. */
  rule?: 'evenodd' | 'nonzero';
  obj?: string;
  /** The palette style it is painted with. Absent: `color`. */
  style?: number;
}

/**
 * One numbered style of a drawing's palette. `n` names it for good (0 is none: nothing is drawn); the palette's order
 * is only how the panel lists it. `kind` is a style kind of engine/vector-style-kinds.ts (absent: a plain color), `p`
 * its settings, `grad` a gradient kind's direction and stops in fractions of each item's box (0 to 1), and `art` a
 * stamp copied from a drawing: SVG paths in a box of 1 around 0, 0.
 */
export interface VecStyle {
  n: number;
  name: string;
  color: string;
  alpha?: number;
  kind?: string;
  p?: Record<string, number | string>;
  grad?: VecGradient;
  art?: Array<{ d: string; color: string }>;
  /** Where `art` was copied from: the Vector block's id and the drawing's id, for Refresh From Drawing. Not a live link. */
  artFrom?: { c: string; f: string };
}

/** A point of an editable path: where it is and its two handles, all in movie pixels (a handle on the point: none). */
export interface VecAnchor { x: number; y: number; ix: number; iy: number; ox: number; oy: number; smooth?: boolean }

/** How a path's points travel from one key to the next. */
export type PathEase = 'linear' | 'smooth' | 'hold';

/** The points of a path at one frame of its block (the block's own frame, before any time remap). */
export interface PathKey { frame: number; pts: VecAnchor[]; ease?: PathEase }

/** An editable path: Bezier points with handles, open or closed, with a line and a fill of its own. */
export interface VecPath {
  id: string;
  pts: VecAnchor[];
  closed: boolean;
  /** Line color; absent: no line. */
  stroke?: string;
  /** Line width in movie pixels. Absent: 4. */
  width?: number;
  /** Fill color of a closed path; absent: no fill. */
  fill?: string;
  /** A gradient fill in place of `fill` (which stays as its plain color for tints and old readers). */
  grad?: VecGradient;
  /** Line ends. Absent: round. */
  cap?: 'butt' | 'round' | 'square';
  /** Corners. Absent: round. */
  join?: 'miter' | 'round' | 'bevel';
  /** Dash and gap lengths in movie pixels, repeated. Absent or empty: a solid line. */
  dash?: number[];
  /** Where the line sits on a closed path's edge. Absent: centered on it. */
  align?: 'center' | 'inside' | 'outside';
  alpha?: number;
  /** Point animation: the path's points keyed at frames of its block. Absent or empty: the points stay as `pts`. */
  keys?: PathKey[];
  obj?: string;
  /** Palette styles of the line and the fill (VecStyle.n). Absent: `stroke`, and `fill` or `grad`. */
  lineStyle?: number;
  fillStyle?: number;
}

/** A gradient: linear from (x1, y1) to (x2, y2), or radial around (x1, y1) out to (x2, y2); movie pixels. */
export interface VecGradient {
  type: 'linear' | 'radial';
  x1: number; y1: number; x2: number; y2: number;
  /** Radial only: the focal point the colors spread from, inside the circle. Absent: the centre. */
  fx?: number; fy?: number;
  /** At least two, `at` from 0 to 1 in order. */
  stops: Array<{ at: number; color: string }>;
}

/** One drawing of the block, shown for `hold` frames; the last one stays until the block ends. */
export interface VecFrame {
  id: string;
  hold: number;
  fills: VecFill[];
  strokes: VecStroke[];
  /** Editable paths, drawn over the fills and under the strokes. Absent: none (drawings made before 0.56.0). */
  paths?: VecPath[];
}

/**
 * An object layer or object group of a Vector block, shared by every drawing of the block. Strokes, fills and paths
 * name theirs with `obj`. `clip`: drawn only where the sibling directly below it (the first one without `clip`) draws,
 * as a clipping mask; nothing in the drawing is cut.
 */
export interface VecObjLayer {
  id: string;
  name: string;
  group?: true;
  /** The group it sits in. Absent: the top level. */
  parent?: string;
  hidden?: true;
  locked?: true;
  clip?: true;
}

export interface VectorDoc {
  frames: VecFrame[];
  /** Object layers and groups, bottom first; siblings keep their order. Absent or empty: one base layer, as before 0.83.0. */
  layers?: VecObjLayer[];
  /** The base layer's own switches (0.88.0). Absent: shown and unlocked. */
  base?: { hidden?: true; locked?: true };
  /** The drawing's palette of numbered styles (0.89.0), shared by every drawing of the block. Absent: plain colors only. */
  palette?: VecStyle[];
}

/** A picked stroke or fill of the open drawing. */
export interface VecRef { kind: 'stroke' | 'fill' | 'path'; id: string }
