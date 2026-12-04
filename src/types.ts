import type { BenchFormatId } from 'brutalbench/formats';
import type { BenchPalette, BenchPaletteId } from 'brutalbench/palettes';

export type SkeletonId = 'gig-poster' | 'zine' | 'sleeve' | 'book' | 'blank';

export type ColorRole = 'paper' | 'ink' | 'spot';

export type CellFrameStyle = 'none' | 'hairline' | 'heavy' | 'pill';

export type TypeFlowMode =
  | 'standard'
  | 'justified'
  | 'vertical'
  | 'rotated-90'
  | 'fit-display'
  | 'colophon';

export type InlineGlyphId =
  | 'none'
  | 'arrow-down'
  | 'arrow-right'
  | 'circle-down'
  | 'star-4'
  | 'star-rule';

export type StructuralPrimitiveId =
  | 'stripes'
  | 'x-cross'
  | 'circles'
  | 'checker'
  | 'hatch'
  | 'meter';

export type PlateBackdropId = 'none' | 'square-grid' | 'concentric-rings' | 'diagonal-hatch';

export interface SolidContent {
  kind: 'solid';
}

export interface TypeContent {
  kind: 'type';
  text: string;
  mode: TypeFlowMode;
  fontFamily: string;
  sizePct: number;
  weight: number;
  italic: boolean;
  uppercase: boolean;
  trackingEm: number;
  lineHeight: number;
  align: 'left' | 'center' | 'right';
  valign: 'top' | 'middle' | 'bottom';
  ink: ColorRole;
  outlineOnly: boolean;
  echoCount: number; // 1..4
  glyph: InlineGlyphId;
}

export interface PrimitiveContent {
  kind: 'primitive';
  primitiveId: StructuralPrimitiveId;
  ink: ColorRole;
  accentInk: ColorRole;
  variant: number; // 0..2
  count: number;
  strokeWidth: number;
  direction: 'h' | 'v';
  filled: boolean;
  caption?: string;
}

export interface PlateContent {
  kind: 'plate';
  label: string;
  src: string;
  fit: 'contain' | 'cover';
  zoom: number;
  panX: number;
  panY: number;
  flipX: boolean;
  invert: boolean;
  multiplyKnockout: boolean;
  backdrop: PlateBackdropId;
  cornerBadge: string;
}

export type CellContent = SolidContent | TypeContent | PrimitiveContent | PlateContent;

export interface SplitNode {
  kind: 'split';
  id: string;
  axis: 'h' | 'v'; // 'h' = top/bottom split, 'v' = left/right split
  ratio: number; // 0.06..0.94
  showRule: boolean;
  a: GridNode;
  b: GridNode;
}

export interface LeafCell {
  kind: 'cell';
  id: string;
  bg: ColorRole;
  frame: CellFrameStyle;
  pad: number;
  content: CellContent;
}

export type GridNode = SplitNode | LeafCell;

/** Pre-palette-v2 custom colors; only read when migrating old project files. */
export interface CustomPaletteOverride {
  enabled: boolean;
  paper: string;
  ink: string;
  spot: string;
}

export interface TesselDocument {
  v: 1;
  skeletonId: SkeletonId;
  formatId: BenchFormatId;
  customWidth: number;
  customHeight: number;
  paletteId: BenchPaletteId;
  invertPalette: boolean;
  /**
   * Inline copy of a custom (or draft) palette, so a project file carries its colors to
   * browsers whose IndexedDB never saw it. null for library palettes, resolved by paletteId.
   */
  palette: Omit<BenchPalette, 'id'> | null;
  outerMargin: number; // px (0..64)
  gutter: number; // px (0..32)
  ruleWidth: number; // px (0..4)
  outerFrame: boolean;
  showCropMarks: boolean;
  /** Modular layout grid that dividers snap to. Missing on older documents: see getLayoutGrid(). */
  layoutGrid?: LayoutGridSettings;
  root: GridNode;
}

export interface LayoutGridSettings {
  /** Column count across the live area (0 = no columns) */
  columns: number;
  /** Row count down the live area (0 = no rows) */
  rows: number;
  /** Divider drags and SHUFFLE land on grid lines */
  snap: boolean;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface ComputedCell {
  cell: LeafCell;
  rect: Rect;
}

export interface ComputedDivider {
  splitId: string;
  axis: 'h' | 'v';
  showRule: boolean;
  ratio: number;
  /** Parent container rect used to convert pointer drags cleanly into ratio deltas */
  parentRect: Rect;
  /** Visual line coordinates */
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface FontEntry {
  id: string;
  label: string;
  family: string;
  category: 'mono' | 'sans' | 'serif' | 'display' | 'pixel' | 'custom';
  isCustom?: boolean;
  fileName?: string;
}
