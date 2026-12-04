import { getBenchFormat } from 'brutalbench/formats';
import { type BenchPaletteSpec, getBenchPalette, toBenchPaletteSpec } from 'brutalbench/palettes';
import { computeLayout } from '../grid/tree';
import type { ComputedCell, ComputedDivider, Rect, TesselDocument, TypeContent } from '../types';
import {
  renderInlineGlyph,
  renderPlateBackdrop,
  renderStructuralPrimitive,
  resolveColor,
  ResolvedColors,
} from './primitives';

export function getDocDimensions(doc: TesselDocument): {
  width: number;
  height: number;
  physicalWidth?: string;
  physicalHeight?: string;
} {
  if (doc.formatId === 'custom') {
    return {
      width: Math.max(320, Math.min(2400, Math.round(doc.customWidth))),
      height: Math.max(320, Math.min(2400, Math.round(doc.customHeight))),
    };
  }
  const spec = getBenchFormat(doc.formatId);
  return {
    width: spec.width,
    height: spec.height,
    physicalWidth: spec.physicalWidth,
    physicalHeight: spec.physicalHeight,
  };
}

/** The doc's palette: its inline copy when it has one, else the library / bus palette by id. */
export function resolveTesselPalette(doc: TesselDocument): BenchPaletteSpec {
  return doc.palette ? toBenchPaletteSpec({ ...doc.palette, id: doc.paletteId }) : getBenchPalette(doc.paletteId);
}

