import type {
  ColorRole,
  InlineGlyphId,
  PlateBackdropId,
  PrimitiveContent,
  Rect,
} from '../types';

export interface ResolvedColors {
  paper: string;
  ink: string;
  spot: string;
}

export function resolveColor(role: ColorRole, colors: ResolvedColors): string {
  if (role === 'paper') return colors.paper;
  if (role === 'spot') return colors.spot;
  return colors.ink;
}

function f(n: number): string {
  const r = Math.round(n * 10) / 10;
  return r === 0 ? '0' : String(r);
}

function escapeXml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Pure-math SVG generators for TESSELATOR's 6 lean structural grid primitives:
 * stripes, x-cross, circles, checker, hatch, meter.
 */
export function renderStructuralPrimitive(
  prim: PrimitiveContent,
  rect: Rect,
  colors: ResolvedColors,
  uid: string
): string {
  const { x, y, w, h } = rect;
  const ink = resolveColor(prim.ink, colors);
  const accent = resolveColor(prim.accentInk, colors);
  const sw = Math.max(0.75, Math.min(14, prim.strokeWidth));
  const count = Math.max(2, Math.min(48, Math.round(prim.count)));

  if (prim.primitiveId === 'stripes') {
    const out: string[] = [];
    if (prim.variant === 1) {
      // Barcode / piano-bar vertical or horizontal rhythm
      for (let i = 0; i < count; i++) {
        const weight = ((i * 7 + 3) % 5) / 5;
        if (prim.direction === 'v') {
          const step = w / count;
          const bw = Math.max(1, step * (0.22 + weight * 0.62));
          out.push(`<rect x="${f(x + i * step)}" y="${f(y)}" width="${f(bw)}" height="${f(h)}" fill="${ink}"/>`);
        } else {
          const step = h / count;
          const bh = Math.max(1, step * (0.22 + weight * 0.62));
          out.push(`<rect x="${f(x)}" y="${f(y + i * step)}" width="${f(w)}" height="${f(bh)}" fill="${ink}"/>`);
        }
      }
    } else {
      // Variant 0: Progressive hairline-to-heavy ramp; Variant 2: Reverse (heavy-to-hairline)
      const reverse = prim.variant === 2;
      for (let i = 0; i < count; i++) {
        const t = reverse ? (count - 0.5 - i) / count : (i + 0.5) / count;
        const duty = Math.max(0.08, Math.min(0.88, Math.pow(t, 1.35) * 0.84 + 0.06));
        if (prim.direction === 'h') {
          const step = h / count;
          const bh = step * duty;
          out.push(`<rect x="${f(x)}" y="${f(y + i * step)}" width="${f(w)}" height="${f(bh)}" fill="${ink}"/>`);
        } else {
          const step = w / count;
          const bw = step * duty;
          out.push(`<rect x="${f(x + i * step)}" y="${f(y)}" width="${f(bw)}" height="${f(h)}" fill="${ink}"/>`);
        }
      }
    }
    return out.join('');
  }

  if (prim.primitiveId === 'x-cross') {
    const lines = `
      <line x1="${f(x)}" y1="${f(y)}" x2="${f(x + w)}" y2="${f(y + h)}" stroke="${ink}" stroke-width="${f(sw)}"/>
      <line x1="${f(x + w)}" y1="${f(y)}" x2="${f(x)}" y2="${f(y + h)}" stroke="${ink}" stroke-width="${f(sw)}"/>
    `;
    if (!prim.caption?.trim()) return lines;
    const capLines = prim.caption.trim().split('\n');
    const fs = Math.max(9, Math.min(15, w * 0.055));
    const cx = x + w * 0.5;
    const baseY = y + h - 12 - (capLines.length - 1) * (fs * 1.25);
    const r = Math.max(9, fs * 0.95);
    const arrowY = baseY - r * 1.85;
    return `
      ${lines}
      <g>
        <circle cx="${f(cx)}" cy="${f(arrowY)}" r="${f(r)}" fill="none" stroke="${ink}" stroke-width="${f(Math.max(1.2, sw * 0.8))}"/>
        <path d="M${f(cx)} ${f(arrowY - r * 0.45)}V${f(arrowY + r * 0.42)}M${f(cx - r * 0.34)} ${f(arrowY + r * 0.12)}L${f(cx)} ${f(arrowY + r * 0.45)}L${f(cx + r * 0.34)} ${f(arrowY + r * 0.12)}" fill="none" stroke="${ink}" stroke-width="${f(Math.max(1.2, sw * 0.8))}"/>
        ${capLines
          .map(
            (ln, i) =>
              `<text x="${f(cx)}" y="${f(baseY + i * fs * 1.25)}" text-anchor="middle" fill="${ink}" font-family="'IBM Plex Mono', monospace" font-size="${f(fs)}" font-weight="600" letter-spacing="0.4">${escapeXml(ln.toUpperCase())}</text>`
          )
          .join('')}
      </g>
    `;
  }

  if (prim.primitiveId === 'circles') {
    const n = Math.max(1, Math.min(12, count));
    const out: string[] = [];
    const fillAttr = prim.filled ? ink : 'none';
    if (prim.variant === 1) {
      // Overlapping ring trail (((()))) like EYES ON THE FUTURE
      const r = Math.min(h * 0.42, w / (2 + n * 0.42));
      const span = Math.max(0, w - r * 2.4);
      const startX = x + (w - span) * 0.5;
      const cy = y + h * 0.5;
      for (let i = 0; i < n; i++) {
        const cx = n === 1 ? x + w * 0.5 : startX + (span * i) / (n - 1);
        out.push(
          `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(r)}" fill="${fillAttr}" stroke="${ink}" stroke-width="${f(sw)}"/>`
        );
      }
    } else {
      // Stacked circles (○ ○ ○) vertical or horizontal
      const vertical = prim.direction === 'v' || h > w * 1.2;
      if (vertical) {
        const step = h / n;
        const r = Math.min(w * 0.44, step * 0.45);
        for (let i = 0; i < n; i++) {
          out.push(
            `<circle cx="${f(x + w * 0.5)}" cy="${f(y + step * (i + 0.5))}" r="${f(r)}" fill="${fillAttr}" stroke="${ink}" stroke-width="${f(sw)}"/>`
          );
        }
      } else {
        const step = w / n;
        const r = Math.min(h * 0.44, step * 0.45);
        for (let i = 0; i < n; i++) {
          out.push(
            `<circle cx="${f(x + step * (i + 0.5))}" cy="${f(y + h * 0.5)}" r="${f(r)}" fill="${fillAttr}" stroke="${ink}" stroke-width="${f(sw)}"/>`
          );
        }
      }
    }
    return out.join('');
  }

  if (prim.primitiveId === 'checker') {
    const out: string[] = [];
    if (prim.variant === 1) {
      // + / × technical symbol matrix
      const cols = Math.max(2, Math.min(10, count));
      const rows = Math.max(2, Math.round((cols * h) / Math.max(1, w)));
      const cw = w / cols;
      const ch = h / rows;
      const arm = Math.min(cw, ch) * 0.24;
      const d: string[] = [];
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const cx = x + (c + 0.5) * cw;
          const cy = y + (r + 0.5) * ch;
          d.push(`M${f(cx - arm)} ${f(cy)}H${f(cx + arm)}M${f(cx)} ${f(cy - arm)}V${f(cy + arm)}`);
        }
      }
      return `<path d="${d.join(' ')}" stroke="${ink}" stroke-width="${f(Math.max(1.2, sw * 0.85))}"/>`;
    }
    if (prim.variant === 2) {
      // Synthetic brutalist data-matrix / QR stamp (ELECTRIC / EPICUREANISM)
      const n = Math.max(5, Math.min(13, count | 1));
      const side = Math.min(w, h);
      const ox = x + (w - side) * 0.5;
      const oy = y + (h - side) * 0.5;
      const cell = side / n;
      for (let r = 0; r < n; r++) {
        for (let c = 0; c < n; c++) {
          const isBorder = r === 0 || c === 0 || r === n - 1 || c === n - 1;
          const hash = ((r * 31 + c * 17 + r * c * 13) ^ (n * 7)) % 5;
          const on = isBorder ? (r + c) % 2 === 0 || r === 0 || c === 0 : hash < 2;
          if (on) {
            out.push(
              `<rect x="${f(ox + c * cell)}" y="${f(oy + r * cell)}" width="${f(cell + 0.3)}" height="${f(cell + 0.3)}" fill="${ink}"/>`
            );
          }
        }
      }
      return out.join('');
    }
    // Variant 0: Classic checkerboard
    const cols = Math.max(2, Math.min(16, count));
    const rows = Math.max(2, Math.round((cols * h) / Math.max(1, w)));
    const cw = w / cols;
    const ch = h / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if ((r + c) % 2 === 0) {
          out.push(
            `<rect x="${f(x + c * cw)}" y="${f(y + r * ch)}" width="${f(cw + 0.3)}" height="${f(ch + 0.3)}" fill="${ink}"/>`
          );
        }
      }
    }
    return out.join('');
  }

  if (prim.primitiveId === 'hatch') {
    const clipId = `hatch-clip-${uid}`;
    const diag = Math.hypot(w, h);
    const step = diag / Math.max(3, count);
    const lines: string[] = [];
    for (let d = -diag; d <= diag * 2; d += step) {
      if (prim.variant === 1) {
        // Bold //// hazard slashes
        lines.push(`M${f(x + d)} ${f(y)}L${f(x + d - h)} ${f(y + h)}`);
      } else if (prim.variant === 2) {
        // Cross-hatch: intersecting \\\\ and //// crosses
        lines.push(`M${f(x + d)} ${f(y)}L${f(x + d + h)} ${f(y + h)}`);
        lines.push(`M${f(x + d)} ${f(y)}L${f(x + d - h)} ${f(y + h)}`);
      } else {
        lines.push(`M${f(x + d)} ${f(y)}L${f(x + d + h)} ${f(y + h)}`);
      }
    }
    return `<defs><clipPath id="${clipId}"><rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}"/></clipPath></defs>
      <path d="${lines.join(' ')}" clip-path="url(#${clipId})" stroke="${ink}" stroke-width="${f(sw)}"/>`;
  }

  // meter — strokeWidth (0..10) controls bar fill level (0%..100%)
  const fillRatio = Math.max(0, Math.min(1, prim.strokeWidth / 10));
  if (prim.variant === 1) {
    // V2: Smooth 2-tone gradient bar filled to fillRatio
    const gradId = `meter-grad-${uid}`;
    const dirAttrs =
      prim.direction === 'v' ? 'x1="0" y1="0" x2="0" y2="1"' : 'x1="0" y1="0" x2="1" y2="0"';
    const fw = prim.direction === 'v' ? w : w * fillRatio;
    const fh = prim.direction === 'v' ? h * fillRatio : h;
    return `<defs><linearGradient id="${gradId}" ${dirAttrs}>
        <stop offset="0%" stop-color="${accent}"/>
        <stop offset="100%" stop-color="${ink}"/>
      </linearGradient></defs>
      <rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" fill="none" stroke="${accent}" stroke-width="1"/>
      <rect x="${f(x)}" y="${f(y)}" width="${f(fw)}" height="${f(fh)}" fill="url(#${gradId})"/>`;
  }
  if (prim.variant === 2) {
    // V3: Continuous bar filled to exact fillRatio with calibrated tick dividers
    const segs = Math.max(2, Math.min(24, count));
    const fw = prim.direction === 'v' ? w : w * fillRatio;
    const fh = prim.direction === 'v' ? h * fillRatio : h;
    const ticks: string[] = [];
    for (let i = 1; i < segs; i++) {
      if (prim.direction === 'v') {
        const ty = y + (h * i) / segs;
        ticks.push(`<line x1="${f(x)}" y1="${f(ty)}" x2="${f(x + w)}" y2="${f(ty)}" stroke="${accent}" stroke-width="1"/>`);
      } else {
        const tx = x + (w * i) / segs;
        ticks.push(`<line x1="${f(tx)}" y1="${f(y)}" x2="${f(tx)}" y2="${f(y + h)}" stroke="${accent}" stroke-width="1"/>`);
      }
    }
    return `
      <rect x="${f(x)}" y="${f(y)}" width="${f(fw)}" height="${f(fh)}" fill="${ink}"/>
      ${ticks.join('')}
      <rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" fill="none" stroke="${accent}" stroke-width="1.2"/>`;
  }
  // V1: Segmented progress/index bar filled proportionally to fillRatio
  const segs = Math.max(2, Math.min(24, count));
  const activeCount = Math.round(segs * fillRatio);
  const out: string[] = [];
  for (let i = 0; i < segs; i++) {
    const isActive = i < activeCount;
    if (prim.direction === 'v') {
      const sh = h / segs;
      out.push(
        `<rect x="${f(x)}" y="${f(y + i * sh)}" width="${f(w)}" height="${f(sh)}" fill="${isActive ? ink : 'none'}" stroke="${accent}" stroke-width="1"/>`
      );
    } else {
      const swStep = w / segs;
      out.push(
        `<rect x="${f(x + i * swStep)}" y="${f(y)}" width="${f(swStep)}" height="${f(h)}" fill="${isActive ? ink : 'none'}" stroke="${accent}" stroke-width="1"/>`
      );
    }
  }
  return out.join('');
}

