import type {
  CellContent,
  ColorRole,
  ComputedCell,
  ComputedDivider,
  GridNode,
  LeafCell,
  PlateBackdropId,
  PrimitiveContent,
  Rect,
  SplitNode,
  StructuralPrimitiveId,
  TypeContent,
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

/** The gutter computeLayout actually uses (clamped). */
export function effectiveGutter(gutter: number): number {
  return Math.max(0, Math.min(36, gutter));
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
  const g = effectiveGutter(gutter);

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

/**
 * Randomly re-partitions the entire BSP tree (axes, groupings, order & ratios)
 * while preserving every existing leaf cell and its content.
 */
export function randomizeBspPartition(
  root: GridNode,
  width: number,
  height: number,
  rng: () => number,
  showRules = true
): GridNode {
  const leaves = listCells(root).slice();
  if (leaves.length <= 1) return root;

  // Fisher-Yates shuffle of existing cells
  for (let i = leaves.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = leaves[i];
    leaves[i] = leaves[j];
    leaves[j] = tmp;
  }

  const build = (items: LeafCell[], w: number, h: number): GridNode => {
    if (items.length === 1) return items[0];

    // Weight split axis by current region aspect ratio with ~28% creative surprise
    let verticalProb = 0.5;
    if (w > h * 1.2) verticalProb = 0.74;
    else if (h > w * 1.2) verticalProb = 0.26;
    const axis: 'h' | 'v' = rng() < verticalProb ? 'v' : 'h';

    const cut = 1 + Math.floor(rng() * (items.length - 1));
    const leftItems = items.slice(0, cut);
    const rightItems = items.slice(cut);

    const baseRatio = cut / items.length;
    const jitter = (rng() - 0.5) * 0.22;
    const ratio = Math.max(0.2, Math.min(0.8, baseRatio + jitter));

    const a =
      axis === 'v'
        ? build(leftItems, w * ratio, h)
        : build(leftItems, w, h * ratio);
    const b =
      axis === 'v'
        ? build(rightItems, w * (1 - ratio), h)
        : build(rightItems, w, h * (1 - ratio));

    return createSplitNode(axis, ratio, a, b, showRules);
  };

  return build(leaves, Math.max(100, width), Math.max(100, height));
}

function pick<T>(arr: readonly T[], rng: () => number): T {
  return arr[Math.floor(rng() * arr.length)];
}

const PRIM_POOL: readonly StructuralPrimitiveId[] = [
  'stripes',
  'x-cross',
  'circles',
  'checker',
  'hatch',
  'meter',
];

const PRIM_MAX_VAR: Record<StructuralPrimitiveId, number> = {
  stripes: 3,
  'x-cross': 1,
  circles: 2,
  checker: 3,
  hatch: 3,
  meter: 3,
};

const BACKDROP_POOL: readonly PlateBackdropId[] = [
  'none',
  'square-grid',
  'concentric-rings',
  'diagonal-hatch',
];

function makeRandomPrimitive(rect: Rect, bg: ColorRole, rng: () => number): PrimitiveContent {
  const aspect = rect.w / Math.max(1, rect.h);
  // Bias primitive choice subtly toward the cell's new proportions
  let primitiveId: StructuralPrimitiveId;
  if (aspect > 2.2 || aspect < 0.45) {
    primitiveId = pick(['stripes', 'meter', 'hatch', 'circles', 'checker'] as const, rng);
  } else {
    primitiveId = pick(PRIM_POOL, rng);
  }
  const variant = Math.floor(rng() * PRIM_MAX_VAR[primitiveId]);
  const direction: 'h' | 'v' =
    aspect > 1.4 ? (rng() < 0.7 ? 'h' : 'v') : aspect < 0.7 ? (rng() < 0.7 ? 'v' : 'h') : rng() < 0.5 ? 'h' : 'v';

  const ink: ColorRole = bg === 'ink' ? 'paper' : rng() < 0.22 ? 'spot' : 'ink';
  const accentInk: ColorRole = ink === 'spot' ? 'ink' : 'spot';
  const count =
    primitiveId === 'circles'
      ? 2 + Math.floor(rng() * 5)
      : primitiveId === 'checker'
        ? 3 + Math.floor(rng() * 6)
        : 5 + Math.floor(rng() * 11);
  const strokeWidth =
    primitiveId === 'meter'
      ? Math.round((2.5 + rng() * 6.5) * 10) / 10
      : Math.round((1.2 + rng() * 2.4) * 10) / 10;

  return {
    kind: 'primitive',
    primitiveId,
    ink,
    accentInk,
    variant,
    count,
    strokeWidth,
    direction,
    filled: primitiveId === 'circles' && rng() < 0.35,
    caption: '',
  };
}

/**
 * Remixes cell styles, structural primitives, plate backdrops, and aspect-aware typography
 * treatments across the tree while preserving all user text and uploaded plate images.
 */
export function randomizeCellContents(
  root: GridNode,
  width: number,
  height: number,
  outerMargin: number,
  gutter: number,
  rng: () => number
): GridNode {
  const { cells } = computeLayout(root, width, height, outerMargin, gutter);
  const rectById = new Map<string, Rect>(cells.map((c) => [c.cell.id, c.rect]));

  // Keep ink/spot inversions tasteful (at most ~25% of cells inverted)
  let accentSlots = Math.max(1, Math.floor(cells.length * 0.28));

  const mapNode = (node: GridNode): GridNode => {
    if (node.kind === 'split') {
      return { ...node, a: mapNode(node.a), b: mapNode(node.b) };
    }
    const rect = rectById.get(node.id) ?? { x: 0, y: 0, w: 300, h: 300 };
    const aspect = rect.w / Math.max(1, rect.h);

    let nextBg: ColorRole = 'paper';
    if (accentSlots > 0 && rng() < 0.26) {
      nextBg = rng() < 0.58 ? 'ink' : 'spot';
      accentSlots--;
    }

    const c = node.content;

    if (c.kind === 'plate') {
      const plateBg: ColorRole = nextBg === 'ink' ? 'paper' : nextBg;
      return {
        ...node,
        bg: plateBg,
        content: {
          ...c,
          backdrop: pick(BACKDROP_POOL, rng),
        },
      };
    }

    if (c.kind === 'primitive') {
      const prim = makeRandomPrimitive(rect, nextBg, rng);
      return {
        ...node,
        bg: nextBg,
        pad: prim.primitiveId === 'circles' || prim.primitiveId === 'meter' ? 12 : rng() < 0.3 ? 8 : 0,
        content: prim,
      };
    }

    if (c.kind === 'solid') {
      if (rng() < 0.65) {
        const prim = makeRandomPrimitive(rect, nextBg, rng);
        return {
          ...node,
          bg: nextBg,
          pad: prim.primitiveId === 'circles' || prim.primitiveId === 'meter' ? 12 : 0,
          content: prim,
        };
      }
      return {
        ...node,
        bg: rng() < 0.5 ? 'spot' : 'ink',
        content: { kind: 'solid' },
      };
    }

    // TYPE cell: preserve user's exact text, remix flow mode/alignment/contrast to fit new cell aspect!
    const text = c.text.trim();
    const isShortDisplay = !text.includes('\n') && text.length <= 24;
    const ink: ColorRole = nextBg === 'ink' ? 'paper' : nextBg === 'spot' ? 'ink' : rng() < 0.15 ? 'spot' : 'ink';

    let mode: TypeContent['mode'] = c.mode;
    let echoCount = 1;
    let outlineOnly = false;

    if (aspect < 0.42 && isShortDisplay) {
      mode = 'rotated-90';
      echoCount = rng() < 0.45 ? 1 + Math.floor(rng() * 3) : 1;
    } else if (isShortDisplay && (aspect > 1.5 || rng() < 0.45)) {
      mode = 'fit-display';
      echoCount = rng() < 0.25 ? 2 : 1;
      outlineOnly = echoCount === 1 && rng() < 0.18;
    } else if (text.length > 48 && rng() < 0.45) {
      mode = 'justified';
    } else {
      mode = rng() < 0.2 ? 'colophon' : 'standard';
    }

    const align = pick(['left', 'center', 'right'] as const, rng);
    const valign = pick(['top', 'middle', 'bottom'] as const, rng);

    return {
      ...node,
      bg: nextBg,
      content: {
        ...c,
        mode,
        ink,
        align,
        valign,
        echoCount,
        outlineOnly,
      },
    };
  };

  return mapNode(root);
}