export function resolveTesselColors(doc: TesselDocument): ResolvedColors {
  const pal = resolveTesselPalette(doc);
  const paper = pal.bg ?? (pal.isLightInk ? '#0D0D0C' : '#EBE7DF');
  const ink = pal.tones[0];
  const spot = pal.spotInk ?? pal.tones[1];
  return doc.invertPalette ? { paper: ink, ink: paper, spot } : { paper, ink, spot };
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
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function wrapTextLines(text: string, maxChars: number): string[] {
  const cap = Math.max(4, maxChars);
  const out: string[] = [];
  for (const para of text.split('\n')) {
    const words = para.split(/[ \t]+/).filter(Boolean);
    if (words.length === 0) {
      out.push('');
      continue;
    }
    let cur = words[0];
    for (let i = 1; i < words.length; i++) {
      const next = `${cur} ${words[i]}`;
      if (next.length <= cap) cur = next;
      else {
        out.push(cur);
        cur = words[i];
      }
    }
    out.push(cur);
  }
  return out;
}

function renderTypeCell(
  tc: TypeContent,
  rect: Rect,
  shortEdge: number,
  colors: ResolvedColors,
  uid: string
): string {
  const raw = tc.uppercase ? tc.text.toUpperCase() : tc.text;
  if (!raw.trim()) return '';

  const color = resolveColor(tc.ink, colors);
  const clipId = `type-clip-${uid}`;
  const baseFontSize = Math.max(9, (tc.sizePct / 100) * shortEdge);
  const fontAttr = `font-family="${escapeXml(tc.fontFamily)}" font-weight="${tc.weight}" font-style="${tc.italic ? 'italic' : 'normal'}"`;

  const paintAttrs = (isEcho: boolean) =>
    isEcho || tc.outlineOnly
      ? `fill="none" stroke="${color}" stroke-width="${f(Math.max(1.2, baseFontSize * 0.032))}"`
      : `fill="${color}"`;

  let inner = '';

  if (tc.mode === 'vertical') {
    // True upright stacked columns (ideal for CJK & marginalia like Acid Lime left rail)
    const chars = Array.from(raw.replace(/\s+/g, ''));
    const fs = Math.min(baseFontSize, rect.w * 0.44);
    const stepY = fs * tc.lineHeight;
    const perCol = Math.max(1, Math.floor(rect.h / Math.max(10, stepY)));
    const colCount = Math.max(1, Math.ceil(chars.length / perCol));
    const colW = rect.w / colCount;

    const pieces: string[] = [];
    for (let i = 0; i < chars.length; i++) {
      const colIdx = Math.floor(i / perCol);
      const rowIdx = i % perCol;
      // Right-to-left traditional column order when multiple columns exist
      const cx = rect.x + rect.w - colW * (colIdx + 0.5);
      const cy = rect.y + fs * 0.9 + rowIdx * stepY;
      pieces.push(
        `<text x="${f(cx)}" y="${f(cy)}" text-anchor="middle" ${fontAttr} font-size="${f(fs)}" ${paintAttrs(false)}>${escapeXml(chars[i])}</text>`
      );
    }
    inner = pieces.join('');
  } else if (tc.mode === 'rotated-90') {
    // 90° CCW vertical display (PERSPECTIVE / ELECTRIC / CORIN), with optional outline echo stacks!
    const fs = Math.min(baseFontSize, rect.h / Math.max(2, raw.length * 0.55));
    const copies = Math.max(1, Math.min(4, Math.round(tc.echoCount)));
    const stepX = copies > 1 ? Math.min(fs * 0.88, (rect.w - fs) / (copies - 1)) : 0;
    const totalW = fs + stepX * (copies - 1);
    const startX = rect.x + (rect.w - totalW) * 0.5 + fs * 0.85;
    const cy = rect.y + rect.h * 0.5;
    const parts: string[] = [];

    for (let c = 0; c < copies; c++) {
      const isPrimary = c === copies - 1;
      const cx = startX + c * stepX;
      parts.push(
        `<text transform="translate(${f(cx)} ${f(cy)}) rotate(-90)" text-anchor="middle" ${fontAttr} font-size="${f(fs)}" letter-spacing="${f(fs * tc.trackingEm)}" ${paintAttrs(!isPrimary)}>${escapeXml(raw.replace(/\n/g, ' '))}</text>`
      );
    }
    inner = parts.join('');
  } else if (tc.mode === 'fit-display') {
    // Auto-sized wall-to-wall display lines (BRUTALISM / EYES ON / footer display)
    const lines = raw.split('\n').filter((l) => l.length > 0);
    const maxLen = Math.max(1, ...lines.map((l) => l.length));
    const isWideGlyph = /[\u3000-\u9fff]/.test(raw);
    const charFactor = isWideGlyph ? 1.02 : 0.64;
    const byW = rect.w / (maxLen * charFactor);
    const byH = rect.h / (lines.length * tc.lineHeight);
    const fs = Math.max(12, Math.min(byW, byH));
    const totalH = lines.length * fs * tc.lineHeight;
    const startY =
      tc.valign === 'bottom'
        ? rect.y + rect.h - totalH + fs * 0.9
        : tc.valign === 'middle'
          ? rect.y + (rect.h - totalH) * 0.5 + fs * 0.9
          : rect.y + fs * 0.9;

    const anchor = tc.align === 'center' ? 'middle' : tc.align === 'right' ? 'end' : 'start';
    const tx =
      tc.align === 'center'
        ? rect.x + rect.w * 0.5
        : tc.align === 'right'
          ? rect.x + rect.w
          : rect.x;

    const copies = Math.max(1, Math.min(4, Math.round(tc.echoCount)));
    const layers: string[] = [];
    for (let c = 0; c < copies; c++) {
      const isPrimary = c === copies - 1;
      const dy = (copies - 1 - c) * fs * 0.14;
      layers.push(
        lines
          .map(
            (ln, li) =>
              `<text x="${f(tx)}" y="${f(startY + li * fs * tc.lineHeight - dy)}" text-anchor="${anchor}" ${fontAttr} font-size="${f(fs)}" letter-spacing="${f(fs * tc.trackingEm)}" ${paintAttrs(!isPrimary)}>${escapeXml(ln)}</text>`
          )
          .join('')
      );
    }
    inner = layers.join('');
  } else if (tc.mode === 'justified') {
    // Hard edge-to-edge monospace / pixel wrap (Acid Lime header!)
    const approxChar = baseFontSize * 0.64;
    const lines = wrapTextLines(raw, Math.floor(rect.w / Math.max(6, approxChar)));
    const stepY = baseFontSize * tc.lineHeight;
    const totalH = lines.length * stepY;
    const startY =
      tc.valign === 'bottom'
        ? rect.y + rect.h - totalH + baseFontSize * 0.94
        : tc.valign === 'middle'
          ? rect.y + (rect.h - totalH) * 0.5 + baseFontSize * 0.94
          : rect.y + baseFontSize * 0.94;

    inner = lines
      .map((ln, li) => {
        const stretch = li < lines.length - 1 && ln.length > 6 ? ` textLength="${f(rect.w)}" lengthAdjust="spacing"` : '';
        return `<text x="${f(rect.x)}" y="${f(startY + li * stepY)}" ${fontAttr} font-size="${f(baseFontSize)}" ${paintAttrs(false)}${stretch}>${escapeXml(ln)}</text>`;
      })
      .join('');
  } else {
    // standard & colophon
    const approxChar = baseFontSize * (tc.fontFamily.includes('Mono') ? 0.62 : 0.56);
    const lines = wrapTextLines(raw, Math.floor(rect.w / Math.max(6, approxChar)));
    const stepY = baseFontSize * tc.lineHeight;
    const totalH = lines.length * stepY;
    const startY =
      tc.valign === 'bottom'
        ? rect.y + rect.h - totalH + baseFontSize * 0.94
        : tc.valign === 'middle'
          ? rect.y + (rect.h - totalH) * 0.5 + baseFontSize * 0.94
          : rect.y + baseFontSize * 0.94;

    const anchor = tc.align === 'center' ? 'middle' : tc.align === 'right' ? 'end' : 'start';
    const tx =
      tc.align === 'center'
        ? rect.x + rect.w * 0.5
        : tc.align === 'right'
          ? rect.x + rect.w
          : rect.x;

    inner = lines
      .map(
        (ln, li) =>
          `<text x="${f(tx)}" y="${f(startY + li * stepY)}" text-anchor="${anchor}" ${fontAttr} font-size="${f(baseFontSize)}" letter-spacing="${f(baseFontSize * tc.trackingEm)}" ${paintAttrs(false)}>${escapeXml(ln)}</text>`
      )
      .join('');
  }

  let glyphMarkup = '';
  if (tc.glyph && tc.glyph !== 'none') {
    const gSize = Math.max(14, Math.min(28, baseFontSize * 1.1));
    glyphMarkup = renderInlineGlyph(
      tc.glyph,
      rect.x + rect.w - gSize * 0.8,
      rect.y + rect.h - gSize * 0.7,
      gSize,
      color
    );
  }

  return `<defs><clipPath id="${clipId}"><rect x="${f(rect.x)}" y="${f(rect.y)}" width="${f(rect.w)}" height="${f(rect.h)}"/></clipPath></defs>
    <g clip-path="url(#${clipId})">${inner}${glyphMarkup}</g>`;
}

export interface BuildTesselSvgOptions {
  embeddedFontCss?: string;
  usePhysicalUnits?: boolean;
  /** Hide empty placeholder labels when exporting final artwork */
  forExport?: boolean;
}

export function buildTesselSvg(
  doc: TesselDocument,
  opts?: BuildTesselSvgOptions
): {
  svg: string;
  width: number;
  height: number;
  cells: ComputedCell[];
  dividers: ComputedDivider[];
} {
  const { width, height, physicalWidth, physicalHeight } = getDocDimensions(doc);
  const colors = resolveTesselColors(doc);
  const { cells, dividers, innerRect } = computeLayout(
    doc.root,
    width,
    height,
    doc.outerMargin,
    doc.gutter
  );
  const shortEdge = Math.min(width, height);
  const defs: string[] = [];
  const cellLayers: string[] = [];

  if (opts?.embeddedFontCss) {
    defs.push(`<style>${opts.embeddedFontCss}</style>`);
  }

  for (let i = 0; i < cells.length; i++) {
    const { cell, rect } = cells[i];
    const bgFill = resolveColor(cell.bg, colors);
    const pad = Math.max(0, Math.min(Math.min(rect.w, rect.h) * 0.35, cell.pad));
    const inner: Rect = {
      x: rect.x + pad,
      y: rect.y + pad,
      w: Math.max(4, rect.w - pad * 2),
      h: Math.max(4, rect.h - pad * 2),
    };
    const uid = `c${i}-${cell.id.replace(/[^a-zA-Z0-9_-]/g, '')}`;
    const pieces: string[] = [];

    // Cell fill
    const rx = cell.frame === 'pill' ? f(Math.min(rect.w, rect.h) * 0.28) : '0';
    pieces.push(
      `<rect x="${f(rect.x)}" y="${f(rect.y)}" width="${f(rect.w)}" height="${f(rect.h)}" rx="${rx}" fill="${bgFill}"/>`
    );

    // Cell content
    const c = cell.content;
    if (c.kind === 'type') {
      pieces.push(renderTypeCell(c, inner, shortEdge, colors, uid));
    } else if (c.kind === 'primitive') {
      pieces.push(renderStructuralPrimitive(c, inner, colors, uid));
    } else if (c.kind === 'plate') {
      const plateInk = cell.bg === 'ink' ? colors.paper : colors.ink;
      if (c.backdrop !== 'none') {
        pieces.push(renderPlateBackdrop(c.backdrop, rect, plateInk, uid));
      }
      if (c.src) {
        const clipId = `plate-clip-${uid}`;
        defs.push(
          `<clipPath id="${clipId}"><rect x="${f(inner.x)}" y="${f(inner.y)}" width="${f(inner.w)}" height="${f(inner.h)}"/></clipPath>`
        );
        const z = Math.max(0.4, Math.min(3, c.zoom));
        const dw = inner.w * z;
        const dh = inner.h * z;
        const dx = inner.x + (inner.w - dw) * 0.5 + c.panX * inner.w;
        const dy = inner.y + (inner.h - dh) * 0.5 + c.panY * inner.h;
        const par = c.fit === 'cover' ? 'xMidYMid slice' : 'xMidYMid meet';
        const groupStyle = c.multiplyKnockout ? ' style="mix-blend-mode:multiply"' : '';
        const imgStyle = c.invert ? ' style="filter:invert(1)"' : '';
        const flipTransform = c.flipX
          ? ` transform="translate(${f(inner.x * 2 + inner.w)} 0) scale(-1 1)"`
          : '';
        pieces.push(
          `<g clip-path="url(#${clipId})"${groupStyle}><image href="${escapeXml(c.src)}" x="${f(dx)}" y="${f(dy)}" width="${f(dw)}" height="${f(dh)}" preserveAspectRatio="${par}"${flipTransform}${imgStyle}/></g>`
        );
      } else if (!opts?.forExport) {
        // Subtle dashed plate drop guide on stage (excluded on export)
        const cx = inner.x + inner.w * 0.5;
        const cy = inner.y + inner.h * 0.5;
        pieces.push(
          `<rect x="${f(inner.x)}" y="${f(inner.y)}" width="${f(inner.w)}" height="${f(inner.h)}" fill="none" stroke="${plateInk}" stroke-width="1" stroke-dasharray="5 5" stroke-opacity="0.45"/>
           <text x="${f(cx)}" y="${f(cy)}" text-anchor="middle" fill="${plateInk}" fill-opacity="0.6" font-family="'IBM Plex Mono', monospace" font-size="11" font-weight="600" letter-spacing="1">${escapeXml(c.label || 'PLATE SLOT')}</text>`
        );
      }
      if (c.cornerBadge.trim()) {
        const badgeFs = Math.max(11, Math.min(22, shortEdge * 0.028));
        const padB = 8;
        const bw = Math.max(badgeFs * 2, c.cornerBadge.length * badgeFs * 0.72 + padB * 2);
        const bh = badgeFs + padB * 1.6;
        const bx = rect.x + 12;
        const by = rect.y + 12;
        const badgeInk = cell.bg === 'paper' ? colors.ink : colors.paper;
        pieces.push(
          `<g>
            <rect x="${f(bx)}" y="${f(by)}" width="${f(bw)}" height="${f(bh)}" fill="${bgFill}" stroke="${badgeInk}" stroke-width="2"/>
            <text x="${f(bx + bw * 0.5)}" y="${f(by + bh * 0.68)}" text-anchor="middle" fill="${badgeInk}" font-family="'IBM Plex Mono', monospace" font-size="${f(badgeFs)}" font-weight="800">${escapeXml(c.cornerBadge.toUpperCase())}</text>
          </g>`
        );
      }
    }

    // Per-cell frame
    if (cell.frame !== 'none') {
      const fw = cell.frame === 'heavy' ? Math.max(3, doc.ruleWidth * 2) : Math.max(1.2, doc.ruleWidth);
      const stroke = cell.bg === 'ink' ? colors.paper : colors.ink;
      pieces.push(
        `<rect x="${f(rect.x + fw * 0.5)}" y="${f(rect.y + fw * 0.5)}" width="${f(Math.max(1, rect.w - fw))}" height="${f(Math.max(1, rect.h - fw))}" rx="${rx}" fill="none" stroke="${stroke}" stroke-width="${f(fw)}"/>`
      );
    }

    cellLayers.push(`<g id="cell-${i + 1}" data-cell-id="${escapeXml(cell.id)}">${pieces.join('')}</g>`);
  }

  // Global BSP dividing hairlines
  const ruleLines: string[] = [];
  if (doc.ruleWidth > 0.05) {
    for (const d of dividers) {
      if (!d.showRule) continue;
      ruleLines.push(
        `<line x1="${f(d.x1)}" y1="${f(d.y1)}" x2="${f(d.x2)}" y2="${f(d.y2)}" stroke="${colors.ink}" stroke-width="${f(doc.ruleWidth)}"/>`
      );
    }
    if (doc.outerFrame) {
      ruleLines.push(
        `<rect x="${f(innerRect.x)}" y="${f(innerRect.y)}" width="${f(innerRect.w)}" height="${f(innerRect.h)}" fill="none" stroke="${colors.ink}" stroke-width="${f(doc.ruleWidth)}"/>`
      );
    }
  }

  // Optional print crop marks
  let cropMarkup = '';
  if (doc.showCropMarks) {
    const mk = Math.round(shortEdge * 0.026);
    const off = Math.round(shortEdge * 0.01);
    const st = `stroke="${colors.ink}" stroke-width="1" stroke-opacity="0.8"`;
    cropMarkup = `<g id="crop-marks">
      <line x1="${off}" y1="${off + mk}" x2="${off + mk}" y2="${off + mk}" ${st}/>
      <line x1="${off + mk}" y1="${off}" x2="${off + mk}" y2="${off + mk}" ${st}/>
      <line x1="${width - off}" y1="${off + mk}" x2="${width - off - mk}" y2="${off + mk}" ${st}/>
      <line x1="${width - off - mk}" y1="${off}" x2="${width - off - mk}" y2="${off + mk}" ${st}/>
      <line x1="${off}" y1="${height - off - mk}" x2="${off + mk}" y2="${height - off - mk}" ${st}/>
      <line x1="${off + mk}" y1="${height - off}" x2="${off + mk}" y2="${height - off - mk}" ${st}/>
      <line x1="${width - off}" y1="${height - off - mk}" x2="${width - off - mk}" y2="${height - off - mk}" ${st}/>
      <line x1="${width - off - mk}" y1="${height - off}" x2="${width - off - mk}" y2="${height - off - mk}" ${st}/>
    </g>`;
  }

  const wAttr = opts?.usePhysicalUnits && physicalWidth ? physicalWidth : String(width);
  const hAttr = opts?.usePhysicalUnits && physicalHeight ? physicalHeight : String(height);

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${wAttr}" height="${hAttr}">
  ${defs.length > 0 ? `<defs>${defs.join('\n')}</defs>` : ''}
  <rect width="${width}" height="${height}" fill="${colors.paper}"/>
  <g id="tessel-cells">${cellLayers.join('\n')}</g>
  <g id="tessel-rules">${ruleLines.join('\n')}</g>
  ${cropMarkup}
</svg>`;

  return { svg, width, height, cells, dividers };
}
