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
    id: 'manifesto',
    code: '01',
    shortName: 'MANIFESTO',
    tagline: 'Acid-lime ruled cellular grid with vertical rail, stripes, X-box & plate slot',
  },
  {
    id: 'perspective',
    code: '02',
    shortName: 'PERSPECTIVE',
    tagline: 'Rotated echoed display rail, technical meter, framed cells & index footer',
  },
  {
    id: 'signal',
    code: '03',
    shortName: 'SIGNAL',
    tagline: 'Vertical rotated headline rail, hazard slashes, gradient meter & hero plate',
  },
  {
    id: 'specimen',
    code: '04',
    shortName: 'SPECIMEN',
    tagline: 'Retro paperback / bold display bands, corner-badged plate & ring trail',
  },
  {
    id: 'blank',
    code: '05',
    shortName: 'BLANK CELL',
    tagline: 'Single open cell ready for freehand H / V recursive splitting',
  },
];

const MONO = "'IBM Plex Mono', ui-monospace, monospace";
const PIXEL = "'Silkscreen', 'IBM Plex Mono', monospace";
const DOT_CJK = "'DotGothic16', 'IBM Plex Mono', monospace";
const SANS = "'Inter', 'Helvetica Neue', Arial, sans-serif";
const SPACE = "'Space Grotesk', sans-serif";

