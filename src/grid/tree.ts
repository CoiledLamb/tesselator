import type {
  CellContent,
  ComputedCell,
  ComputedDivider,
  GridNode,
  LeafCell,
  Rect,
  SplitNode,
} from '../types';

let seq = 1;
export function nextNodeId(prefix = 'n'): string {
  seq++;
  return `${prefix}-${Date.now().toString(36).slice(-4)}-${seq}`;
}

export function createLeafCell(
  partial?: Partial<Omit<LeafCell, 'kind'>> & { content?: CellContent }
): LeafCell {
  return {
    kind: 'cell',
    id: partial?.id ?? nextNodeId('cell'),
    bg: partial?.bg ?? 'paper',
    frame: partial?.frame ?? 'none',
    pad: partial?.pad ?? 12,
    content: partial?.content ?? { kind: 'solid' },
  };
}

export function createSplitNode(
  axis: 'h' | 'v',
  ratio: number,
  a: GridNode,
  b: GridNode,
  showRule = true,
  id?: string
): SplitNode {
  return {
    kind: 'split',
    id: id ?? nextNodeId('sp'),
    axis,
    ratio: clampRatio(ratio),
    showRule,
    a,
    b,
  };
}

export function clampRatio(r: number): number {
  return Math.max(0.06, Math.min(0.94, r));
}

/**
 * Recursively computes exact pixel rects for every leaf cell and every dividing line
 * in the BSP tree, cleanly honoring outer margins and inter-cell gutters.
 */
export function computeLayout(
  root: GridNode,
  width: number,
  height: number,
  outerMargin: number,
  gutter: number
): { cells: ComputedCell[]; dividers: ComputedDivider[]; innerRect: Rect } {
  const m = Math.max(0, Math.min(Math.min(width, height) * 0.18, outerMargin));
  const innerRect: Rect = {
    x: m,
    y: m,
    w: Math.max(40, width - m * 2),
    h: Math.max(40, height - m * 2),
  };

  const cells: ComputedCell[] = [];
  const dividers: ComputedDivider[] = [];
  const g = Math.max(0, Math.min(36, gutter));

  const walk = (node: GridNode, rect: Rect) => {
    if (node.kind === 'cell') {
      cells.push({ cell: node, rect });
      return;
    }

    const r = clampRatio(node.ratio);
    if (node.axis === 'v') {
      const avail = Math.max(2, rect.w - g);
      const wA = avail * r;
      const wB = avail - wA;
      const divX = rect.x + wA + g * 0.5;
      dividers.push({
        splitId: node.id,
        axis: 'v',
        showRule: node.showRule,
        ratio: r,
        parentRect: rect,
        x1: divX,
        y1: rect.y,
        x2: divX,
        y2: rect.y + rect.h,
      });
      walk(node.a, { x: rect.x, y: rect.y, w: wA, h: rect.h });
      walk(node.b, { x: rect.x + wA + g, y: rect.y, w: wB, h: rect.h });
    } else {
      const avail = Math.max(2, rect.h - g);
      const hA = avail * r;
      const hB = avail - hA;
      const divY = rect.y + hA + g * 0.5;
      dividers.push({
        splitId: node.id,
        axis: 'h',
        showRule: node.showRule,
        ratio: r,
        parentRect: rect,
        x1: rect.x,
        y1: divY,
        x2: rect.x + rect.w,
        y2: divY,
      });
      walk(node.a, { x: rect.x, y: rect.y, w: rect.w, h: hA });
      walk(node.b, { x: rect.x, y: rect.y + hA + g, w: rect.w, h: hB });
    }
  };

  walk(root, innerRect);
  return { cells, dividers, innerRect };
}

export function findCell(node: GridNode, cellId: string): LeafCell | null {
  if (node.kind === 'cell') return node.id === cellId ? node : null;
  return findCell(node.a, cellId) ?? findCell(node.b, cellId);
}

export function findSplit(node: GridNode, splitId: string): SplitNode | null {
  if (node.kind === 'cell') return null;
  if (node.id === splitId) return node;
  return findSplit(node.a, splitId) ?? findSplit(node.b, splitId);
}

export function findParentSplit(node: GridNode, childId: string): SplitNode | null {
  if (node.kind === 'cell') return null;
  if (node.a.id === childId || node.b.id === childId) return node;
  return findParentSplit(node.a, childId) ?? findParentSplit(node.b, childId);
}

export function listCells(node: GridNode): LeafCell[] {
  if (node.kind === 'cell') return [node];
  return [...listCells(node.a), ...listCells(node.b)];
}

/** Splits a target leaf cell into two sibling cells along `axis` ('h' or 'v'). */
export function splitCellInTree(
  root: GridNode,
  cellId: string,
  axis: 'h' | 'v',
  ratio = 0.5
): { root: GridNode; newCellId: string } {
  const newCell = createLeafCell({ bg: 'paper', pad: 12, content: { kind: 'solid' } });

  const replace = (node: GridNode): GridNode => {
    if (node.kind === 'cell') {
      if (node.id === cellId) {
        return createSplitNode(axis, ratio, node, newCell, true);
      }
      return node;
    }
    const nextA = replace(node.a);
    const nextB = replace(node.b);
    if (nextA === node.a && nextB === node.b) return node;
    return { ...node, a: nextA, b: nextB };
  };

  return { root: replace(root), newCellId: newCell.id };
}

/** Removes a leaf cell and promotes its sibling to reclaim the parent split's space. */
export function removeCellFromTree(root: GridNode, cellId: string): GridNode {
  if (root.kind === 'cell') return root;
  if (root.a.id === cellId) return root.b;
  if (root.b.id === cellId) return root.a;
  return {
    ...root,
    a: removeCellFromTree(root.a, cellId),
    b: removeCellFromTree(root.b, cellId),
  };
}

export function swapSplitChildren(root: GridNode, splitId: string): GridNode {
  if (root.kind === 'cell') return root;
  if (root.id === splitId) {
    return { ...root, a: root.b, b: root.a };
  }
  return {
    ...root,
    a: swapSplitChildren(root.a, splitId),
    b: swapSplitChildren(root.b, splitId),
  };
}

export function updateSplitRatio(root: GridNode, splitId: string, ratio: number): GridNode {
  if (root.kind === 'cell') return root;
  if (root.id === splitId) {
    return { ...root, ratio: clampRatio(ratio) };
  }
  return {
    ...root,
    a: updateSplitRatio(root.a, splitId, ratio),
    b: updateSplitRatio(root.b, splitId, ratio),
  };
}

export function toggleSplitRule(root: GridNode, splitId: string): GridNode {
  if (root.kind === 'cell') return root;
  if (root.id === splitId) {
    return { ...root, showRule: !root.showRule };
  }
  return {
    ...root,
    a: toggleSplitRule(root.a, splitId),
    b: toggleSplitRule(root.b, splitId),
  };
}

/** Gently shuffles all split ratios within pleasing visual bounds for rapid exploration. */
export function shuffleTreeRatios(node: GridNode, seedRng: () => number): GridNode {
  if (node.kind === 'cell') return node;
  const jitter = (seedRng() - 0.5) * 0.24;
  return {
    ...node,
    ratio: Math.max(0.14, Math.min(0.86, node.ratio + jitter)),
    a: shuffleTreeRatios(node.a, seedRng),
    b: shuffleTreeRatios(node.b, seedRng),
  };
}
