import { downloadBlob, downloadTextFile } from 'brutalbench/io';
import { listCells } from '../grid/tree';
import { embedBenchFontCss } from 'brutalbench/fonts';
import type { GridNode, TesselDocument } from '../types';
import { buildTesselSvg } from './renderer';

const dataUrlCache = new Map<string, string>();

const PLATE_LABEL_FAMILY = "'IBM Plex Mono', monospace";

/**
 * Every family the poster draws with, plus the text drawn in it, so
 * `embedBenchFontCss` can inline just the faces and unicode ranges the export needs.
 * Plate slot labels and corner badges are drawn in IBM Plex Mono by the renderer.
 */
function collectFontUsage(doc: TesselDocument): { families: string[]; text: string } {
  const families = new Set<string>();
  let text = '';
  for (const cell of listCells(doc.root)) {
    const c = cell.content;
    if (c.kind === 'type') {
      families.add(c.fontFamily);
      text += c.uppercase ? c.text.toUpperCase() : c.text;
    } else if (c.kind === 'primitive' && c.caption) {
      families.add(PLATE_LABEL_FAMILY);
      text += c.caption;
    } else if (c.kind === 'plate') {
      families.add(PLATE_LABEL_FAMILY);
      text += `${c.label}${c.cornerBadge.toUpperCase()}PLATE SLOT`;
    }
  }
  return { families: [...families], text: text || 'Aa0' };
}

async function srcToDataUrl(src: string): Promise<string> {
  if (!src || src.startsWith('data:')) return src;
  const cached = dataUrlCache.get(src);
  if (cached) return cached;
  try {
    const res = await fetch(src);
    const blob = await res.blob();
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });
    if (dataUrl) {
      dataUrlCache.set(src, dataUrl);
      return dataUrl;
    }
  } catch {
    // Keep original src if fetch fails
  }
  return src;
}

async function inlineNodePlates(node: GridNode): Promise<GridNode> {
  if (node.kind === 'split') {
    const [a, b] = await Promise.all([inlineNodePlates(node.a), inlineNodePlates(node.b)]);
    return { ...node, a, b };
  }
  if (node.content.kind === 'plate' && node.content.src) {
    const inlined = await srcToDataUrl(node.content.src);
    if (inlined !== node.content.src) {
      return { ...node, content: { ...node.content, src: inlined } };
    }
  }
  return node;
}

export async function inlineDocumentPlates(doc: TesselDocument): Promise<TesselDocument> {
  const root = await inlineNodePlates(doc.root);
  return { ...doc, root };
}

export async function renderSvgStringToPngBlob(
  svgString: string,
  width: number,
  height: number,
  scale: number
): Promise<Blob> {
  const outW = Math.round(width * scale);
  const outH = Math.round(height * scale);
  const svgBlob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = (err) => reject(err);
      image.src = url;
    });

    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable');
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(img, 0, 0, outW, outH);

    const pngBlob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/png')
    );
    if (!pngBlob) throw new Error('PNG encoding failed');
    return pngBlob;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function buildSelfContainedSvg(
  doc: TesselDocument,
  opts?: { embedFonts?: boolean; usePhysicalUnits?: boolean }
): Promise<{ svg: string; width: number; height: number }> {
  const inlined = await inlineDocumentPlates(doc);
  let embeddedFontCss = '';
  if (opts?.embedFonts) {
    const usage = collectFontUsage(inlined);
    embeddedFontCss = await embedBenchFontCss(usage.families, { text: usage.text });
  }
  return buildTesselSvg(inlined, {
    embeddedFontCss,
    usePhysicalUnits: opts?.usePhysicalUnits ?? true,
    forExport: true,
  });
}

export async function exportTesselSvg(
  doc: TesselDocument,
  opts?: { embedFonts?: boolean; usePhysicalUnits?: boolean }
): Promise<void> {
  const { svg } = await buildSelfContainedSvg(doc, opts);
  downloadTextFile(`tesselator-${doc.skeletonId}.svg`, svg, 'image/svg+xml;charset=utf-8');
}

export async function exportTesselPng(doc: TesselDocument, scale: number): Promise<void> {
  const { svg, width, height } = await buildSelfContainedSvg(doc, {
    embedFonts: true,
    usePhysicalUnits: false,
  });
  const blob = await renderSvgStringToPngBlob(svg, width, height, scale);
  downloadBlob(`tesselator-${doc.skeletonId}-${scale}x.png`, blob);
}

export async function renderPosterPreviewBlobForBench(doc: TesselDocument): Promise<Blob> {
  const { svg, width, height } = await buildSelfContainedSvg(doc, {
    embedFonts: true,
    usePhysicalUnits: false,
  });
  return renderSvgStringToPngBlob(svg, width, height, 1.35);
}
