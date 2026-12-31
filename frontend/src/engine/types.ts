import type { BrushStyle } from '@formai/vector/extras/styles/kinds';
import { EASES, type Ease, type EaseHandle } from '@formai/vector/motion/easing';
import type { KeyLoop } from '@formai/vector/motion/keys';

export const FORMAT_VERSION = 2;

export type BlendMode =
  | 'normal' | 'multiply' | 'screen' | 'overlay' | 'darken' | 'lighten'
  | 'color-dodge' | 'color-burn' | 'hard-light' | 'soft-light' | 'difference'
  | 'exclusion' | 'hue' | 'saturation' | 'color' | 'luminosity' | 'add' | 'passthrough'
  | 'linear-burn' | 'darker-color' | 'lighter-color' | 'vivid-light' | 'linear-light' | 'pin-light' | 'hard-mix' | 'subtract' | 'divide';

export const BLEND_MODES: { id: BlendMode; label: string; short: string }[] = [
  { id: 'normal', label: 'Normal', short: 'N' },
  { id: 'darken', label: 'Darken', short: 'D' },
  { id: 'multiply', label: 'Multiply', short: 'M' },
  { id: 'color-burn', label: 'Color Burn', short: 'Cb' },
  { id: 'linear-burn', label: 'Linear Burn', short: 'Lb' },
  { id: 'darker-color', label: 'Darker Color', short: 'Dc' },
  { id: 'lighten', label: 'Lighten', short: 'L' },
  { id: 'screen', label: 'Screen', short: 'S' },
  { id: 'color-dodge', label: 'Color Dodge', short: 'Cd' },
  { id: 'add', label: 'Add', short: 'A' },
  { id: 'lighter-color', label: 'Lighter Color', short: 'Lc' },
  { id: 'overlay', label: 'Overlay', short: 'O' },
  { id: 'soft-light', label: 'Soft Light', short: 'Sl' },
  { id: 'hard-light', label: 'Hard Light', short: 'Hl' },
  { id: 'vivid-light', label: 'Vivid Light', short: 'Vl' },
  { id: 'linear-light', label: 'Linear Light', short: 'Ll' },
  { id: 'pin-light', label: 'Pin Light', short: 'Pl' },
  { id: 'hard-mix', label: 'Hard Mix', short: 'Hm' },
  { id: 'difference', label: 'Difference', short: 'Di' },
  { id: 'exclusion', label: 'Exclusion', short: 'E' },
  { id: 'subtract', label: 'Subtract', short: 'Sb' },
  { id: 'divide', label: 'Divide', short: 'Dv' },
  { id: 'hue', label: 'Hue', short: 'H' },
  { id: 'saturation', label: 'Saturation', short: 'Sa' },
  { id: 'color', label: 'Color', short: 'C' },
  { id: 'luminosity', label: 'Luminosity', short: 'Lu' },
  { id: 'passthrough', label: 'Passthrough', short: 'P' },
];

export type MaskMode = 'none' | 'clipping' | 'alpha' | 'luminance';

export type ContentKind = 'drawing' | 'flipbook' | 'image' | 'video' | 'audio' | 'text' | 'group' | 'shape' | 'solid' | 'adjust' | 'vector';

export type Mode = 'compose' | 'perform' | 'keyframe';

/** The window's arrangement for a movie: Dream (Stage over the block Timeline), Frames (a frame grid, tools and inspector), Board (the storyboard). */
export type UiLayout = 'dream' | 'frames' | 'board';

export type PlaybackMode = 'loop' | 'pingpong' | 'oneshot';

export const HIGHLIGHTS = ['none', 'red', 'orange', 'yellow', 'green', 'teal', 'blue', 'purple', 'pink'] as const;
export type Highlight = (typeof HIGHLIGHTS)[number];

export interface Transform {
  x: number;
  y: number;
  scale: number;
  rotation: number;
  flipH: boolean;
  flipV: boolean;
  /** One-axis stretch from a Stage side node, multiplying `scale` along that axis (1 when absent). */
  stretchX?: number;
  stretchY?: number;
  /** Skew in degrees, applied after the scale and before the turn: X slants the picture sideways, Y up and down (0 when absent). */
  skewX?: number;
  skewY?: number;
}

