import { downloadBlob, downloadTextFile } from 'brutalbench/io';
import { listCells } from '../grid/tree';
import { buildEmbeddedFontCss } from '../engine/fonts';
import type { TesselDocument } from '../types';
import { buildTesselSvg } from './renderer';

function collectUsedFontFamilies(doc: TesselDocument): string[] {
  return listCells(doc.root)
    .filter((c) => c.content.kind === 'type')
    .map((c) => (c.content.kind === 'type' ? c.content.fontFamily : ''));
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

export function exportTesselSvg(
  doc: TesselDocument,
  opts?: { embedCustomFonts?: boolean; usePhysicalUnits?: boolean }
): void {
  const embeddedFontCss = opts?.embedCustomFonts
    ? buildEmbeddedFontCss(collectUsedFontFamilies(doc))
    : '';
  const { svg } = buildTesselSvg(doc, {
    embeddedFontCss,
    usePhysicalUnits: opts?.usePhysicalUnits ?? true,
    forExport: true,
  });
  downloadTextFile(`tesselator-${doc.skeletonId}.svg`, svg, 'image/svg+xml;charset=utf-8');
}

export async function exportTesselPng(doc: TesselDocument, scale: number): Promise<void> {
  const embeddedFontCss = buildEmbeddedFontCss(collectUsedFontFamilies(doc));
  const { svg, width, height } = buildTesselSvg(doc, {
    embeddedFontCss,
    usePhysicalUnits: false,
    forExport: true,
  });
  const blob = await renderSvgStringToPngBlob(svg, width, height, scale);
  downloadBlob(`tesselator-${doc.skeletonId}-${scale}x.png`, blob);
}

export async function renderPosterPreviewBlobForBench(doc: TesselDocument): Promise<Blob> {
  const embeddedFontCss = buildEmbeddedFontCss(collectUsedFontFamilies(doc));
  const { svg, width, height } = buildTesselSvg(doc, {
    embeddedFontCss,
    usePhysicalUnits: false,
    forExport: true,
  });
  return renderSvgStringToPngBlob(svg, width, height, 1.35);
}
