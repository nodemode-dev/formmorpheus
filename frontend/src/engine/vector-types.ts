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
}

/** A filled area: an SVG path in movie pixels, drawn behind the strokes. */
export interface VecFill {
  id: string;
  d: string;
  color: string;
  alpha?: number;
  /** Absent: even-odd. */
  rule?: 'evenodd' | 'nonzero';
}

/** One drawing of the block, shown for `hold` frames; the last one stays until the block ends. */
export interface VecFrame {
  id: string;
  hold: number;
  fills: VecFill[];
  strokes: VecStroke[];
}

export interface VectorDoc {
  frames: VecFrame[];
}

/** A picked stroke or fill of the open drawing. */
export interface VecRef { kind: 'stroke' | 'fill'; id: string }