export interface DrawingLayer {
  id: string;
  name: string;
  visible: boolean;
  opacity: number;
  blend: BlendMode;
  alphaLock: boolean;
  clipping: boolean;
  pixels: string | null;
  /** True for a layer group: no pixels of its own, the layers that name it as `parent` form its content. */
  group?: boolean;
  /** Id of the group this entry sits in; absent at the top. A group's descendants follow it in the list. */
  parent?: string | null;
  /** Group shown folded in the Layers panel. */
  collapsed?: boolean;
  /** Asset id of the greyscale mask PNG (white reveals, black hides); absent when there is no mask. */
  mask?: string | null;
  /** Mask is applied; false keeps it but shows the layer whole. */
  maskOn?: boolean;
  /** Mask moves with the layer when it is transformed (kept for the file; the paint view always edits it in place). */
  maskLinked?: boolean;
  /** Fills on the other layers take their edges from this one. At most one in a drawing; absent unless set. */
  reference?: boolean;
}

export interface FlipbookFrame {
  id: string;
  hold: number;
  layers: DrawingLayer[];
  /** Label of the frame (a mouth shape's name); absent unless set. */
  name?: string;
  /** A note for this drawing, shown in the exposure sheet's notes column; absent unless set. */
  note?: string;
}

/** A picture or video shown under the drawing area while drawing a Flipbook. Never drawn on the Stage or exported. */
export interface FlipUnderlay {
  asset: string;
  /** Shown while drawing (false keeps the settings but hides it). */
  visible: boolean;
  opacity: number;
  /** Offset from the centre of the canvas in canvas pixels, and a scale on top of the fit-to-canvas size. */
  x: number;
  y: number;
  scale: number;
  /** Frames added to the Flipbook's time before the underlay is read (its own time offset). */
  offset: number;
  /** Light table: the paper is lit and the underlay shows through it (multiplied). */
  table?: boolean;
}

/** One row of a Flipbook: its frames play in order, each for `hold` movie frames, and loop. */
export interface FlipTrack {
  id: string;
  name: string;
  hidden: boolean;
  opacity: number;
  blend: BlendMode;
  highlight: Highlight;
  frames: FlipbookFrame[];
  /** A masking row is not drawn: it cuts the row below it (alpha or luminance). Absent in older files. */
  mask?: FlipMask;
  maskInvert?: boolean;
  /** Shoot on: how many movie frames a new frame of this row is held (2 is twos). Absent: ones. */
  shoot?: number;
  /** Fills on the other rows take their edges from what this row shows. At most one in a Flipbook; absent unless set. */
  reference?: boolean;
}

export type FlipMask = 'none' | 'clipping' | 'alpha' | 'luminance';

export { EASES };
export type { Ease, EaseHandle };

/** A key at a frame local to its content (0 is the content's first frame). */
export interface Key {
  frame: number;
  value: number;
  ease: Ease;
  /** Only with ease 'custom': the Bezier handles of the span that leaves this key (leaving handle `out`, arriving handle `in`). */
  out?: EaseHandle;
  in?: EaseHandle;
  /** Move keys only (on the x channel): the curve of the motion path through this key. */
  sp?: SpatialTangents;
  /** Line boil Start keys only: the block's whole Style Palette when the key was set (engine/vector-boil.ts). */
  styles?: BrushStyle[];
  /** With `styles`, on an object's own lane: the ids of the styles the object used on its line, its fill and as a brush. */
  uses?: { line?: string; fill?: string; brush?: string };
  /** The keys before this one play again from here until the next key, or as long as the block lasts (engine/key-loops.ts). */
  loop?: KeyLoop;
}

/**
 * Spatial tangents of a Move key, stored on its x channel key (the y key of the same frame takes part in the path).
 * `in` / `out` are offsets from the key's position in px; absent means automatic. `corner`: the handles move alone
 * (smooth keeps them in line); `linear`: straight path on both sides of this key.
 */
export interface SpatialTangents {
  in: [number, number];
  out: [number, number];
  corner?: boolean;
  linear?: boolean;
}

export type KeyKind = 'camera' | 'move' | 'warp' | 'distort' | 'mesh' | 'bones' | 'opacity' | 'blur' | 'sharpen' | 'noise' | 'hsb' | 'lensblur' | 'boil' | 'volume' | 'shape' | 'textanim' | 'time' | 'palette' | 'lineboil' | `lineboil:${string}` | `fx:${string}`;

/** One lane under a content: a set of channels keyed together (Move & Scale has x, y, scaleX, scaleY, rotation). */
export interface KeyLane {
  kind: KeyKind;
  expanded: boolean;
  channels: Record<string, Key[]>;
  /** Settings of the lane that are not animated (the Noise style, Additive, Multichannel). */
  options: Record<string, string | number | boolean>;
}