export function defaultType(partial?: Partial<TypeContent>): TypeContent {
  return {
    kind: 'type',
    text: 'TESSELATOR',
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
    count: 14,
    strokeWidth: 2,
    direction: 'h',
    filled: false,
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
  if (id === 'manifesto') {
    // Modeled directly after the Acid Lime cellular poster reference!
    const leftTop = createLeafCell({
      id: 'm-left-vert',
      pad: 8,
      content: defaultType({
        text: '我們被持續不斷的資訊革命改造著',
        mode: 'vertical',
        fontFamily: DOT_CJK,
        sizePct: 3.1,
        weight: 700,
        lineHeight: 1.15,
        align: 'center',
        valign: 'top',
      }),
    });
    const leftBot = createLeafCell({
      id: 'm-left-circles',
      pad: 10,
      content: defaultPrimitive({
        primitiveId: 'circles',
        count: 3,
        direction: 'v',
        strokeWidth: 2.2,
        filled: false,
      }),
    });
    const leftCol = createSplitNode('h', 0.72, leftTop, leftBot, true, 'sp-m-left');

    const topStrip = createLeafCell({
      id: 'm-top-just',
      pad: 12,
      content: defaultType({
        text: 'WE ARE BEING TRANSFORMED BY THE CONTINUOUS INFORMATION REVOLUTION, OVERWHELMED BY SYMBOLS, IMAGES (\u00A0\u00A0\u00A0\u00A0\u00A0\u00A0) AND ILLUSIONS',
        mode: 'justified',
        fontFamily: PIXEL,
        sizePct: 2.45,
        weight: 400,
        lineHeight: 1.24,
        valign: 'middle',
      }),
    });

    const heroPlate = createLeafCell({
      id: 'm-hero-plate',
      pad: 22,
      content: defaultPlate({
        label: 'DITHERED PLATE SLOT',
        backdrop: 'none',
      }),
    });

    const rightX = createLeafCell({
      id: 'm-right-x',
      pad: 0,
      content: defaultPrimitive({
        primitiveId: 'x-cross',
        strokeWidth: 2,
        caption: 'BRUTALBENCH PRESS\nTESSELATOR.STUDIO',
      }),
    });
    const midRow = createSplitNode('v', 0.65, heroPlate, rightX, false, 'sp-m-mid');

    const botStripes = createLeafCell({
      id: 'm-bot-stripes',
      pad: 0,
      content: defaultPrimitive({
        primitiveId: 'stripes',
        variant: 0,
        count: 14,
        direction: 'h',
      }),
    });

    const botDisplay = createLeafCell({
      id: 'm-bot-display',
      pad: 12,
      content: defaultType({
        text: '兆候\n画像\n幻想',
        mode: 'fit-display',
        fontFamily: DOT_CJK,
        sizePct: 8.8,
        weight: 700,
        lineHeight: 1.02,
        align: 'center',
        valign: 'middle',
      }),
    });
    const botRow = createSplitNode('v', 0.62, botStripes, botDisplay, true, 'sp-m-bot');

    const rightMain = createSplitNode(
      'h',
      0.16,
      topStrip,
      createSplitNode('h', 0.56, midRow, botRow, true, 'sp-m-body'),
      true,
      'sp-m-right'
    );

    const upperBody = createSplitNode('v', 0.13, leftCol, rightMain, true, 'sp-m-cols');
    const footerBar = createLeafCell({
      id: 'm-footer-disp',
      pad: 8,
      content: defaultType({
        text: 'が溢れている',
        mode: 'fit-display',
        fontFamily: DOT_CJK,
        sizePct: 9.2,
        weight: 700,
        align: 'center',
        valign: 'middle',
      }),
    });

    return {
      v: 1,
      skeletonId: 'manifesto',
      formatId: '4:5',
      customWidth: 880,
      customHeight: 1100,
      paletteId: 'acid-lime',
      invertPalette: false,
      customColors: { enabled: false, paper: '#DDF928', ink: '#0D0D0C', spot: '#0A6E36' },
      outerMargin: 16,
      gutter: 0,
      ruleWidth: 2,
      outerFrame: false,
      showCropMarks: false,
      root: createSplitNode('h', 0.89, upperBody, footerBar, true, 'sp-m-root'),
    };
  }

  if (id === 'perspective') {
    // Technical Swiss Grid inspired by PERSPECTIVE reference
    const leftTitle = createLeafCell({
      id: 'p-vert-echo',
      pad: 10,
      content: defaultType({
        text: 'PERSPECTIVE',
        mode: 'rotated-90',
        fontFamily: SPACE,
        sizePct: 9.8,
        weight: 800,
        trackingEm: 0.04,
        outlineOnly: false,
        echoCount: 3,
        align: 'center',
        valign: 'middle',
      }),
    });

    const meterRail = createLeafCell({
      id: 'p-meter',
      pad: 4,
      frame: 'hairline',
      content: defaultPrimitive({
        primitiveId: 'meter',
        variant: 0,
        direction: 'v',
        count: 10,
        ink: 'spot',
        accentInk: 'ink',
      }),
    });

    const leftBand = createSplitNode('v', 0.74, leftTitle, meterRail, false, 'sp-p-left');

    const topPlate = createLeafCell({
      id: 'p-top-grid',
      pad: 12,
      frame: 'hairline',
      content: defaultPlate({
        label: 'WAVE / DIAGRAM PLATE',
        backdrop: 'square-grid',
      }),
    });

    const noteCell = createLeafCell({
      id: 'p-note',
      pad: 10,
      content: defaultType({
        text: 'MODULAR GRID STUDY // CELLULAR SUBDIVISION SYSTEM FOR REPROGRAPHIC PRINT OUTPUT.',
        mode: 'standard',
        fontFamily: MONO,
        sizePct: 1.65,
        weight: 500,
        lineHeight: 1.45,
        glyph: 'arrow-right',
      }),
    });

    const midHero = createLeafCell({
      id: 'p-hero',
      pad: 18,
      frame: 'hairline',
      content: defaultPlate({
        label: 'GLOBE / OBJECT PLATE',
        backdrop: 'concentric-rings',
      }),
    });

    const hatchRail = createLeafCell({
      id: 'p-hatch',
      pad: 0,
      content: defaultPrimitive({
        primitiveId: 'hatch',
        variant: 1,
        count: 14,
        strokeWidth: 4,
        ink: 'ink',
      }),
    });
    const midSplit = createSplitNode('v', 0.88, midHero, hatchRail, false, 'sp-p-mid');

    const botMeter = createLeafCell({
      id: 'p-bot-meter',
      pad: 0,
      frame: 'hairline',
      content: defaultPrimitive({
        primitiveId: 'meter',
        variant: 0,
        direction: 'h',
        count: 8,
        ink: 'spot',
        accentInk: 'ink',
      }),
    });

    const botIndexLeft = createLeafCell({
      id: 'p-idx-check',
      pad: 6,
      content: defaultPrimitive({
        primitiveId: 'checker',
        variant: 1,
        count: 4,
        ink: 'ink',
      }),
    });

    const botIndexNum = createLeafCell({
      id: 'p-idx-num',
      pad: 8,
      content: defaultType({
        text: '07  13',
        mode: 'fit-display',
        fontFamily: SPACE,
        sizePct: 5.5,
        weight: 800,
        align: 'right',
        valign: 'middle',
      }),
    });
    const botFooter = createSplitNode('v', 0.48, botIndexLeft, botIndexNum, false, 'sp-p-foot');

    const rightCol = createSplitNode(
      'h',
      0.22,
      topPlate,
      createSplitNode(
        'h',
        0.15,
        noteCell,
        createSplitNode(
          'h',
          0.62,
          midSplit,
          createSplitNode('h', 0.36, botMeter, botFooter, false, 'sp-p-bstack'),
          false,
          'sp-p-low'
        ),
        false,
        'sp-p-r2'
      ),
      false,
      'sp-p-right'
    );

    return {
      v: 1,
      skeletonId: 'perspective',
      formatId: '1:1',
      customWidth: 1000,
      customHeight: 1000,
      paletteId: 'paper-ink',
      invertPalette: false,
      customColors: { enabled: true, paper: '#E8E8E6', ink: '#121211', spot: '#1729F0' },
      outerMargin: 24,
      gutter: 14,
      ruleWidth: 1.5,
      outerFrame: true,
      showCropMarks: false,
      root: createSplitNode('v', 0.36, leftBand, rightCol, false, 'sp-p-root'),
    };
  }

  if (id === 'signal') {
    // Inspired by ELECTRIC & TOWERS / EPICUREANISM
    const topStamp = createLeafCell({
      id: 's-top-stamp',
      pad: 8,
      content: defaultPrimitive({
        primitiveId: 'checker',
        variant: 2,
        count: 7,
        ink: 'ink',
      }),
    });

    const leftWord = createLeafCell({
      id: 's-rot-word',
      pad: 6,
      content: defaultType({
        text: 'ELECTRIC',
        mode: 'rotated-90',
        fontFamily: SANS,
        sizePct: 12.2,
        weight: 900,
        trackingEm: -0.02,
        align: 'center',
        valign: 'middle',
      }),
    });

    const leftSlashes = createLeafCell({
      id: 's-slashes',
      pad: 4,
      content: defaultPrimitive({
        primitiveId: 'hatch',
        variant: 1,
        count: 6,
        strokeWidth: 7,
      }),
    });

    const leftGrad = createLeafCell({
      id: 's-grad',
      pad: 4,
      content: defaultPrimitive({
        primitiveId: 'meter',
        variant: 1,
        direction: 'v',
        count: 1,
        ink: 'ink',
        accentInk: 'spot',
      }),
    });

    const leftMeta = createLeafCell({
      id: 's-meta',
      pad: 8,
      content: defaultType({
        text: 'BRUTALBENCH // 03',
        mode: 'colophon',
        fontFamily: MONO,
        sizePct: 1.8,
        weight: 700,
        align: 'center',
        valign: 'middle',
      }),
    });

    const leftMid = createSplitNode(
      'v',
      0.66,
      leftWord,
      createSplitNode('h', 0.34, leftSlashes, leftGrad, false, 'sp-s-accent'),
      false,
      'sp-s-mid'
    );

    const leftCol = createSplitNode(
      'h',
      0.14,
      topStamp,
      createSplitNode('h', 0.9, leftMid, leftMeta, false, 'sp-s-l2'),
      false,
      'sp-s-left'
    );

    const rightHero = createLeafCell({
      id: 's-hero',
      pad: 16,
      frame: 'hairline',
      content: defaultPlate({
        label: 'SIGNAL HERO PLATE',
        backdrop: 'concentric-rings',
        cornerBadge: '5G // 01',
      }),
    });

    return {
      v: 1,
      skeletonId: 'signal',
      formatId: '4:5',
      customWidth: 880,
      customHeight: 1100,
      paletteId: 'phosphor-cyan',
      invertPalette: false,
      customColors: { enabled: false, paper: '#0B1628', ink: '#5BE0FF', spot: '#4AF27D' },
      outerMargin: 22,
      gutter: 12,
      ruleWidth: 1.5,
      outerFrame: true,
      showCropMarks: false,
      root: createSplitNode('v', 0.27, leftCol, rightHero, false, 'sp-s-root'),
    };
  }

  if (id === 'specimen') {
    // Inspired by ASTRAL PROJECTION & EYES ON THE FUTURE
    const header = createLeafCell({
      id: 'sp-head',
      pad: 10,
      content: defaultType({
        text: 'EYES ON',
        mode: 'fit-display',
        fontFamily: SANS,
        sizePct: 13.5,
        weight: 900,
        trackingEm: -0.03,
        align: 'center',
        valign: 'middle',
      }),
    });

    const hero = createLeafCell({
      id: 'sp-plate',
      bg: 'spot',
      pad: 18,
      content: defaultPlate({
        label: 'HERO SPECIMEN PLATE',
        backdrop: 'none',
        cornerBadge: 'N1',
        multiplyKnockout: true,
      }),
    });

    const sub = createLeafCell({
      id: 'sp-sub',
      pad: 10,
      content: defaultType({
        text: 'THE FUTURE',
        mode: 'fit-display',
        fontFamily: SANS,
        sizePct: 8.6,
        weight: 900,
        align: 'center',
        valign: 'middle',
        glyph: 'star-rule',
      }),
    });

    const trail = createLeafCell({
      id: 'sp-trail',
      pad: 8,
      frame: 'pill',
      content: defaultPrimitive({
        primitiveId: 'circles',
        variant: 1,
        count: 7,
        direction: 'h',
        strokeWidth: 2.2,
      }),
    });

    const stamp = createLeafCell({
      id: 'sp-stamp',
      pad: 8,
      bg: 'ink',
      content: defaultPrimitive({
        primitiveId: 'checker',
        variant: 0,
        count: 5,
        ink: 'paper',
      }),
    });
    const footer = createSplitNode('v', 0.72, trail, stamp, false, 'sp-sp-foot');

    return {
      v: 1,
      skeletonId: 'specimen',
      formatId: '4:5',
      customWidth: 880,
      customHeight: 1100,
      paletteId: 'riso-vermilion',
      invertPalette: false,
      customColors: { enabled: false, paper: '#EFEBE1', ink: '#141413', spot: '#D93B26' },
      outerMargin: 24,
      gutter: 12,
      ruleWidth: 3,
      outerFrame: false,
      showCropMarks: false,
      root: createSplitNode(
        'h',
        0.16,
        header,
        createSplitNode(
          'h',
          0.62,
          hero,
          createSplitNode('h', 0.45, sub, footer, true, 'sp-sp-low'),
          true,
          'sp-sp-mid'
        ),
        true,
        'sp-sp-root'
      ),
    };
  }

  // 05 BLANK CELL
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