/** Optional geometric backdrops sitting cleanly behind a PLATE cell (zero floating boxes). */
export function renderPlateBackdrop(
  backdrop: PlateBackdropId,
  rect: Rect,
  inkColor: string,
  uid: string
): string {
  if (backdrop === 'none') return '';
  const { x, y, w, h } = rect;
  const clipId = `pb-clip-${uid}`;
  const shapes: string[] = [];

  if (backdrop === 'square-grid') {
    const step = Math.max(18, Math.round(Math.min(w, h) / 14));
    const d: string[] = [];
    for (let gx = x; gx <= x + w; gx += step) d.push(`M${f(gx)} ${f(y)}V${f(y + h)}`);
    for (let gy = y; gy <= y + h; gy += step) d.push(`M${f(x)} ${f(gy)}H${f(x + w)}`);
    shapes.push(`<path d="${d.join(' ')}" stroke="${inkColor}" stroke-width="1" stroke-opacity="0.55"/>`);
  } else if (backdrop === 'concentric-rings') {
    const cx = x + w * 0.5;
    const cy = y + h * 0.5;
    const maxR = Math.hypot(w, h) * 0.52;
    const rings = 14;
    for (let i = 1; i <= rings; i++) {
      shapes.push(
        `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f((maxR * i) / rings)}" fill="none" stroke="${inkColor}" stroke-width="1.2" stroke-opacity="0.55"/>`
      );
    }
  } else if (backdrop === 'diagonal-hatch') {
    const diag = Math.hypot(w, h);
    const step = 16;
    const d: string[] = [];
    for (let offset = -diag; offset <= diag * 2; offset += step) {
      d.push(`M${f(x + offset)} ${f(y)}L${f(x + offset - h)} ${f(y + h)}`);
    }
    shapes.push(`<path d="${d.join(' ')}" stroke="${inkColor}" stroke-width="1" stroke-opacity="0.4"/>`);
  }

  return `<defs><clipPath id="${clipId}"><rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}"/></clipPath></defs>
    <g clip-path="url(#${clipId})">${shapes.join('')}</g>`;
}