export interface TextStyle {
  /** The title preset last applied (its id), so the Preset select can name it. Absent: none. */
  preset?: string;
  text: string;
  font: string;
  size: number;
  weight: number;
  color: string;
  align: 'left' | 'center' | 'right' | 'justify';
  /** Format fields; each is written only when set (a movie without them draws as before). */
  italic?: boolean;
  underline?: boolean;
  strike?: boolean;
  caps?: 'upper' | 'lower' | 'small';
  /** Outline drawn around the letters (colour, width in movie pixels). */
  stroke?: { color: string; width: number };
  /** Letter spacing in thousandths of an em. */
  tracking?: number;
  /** Pair kerning: the font's own (default), none, or optical (measured from the letter shapes). */
  kerning?: 'none' | 'optical';
  /** Line height as a multiple of the size (default 1.2). */
  leading?: number;
  /** Baseline shift in movie pixels (positive raises the text). */
  baseline?: number;
  /** Upright letters stacked in columns that run right to left. */
  vertical?: boolean;
  /** Wrap width in movie pixels; unset, the text is one block as wide as its longest line. */
  boxW?: number;
  /** Rich titles (engine/text-rich.ts): styled spans, drop shadow, background box, build on / off animators. Each is written only when used. */
  runs?: import('./text-rich').TextRun[];
  shadow?: import('./text-rich').TextShadow;
  box?: import('./text-rich').TextBoxFx;
  anim?: import('./text-rich').TextAnim;
  /** Gradient fill: the letters run from `color` to this color along `angle` (degrees, 0 left to right, 90 top to bottom) across the block. Spans with their own color keep it. */
  fillTo?: { color: string; angle: number };
  /** A soft light around the letters (color, reach in movie pixels, strength 0 to 3). Drawn behind the letters and the drop shadow. */
  glow?: { color: string; radius: number; intensity: number };
  /** Text set along a curve; written only when used. */
  path?: import('./text-rich').TextPath;
}

/** A bone at rest, in content pixels: `x`, `y` is its head, `angle` (degrees) points to its tip at `length`. */
export interface Bone {
  id: string;
  parent?: string;
  x: number;
  y: number;
  length: number;
  angle: number;
  /** Absent: "Bone 3" from its id. */
  name?: string;
  /** How far round itself the bone moves the picture: 1 is the usual reach. */
  strength?: number;
  /** What lies nearest to this bone moves with it as one piece, with no soft bend at the joints. */
  stiff?: boolean;
  /** How this bone holds what it moves (bone-ways.ts). Absent: as that is bound (Bind.how). */
  how?: Bind['how'];
  /** The polygons of its 'mesh'. */
  polys?: number;
  /** How far the bone may turn from rest, in degrees. */
  min?: number;
  max?: number;
  /** Goes along with its parent but keeps its own angle. */
  free?: boolean;
  /** How much longer the bone may get when it is pulled, as a share of its length. */
  stretch?: number;
  /** How much shorter (and with it thicker) the bone may get when it is pushed together, as a share of its length (0 to 0.9). */
  squash?: number;
  /** Turns by `turn` times what another bone turns. */
  follow?: { bone: string; turn: number };
  /** The bones up to this one reach for the head of another bone, so a foot stays where that bone is. */
  target?: string;
  /** Sways behind the motion: `give` how loose, `swing` how long it goes on (0 to 1), `pull` how much it hangs (-1 to 1). */
  spring?: { give: number; swing: number; pull: number };
}

/** Bone values by channel id: a bone's turn in degrees under its id, its move under `<id>.x` and `<id>.y`, its stretch under `<id>.s`. */
export type Pose = Record<string, number>;

/** A bone chain (or tree) on a picture or drawing; a 'bones' lane keys the channels of a Pose. */
export interface Rig {
  bones: Bone[];
  /** Cell size of the skin mesh in pixels (default 24). */
  mesh?: number;
  /** 'arc': four bones may share a point and joints bend round without getting thinner (rigs made since 1.4.0). */
  bend?: 'arc';
  /** Vector drawings: the shapes' own points move with the bones (vector-bones.ts); absent, the drawing bends as a picture. */
  shapes?: boolean;
  /** Poses kept with the block. */
  poses?: { id: string; name: string; values: Pose }[];
  /** Smart poses: while `bone` turns from rest to `at` degrees, `values` come in with it. */
  smart?: { id: string; bone: string; at: number; values: Pose }[];
  /** Painted weights, on a lattice of `step` pixels from the content's corner: what is added to (or taken from) a bone at "column,row", -1 to 1. */
  paint?: { step: number; w: Record<string, Record<string, number>> };
  /** Groups: every drawing inside bends by itself, and of a Drawing or Flipbook every layer (bone-parts.ts); absent, the block bends as one picture. */
  parts?: boolean;
  /** How the bones move the picture; in a group whose drawings bend by themselves, those with no binding of their own. */
  bind?: Bind;
}

