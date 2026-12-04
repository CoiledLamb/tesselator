import type { GridNode, LayoutGridSettings, Rect, TesselDocument } from '../types';
import { clampRatio, computeLayout, effectiveGutter } from './tree';
import { getDocDimensions } from '../render/renderer';

export const DEFAULT_LAYOUT_GRID: LayoutGridSettings = { columns: 6, rows: 8, snap: true };

export function getLayoutGrid(doc: TesselDocument): LayoutGridSettings {
  return { ...DEFAULT_LAYOUT_GRID, ...doc.layoutGrid };
}

export interface LayoutGridGeometry {
  inner: Rect;
  gutter: number;
  /** Column / row bands, for the overlay */
  columnBands: Rect[];
  rowBands: Rect[];
  /** Divider centre positions that make cells land exactly on column / row edges */
  xs: number[];
  ys: number[];
}

function bands(start: number, length: number, count: number, gutter: number): { spans: [number, number][]; cuts: number[] } {
  if (count < 1) return { spans: [], cuts: [] };
  const size = Math.max(1, (length - gutter * (count - 1)) / count);
  const spans: [number, number][] = [];
  const cuts: number[] = [];
  for (let i = 0; i < count; i++) {
    const s = start + i * (size + gutter);
    spans.push([s, size]);
    if (i > 0) cuts.push(s - gutter * 0.5);
  }
  return { spans, cuts };
}

/** Grid geometry in document px, matching computeLayout's live area and gutter. */
export function computeLayoutGrid(doc: TesselDocument): LayoutGridGeometry {
  const dim = getDocDimensions(doc);
  const { innerRect: inner } = computeLayout(doc.root, dim.width, dim.height, doc.outerMargin, doc.gutter);
  const g = effectiveGutter(doc.gutter);
  const grid = getLayoutGrid(doc);
  const cols = bands(inner.x, inner.w, grid.columns, g);
  const rows = bands(inner.y, inner.h, grid.rows, g);
  return {
    inner,
    gutter: g,
    columnBands: cols.spans.map(([x, w]) => ({ x, y: inner.y, w, h: inner.h })),
    rowBands: rows.spans.map(([y, h]) => ({ x: inner.x, y, w: inner.w, h })),
    xs: cols.cuts,
    ys: rows.cuts,
  };
}

/** Nearest target within `threshold`, or null. */
export function snapToNearest(pos: number, targets: number[], threshold = Infinity): number | null {
  let best: number | null = null;
  let bestD = threshold;
  for (const t of targets) {
    const d = Math.abs(t - pos);
    if (d <= bestD) {
      best = t;
      bestD = d;
    }
  }
  return best;
}

/** Ratio that puts a split's divider centre at `pos` inside `parent`. */
export function ratioForDividerPos(axis: 'h' | 'v', parent: Rect, gutter: number, pos: number): number {
  const start = axis === 'v' ? parent.x : parent.y;
  const len = axis === 'v' ? parent.w : parent.h;
  const avail = Math.max(2, len - gutter);
  return clampRatio((pos - start - gutter * 0.5) / avail);
}

/**
 * Moves every divider onto its nearest grid line, top-down so nested splits see their
 * parent's snapped rect. Splits with no grid line inside their region keep their ratio.
 */
export function snapTreeToGrid(root: GridNode, doc: TesselDocument): GridNode {
  const geo = computeLayoutGrid(doc);
  const g = geo.gutter;
  // keep at least a sliver of each side so a snap never collapses a cell
  const minSide = 24;

  const walk = (node: GridNode, rect: Rect): GridNode => {
    if (node.kind === 'cell') return node;
    const vertical = node.axis === 'v';
    const start = vertical ? rect.x : rect.y;
    const len = vertical ? rect.w : rect.h;
    const avail = Math.max(2, len - g);
    const targets = (vertical ? geo.xs : geo.ys).filter(
      (t) => t > start + g * 0.5 + minSide && t < start + len - g * 0.5 - minSide
    );
    const current = start + avail * clampRatio(node.ratio) + g * 0.5;
    const hit = snapToNearest(current, targets);
    const ratio = hit === null ? node.ratio : ratioForDividerPos(node.axis, rect, g, hit);
    const r = clampRatio(ratio);
    const sizeA = avail * r;
    const rectA: Rect = vertical ? { ...rect, w: sizeA } : { ...rect, h: sizeA };
    const rectB: Rect = vertical
      ? { x: rect.x + sizeA + g, y: rect.y, w: avail - sizeA, h: rect.h }
      : { x: rect.x, y: rect.y + sizeA + g, w: rect.w, h: avail - sizeA };
    return { ...node, ratio: r, a: walk(node.a, rectA), b: walk(node.b, rectB) };
  };

  return walk(root, geo.inner);
}