/** Crisp inline vector glyphs for TYPE cells (colophon arrows, 4-point star rules). */
export function renderInlineGlyph(
  glyph: InlineGlyphId,
  cx: number,
  cy: number,
  size: number,
  color: string
): string {
  if (glyph === 'none') return '';
  const r = size * 0.5;
  if (glyph === 'arrow-right') {
    return `<path d="M${f(cx - r)} ${f(cy)}H${f(cx + r * 0.85)}M${f(cx + r * 0.2)} ${f(cy - r * 0.55)}L${f(cx + r * 0.9)} ${f(cy)}L${f(cx + r * 0.2)} ${f(cy + r * 0.55)}" fill="none" stroke="${color}" stroke-width="${f(Math.max(1.5, size * 0.14))}"/>`;
  }
  if (glyph === 'arrow-down') {
    return `<path d="M${f(cx)} ${f(cy - r)}V${f(cy + r * 0.85)}M${f(cx - r * 0.55)} ${f(cy + r * 0.2)}L${f(cx)} ${f(cy + r * 0.9)}L${f(cx + r * 0.55)} ${f(cy + r * 0.2)}" fill="none" stroke="${color}" stroke-width="${f(Math.max(1.5, size * 0.14))}"/>`;
  }
  if (glyph === 'circle-down') {
    return `<g><circle cx="${f(cx)}" cy="${f(cy)}" r="${f(r)}" fill="none" stroke="${color}" stroke-width="1.5"/>
      <path d="M${f(cx)} ${f(cy - r * 0.45)}V${f(cy + r * 0.42)}M${f(cx - r * 0.34)} ${f(cy + r * 0.12)}L${f(cx)} ${f(cy + r * 0.45)}L${f(cx + r * 0.34)} ${f(cy + r * 0.12)}" fill="none" stroke="${color}" stroke-width="1.5"/></g>`;
  }
  if (glyph === 'star-4' || glyph === 'star-rule') {
    const star = (sx: number, sy: number, sr: number) =>
      `<path d="M${f(sx)} ${f(sy - sr)}Q${f(sx)} ${f(sy)} ${f(sx + sr)} ${f(sy)}Q${f(sx)} ${f(sy)} ${f(sx)} ${f(sy + sr)}Q${f(sx)} ${f(sy)} ${f(sx - sr)} ${f(sy)}Q${f(sx)} ${f(sy)} ${f(sx)} ${f(sy - sr)}Z" fill="${color}"/>`;
    if (glyph === 'star-4') return star(cx, cy, r);
    return `${star(cx - r * 2.2, cy, r * 0.85)}<line x1="${f(cx - r * 1.4)}" y1="${f(cy)}" x2="${f(cx + r * 1.4)}" y2="${f(cy)}" stroke="${color}" stroke-width="1.8"/>${star(cx + r * 2.2, cy, r * 0.85)}`;
  }
  return '';
}