/** How bones move a picture. Absent: weights blended over a mesh of the rig's cells, or over a Vector drawing's own points. */
export interface Bind {
  /** 'point': every point goes with one bone, nothing is blended. 'mesh': blended over a mesh of its own. 'rigid': all of it goes with one bone, unbent.
   *  'weight' is said only where something in a block is to differ from the block. */
  how?: 'weight' | 'point' | 'mesh' | 'rigid';
  /** The bone of 'rigid'. */
  bone?: string;
  /** The bones that hold it, picked by hand: true for each that does, false for one it was taken from. Absent: the bones that run through it. */
  bones?: Record<string, boolean>;
  /** The polygons of 'mesh', laid over what is drawn. */
  polys?: number;
  /** Points of a Vector drawing given to a bone by hand: the bone by the point's id. */
  points?: Record<string, string>;
  /** Shapes and layers of a Vector drawing, layers of a Drawing or rows of a Flipbook bound in a way of their own, by their id. */
  shapes?: Record<string, Bind>;
  /** Painted weights of what this binding is for (a drawing in a group, a layer, a shape), as Rig.paint, in the drawing's own pixels. */
  paint?: Rig['paint'];
  /** A Drawing or Flipbook in a group bends as one picture, not layer by layer. */
  whole?: boolean;
}

/** A point of a Mesh at rest, in the block's own picture space. `on`: the lines whose crossing it is, or the one that ends there; it goes where they go. */
export interface MeshPoint { id: string; x: number; y: number; on?: string[] }

/** A straight line across a Mesh (mesh-lines.ts), from side to side of its outline at the height `at`, or with `up` from top to bottom at the place `at`. */
export interface MeshLine { id: string; at: number; up?: true }

/** The net of the Mesh effect (mesh-net.ts). A 'mesh' lane keys its points: `<id>.x` and `<id>.y` in pixels from rest, `<id>.r` a turn in degrees, `<id>.s` how much larger or smaller. */
export interface MeshNet {
  points: MeshPoint[];
  /** The outlines, each a closed row of point ids; what lies in none of them does not show. */
  rings: string[][];
  /** Edges drawn by hand, which the triangles keep. */
  edges?: [string, string][];
  /** Level and upright lines; where two cross, and where one meets the outline, stands a point. */
  lines?: MeshLine[];
  /** What lies outside the outlines shows too, and is drawn along by their edge. */
  outside?: boolean;
  /** The picture bends in flat triangles; absent, it bends smoothly from point to point. */
  flat?: boolean;
  /** The outline is still the box round all that is drawn, so it cuts nothing away. */
  whole?: boolean;
}

/** How the springs of a block go on after an edit moved its start, its frame rate or its place in a turned group. */
export interface Sway {
  /** The block's own frame the springs set off at, before 0 where the start was cut away. Absent: its first. */
  from?: number;
  /** Frames from one step of the springs to the next. Absent: 1. */
  step?: number;
  /** Degrees the way they hang is turned from straight down. */
  down?: number;
  /** A held frame: the swing each bone stands still in, in degrees by its id. */
  held?: Pose;
}

