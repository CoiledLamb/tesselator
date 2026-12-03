import bookDragonUrl from '../assets/book-dragon.png';
import gigFieldUrl from '../assets/gig-field.png';
import sleeveWaveformUrl from '../assets/sleeve-waveform.png';
import zineEclipseUrl from '../assets/zine-eclipse.jpg';
import type {
  PlateContent,
  PrimitiveContent,
  SkeletonId,
  TesselDocument,
  TypeContent,
} from '../types';
import { createLeafCell, createSplitNode } from './tree';

export interface SkeletonMeta {
  id: SkeletonId;
  code: string;
  shortName: string;
  tagline: string;
}

export const SKELETON_LIST: SkeletonMeta[] = [
  {
    id: 'gig-poster',
    code: '01',
    shortName: 'GIG POSTER',
    tagline: '11×17 tabloid concert & event flyer grid with display banner, lineup & art plate',
  },
  {
    id: 'zine',
    code: '02',
    shortName: 'A5 ZINE',
    tagline: '148×210mm independent zine cover with issue header, vertical rail & colophon',
  },
  {
    id: 'sleeve',
    code: '03',
    shortName: '12" SLEEVE',
    tagline: '1:1 square vinyl & album sleeve with spine rail, hero plate & tracklist block',
  },
  {
    id: 'book',
    code: '04',
    shortName: 'BOOK COVER',
    tagline: '5×8 paperback monograph layout with guttered title, spot plate & synopsis footer',
  },
  {
    id: 'blank',
    code: '05',
    shortName: 'BLANK',
    tagline: 'Single open 4:5 cell ready for freehand H / V recursive splitting',
  },
];

const MONO = "'IBM Plex Mono', ui-monospace, monospace";
const SANS = "'Inter', 'Helvetica Neue', Arial, sans-serif";
const SPACE = "'Space Grotesk', sans-serif";

export function defaultType(partial?: Partial<TypeContent>): TypeContent {
  return {
    kind: 'type',
    text: 'HEADLINE',
    mode: 'standard',
    fontFamily: SANS,
    sizePct: 4.5,
    weight: 800,
    italic: false,
    uppercase: true,
    trackingEm: 0,
    lineHeight: 1.05,
    align: 'left',
    valign: 'top',
    ink: 'ink',
    outlineOnly: false,
    echoCount: 1,
    glyph: 'none',
    ...partial,
  };
}

export function defaultPrimitive(partial?: Partial<PrimitiveContent>): PrimitiveContent {
  return {
    kind: 'primitive',
    primitiveId: 'stripes',
    ink: 'ink',
    accentInk: 'spot',
    variant: 0,
    count: 10,
    strokeWidth: 2,
    direction: 'h',
    filled: false,
    caption: '',
    ...partial,
  };
}

export function defaultPlate(partial?: Partial<PlateContent>): PlateContent {
  return {
    kind: 'plate',
    label: 'DROP PLATE OR PULL FROM BRUTALBENCH',
    src: '',
    fit: 'contain',
    zoom: 1,
    panX: 0,
    panY: 0,
    flipX: false,
    invert: false,
    multiplyKnockout: true,
    backdrop: 'none',
    cornerBadge: '',
    ...partial,
  };
}

