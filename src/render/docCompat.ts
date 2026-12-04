import { paletteFromJson } from 'brutalbench/palettes';
import type { CustomPaletteOverride, TesselDocument } from '../types';

/**
 * Brings a stored or loaded project up to the current shape. Projects from before
 * palette v2 kept custom colors as `customColors`; those become an inline duotone
 * (ink over paper, spot as its spot ink), which renders exactly as before.
 */
export function normalizeTesselDoc(input: TesselDocument): TesselDocument {
  const raw = input as TesselDocument & { customColors?: CustomPaletteOverride; palette?: unknown };
  const { customColors, ...rest } = raw;
  let palette: TesselDocument['palette'] = null;
  if (raw.palette && typeof raw.palette === 'object') {
    palette = paletteFromJson(JSON.stringify(raw.palette));
  } else if (customColors?.enabled) {
    palette = {
      name: 'CUSTOM',
      family: 'custom',
      ground: customColors.paper,
      ramp: [{ color: customColors.ink }, { color: customColors.paper }],
      spots: [customColors.spot],
    };
  }
  return { ...rest, palette };
}