export interface Content {
  id: string;
  kind: ContentKind;
  name: string;
  start: number;
  duration: number;
  offset: number;
  opacity: number;
  blend: BlendMode;
  mask: MaskMode;
  maskInvert: boolean;
  highlight: Highlight;
  transform: Transform;
  asset: string | null;
  layers: DrawingLayer[];
  flip: FlipTrack[];
  onion: OnionSettings | null;
  keys: KeyLane[];
  text: TextStyle | null;
  tracks: Track[];
  volume: number;
  /** Pivot (anchor) that rotation and scale turn around: an offset in px from the movie centre, which is also a picture's centre. Absent: the centre. Keyed by the Move lane's px / py channels. */
  pivot?: { x: number; y: number };
  /** Bones skinned onto this content; absent when unused. Applied before Warp / Distort. */
  rig?: Rig;
  /** The Mesh effect's net; absent when unused. Applied after the bones, whose moves its points follow, and before Warp / Distort. */
  mesh?: MeshNet;
  /** With springs in the rig: absent, they set off at the block's first frame, a step a frame, and hang straight down. */
  sway?: Sway;
  /** Id of the content this one follows: its transform is applied inside the parent's. Absent: none. */
  parent?: string;
  /** With `parent`: the bone of the parent's rig it hangs from, so it goes where that bone goes. */
  parentBone?: string;
  /** Inside a group whose bones move its drawings one by one (Rig.parts): how they move this one. Absent: as the group says. */
  bind?: Bind;
  /** Lanes of a kind this build does not know (a newer file): kept out of `keys`, written back on save, restored on load once the kind exists. */
  unknownLanes?: KeyLane[];
  /** Drawing and Flipbook only: the canvas its pictures cover, in movie pixels from the movie's top-left (may reach past the Stage). Absent: the movie rectangle. A Flipbook's frames all share it. */
  canvas?: CanvasRect;
  /** Sound blocks only: fade in and fade out lengths in movie frames (absent: none), and the stereo position -1..1 (absent: centre). */
  fadeIn?: number;
  fadeOut?: number;
  pan?: number;
  /** Sound and video blocks: audio effects on this block's sound (engine/audio-fx.ts). Absent: none. */
  fx?: import('./audio-fx').AudioFx;
  /** Retime (engine/retime.ts): playback speed 0.25 to 4 (0 freezes on `offset`), played backward when `reverse`. Absent: normal. */
  speed?: number;
  reverse?: boolean;
  /** Sound: the pitch follows the speed instead of being kept. */
  speedPitch?: boolean;
  /** Transition into this block from the block that touches its start on the same track (engine/transitions.ts). */
  transition?: Transition;
  /** Hidden by itself (Alt-click on its name chip's box): not drawn on the Stage or in an export, its track stays. Absent: shown. */
  hidden?: true;
  /** Flipbook only: a reference picture or video under the drawing area (never exported). */
  underlay?: FlipUnderlay;
  /** Shape and Solid: the outline, fill and stroke. Adjustment: an optional mask outline (engine/shape.ts). Absent on other kinds. */
  shape?: import('./shape-types').ShapeDef;
  /** Group only: this group is a character (engine/character-ops.ts). Absent: a plain group. */
  character?: CharacterInfo;
  /** Vector only: its drawings as formvector nodes (engine/vector-doc.ts), project format 2. */
  vec?: import('./vector-doc').VectorDoc;
  /** Group only: this group is an instance of a symbol of the movie (engine/symbols.ts). Absent: a plain group. */
  symbol?: SymbolRef;
  /** A Button instance: what a click does in the HTML export. Absent: play or pause. */
  onClick?: ButtonAction;
}

/** Play or pause the movie, go to a marker and play from there, or open a web address in a new tab. */
export type ButtonAction = { kind: 'play' } | { kind: 'goto'; marker: string } | { kind: 'url'; href: string };

/** One story panel: a sketch in movie pixels, what happens, what is said, and how long it lasts in frames. */
export interface BoardPanel {
  id: string;
  sketch: import('./vector-doc').VecDrawing;
  note: string;
  dialogue: string;
  frames: number;
  /** An imported picture (an image asset) fitted under the sketch. */
  image?: string;
  /** A sound heard from the panel's start for as long as the panel lasts. */
  sound?: BoardSound;
  /** Camera directions drawn over the panel: on the board, the animatic and the contact sheet, never in the sketch or the scenes. */
  camera?: BoardCam[];
  /** How the board goes into this panel from the one before. Absent: a cut. */
  cut?: BoardCut;
  /** The scene Make Scenes made for this panel; running it again updates that scene. */
  scene?: string;
}

export type BoardCut = 'dissolve' | 'wipe';
export type BoardCamKind = 'pan' | 'zoomIn' | 'zoomOut' | 'truck' | 'shake' | 'frame';
/** A camera direction from (x1, y1) to (x2, y2) in movie pixels; a frame is the box between the two points. */
export interface BoardCam { id: string; kind: BoardCamKind; x1: number; y1: number; x2: number; y2: number }
/** A sound asset, started `trim` seconds into the file, at `volume` from 0 to 1. */
export interface BoardSound { asset: string; trim: number; volume: number }

/** The panels in order; `track` is the Board track Make Scenes last wrote and `tracks` its picture and sound tracks, which
 *  it replaces when run again; `made` the scenes it made. `sound` plays under the whole board; `ref` shows a panel under the Stage. */
export interface Board {
  panels: BoardPanel[];
  track?: string;
  tracks?: string[];
  made?: string[];
  sound?: BoardSound;
  ref?: { panel: string; opacity: number };
}

export type SymbolType = 'graphic' | 'clip' | 'button';
/** How a Graphic instance runs through its symbol's frames: over and over, once then holding the last, or one frame (its offset). */
export type SymbolPlay = 'loop' | 'once' | 'single';

/** The link from an instance to its symbol; `len` is the symbol's length in frames, kept in step with it. */
export interface SymbolRef { id: string; play: SymbolPlay; len: number }

/** A named frame of a symbol's own timeline. */
export interface FrameLabel { frame: number; name: string }