export function createSkeletonDocument(id: SkeletonId): TesselDocument {
  if (id === 'gig-poster') {
    // 01 GIG POSTER — 11×17 tabloid concert / show flyer
    const topMetaL = createLeafCell({
      id: 'gig-meta-l',
      pad: 14,
      content: defaultType({
        text: 'COILED LAMB PRESENTS // SHOW NO. 04',
        mode: 'standard',
        fontFamily: MONO,
        sizePct: 2.0,
        weight: 600,
        trackingEm: 0.06,
        align: 'left',
        valign: 'middle',
      }),
    });
    const topMetaR = createLeafCell({
      id: 'gig-meta-r',
      pad: 14,
      content: defaultType({
        text: 'FRI · OCT 24 · DOORS 20:00',
        mode: 'standard',
        fontFamily: MONO,
        sizePct: 2.0,
        weight: 600,
        trackingEm: 0.06,
        align: 'right',
        valign: 'middle',
      }),
    });
    const topBar = createSplitNode('v', 0.58, topMetaL, topMetaR, true, 'sp-gig-top');

    const titleBand = createLeafCell({
      id: 'gig-title',
      pad: 16,
      content: defaultType({
        text: 'STATIC FIELD',
        mode: 'fit-display',
        fontFamily: SPACE,
        weight: 800,
        trackingEm: -0.02,
        align: 'center',
        valign: 'middle',
      }),
    });

    const heroPlate = createLeafCell({
      id: 'gig-hero-plate',
      pad: 14,
      content: defaultPlate({
        label: 'DIPOLE STATIC FIELD',
        src: gigFieldUrl,
        fit: 'cover',
        multiplyKnockout: false,
        backdrop: 'none',
      }),
    });

    const lineup = createLeafCell({
      id: 'gig-lineup',
      pad: 16,
      content: defaultType({
        text: 'WITH SPECIAL GUESTS\n\nGLASS HARBOR\nWIRE CHOIR\nTAPE DECAY',
        mode: 'standard',
        fontFamily: MONO,
        sizePct: 2.35,
        weight: 600,
        lineHeight: 1.48,
        align: 'left',
        valign: 'top',
      }),
    });

    const accentStripes = createLeafCell({
      id: 'gig-stripes',
      pad: 0,
      content: defaultPrimitive({
        primitiveId: 'stripes',
        count: 10,
        variant: 0,
        direction: 'h',
      }),
    });

    const rightRail = createSplitNode('h', 0.68, lineup, accentStripes, true, 'sp-gig-right');
    const midBand = createSplitNode('v', 0.65, heroPlate, rightRail, true, 'sp-gig-mid');

    const venueInfo = createLeafCell({
      id: 'gig-venue',
      pad: 16,
      content: defaultType({
        text: 'THE BOILER ROOM — 412 CANAL ST.\nALL AGES · $12 ADV / $15 DOOR',
        mode: 'standard',
        fontFamily: MONO,
        sizePct: 2.2,
        weight: 600,
        lineHeight: 1.42,
        align: 'left',
        valign: 'middle',
      }),
    });

    const ticketBox = createLeafCell({
      id: 'gig-ticket-box',
      pad: 0,
      content: defaultPrimitive({
        primitiveId: 'x-cross',
        strokeWidth: 1.5,
        caption: 'TICKETS AT DOOR',
      }),
    });

    const footBand = createSplitNode('v', 0.72, venueInfo, ticketBox, true, 'sp-gig-foot');

    const bodyAndFoot = createSplitNode('h', 0.82, midBand, footBand, true, 'sp-gig-lower');
    const titleAndLower = createSplitNode('h', 0.2, titleBand, bodyAndFoot, true, 'sp-gig-body');
    const root = createSplitNode('h', 0.06, topBar, titleAndLower, true, 'sp-gig-root');

    return {
      v: 1,
      skeletonId: 'gig-poster',
      formatId: '11x17',
      customWidth: 880,
      customHeight: 1360,
      paletteId: 'paper-ink',
      invertPalette: false,
      customColors: { enabled: false, paper: '#EBE7DF', ink: '#0D0D0C', spot: '#35A8A1' },
      outerMargin: 24,
      gutter: 0,
      ruleWidth: 1.5,
      outerFrame: true,
      showCropMarks: false,
      root,
    };
  }

  if (id === 'zine') {
    // 02 A5 ZINE — 148×210mm independent zine / chapbook cover
    const issueL = createLeafCell({
      id: 'z-issue-l',
      pad: 12,
      content: defaultType({
        text: 'ISSUE NO. 04',
        mode: 'standard',
        fontFamily: MONO,
        sizePct: 2.1,
        weight: 700,
        trackingEm: 0.08,
        valign: 'middle',
      }),
    });
    const issueR = createLeafCell({
      id: 'z-issue-r',
      pad: 12,
      content: defaultType({
        text: 'AUTUMN · 32 PP · RISOGRAPH',
        mode: 'standard',
        fontFamily: MONO,
        sizePct: 1.9,
        weight: 500,
        trackingEm: 0.06,
        align: 'right',
        valign: 'middle',
      }),
    });
    const issueBar = createSplitNode('v', 0.42, issueL, issueR, true, 'sp-z-top');

    const zineTitle = createLeafCell({
      id: 'z-title',
      pad: 16,
      content: defaultType({
        text: 'COLD TYPE',
        mode: 'fit-display',
        fontFamily: SANS,
        weight: 900,
        trackingEm: -0.02,
        align: 'left',
        valign: 'middle',
      }),
    });

    const sideRail = createLeafCell({
      id: 'z-rail',
      pad: 8,
      content: defaultType({
        text: 'SMALL-RUN PRINTED MATTER',
        mode: 'rotated-90',
        fontFamily: MONO,
        sizePct: 2.3,
        weight: 700,
        trackingEm: 0.14,
        echoCount: 1,
      }),
    });

    const coverPlate = createLeafCell({
      id: 'z-hero-plate',
      pad: 14,
      content: defaultPlate({
        label: 'SOLAR ECLIPSE ENGRAVING',
        src: zineEclipseUrl,
        fit: 'cover',
        multiplyKnockout: true,
        cornerBadge: '04',
      }),
    });

    const midRow = createSplitNode('v', 0.13, sideRail, coverPlate, true, 'sp-z-mid');

    const blurb = createLeafCell({
      id: 'z-blurb',
      pad: 14,
      content: defaultType({
        text: 'FIELD NOTES ON MECHANICAL REPRODUCTION, PAPER GRAIN, MODULAR PROPORTION AND FOUND EPHEMERA.',
        mode: 'justified',
        fontFamily: MONO,
        sizePct: 1.95,
        weight: 500,
        lineHeight: 1.42,
        valign: 'middle',
      }),
    });

    const colophon = createLeafCell({
      id: 'z-colophon',
      pad: 14,
      content: defaultType({
        text: 'COILED LAMB PRESS\nEDITION OF 100\nPRINTED BY HAND',
        mode: 'colophon',
        fontFamily: MONO,
        sizePct: 1.8,
        weight: 600,
        lineHeight: 1.45,
        align: 'right',
        valign: 'middle',
      }),
    });

    const footRow = createSplitNode('v', 0.68, blurb, colophon, true, 'sp-z-foot');

    const lower = createSplitNode('h', 0.78, midRow, footRow, true, 'sp-z-lower');
    const body = createSplitNode('h', 0.2, zineTitle, lower, true, 'sp-z-body');
    const root = createSplitNode('h', 0.07, issueBar, body, true, 'sp-z-root');

    return {
      v: 1,
      skeletonId: 'zine',
      formatId: 'A5',
      customWidth: 840,
      customHeight: 1190,
      paletteId: 'newsprint',
      invertPalette: false,
      customColors: { enabled: false, paper: '#E8E2D2', ink: '#171614', spot: '#C9442E' },
      outerMargin: 24,
      gutter: 0,
      ruleWidth: 1.5,
      outerFrame: true,
      showCropMarks: false,
      root,
    };
  }

  if (id === 'sleeve') {
    // 03 12" SLEEVE — 1:1 square vinyl / album / tape sleeve
    const spineRail = createLeafCell({
      id: 'sl-spine',
      pad: 10,
      content: defaultType({
        text: 'SIGNAL DECAY — LP 004',
        mode: 'rotated-90',
        fontFamily: SPACE,
        sizePct: 3.4,
        weight: 800,
        trackingEm: 0.08,
        echoCount: 1,
      }),
    });

    const sleevePlate = createLeafCell({
      id: 'sl-hero-plate',
      pad: 26,
      content: defaultPlate({
        label: 'DAMPED SINE WAVEFORM',
        src: sleeveWaveformUrl,
        fit: 'contain',
        multiplyKnockout: false,
        backdrop: 'square-grid',
      }),
    });

    const albumTitle = createLeafCell({
      id: 'sl-title',
      pad: 14,
      content: defaultType({
        text: 'TEST TONE',
        mode: 'fit-display',
        fontFamily: SANS,
        weight: 900,
        align: 'left',
        valign: 'middle',
      }),
    });

    const tracklist = createLeafCell({
      id: 'sl-tracks',
      pad: 14,
      content: defaultType({
        text: 'A1 CARRIER     B1 STATIC\nA2 DRIFT       B2 LOW PASS\nA3 IRON OXIDE  B3 LOCKED GROOVE',
        mode: 'standard',
        fontFamily: MONO,
        sizePct: 1.75,
        weight: 500,
        lineHeight: 1.48,
        valign: 'middle',
      }),
    });

    const botLeft = createSplitNode('h', 0.44, albumTitle, tracklist, true, 'sp-sl-bot-l');

    const meterBar = createLeafCell({
      id: 'sl-meter',
      pad: 12,
      content: defaultPrimitive({
        primitiveId: 'meter',
        count: 6,
        strokeWidth: 6.5,
        variant: 0,
        direction: 'h',
      }),
    });

    const catalog = createLeafCell({
      id: 'sl-catalog',
      pad: 14,
      content: defaultType({
        text: '33⅓ RPM · MONO\nCAT. NO. CL-004',
        mode: 'colophon',
        fontFamily: MONO,
        sizePct: 1.75,
        weight: 600,
        lineHeight: 1.45,
        align: 'right',
        valign: 'bottom',
      }),
    });

    const botRight = createSplitNode('h', 0.45, meterBar, catalog, true, 'sp-sl-bot-r');
    const bottomRow = createSplitNode('v', 0.64, botLeft, botRight, true, 'sp-sl-bot');
    const rightMain = createSplitNode('h', 0.66, sleevePlate, bottomRow, true, 'sp-sl-main');
    const root = createSplitNode('v', 0.13, spineRail, rightMain, true, 'sp-sl-root');

    return {
      v: 1,
      skeletonId: 'sleeve',
      formatId: '1:1',
      customWidth: 1000,
      customHeight: 1000,
      paletteId: 'federal-blue',
      invertPalette: false,
      customColors: { enabled: false, paper: '#EFEBE1', ink: '#15429A', spot: '#E02A3B' },
      outerMargin: 28,
      gutter: 0,
      ruleWidth: 1.5,
      outerFrame: true,
      showCropMarks: false,
      root,
    };
  }

  if (id === 'book') {
    // 04 BOOK COVER — 5×8 paperback / monograph cover
    const author = createLeafCell({
      id: 'bk-author',
      pad: 8,
      content: defaultType({
        text: 'M. VERMEER',
        mode: 'standard',
        fontFamily: SPACE,
        sizePct: 2.8,
        weight: 700,
        trackingEm: 0.06,
        align: 'left',
        valign: 'middle',
      }),
    });
    const seriesNo = createLeafCell({
      id: 'bk-series',
      pad: 8,
      content: defaultType({
        text: 'MONOGRAPH NO. 07',
        mode: 'standard',
        fontFamily: MONO,
        sizePct: 2.1,
        weight: 600,
        trackingEm: 0.08,
        align: 'right',
        valign: 'middle',
      }),
    });
    const topMeta = createSplitNode('v', 0.55, author, seriesNo, false, 'sp-bk-top');

    const title = createLeafCell({
      id: 'bk-title',
      pad: 6,
      content: defaultType({
        text: 'MODULAR\nFORMS',
        mode: 'fit-display',
        fontFamily: SANS,
        weight: 900,
        lineHeight: 0.94,
        align: 'left',
        valign: 'middle',
      }),
    });

    const plate = createLeafCell({
      id: 'bk-hero-plate',
      bg: 'spot',
      pad: 26,
      content: defaultPlate({
        label: 'HEIGHWAY DRAGON CURVE',
        src: bookDragonUrl,
        fit: 'contain',
        multiplyKnockout: false,
      }),
    });

    const note = createLeafCell({
      id: 'bk-note',
      pad: 8,
      content: defaultType({
        text: 'AN INDEX OF CELLULAR PROPORTION, PAPER ARCHITECTURE AND PRINTED MATTER.',
        mode: 'standard',
        fontFamily: MONO,
        sizePct: 2.0,
        weight: 500,
        lineHeight: 1.4,
        align: 'left',
        valign: 'middle',
      }),
    });

    const checker = createLeafCell({
      id: 'bk-checker',
      pad: 4,
      content: defaultPrimitive({
        primitiveId: 'checker',
        count: 4,
      }),
    });

    const foot = createSplitNode('v', 0.72, note, checker, false, 'sp-bk-foot');

    const lower = createSplitNode('h', 0.81, plate, foot, false, 'sp-bk-lower');
    const body = createSplitNode('h', 0.22, title, lower, false, 'sp-bk-body');
    const root = createSplitNode('h', 0.08, topMeta, body, false, 'sp-bk-root');

    return {
      v: 1,
      skeletonId: 'book',
      formatId: '5x8',
      customWidth: 750,
      customHeight: 1200,
      paletteId: 'riso-vermilion',
      invertPalette: false,
      customColors: { enabled: false, paper: '#F1EDE4', ink: '#141212', spot: '#D93829' },
      outerMargin: 28,
      gutter: 14,
      ruleWidth: 0,
      outerFrame: false,
      showCropMarks: false,
      root,
    };
  }

  // 05 BLANK — Single open 4:5 cell ready for freehand splitting
  return {
    v: 1,
    skeletonId: 'blank',
    formatId: '4:5',
    customWidth: 880,
    customHeight: 1100,
    paletteId: 'paper-ink',
    invertPalette: false,
    customColors: { enabled: false, paper: '#EBE7DF', ink: '#0D0D0C', spot: '#35A8A1' },
    outerMargin: 24,
    gutter: 0,
    ruleWidth: 1.5,
    outerFrame: true,
    showCropMarks: false,
    root: createLeafCell({
      id: 'blank-1',
      pad: 24,
      content: defaultType({
        text: 'SELECT CELL\nPRESS [H] OR [V] TO SPLIT',
        mode: 'standard',
        fontFamily: MONO,
        sizePct: 2.6,
        weight: 600,
        align: 'center',
        valign: 'middle',
      }),
    }),
  };
}