/** A reusable piece of animation: its own tracks, kept once; every instance shows the same tracks and an edit in one reaches all. */
export interface SymbolDef {
  id: string;
  name: string;
  type: SymbolType;
  tracks: Track[];
  /** Frames of its timeline: the end of its last block. */
  duration: number;
  /** Absent: none. */
  labels?: FrameLabel[];
}

/** A character: a Group whose inner contents are named parts. `parts` maps a part name to its inner content id. */
export interface CharacterInfo {
  name: string;
  parts: Record<string, string>;
  /** Id of the inner Flipbook that is the mouth chart (lip-sync target). Absent: none. */
  mouth?: string;
  /** The character's own actions (engine/action-ops.ts). A file saved without them reads as none. */
  actions: ActionDef[];
  /** Where actions sit on the character's block. Absent: none. */
  acts?: ActSpan[];
  /** The SVG file the character was made from, when it was opened from a real path (desktop). Absent: no link. */
  source?: SourceLink;
  /** Part names the last Update from Source did not find in the file (kept, with the hint "Not in the source file"). Absent: none. */
  missing?: string[];
  /** Of those parts, the person's own highlight each had before it was marked red; put back when the part returns. */
  missingWas?: Record<string, Highlight>;
  /** A character made in the character builder keeps its recipe, so it can be opened there again. Absent: drawn elsewhere. */
  build?: import('./cast/spec').CastSpec;
  /** Parts a rebuild hid because the recipe no longer draws them; a later rebuild that draws one shows it again. Absent: none. */
  builtHidden?: string[];
  /** Part names the linked source file hid when it was last read; a part's hidden state follows the file only where the file changed it. Absent: the parts hidden now. */
  sourceHidden?: string[];
}

/** A linked source file as the engine's stat route last saw it (bytes, seconds since the epoch, hex digest). */
export interface SourceLink {
  path: string;
  size: number;
  mtime: number;
  sha256: string;
}

/**
 * A named, reusable motion over part names. Key frames count from 0. Move values are relative to each part's rest:
 * x, y, rotation, px and py are added to it, scaleX and scaleY multiply it; bone channels apply only to a part whose rig has that bone.
 */
export interface ActionDef {
  id: string;
  name: string;
  /** Frames of one pass (a loop's last key, at `length`, equals its first). */
  length: number;
  loop: boolean;
  lanes: { part: string; keys: KeyLane[] }[];
  /** The frame rate its frames count at; applied to a movie at another rate the keys are spaced to keep its speed. Absent: the movie's. */
  fps?: number;
  /** Mouth shapes for a part named mouth that is a mouth chart: each holds from its frame to the next. Absent: the mouth is left alone. */
  mouth?: { frame: number; shape: import('../media/lipsync').Viseme }[];
  /** A loop only: frames over which a placed span eases in from the rest pose at its start and back to rest at its end. */
  blend?: number;
}

/**
 * A Library item the person saved: an action (a block's keys, frames counted from 0, to put on any block at the
 * Playhead) or a drawing (a copy of a Vector drawing or Flipbook block, with all its drawings, to place again).
 */
export type LibItem =
  | { id: string; kind: 'action'; name: string; length: number; lanes: KeyLane[] }
  | { id: string; kind: 'drawing'; name: string; content: Content }
  /** A whole block as it was on its layer (any kind, with its keys), to drop on a layer as one self-contained clip. */
  | { id: string; kind: 'clip'; name: string; content: Content };

/** The longest action a file or a movie may carry, in frames (ten minutes at 24 fps). */
export const ACTION_MAX_FRAMES = 24 * 60 * 10;

/** An action placed on a character: `from` and `to` (inclusive) count the frames the character's own tracks see. */
export interface ActSpan {
  action: string;
  from: number;
  to: number;
  /** Where the action's first pass began, when that is before `from` (a span cut from the left by another). */
  start?: number;
  /** A starter placed in its character builder version. Absent: the starter as it is for any character (spans saved before 0.31.0). */
  rig?: true;
  /** The frames (from inclusive, to exclusive) where it put shapes in the mouth chart; only those go back to Rest. Absent on an action with mouth shapes: placed before 0.31.0, every frame showing its shape does. */
  said?: Array<[number, number]>;
}

export type TransitionKind = 'crossfade' | 'dip' | 'wipe' | 'push';

/** Centred on the cut: half of `duration` before it, half after; the outgoing block holds its last frame and the incoming its first. */
export interface Transition {
  kind: TransitionKind;
  /** Frames, at least 2. */
  duration: number;
  /** Dip: the colour dipped through (default black). */
  color?: string;
  /** Wipe and push: the way the new picture travels (default left to right). */
  dir?: 'l' | 'r' | 'u' | 'd';
}

export interface Marker {
  id: string;
  frame: number;
  name: string;
  /** One of the Highlight colour names, or absent for the default. */
  color?: string;
}

/** Hand-held camera shake: amplitude in movie pixels, frequency in shakes per second, a seed for the pattern. */
export interface CameraShake { amp: number; freq: number; seed: number }

/** The camera follows a content: it pans by `amount` (0 to 1) of the content's own move, so 1 keeps the content centred on the frame. */
export interface CameraFollow { id: string; amount: number }

export interface CanvasRect { x: number; y: number; w: number; h: number }

export interface Track {
  id: string;
  name: string;
  hidden: boolean;
  /** Locked: its content cannot be selected, moved, trimmed, split, pasted onto or deleted. It still plays and renders. */
  locked?: true;
  /** Fixed to the screen: the movie camera does not move this track (titles, overlays). */
  screen?: true;
  /** Parallax depth: how far the camera's pan and zoom move this track (1 or absent: normally, 0: not at all, 2: twice as far). */
  depth?: number;
  /** Sound only: the track's sound is silenced (mute) or alone heard (solo, when any track has it). Absent: off. */
  mute?: true;
  solo?: true;
  /** Audio effects on the sum of this track's sound, and ducking under another track (engine/audio-fx.ts). Absent: none. */
  fx?: import('./audio-fx').AudioFx;
  duck?: import('./audio-fx').Duck;
  /** The layer's color in the Layers panel and the Timeline. Absent: none. */
  color?: Exclude<Highlight, 'none'>;
  /** Pinned: its channels show in the Timeline whichever layer is active. Absent: only while it is active. */
  pinned?: true;
  /** The layer folder it is in (engine/folder-ops.ts); only the movie's own layers have one. Absent: none. */
  folder?: string;
  content: Content[];
}

/** One color filter a layer folder can lay over its layers: each is multiplied by it (engine/folder-ops.ts FILTER_RGB). */
export type FolderFilter = 'red' | 'orange' | 'yellow' | 'green' | 'cyan' | 'blue' | 'magenta' | 'gray';

/** A folder of the movie's own layers in the Layers panel: its layers sit together under it. Opacity (absent: 1) and
 *  the color filter (absent: none) are drawn over each of its layers; hiding, locking and the Timeline box are set on the layers themselves. */
export interface LayerFolder { id: string; name: string; opacity?: number; filter?: FolderFilter; color?: Exclude<Highlight, 'none'> }

export interface Asset {
  id: string;
  kind: 'image' | 'video' | 'audio' | 'pixels' | 'font';
  name: string;
  mime: string;
  width: number;
  height: number;
  frames: number;
  size: number;
  /** Video and sound: length in seconds (movie frames follow from the movie's frame rate). */
  seconds?: number;
  /** Video: whether the file carries sound (so it can be separated into an audio block). */
  hasAudio?: boolean;
  /** Sound recorded in the app (a voice-over take): stored as 16-bit PCM WAV; `take` groups the takes made from one start frame. */
  recorded?: { take: number; start: number };
  /** Sound an AI voice spoke: the words, which voice said them, and the seconds each sentence takes inside the sound (empty when the voice gave no timing). */
  spoken?: { text: string; engine: 'builtin' | 'local' | 'online'; voice: string; cues: Array<{ start: number; end: number; text: string }> };
  /** Fonts: the family name registered for Text content. */
  family?: string;
  /** Made on a Comfy server: the workflow, the mode, the seed it used, the job, the prompt and the block it was made from. */
  generated?: { workflow: string; version: number; mode: string; seed: number; job: string; prompt?: string; source?: string };
}

/** One subtitle line: shown from movie frame `start` up to, not including, `end`. `from` is the sound block it was made from, so making them again replaces only those. */
export interface SubtitleCue { id: string; start: number; end: number; text: string; from?: string }
/** The one look of every subtitle. `size` is a percent of the movie's height; `font` is a family as the Text card names it. */
export interface SubtitleStyle { font: string; size: number; position: 'top' | 'middle' | 'bottom'; color: string; band: boolean }
export interface Subtitles { show: boolean; style: SubtitleStyle; cues: SubtitleCue[] }

/** One scene effect (engine/scene-fx.ts): on from movie frame `start` up to, not including, `end`. `kind` names a
 *  registered effect; `amount` is 0 to 1; `seed` makes its particles the same on every draw of a frame. */
export interface SceneFx { id: string; kind: string; start: number; end: number; amount: number; seed: number; color?: string; params?: Record<string, number> }
/** A scene (engine/scene-marks.ts): a named stretch of the timeline from frame `start` to the next scene's start. */
export interface SceneMark { id: string; name: string; start: number }

export interface OnionSettings {
  enabled: boolean;
  /** Ghost frames shown before and after the current frame; 0 turns that side off. */
  backFrames: number;
  foreFrames: number;
  opacity: number;
  tint: boolean;
  backColor: string;
  foreColor: string;
  blendPrimary: boolean;
  /** Per-direction overrides of `opacity` and `tint`; absent: the shared value. */
  backOpacity?: number;
  foreOpacity?: number;
  backTint?: boolean;
  foreTint?: boolean;
  /** Ghosts stay visible while the frame strip is scrubbed. Absent: they do. */
  showWhileScrubbing?: boolean;
}

export interface Movie {
  format: number;
  id: string;
  name: string;
  width: number;
  height: number;
  fps: number;
  duration: number;
  background: string;
  transparent: boolean;
  playback: PlaybackMode;
  addKeyAtStart: boolean;
  /** Playback loops only the part of the movie the Timeline shows. Absent in older files. */
  loopVisible?: boolean;
  /** An explicit loop range (first and last frame, inclusive); playback stays inside it. Written only once set. */
  loopFrom?: number;
  loopTo?: number;
  /** How visible content outside the Stage is on the Stage view, 0 to 1. Absent: the default (0.2). */
  backstage?: number;
  /** The Stage shows its Timecode. Absent: it does. */
  timecode?: boolean;
  /** Who made the movie (Movie settings, About this artwork). Absent: not set. */
  author?: string;
  /** The artist's own picture for the movie (a small square data URL, Movie settings > Project). Absent: the Stage frame is shown. */
  authorPicture?: string;
  /** The movie camera: one 'camera' lane (panX, panY, zoom, rotation) keyed in movie frames. Absent: none. */
  camera?: { keys: KeyLane[]; unknownLanes?: KeyLane[]; shake?: CameraShake; follow?: CameraFollow };
  /** Named cue points on the ruler. Absent: none. */
  markers?: Marker[];
  /** Stage guides: grid, thirds, safe areas, guide lines (engine/guides.ts). A drawing aid, never exported. Absent: none. */
  guides?: import('./guides').Guides;
  /** Movie-wide motion blur (engine/fx/motion-blur.ts); a content's own Motion Blur lane overrides it. Absent: off. */
  motionBlur?: { on: boolean; shutter: number; samples: number };
  /** Subtitles (engine/subtitles.ts): the lines, their one look, and whether the video shows them. Absent: none. */
  subtitles?: Subtitles;
  /** Scene effects drawn over the content, under the subtitles. Absent: none. */
  sceneFx?: SceneFx[];
  /** Scenes, in order of their start. Absent: the movie is one stretch. */
  scenes?: SceneMark[];
  /** The interface the movie was last open in. Absent: Dream. */
  layout?: Exclude<UiLayout, 'dream'>;
  /** The movie's symbols (engine/symbols.ts). Absent: none. */
  symbols?: SymbolDef[];
  /** The story board (engine/board.ts). Absent: none. */
  board?: Board;
  /** What the person saved to the Library (engine/library-ops.ts). Absent: none. */
  library?: LibItem[];
  onion: OnionSettings;
  /** Folders of the movie's own layers (engine/folder-ops.ts). Absent: none. */
  folders?: LayerFolder[];
  /** Where the Schematic's nodes were dragged to, by block id (and 'table', 'camera'), in Schematic px. Absent: laid out by their links. */
  schematic?: { pos: Record<string, [number, number]> };
  tracks: Track[];
  assets: Record<string, Asset>;
}

export interface Selection {
  content: string[];
  track: string | null;
}

export interface MoviePreset {
  id: string;
  label: string;
  aspect: [number, number];
  sizes: [number, number][];
}

export const MOVIE_PRESETS: MoviePreset[] = [
  { id: 'wide', label: 'Wide screen', aspect: [16, 9], sizes: [[3840, 2160], [2560, 1440], [1920, 1080], [1280, 720]] },
  { id: 'ultrawide', label: 'Ultrawide', aspect: [21, 9], sizes: [[3840, 1646], [2560, 1097], [1920, 823], [1280, 549]] },
  { id: 'social', label: 'Social', aspect: [9, 16], sizes: [[2160, 3840], [1440, 2560], [1080, 1920], [720, 1280]] },
  { id: 'square', label: 'Square', aspect: [1, 1], sizes: [[3840, 3840], [2160, 2160], [1080, 1080], [720, 720]] },
];

export const MAX_SIDE = 3840;
