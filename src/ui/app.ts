import {
  type ReservedStudioWindow,
  type StudioBusController,
  cancelReservedStudioWindow,
  createStudioBusController,
  reserveStudioWindow,
} from 'brutalbench/bus';
import { getAcceptingBenchApps, type BenchAppId, type BenchAssetKind } from 'brutalbench/apps';
import { BENCH_GENERATOR_KBD, type BenchCommand } from 'brutalbench/commands';
import { BENCH_FORMATS, type BenchFormatId } from 'brutalbench/formats';
import { copyTextToClipboard, downloadTextFile } from 'brutalbench/io';
import { getBenchBrandLockup } from 'brutalbench/mascots';
import {
  type BenchPaletteId,
  getAllBenchPalettes,
  getBenchPalette,
  removeCustomBenchPalette,
  subscribeBenchPalettes,
} from 'brutalbench/palettes';
import { installBenchCommands } from 'brutalbench/palette';
import { mountBrandSwitcher } from 'brutalbench/switcher';
import { getBenchTheme, initBenchTheme, setBenchTheme } from 'brutalbench/theme';
import { attachDropzoneScrim, showBenchToast } from 'brutalbench/toast';
import {
  type BenchSendToMenuElement,
  type BenchTransferTrayHandle,
  createBenchSendToMenu,
  mountBenchTransferTray,
} from 'brutalbench/tray';
import { createViewportController, type ViewportController } from 'brutalbench/viewport';
import {
  CURATED_FONTS,
  getAllFontEntries,
  importFontFiles,
  removeBenchFont,
  subscribeBenchFonts,
} from '../engine/fonts';
import {
  createSkeletonDocument,
  defaultPlate,
  defaultPrimitive,
  defaultType,
  SKELETON_LIST,
} from '../grid/skeletons';
import {
  findCell,
  findParentSplit,
  listCells,
  randomizeBspPartition,
  randomizeCellContents,
  removeCellFromTree,
  splitCellInTree,
  swapSplitChildren,
  toggleSplitRule,
  updateSplitRatio,
} from '../grid/tree';
import {
  buildSelfContainedSvg,
  exportTesselPng,
  exportTesselSvg,
  inlineDocumentPlates,
  renderPosterPreviewBlobForBench,
} from '../render/exporter';
import {
  computeLayoutGrid,
  DEFAULT_LAYOUT_GRID,
  getLayoutGrid,
  ratioForDividerPos,
  snapToNearest,
  snapTreeToGrid,
} from '../grid/layoutGrid';
import { buildTesselSvg, getDocDimensions, resolveTesselColors } from '../render/renderer';
import type {
  CellFrameStyle,
  ColorRole,
  ComputedCell,
  ComputedDivider,
  InlineGlyphId,
  LeafCell,
  PlateBackdropId,
  SkeletonId,
  StructuralPrimitiveId,
  TesselDocument,
  TypeFlowMode,
} from '../types';

type SectionId = 'format' | 'grid' | 'cell';

const PRIM_VARIANTS: Partial<Record<StructuralPrimitiveId, string[]>> = {
  stripes: ['RAMP', 'BARCODE', 'REVERSE'],
  circles: ['STACK', 'TRAIL'],
  checker: ['CHECK', 'PLUS +', 'MATRIX'],
  hatch: ['\\\\', '//', 'CROSS'],
  meter: ['BLOCKS', 'GRAD', 'BAR'],
};

interface NumSliderConfig {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  /** Optional wider bounds allowed when typing directly */
  hardMin?: number;
  hardMax?: number;
  decimals?: number;
  unit?: string;
  /** Rendered but inert: keeps the inspector layout stable when a control doesn't apply. */
  disabled?: boolean;
}

function formatNum(v: number, decimals: number): string {
  return decimals > 0 ? v.toFixed(decimals) : String(Math.round(v));
}

function renderNumSlider(cfg: NumSliderConfig): string {
  const dec = cfg.decimals ?? 0;
  const clampedRange = Math.max(cfg.min, Math.min(cfg.max, cfg.value));
  const unitHtml = cfg.unit ? `<span class="ctrl-unit">${escapeHtml(cfg.unit)}</span>` : '';
  const dis = cfg.disabled ? ' disabled' : '';
  return `
    <div class="ctrl-row${cfg.disabled ? ' is-disabled' : ''}">
      <div class="ctrl-label">
        <span>${escapeHtml(cfg.label)}</span>
        <label class="ctrl-num-wrap" title="Click to type an exact value">
          <input
            type="number"
            class="ctrl-num"
            id="num-${cfg.id}"
            min="${cfg.hardMin ?? cfg.min}"
            max="${cfg.hardMax ?? cfg.max}"
            step="${cfg.step}"
            value="${formatNum(cfg.value, dec)}"${dis}
          />${unitHtml}
        </label>
      </div>
      <input
        type="range"
        id="rng-${cfg.id}"
        min="${cfg.min}"
        max="${cfg.max}"
        step="${cfg.step}"
        value="${clampedRange}"${dis}
      />
    </div>`;
}

function bindNumSlider(
  container: HTMLElement,
  cfg: Omit<NumSliderConfig, 'label' | 'value'>,
  onChange: (next: number) => void
): void {
  const rng = container.querySelector<HTMLInputElement>(`#rng-${cfg.id}`);
  const num = container.querySelector<HTMLInputElement>(`#num-${cfg.id}`);
  if (!rng || !num) return;

  const dec = cfg.decimals ?? 0;
  const hardMin = cfg.hardMin ?? cfg.min;
  const hardMax = cfg.hardMax ?? cfg.max;
  let lastValid = Number(num.value);

  const clampHard = (v: number) => Math.max(hardMin, Math.min(hardMax, v));
  const clampRange = (v: number) => Math.max(cfg.min, Math.min(cfg.max, v));

  rng.addEventListener('input', () => {
    const v = Number(rng.value);
    if (!Number.isFinite(v)) return;
    lastValid = v;
    num.value = formatNum(v, dec);
    onChange(v);
  });

  num.addEventListener('focus', () => {
    lastValid = Number(num.value);
    num.select();
  });

  num.addEventListener('input', () => {
    const raw = num.value.trim();
    if (raw === '' || raw === '-' || raw === '.' || raw === '-.') return;
    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) return;
    const clamped = clampHard(parsed);
    lastValid = clamped;
    rng.value = String(clampRange(clamped));
    onChange(clamped);
  });

  const commit = () => {
    const parsed = Number(num.value);
    const finalVal = Number.isFinite(parsed) ? clampHard(parsed) : lastValid;
    lastValid = finalVal;
    num.value = formatNum(finalVal, dec);
    rng.value = String(clampRange(finalVal));
    onChange(finalVal);
  };

  num.addEventListener('blur', commit);
  num.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter') {
      ev.preventDefault();
      commit();
      num.blur();
    } else if (ev.key === 'Escape') {
      ev.preventDefault();
      num.value = formatNum(lastValid, dec);
      rng.value = String(clampRange(lastValid));
      onChange(lastValid);
      num.blur();
    }
  });
}

const DRAFTS_STORAGE_KEY = 'tesselator-drafts-v1';

interface SavedDraft {
  doc: TesselDocument;
  selectedCellId: string;
}

function deepClone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}

function stripBlobUrls(node: TesselDocument['root']): TesselDocument['root'] {
  if (node.kind === 'split') {
    return { ...node, a: stripBlobUrls(node.a), b: stripBlobUrls(node.b) };
  }
  if (node.content.kind === 'plate' && node.content.src.startsWith('blob:')) {
    return { ...node, content: { ...node.content, src: '' } };
  }
  return node;
}

export class TesselatorStudio {
  private root: HTMLElement;
  private doc: TesselDocument;
  private busController!: StudioBusController;
  private trayHandle: BenchTransferTrayHandle | null = null;
  private selectedCellId: string;
  private pngScale = 2;
  private embedFontsInSvg = true;
  private theme: 'dark' | 'light' = 'dark';
  private openSections: Record<SectionId, boolean> = { format: false, grid: true, cell: true };
  private lastCells: ComputedCell[] = [];
  private lastDividers: ComputedDivider[] = [];
  private renderScheduled = false;
  private history: string[] = [];
  private historyIndex = -1;
  private historyDebounceTimer: number | null = null;
  private drafts = new Map<SkeletonId, SavedDraft>();
  private factoryFingerprints = new Map<SkeletonId, string>();
  private viewport!: ViewportController;
  /** Layout grid overlay pinned on with G; it also shows while a divider is dragged. */
  private showGridOverlay = false;
  private draggingDivider = false;
  private posterSendToMenu: BenchSendToMenuElement | null = null;
  private plateSendToMenu: BenchSendToMenuElement | null = null;

  // Cached DOM nodes
  private stageEl!: HTMLElement;
  private artboardSurfaceEl!: HTMLElement;
  private artboardSvgHostEl!: HTMLElement;
  private artboardOverlayEl!: HTMLElement;
  private zoomReadoutEl!: HTMLElement;
  private hudDimEl!: HTMLElement;
  private hudCellsEl!: HTMLElement;
  private undoBtnEl!: HTMLButtonElement;
  private redoBtnEl!: HTMLButtonElement;
  private resetBtnEl!: HTMLButtonElement;
  private themeBtnEl!: HTMLButtonElement;
  private pngScaleBtnEl!: HTMLButtonElement;
  private formatBodyEl!: HTMLElement;
  private gridBodyEl!: HTMLElement;
  private cellBodyEl!: HTMLElement;
  private fileImgInputEl!: HTMLInputElement;
  private fileFontInputEl!: HTMLInputElement;
  private fileJsonInputEl!: HTMLInputElement;

  constructor(root: HTMLElement) {
    this.root = root;
    for (const s of SKELETON_LIST) {
      this.factoryFingerprints.set(s.id, JSON.stringify(createSkeletonDocument(s.id)));
    }
    const restoredActive = this.loadDraftsFromStorage();
    const startDraft = restoredActive ? this.drafts.get(restoredActive) : undefined;
    if (startDraft) {
      this.doc = deepClone(startDraft.doc);
      this.selectedCellId = startDraft.selectedCellId;
    } else {
      const startId = restoredActive ?? 'gig-poster';
      this.doc = createSkeletonDocument(startId);
      const cells = listCells(this.doc.root);
      const plateCell = cells.find((c) => c.content.kind === 'plate');
      this.selectedCellId = (plateCell ?? cells[0]).id;
    }
    this.theme = getBenchTheme();

    this.mountShell();
    this.bindGlobalEvents();
    this.syncSkeletonTabs();
    this.renderFormatInspector();
    this.renderCellInspector();
    this.commitHistory(true);
    this.scheduleRender(true, false);

    initBenchTheme((next) => {
      this.theme = next;
      this.syncThemeButton();
    });

    subscribeBenchFonts(() => {
      this.renderCellInspector();
      this.scheduleRender(false, false);
    });

    subscribeBenchPalettes(() => {
      this.renderFormatInspector();
      this.scheduleRender(false, false);
    });

    void this.initBenchHandoff();
  }

  private mountShell(): void {
    const brandLockup = getBenchBrandLockup('tesselator');
    this.root.innerHTML = `
      <div class="studio">
        <header class="topbar">
          <div class="brand" id="brand-launcher">
            ${brandLockup?.mascot ?? ''}
            ${brandLockup?.wordmark ?? ''}
          </div>
          <nav class="mode-tabs" id="skeleton-tabs">
            ${SKELETON_LIST.map(
              (s) => `
              <button class="mode-tab${s.id === this.doc.skeletonId ? ' active' : ''}" data-skel="${s.id}" title="${s.tagline}">
                <span class="code">${s.code}</span>
                <span>${s.shortName}</span>
              </button>`
            ).join('')}
          </nav>
          <div class="export-actions">
            <button class="btn" id="btn-save-json" title="Save .tesselator.json project">JSON</button>
            <button class="btn" id="btn-copy-svg" title="Copy editable SVG markup (C)">COPY</button>
            <button class="btn btn-primary" id="btn-dl-svg" title="Download editable vector SVG">EXPORT .SVG</button>
            <div class="png-split">
              <button class="btn" id="btn-dl-png" title="Download high-res raster PNG">.PNG</button>
              <button class="btn btn-dpi" id="btn-png-scale" title="Cycle PNG scale (1× / 2× / 4×)">2×</button>
            </div>
          </div>
        </header>

        <main class="workspace">
          <section class="stage-column">
            <div class="stage-toolbar">
              <div class="stage-toolbar-left">
                <button class="tool-btn" id="btn-undo" title="Undo (Ctrl+Z)" disabled>↶</button>
                <button class="tool-btn" id="btn-redo" title="Redo (Ctrl+Shift+Z)" disabled>↷</button>
                <button class="tool-btn" id="btn-split-h" title="Split selected cell horizontally (H)">SPLIT H<span class="kbd-hint"> [H]</span></button>
                <button class="tool-btn" id="btn-split-v" title="Split selected cell vertically (V)">SPLIT V<span class="kbd-hint"> [V]</span></button>
                <button class="tool-btn" id="btn-swap-cell" title="Swap selected cell with its sibling (S)">SWAP<span class="kbd-hint"> [S]</span></button>
                <button class="tool-btn" id="btn-del-cell" title="Remove selected cell & expand sibling (Del)">DEL</button>
                <button class="tool-btn" id="btn-shuffle" title="Re-partition the grid and keep every cell's content (R)">SHUFFLE<span class="kbd-hint"> [R]</span></button>
                <button class="tool-btn" id="btn-remix" title="Restyle cells: primitives, backdrops, type treatments and fills (Shift+R)">REMIX</button>
                <button class="tool-btn" id="btn-grid" title="Show the layout grid (G)">GRID<span class="kbd-hint"> [G]</span></button>
                <button class="tool-btn" id="btn-reset-skel" title="Reset active template back to factory default" disabled>↺ RESET</button>
                <button class="tool-btn" id="btn-load-json" title="Load .tesselator.json project">LOAD ↑</button>
              </div>
              <div class="stage-toolbar-right">
                <div id="poster-sendto-slot"></div>
                <button class="tool-btn" id="btn-theme" title="Toggle Darkroom / Paper Light UI">◐ LIGHT</button>
              </div>
            </div>

            <div class="viewport" id="viewport">
              <div class="artboard-surface" id="artboard-surface">
                <div class="artboard-svg-host" id="artboard-svg-host"></div>
                <div class="artboard-overlay" id="artboard-overlay"></div>
              </div>
              <div class="viewport-zoom-controls">
                <button class="zoom-btn" id="zoom-out" title="Zoom out">−</button>
                <button class="zoom-btn" id="zoom-fit" title="Fit to viewport (0)">FIT</button>
                <button class="zoom-btn" id="zoom-in" title="Zoom in">+</button>
                <button class="zoom-btn" id="zoom-readout" title="Reset 100%">70%</button>
              </div>
            </div>

            <footer class="hud-bar">
              <div>FORMAT <strong id="hud-dim">880×1100</strong> · CELLS <strong id="hud-cells">8</strong></div>
              <div>DRAG DIVIDERS TO RESIZE · 2× CLICK DIVIDER TO TOGGLE RULE · DROP/PASTE PLATE INTO CELL</div>
            </footer>
          </section>

          <aside class="inspector">
            <div class="section collapsed" data-sec="format">
              <div class="section-head" data-toggle-sec="format">
                <div class="section-head-left">
                  <span class="section-title">01 FORMAT</span>
                  <span class="section-badge" id="badge-format"></span>
                </div>
                <div class="head-actions">
                  <span class="section-chev">▾</span>
                </div>
              </div>
              <div class="section-body" id="sec-format"></div>
            </div>

            <div class="section" data-sec="grid">
              <div class="section-head" data-toggle-sec="grid">
                <div class="section-head-left">
                  <span class="section-title">02 COLOR & GRID</span>
                  <span class="section-badge" id="badge-palette"></span>
                </div>
                <div class="head-actions">
                  <button class="micro-btn" id="btn-invert-pal" title="Invert paper & ink">INV</button>
                  <span class="section-chev">▾</span>
                </div>
              </div>
              <div class="section-body" id="sec-grid"></div>
            </div>

            <div class="section" data-sec="cell">
              <div class="section-head" data-toggle-sec="cell">
                <div class="section-head-left">
                  <span class="section-title">03 SELECTED CELL</span>
                  <span class="section-badge" id="badge-cell-kind"></span>
                </div>
                <div class="head-actions">
                  <span class="section-chev">▾</span>
                </div>
              </div>
              <div class="section-body" id="sec-cell"></div>
            </div>
          </aside>
        </main>

        <input type="file" id="file-img" accept="image/*,.svg" style="display:none" />
        <input type="file" id="file-font" accept=".ttf,.otf,.woff,.woff2" multiple style="display:none" />
        <input type="file" id="file-json" accept=".json,application/json" style="display:none" />
      </div>
    `;

    const brandEl = this.root.querySelector<HTMLElement>('#brand-launcher');
    if (brandEl) mountBrandSwitcher(brandEl, { currentApp: 'tesselator' });

    this.stageEl = this.q('#viewport');
    this.artboardSurfaceEl = this.q('#artboard-surface');
    this.artboardSvgHostEl = this.q('#artboard-svg-host');
    this.artboardOverlayEl = this.q('#artboard-overlay');
    this.zoomReadoutEl = this.q('#zoom-readout');
    this.hudDimEl = this.q('#hud-dim');
    this.hudCellsEl = this.q('#hud-cells');
    this.undoBtnEl = this.q('#btn-undo') as HTMLButtonElement;
    this.redoBtnEl = this.q('#btn-redo') as HTMLButtonElement;
    this.resetBtnEl = this.q('#btn-reset-skel') as HTMLButtonElement;
    this.themeBtnEl = this.q('#btn-theme') as HTMLButtonElement;
    this.pngScaleBtnEl = this.q('#btn-png-scale') as HTMLButtonElement;
    this.formatBodyEl = this.q('#sec-format');
    this.gridBodyEl = this.q('#sec-grid');
    this.cellBodyEl = this.q('#sec-cell');
    this.fileImgInputEl = this.q('#file-img') as HTMLInputElement;
    this.fileFontInputEl = this.q('#file-font') as HTMLInputElement;
    this.fileJsonInputEl = this.q('#file-json') as HTMLInputElement;

    this.viewport = createViewportController({
      stageEl: this.stageEl,
      surfaceEl: this.artboardSurfaceEl,
      getDocSize: () => getDocDimensions(this.doc),
      onChange: (st) => {
        this.zoomReadoutEl.textContent = `${Math.round(st.zoom * 100)}%`;
        this.artboardSurfaceEl.style.setProperty('--view-zoom', String(st.zoom || 1));
      },
      canStartPan: (ev) => {
        const t = ev.target as HTMLElement | null;
        return !t?.closest('.divider-handle') && !t?.closest('.cell-hit');
      },
    });

    this.syncThemeButton();
  }

  private q(sel: string): HTMLElement {
    const el = this.root.querySelector<HTMLElement>(sel);
    if (!el) throw new Error(`Missing ${sel}`);
    return el;
  }

  private syncThemeButton(): void {
    this.themeBtnEl.textContent = this.theme === 'light' ? '◐ DARK' : '◐ LIGHT';
  }

  private getSelectedCell(): LeafCell | null {
    const found = findCell(this.doc.root, this.selectedCellId);
    if (found) return found;
    const all = listCells(this.doc.root);
    if (all[0]) {
      this.selectedCellId = all[0].id;
      return all[0];
    }
    return null;
  }

  private bindGlobalEvents(): void {
    // Skeleton tabs
    this.root.querySelectorAll<HTMLButtonElement>('#skeleton-tabs .mode-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.skel as SkeletonId;
        this.loadSkeleton(id);
      });
    });

    // Stage toolbar actions
    this.undoBtnEl.addEventListener('click', () => this.undo());
    this.redoBtnEl.addEventListener('click', () => this.redo());
    this.q('#btn-split-h').addEventListener('click', () => this.splitSelected('h'));
    this.q('#btn-split-v').addEventListener('click', () => this.splitSelected('v'));
    this.q('#btn-swap-cell').addEventListener('click', () => this.swapSelectedParent());
    this.q('#btn-del-cell').addEventListener('click', () => this.deleteSelectedCell());
    this.q('#btn-shuffle').addEventListener('click', () => this.shuffleBspGrid());
    this.q('#btn-remix').addEventListener('click', () => this.remixCellStyles());
    this.q('#btn-grid').addEventListener('click', () => this.toggleGridOverlay());
    this.resetBtnEl.addEventListener('click', () => this.resetCurrentSkeleton());
    this.posterSendToMenu = createBenchSendToMenu({
      currentApp: 'tesselator',
      kind: 'cover-preview',
      label: 'SEND TO ▾',
      buttonClassName: 'tool-btn signal',
      onSelectTarget: (target) => this.sendPosterToStudio(target),
    });
    this.posterSendToMenu.title = 'Send the composed poster to a sibling studio';
    this.q('#poster-sendto-slot').replaceWith(this.posterSendToMenu);
    this.themeBtnEl.addEventListener('click', () => {
      this.theme = setBenchTheme(this.theme === 'dark' ? 'light' : 'dark', true);
      this.syncThemeButton();
    });

    // Zoom
    this.q('#zoom-out').addEventListener('click', () => this.viewport.zoomBy(0.84));
    this.q('#zoom-in').addEventListener('click', () => this.viewport.zoomBy(1.18));
    this.q('#zoom-fit').addEventListener('click', () => this.viewport.fit());
    this.zoomReadoutEl.addEventListener('click', () => this.viewport.setZoom(1));

    // Inspector accordions
    this.root.querySelectorAll<HTMLElement>('[data-toggle-sec]').forEach((head) => {
      head.addEventListener('click', (ev) => {
        if ((ev.target as HTMLElement).closest('button')) return;
        const sec = head.dataset.toggleSec as SectionId;
        this.openSections[sec] = !this.openSections[sec];
        head.closest('.section')?.classList.toggle('collapsed', !this.openSections[sec]);
      });
    });

    this.q('#btn-invert-pal').addEventListener('click', () => this.toggleInvertPalette());

    // Exports & JSON (self-contained with inlined plate data URIs)
    this.q('#btn-copy-svg').addEventListener('click', () => void this.copySvg());
    this.q('#btn-dl-svg').addEventListener('click', () => void this.exportSvg());
    this.q('#btn-dl-png').addEventListener('click', () => void this.exportPng());
    this.pngScaleBtnEl.addEventListener('click', () => {
      this.pngScale = this.pngScale === 1 ? 2 : this.pngScale === 2 ? 4 : 1;
      this.pngScaleBtnEl.textContent = `${this.pngScale}×`;
    });

    this.q('#btn-save-json').addEventListener('click', () => void this.saveJson());
    this.q('#btn-load-json').addEventListener('click', () => this.fileJsonInputEl.click());
    this.fileJsonInputEl.addEventListener('change', async () => {
      const file = this.fileJsonInputEl.files?.[0];
      this.fileJsonInputEl.value = '';
      if (!file) return;
      try {
        const parsed = JSON.parse(await file.text()) as TesselDocument;
        if (parsed && parsed.v === 1 && parsed.root) {
          this.doc = parsed;
          const first = listCells(this.doc.root)[0];
          if (first) this.selectedCellId = first.id;
          this.syncSkeletonTabs();
          this.renderFormatInspector();
          this.renderCellInspector();
          this.scheduleRender(true);
          showBenchToast(`LOADED: ${file.name.toUpperCase()}`);
        } else {
          showBenchToast('NOT A TESSELATOR V1 PROJECT FILE', { tone: 'warn' });
        }
      } catch {
        showBenchToast('INVALID .TESSELATOR.JSON FILE', { tone: 'warn' });
      }
    });

    // Local image & font inputs
    this.fileImgInputEl.addEventListener('change', () => {
      const f = this.fileImgInputEl.files?.[0];
      this.fileImgInputEl.value = '';
      if (f) this.placeFileInSelectedCell(f);
    });
    this.fileFontInputEl.addEventListener('change', () => {
      if (this.fileFontInputEl.files) void this.handleFontFiles(this.fileFontInputEl.files);
      this.fileFontInputEl.value = '';
    });

    attachDropzoneScrim(document.body, {
      title: 'DROP PLATE INTO SELECTED CELL OR DROP FONT PACK',
      subtitle: 'SVG / PNG / JPG / WEBP  ·  TTF / OTF / WOFF2',
      onFiles: (files) => {
        const fonts: File[] = [];
        for (const f of Array.from(files)) {
          if (/\.(ttf|otf|woff2?)$/i.test(f.name)) fonts.push(f);
          else if (f.type.startsWith('image/') || /\.svg$/i.test(f.name)) {
            this.placeFileInSelectedCell(f);
          }
        }
        if (fonts.length > 0) void this.handleFontFiles(fonts);
      },
    });

    // Ctrl+V paste image directly into selected cell
    window.addEventListener('paste', (ev) => {
      const items = ev.clipboardData?.items;
      if (!items) return;
      for (const item of Array.from(items)) {
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) {
            this.placeFileInSelectedCell(file);
            ev.preventDefault();
          }
        }
      }
    });

    this.installCommands();

    window.addEventListener('resize', () => this.viewport.fit());
  }

  /* ==================== COMMANDS (hotkeys + palette + key legend) ==================== */

  private installCommands(): void {
    const { registry } = installBenchCommands({
      currentApp: 'tesselator',
      onThemeChange: () => {
        this.theme = getBenchTheme();
        this.syncThemeButton();
      },
    });

    const hasPlateImage = () => {
      const c = this.getSelectedCell()?.content;
      return c?.kind === 'plate' && Boolean(c.src);
    };
    const sendCommands = (kind: BenchAssetKind, what: string, when?: () => boolean): BenchCommand[] =>
      getAcceptingBenchApps(kind, 'tesselator').map((app) => ({
        id: `tessel.send.${what.toLowerCase()}.${app.id}`,
        label: `SEND ${what} TO ${app.name.toUpperCase()}`,
        group: 'SEND',
        aliases: ['handoff', 'share', app.name],
        when,
        run: () =>
          kind === 'cover-preview' ? this.sendPosterToStudio(app.id) : this.sendSelectedPlateToStudio(app.id),
      }));

    registry.register([
      ...SKELETON_LIST.slice(0, BENCH_GENERATOR_KBD.length).map(
        (sk, i): BenchCommand => ({
          id: `tessel.template.${sk.id}`,
          label: `TEMPLATE ${sk.code} ${sk.shortName}`,
          group: 'TEMPLATE',
          kbd: BENCH_GENERATOR_KBD[i],
          aliases: [sk.tagline],
          run: () => this.loadSkeleton(sk.id),
        })
      ),
      { id: 'tessel.template.reset', label: 'RESET TEMPLATE TO DEFAULT', group: 'TEMPLATE', when: () => this.drafts.has(this.doc.skeletonId), run: () => this.resetCurrentSkeleton() },
      { id: 'tessel.grid.split-h', label: 'SPLIT CELL HORIZONTALLY', group: 'GRID', kbd: 'h', run: () => this.splitSelected('h') },
      { id: 'tessel.grid.split-v', label: 'SPLIT CELL VERTICALLY', group: 'GRID', kbd: 'v', run: () => this.splitSelected('v') },
      { id: 'tessel.grid.swap', label: 'SWAP CELL WITH SIBLING', group: 'GRID', kbd: 's', run: () => this.swapSelectedParent() },
      { id: 'tessel.grid.delete', label: 'DELETE CELL', group: 'GRID', kbd: 'delete,backspace', aliases: ['remove', 'merge'], run: () => this.deleteSelectedCell() },
      { id: 'tessel.grid.shuffle', label: 'SHUFFLE GRID (KEEP CONTENT)', group: 'GRID', kbd: 'r', aliases: ['randomize', 'reseed', 'bsp', 'layout'], run: () => this.shuffleBspGrid() },
      { id: 'tessel.grid.remix', label: 'REMIX CELL STYLES', group: 'GRID', kbd: 'shift+r', aliases: ['randomize', 'restyle', 'primitives'], run: () => this.remixCellStyles() },
      { id: 'tessel.grid.overlay', label: 'SHOW / HIDE LAYOUT GRID', group: 'GRID', kbd: 'g', aliases: ['columns', 'guides', 'modular'], run: () => this.toggleGridOverlay() },
      { id: 'tessel.grid.snap', label: 'TOGGLE SNAP TO GRID', group: 'GRID', aliases: ['columns', 'magnet', 'align'], run: () => {
        this.setLayoutGrid({ snap: !getLayoutGrid(this.doc).snap });
        this.renderFormatInspector();
        showBenchToast(getLayoutGrid(this.doc).snap ? 'SNAP TO GRID ON' : 'SNAP TO GRID OFF');
      } },
      { id: 'tessel.grid.crops', label: 'TOGGLE PRINT CROP MARKS', group: 'GRID', aliases: ['crops', 'bleed'], run: () => this.toggleCropMarks() },
      { id: 'tessel.color.invert', label: 'INVERT PAPER / INK', group: 'COLOR', aliases: ['invert', 'negative'], run: () => this.toggleInvertPalette() },
      { id: 'tessel.edit.undo', label: 'UNDO', group: 'EDIT', kbd: 'mod+z', run: () => this.undo() },
      { id: 'tessel.edit.redo', label: 'REDO', group: 'EDIT', kbd: 'mod+shift+z,mod+y', run: () => this.redo() },
      { id: 'tessel.cell.image', label: 'PLACE IMAGE IN CELL', group: 'CELL', aliases: ['upload', 'plate', 'photo'], run: () => this.fileImgInputEl.click() },
      { id: 'tessel.cell.font', label: 'IMPORT FONT FILE', group: 'CELL', aliases: ['ttf', 'otf', 'woff', 'typeface'], run: () => this.fileFontInputEl.click() },
      { id: 'tessel.view.fit', label: 'FIT POSTER TO VIEW', group: 'VIEW', kbd: '0', run: () => this.viewport.fit() },
      { id: 'tessel.view.zoom-in', label: 'ZOOM IN', group: 'VIEW', kbd: '=', run: () => this.viewport.zoomBy(1.18) },
      { id: 'tessel.view.zoom-out', label: 'ZOOM OUT', group: 'VIEW', kbd: '-', run: () => this.viewport.zoomBy(0.84) },
      { id: 'tessel.view.actual', label: 'ZOOM TO 100%', group: 'VIEW', run: () => this.viewport.setZoom(1) },
      { id: 'tessel.export.copy-svg', label: 'COPY SVG TO CLIPBOARD', group: 'EXPORT', kbd: 'c', run: () => this.copySvg() },
      { id: 'tessel.export.svg', label: 'EXPORT .SVG', group: 'EXPORT', aliases: ['download', 'vector'], run: () => this.exportSvg() },
      { id: 'tessel.export.png', label: 'EXPORT .PNG', group: 'EXPORT', aliases: ['download', 'raster', 'image'], run: () => this.exportPng() },
      { id: 'tessel.export.json', label: 'SAVE PROJECT .JSON', group: 'EXPORT', aliases: ['save', 'project'], run: () => this.saveJson() },
      { id: 'tessel.export.load', label: 'LOAD PROJECT .JSON', group: 'EXPORT', aliases: ['open', 'project'], run: () => this.fileJsonInputEl.click() },
      ...sendCommands('cover-preview', 'POSTER'),
      ...sendCommands('plate-image', 'PLATE', hasPlateImage),
    ]);
  }

  private toggleCropMarks(): void {
    this.doc.showCropMarks = !this.doc.showCropMarks;
    this.renderFormatInspector();
    this.scheduleRender();
  }

  private toggleInvertPalette(): void {
    this.doc.invertPalette = !this.doc.invertPalette;
    this.q('#btn-invert-pal').classList.toggle('active', this.doc.invertPalette);
    this.scheduleRender();
  }

  private async copySvg(): Promise<void> {
    const { svg } = await buildSelfContainedSvg(this.doc, {
      embedFonts: this.embedFontsInSvg,
      usePhysicalUnits: true,
    });
    const ok = await copyTextToClipboard(svg);
    showBenchToast(ok ? 'COPIED SELF-CONTAINED SVG TO CLIPBOARD' : 'COPY FAILED', ok ? {} : { tone: 'warn' });
  }

  private async exportSvg(): Promise<void> {
    try {
      await exportTesselSvg(this.doc, { embedFonts: this.embedFontsInSvg, usePhysicalUnits: true });
      showBenchToast('EXPORTED .SVG POSTER', { tone: 'signal' });
    } catch {
      showBenchToast('SVG EXPORT FAILED', { tone: 'warn' });
    }
  }

  private async exportPng(): Promise<void> {
    try {
      await exportTesselPng(this.doc, this.pngScale);
      showBenchToast(`EXPORTED ${this.pngScale}× .PNG POSTER`, { tone: 'signal' });
    } catch {
      showBenchToast('PNG EXPORT FAILED', { tone: 'warn' });
    }
  }

  private async saveJson(): Promise<void> {
    const portable = await inlineDocumentPlates(this.doc);
    downloadTextFile(
      `tesselator-${this.doc.skeletonId}.tesselator.json`,
      JSON.stringify(portable, null, 2),
      'application/json'
    );
    showBenchToast('SAVED PORTABLE .TESSELATOR.JSON PROJECT');
  }

  private syncHistoryButtons(): void {
    this.undoBtnEl.disabled = this.historyIndex <= 0;
    this.redoBtnEl.disabled = this.historyIndex >= this.history.length - 1;
  }

  private commitHistory(immediate = true): void {
    const push = () => {
      const snap = JSON.stringify({ doc: this.doc, selectedCellId: this.selectedCellId });
      this.saveCurrentDraft();
      if (this.history[this.historyIndex] === snap) return;
      this.history = this.history.slice(0, this.historyIndex + 1);
      this.history.push(snap);
      if (this.history.length > 60) {
        this.history.shift();
      }
      this.historyIndex = this.history.length - 1;
      this.syncHistoryButtons();
    };

    if (this.historyDebounceTimer !== null) {
      window.clearTimeout(this.historyDebounceTimer);
      this.historyDebounceTimer = null;
    }

    if (immediate) {
      push();
    } else {
      this.historyDebounceTimer = window.setTimeout(() => {
        this.historyDebounceTimer = null;
        push();
      }, 260);
    }
  }

  private applyHistoryAt(index: number): void {
    if (index < 0 || index >= this.history.length) return;
    if (this.historyDebounceTimer !== null) {
      window.clearTimeout(this.historyDebounceTimer);
      this.historyDebounceTimer = null;
    }
    this.historyIndex = index;
    const parsed = JSON.parse(this.history[index]) as {
      doc: TesselDocument;
      selectedCellId: string;
    };
    this.doc = parsed.doc;
    this.selectedCellId = parsed.selectedCellId;
    this.saveCurrentDraft();
    this.syncSkeletonTabs();
    this.q('#btn-invert-pal').classList.toggle('active', this.doc.invertPalette);
    this.renderFormatInspector();
    this.renderCellInspector();
    this.syncHistoryButtons();
    this.scheduleRender(false, false);
  }

  private undo(): void {
    // Flush any pending debounced edit first so Undo steps back from the latest change
    if (this.historyDebounceTimer !== null) {
      this.commitHistory(true);
    }
    if (this.historyIndex <= 0) return;
    this.applyHistoryAt(this.historyIndex - 1);
  }

  private redo(): void {
    if (this.historyIndex >= this.history.length - 1) return;
    this.applyHistoryAt(this.historyIndex + 1);
  }

  /** SHUFFLE: new partition, same cells and content. Lands on the layout grid when snap is on. */
  private shuffleBspGrid(): void {
    const dim = getDocDimensions(this.doc);
    const showRules = this.doc.ruleWidth > 0.05;
    let root = randomizeBspPartition(
      this.doc.root,
      dim.width - this.doc.outerMargin * 2,
      dim.height - this.doc.outerMargin * 2,
      Math.random,
      showRules
    );
    if (getLayoutGrid(this.doc).snap) root = snapTreeToGrid(root, this.doc);
    this.doc.root = root;
    this.renderCellInspector();
    this.commitHistory(true);
    this.scheduleRender(false, false);
  }

  /** REMIX: keep the grid and all text / images, re-roll primitives, backdrops and type treatments. */
  private remixCellStyles(): void {
    const dim = getDocDimensions(this.doc);
    this.doc.root = randomizeCellContents(
      this.doc.root,
      dim.width,
      dim.height,
      this.doc.outerMargin,
      this.doc.gutter,
      Math.random
    );
    this.renderCellInspector();
    this.commitHistory(true);
    this.scheduleRender(false, false);
  }

  private toggleGridOverlay(): void {
    this.showGridOverlay = !this.showGridOverlay;
    this.q('#btn-grid').classList.toggle('active', this.showGridOverlay);
    this.gridBodyEl.querySelector('#btn-grid-show')?.classList.toggle('active', this.showGridOverlay);
    this.renderInteractiveOverlay();
  }

  private setLayoutGrid(patch: Partial<typeof DEFAULT_LAYOUT_GRID>): void {
    this.doc.layoutGrid = { ...getLayoutGrid(this.doc), ...patch };
    this.renderInteractiveOverlay();
    this.scheduleRender();
  }

  private isDraftModified(id: SkeletonId, doc: TesselDocument): boolean {
    const factory = this.factoryFingerprints.get(id);
    if (!factory) return false;
    return JSON.stringify(doc) !== factory;
  }

  private saveCurrentDraft(): void {
    const id = this.doc.skeletonId;
    if (this.isDraftModified(id, this.doc)) {
      this.drafts.set(id, { doc: deepClone(this.doc), selectedCellId: this.selectedCellId });
    } else {
      this.drafts.delete(id);
    }
    this.syncSkeletonTabs();
    this.persistDraftsToStorage();
  }

  private persistDraftsToStorage(): void {
    try {
      const serialized: Partial<Record<SkeletonId, SavedDraft>> = {};
      for (const [id, entry] of this.drafts.entries()) {
        serialized[id] = {
          selectedCellId: entry.selectedCellId,
          doc: { ...entry.doc, root: stripBlobUrls(entry.doc.root) },
        };
      }
      window.localStorage.setItem(
        DRAFTS_STORAGE_KEY,
        JSON.stringify({ activeId: this.doc.skeletonId, drafts: serialized })
      );
    } catch {
      // Ignore storage quota / private mode errors
    }
  }

  private loadDraftsFromStorage(): SkeletonId | null {
    try {
      const raw = window.localStorage.getItem(DRAFTS_STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as {
        activeId?: SkeletonId;
        drafts?: Partial<Record<SkeletonId, SavedDraft>>;
      };
      const validIds = new Set<SkeletonId>(SKELETON_LIST.map((s) => s.id));
      if (parsed.drafts && typeof parsed.drafts === 'object') {
        for (const [key, entry] of Object.entries(parsed.drafts)) {
          const id = key as SkeletonId;
          if (!validIds.has(id) || !entry?.doc?.root) continue;
          this.drafts.set(id, {
            doc: { ...entry.doc, root: stripBlobUrls(entry.doc.root) },
            selectedCellId: entry.selectedCellId || listCells(entry.doc.root)[0]?.id || '',
          });
        }
      }
      return parsed.activeId && validIds.has(parsed.activeId) ? parsed.activeId : null;
    } catch {
      return null;
    }
  }

  private loadSkeleton(id: SkeletonId): void {
    if (id === this.doc.skeletonId) return;
    if (this.historyDebounceTimer !== null) {
      this.commitHistory(true);
    } else {
      this.saveCurrentDraft();
    }

    const saved = this.drafts.get(id);
    if (saved) {
      this.doc = deepClone(saved.doc);
      this.selectedCellId = saved.selectedCellId;
    } else {
      this.doc = createSkeletonDocument(id);
      const cells = listCells(this.doc.root);
      const plateCell = cells.find((c) => c.content.kind === 'plate');
      this.selectedCellId = (plateCell ?? cells[0]).id;
    }
    this.syncSkeletonTabs();
    this.q('#btn-invert-pal').classList.toggle('active', this.doc.invertPalette);
    this.renderFormatInspector();
    this.renderCellInspector();
    this.scheduleRender(true, 'immediate');
  }

  private resetCurrentSkeleton(): void {
    const id = this.doc.skeletonId;
    const meta = SKELETON_LIST.find((s) => s.id === id);
    this.doc = createSkeletonDocument(id);
    const cells = listCells(this.doc.root);
    const plateCell = cells.find((c) => c.content.kind === 'plate');
    this.selectedCellId = (plateCell ?? cells[0]).id;
    this.drafts.delete(id);
    this.syncSkeletonTabs();
    this.q('#btn-invert-pal').classList.toggle('active', this.doc.invertPalette);
    this.renderFormatInspector();
    this.renderCellInspector();
    this.scheduleRender(true, 'immediate');
    showBenchToast(`RESET ${meta?.shortName ?? id.toUpperCase()} TO DEFAULT (CTRL+Z TO UNDO)`);
  }

  private syncSkeletonTabs(): void {
    this.root.querySelectorAll<HTMLButtonElement>('#skeleton-tabs .mode-tab').forEach((btn) => {
      const sk = btn.dataset.skel as SkeletonId;
      btn.classList.toggle('active', sk === this.doc.skeletonId);
      btn.classList.toggle('has-draft', this.drafts.has(sk));
    });
    if (this.resetBtnEl) {
      this.resetBtnEl.disabled = !this.drafts.has(this.doc.skeletonId);
    }
  }

  private splitSelected(axis: 'h' | 'v'): void {
    const cell = this.getSelectedCell();
    if (!cell) return;
    const res = splitCellInTree(this.doc.root, cell.id, axis, 0.5);
    this.doc.root = res.root;
    this.selectedCellId = res.newCellId;
    this.renderCellInspector();
    this.scheduleRender(false, 'immediate');
  }

  private swapSelectedParent(): void {
    const cell = this.getSelectedCell();
    if (!cell) return;
    const parent = findParentSplit(this.doc.root, cell.id);
    if (!parent) return;
    this.doc.root = swapSplitChildren(this.doc.root, parent.id);
    this.scheduleRender(false, 'immediate');
  }

  private deleteSelectedCell(): void {
    const all = listCells(this.doc.root);
    if (all.length <= 1) {
      showBenchToast('CANNOT DELETE LAST CELL');
      return;
    }
    const cell = this.getSelectedCell();
    if (!cell) return;
    this.doc.root = removeCellFromTree(this.doc.root, cell.id);
    const remaining = listCells(this.doc.root);
    this.selectedCellId = remaining[0].id;
    this.renderCellInspector();
    this.scheduleRender(false, 'immediate');
  }

  private async handleFontFiles(files: FileList | File[]): Promise<void> {
    try {
      const added = await importFontFiles(files);
      if (added.length > 0) {
        const cell = this.getSelectedCell();
        if (cell && cell.content.kind === 'type') {
          cell.content.fontFamily = added[0].family;
        }
        this.renderCellInspector();
        this.scheduleRender();
        showBenchToast(`LOADED ${added.length} CUSTOM FONT(S) INTO BRUTALBENCH`, {
          tone: 'signal',
        });
      }
    } catch {
      showBenchToast('COULD NOT LOAD FONT FILE', { tone: 'warn' });
    }
  }

  private placeFileInSelectedCell(file: File): void {
    const label = file.name.replace(/\.[^.]+$/, '').toUpperCase();
    // Inline <= 2.5 MB uploads as data URLs so they survive reloads & JSON save/load cleanly
    if (file.size <= 2_500_000) {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string' && reader.result) {
          this.placePlateUrlInSelectedCell(reader.result, label);
        }
      };
      reader.onerror = () => {
        this.placePlateUrlInSelectedCell(URL.createObjectURL(file), label);
      };
      reader.readAsDataURL(file);
      return;
    }
    this.placePlateUrlInSelectedCell(URL.createObjectURL(file), label);
  }

  private placePlateUrlInSelectedCell(src: string, label: string): void {
    const cell = this.getSelectedCell();
    if (!cell) return;
    if (cell.content.kind === 'plate' && cell.content.src.startsWith('blob:') && cell.content.src !== src) {
      URL.revokeObjectURL(cell.content.src);
    }
    if (cell.content.kind !== 'plate') {
      cell.content = defaultPlate({ src, label });
    } else {
      cell.content.src = src;
      cell.content.label = label;
    }
    this.renderCellInspector();
    this.scheduleRender();
    showBenchToast(`PLACED PLATE IN CELL: ${label.slice(0, 24)}`, { tone: 'signal' });
  }

  /* ==================== INSPECTOR: 01 FORMAT & 02 COLOR/GRID ==================== */

  private renderFormatInspector(): void {
    const resolved = resolveTesselColors(this.doc);
    const dim = getDocDimensions(this.doc);
    const fmtSpec = BENCH_FORMATS.find((f) => f.id === this.doc.formatId);
    const fmtBadge = this.root.querySelector('#badge-format');
    if (fmtBadge) {
      fmtBadge.textContent = `${fmtSpec?.label ?? 'CUSTOM'} · ${dim.width}×${dim.height}`;
    }

    const palSpec = getBenchPalette(this.doc.paletteId);
    const palBadge = this.root.querySelector('#badge-palette');
    if (palBadge) {
      palBadge.textContent = this.doc.customColors.enabled
        ? 'CUSTOM'
        : (palSpec?.name.split(' / ')[0] ?? this.doc.paletteId);
    }

    // 01 FORMAT (collapsed by default)
    this.formatBodyEl.innerHTML = `
      <div class="seg-row">
        ${BENCH_FORMATS.map(
          (f) =>
            `<button type="button" class="seg-btn${this.doc.formatId === f.id ? ' active' : ''}" data-fmt="${f.id}" title="${f.printNote ?? f.label}">${f.label}</button>`
        ).join('')}
      </div>
      <div class="custom-dim-row">
        <button type="button" class="seg-btn${this.doc.formatId === 'custom' ? ' active' : ''}" id="btn-fmt-custom">CUSTOM</button>
        <label class="ctrl-num-wrap" title="Custom width (px)">
          <span class="ctrl-unit">W</span>
          <input type="number" class="ctrl-num" id="num-cw" min="240" max="4000" step="10" value="${dim.width}" />
        </label>
        <span class="ctrl-unit">×</span>
        <label class="ctrl-num-wrap" title="Custom height (px)">
          <span class="ctrl-unit">H</span>
          <input type="number" class="ctrl-num" id="num-ch" min="240" max="4000" step="10" value="${dim.height}" />
        </label>
        <span class="ctrl-unit">px</span>
      </div>
      <div class="seg-row cols-2">
        <button type="button" class="seg-btn${this.embedFontsInSvg ? ' active' : ''}" id="btn-embed-f" title="Inline every font the poster uses into exported and copied SVGs, so they render the same anywhere">EMBED FONTS IN SVG</button>
        <button type="button" class="seg-btn${this.doc.showCropMarks ? ' active' : ''}" id="btn-crops-sec">PRINT CROPS</button>
      </div>
    `;

    // 02 COLOR & GRID
    const layoutGrid = getLayoutGrid(this.doc);
    const activePalSpec = getBenchPalette(this.doc.paletteId);
    this.gridBodyEl.innerHTML = `
      <div class="palette-grid">
        ${getAllBenchPalettes()
          .filter((p) => p.bg !== null)
          .map(
            (pal) => `
          <button type="button" class="swatch-btn${!this.doc.customColors.enabled && this.doc.paletteId === pal.id ? ' active' : ''}" data-pal="${pal.id}" title="${escapeAttr(pal.isCustom ? `${pal.name} (Shift+Click to remove)` : pal.name)}">
            <span class="swatch-chip" style="background:${pal.bg};--chip-fg:${pal.previewFg}"></span>
            <span>${pal.name.split(' / ')[0]}</span>
          </button>`
          )
          .join('')}
      </div>
      ${
        !this.doc.customColors.enabled && activePalSpec.isCustom
          ? `<button type="button" class="full-btn" id="btn-del-custom-pal">REMOVE CUSTOM PALETTE (${escapeHtml(activePalSpec.name)}) ×</button>`
          : ''
      }

      <div class="color-pick-row">
        <label class="color-pick"><input type="color" id="clr-paper" value="${resolved.paper}" /><span>PAPER</span></label>
        <label class="color-pick"><input type="color" id="clr-ink" value="${resolved.ink}" /><span>INK</span></label>
        <label class="color-pick"><input type="color" id="clr-spot" value="${resolved.spot}" /><span>SPOT</span></label>
      </div>

      <div class="inline-pair">
        ${renderNumSlider({ id: 'margin', label: 'MARGIN', value: this.doc.outerMargin, min: 0, max: 64, hardMin: 0, hardMax: 160, step: 1, unit: 'px' })}
        ${renderNumSlider({ id: 'gutter', label: 'GUTTER', value: this.doc.gutter, min: 0, max: 32, hardMin: 0, hardMax: 96, step: 1, unit: 'px' })}
      </div>

      <div class="inline-pair">
        ${renderNumSlider({ id: 'rule', label: 'RULE WIDTH', value: this.doc.ruleWidth, min: 0, max: 4, hardMin: 0, hardMax: 16, step: 0.1, decimals: 1, unit: 'px' })}
        <div class="ctrl-row" style="justify-content:flex-end">
          <button type="button" class="seg-btn${this.doc.outerFrame ? ' active' : ''}" id="btn-outer-frame">OUTER BOX</button>
        </div>
      </div>

      <div class="inline-pair">
        ${renderNumSlider({ id: 'gcols', label: 'COLUMNS', value: layoutGrid.columns, min: 0, max: 12, hardMin: 0, hardMax: 24, step: 1 })}
        ${renderNumSlider({ id: 'grows', label: 'ROWS', value: layoutGrid.rows, min: 0, max: 16, hardMin: 0, hardMax: 32, step: 1 })}
      </div>
      <div class="seg-row cols-2">
        <button type="button" class="seg-btn${layoutGrid.snap ? ' active' : ''}" id="btn-grid-snap" title="Dividers and SHUFFLE land on column / row lines. Hold Alt while dragging to place freely.">SNAP TO GRID</button>
        <button type="button" class="seg-btn${this.showGridOverlay ? ' active' : ''}" id="btn-grid-show" title="Show the layout grid on the stage (G). Never exported.">SHOW GRID</button>
      </div>
    `;

    this.formatBodyEl.querySelectorAll<HTMLButtonElement>('[data-fmt]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.doc.formatId = btn.dataset.fmt as BenchFormatId;
        this.renderFormatInspector();
        this.scheduleRender(true);
      });
    });

    const applyCustomDims = () => {
      const cw = Number(this.formatBodyEl.querySelector<HTMLInputElement>('#num-cw')?.value);
      const ch = Number(this.formatBodyEl.querySelector<HTMLInputElement>('#num-ch')?.value);
      if (!Number.isFinite(cw) || !Number.isFinite(ch)) return;
      this.doc.customWidth = Math.max(240, Math.min(4000, Math.round(cw)));
      this.doc.customHeight = Math.max(240, Math.min(4000, Math.round(ch)));
      this.doc.formatId = 'custom';
      this.renderFormatInspector();
      this.scheduleRender(true);
    };
    this.formatBodyEl.querySelector('#btn-fmt-custom')?.addEventListener('click', applyCustomDims);
    this.formatBodyEl.querySelector('#num-cw')?.addEventListener('change', applyCustomDims);
    this.formatBodyEl.querySelector('#num-ch')?.addEventListener('change', applyCustomDims);

    this.formatBodyEl.querySelector('#btn-embed-f')?.addEventListener('click', () => {
      this.embedFontsInSvg = !this.embedFontsInSvg;
      this.renderFormatInspector();
    });

    this.formatBodyEl.querySelector('#btn-crops-sec')?.addEventListener('click', () => {
      this.toggleCropMarks();
    });

    this.gridBodyEl.querySelectorAll<HTMLButtonElement>('[data-pal]').forEach((btn) => {
      btn.addEventListener('click', (ev) => {
        const id = btn.dataset.pal as BenchPaletteId;
        const spec = getBenchPalette(id);
        if (ev.shiftKey && spec.isCustom) {
          void removeCustomBenchPalette(id).then(() => {
            if (this.doc.paletteId === id) this.doc.paletteId = 'paper-ink';
            this.renderFormatInspector();
            this.scheduleRender();
            showBenchToast('REMOVED CUSTOM BUS PALETTE');
          });
          return;
        }
        this.doc.paletteId = id;
        this.doc.customColors.enabled = false;
        this.renderFormatInspector();
        this.scheduleRender();
      });
    });

    this.gridBodyEl.querySelector('#btn-del-custom-pal')?.addEventListener('click', () => {
      const id = this.doc.paletteId;
      void removeCustomBenchPalette(id).then(() => {
        this.doc.paletteId = 'paper-ink';
        this.renderFormatInspector();
        this.scheduleRender();
        showBenchToast('REMOVED CUSTOM BUS PALETTE');
      });
    });

    const bindColor = (sel: string, key: 'paper' | 'ink' | 'spot') => {
      this.gridBodyEl.querySelector<HTMLInputElement>(sel)?.addEventListener('input', (ev) => {
        const cur = resolveTesselColors(this.doc);
        this.doc.customColors = { ...cur, enabled: true, [key]: (ev.target as HTMLInputElement).value };
        this.doc.invertPalette = false;
        if (palBadge) palBadge.textContent = 'CUSTOM';
        this.scheduleRender();
      });
    };
    bindColor('#clr-paper', 'paper');
    bindColor('#clr-ink', 'ink');
    bindColor('#clr-spot', 'spot');

    bindNumSlider(this.gridBodyEl, { id: 'margin', min: 0, max: 64, hardMin: 0, hardMax: 160, step: 1 }, (v) => {
      this.doc.outerMargin = v;
      this.scheduleRender();
    });
    bindNumSlider(this.gridBodyEl, { id: 'gutter', min: 0, max: 32, hardMin: 0, hardMax: 96, step: 1 }, (v) => {
      this.doc.gutter = v;
      this.scheduleRender();
    });
    bindNumSlider(this.gridBodyEl, { id: 'rule', min: 0, max: 4, hardMin: 0, hardMax: 16, step: 0.1, decimals: 1 }, (v) => {
      this.doc.ruleWidth = v;
      this.scheduleRender();
    });
    bindNumSlider(this.gridBodyEl, { id: 'gcols', min: 0, max: 12, hardMin: 0, hardMax: 24, step: 1 }, (v) => {
      this.setLayoutGrid({ columns: Math.round(v) });
    });
    bindNumSlider(this.gridBodyEl, { id: 'grows', min: 0, max: 16, hardMin: 0, hardMax: 32, step: 1 }, (v) => {
      this.setLayoutGrid({ rows: Math.round(v) });
    });
    this.gridBodyEl.querySelector('#btn-grid-snap')?.addEventListener('click', () => {
      this.setLayoutGrid({ snap: !getLayoutGrid(this.doc).snap });
      this.renderFormatInspector();
    });
    this.gridBodyEl.querySelector('#btn-grid-show')?.addEventListener('click', () => {
      this.toggleGridOverlay();
      this.renderFormatInspector();
    });
    this.gridBodyEl.querySelector('#btn-outer-frame')?.addEventListener('click', () => {
      this.doc.outerFrame = !this.doc.outerFrame;
      this.renderFormatInspector();
      this.scheduleRender();
    });
  }

  /* ==================== INSPECTOR: 02 SELECTED CELL ==================== */

  private renderCellInspector(): void {
    this.trayHandle?.destroy();
    this.trayHandle = null;
    this.plateSendToMenu?.destroy();
    this.plateSendToMenu = null;
    const cell = this.getSelectedCell();
    const badge = this.root.querySelector('#badge-cell-kind');
    if (!cell) {
      this.cellBodyEl.innerHTML = `<div class="tray-note">Click any cell on the poster to edit it.</div>`;
      return;
    }
    if (badge) badge.textContent = cell.content.kind.toUpperCase();

    let modeBody = '';
    const c = cell.content;

    if (c.kind === 'type') {
      const fonts = getAllFontEntries();
      const showSize = c.mode !== 'fit-display';
      const showTrack = c.mode !== 'vertical' && c.mode !== 'justified';
      const showLead = c.mode !== 'rotated-90';
      const showEcho = c.mode === 'rotated-90' || c.mode === 'fit-display';
      // Every control stays in place; ones that don't apply to this flow mode are disabled.
      const sliderGrid = `
        <div class="inline-pair">
          ${renderNumSlider({ id: 'tsize', label: 'SIZE', value: c.sizePct, min: 1.0, max: 16, hardMin: 0.5, hardMax: 40, step: 0.1, decimals: 1, unit: '%', disabled: !showSize })}
          ${renderNumSlider({ id: 'ttrack', label: 'TRACKING', value: c.trackingEm, min: -0.08, max: 0.24, hardMin: -0.25, hardMax: 1.0, step: 0.01, decimals: 2, unit: 'em', disabled: !showTrack })}
        </div>
        <div class="inline-pair">
          ${renderNumSlider({ id: 'tlead', label: 'LEADING', value: c.lineHeight, min: 0.8, max: 1.8, hardMin: 0.5, hardMax: 3.0, step: 0.01, decimals: 2, disabled: !showLead })}
          ${renderNumSlider({ id: 'techo', label: 'ECHO STACK', value: c.echoCount, min: 1, max: 4, hardMin: 1, hardMax: 8, step: 1, unit: '×', disabled: !showEcho })}
        </div>`;

      const showAlign = c.mode !== 'vertical' && c.mode !== 'rotated-90' && c.mode !== 'justified';
      const showValign = c.mode !== 'vertical' && c.mode !== 'rotated-90';

      modeBody = `
        <textarea class="field-textarea" id="txt-val" placeholder="Type text...">${escapeHtml(c.text)}</textarea>
        <div class="ctrl-row">
          <div class="ctrl-label"><span>FLOW MODE</span></div>
          <div class="seg-row">
            ${(
              [
                ['standard', 'STD'],
                ['justified', 'JUSTIFY'],
                ['vertical', 'VERT CJK'],
                ['rotated-90', 'ROT 90°'],
                ['fit-display', 'FIT DISP'],
                ['colophon', 'COLO'],
              ] as [TypeFlowMode, string][]
            )
              .map(
                ([m, lbl]) =>
                  `<button type="button" class="seg-btn${c.mode === m ? ' active' : ''}" data-tmode="${m}">${lbl}</button>`
              )
              .join('')}
          </div>
        </div>
        <div class="ctrl-row">
          <div class="ctrl-label">
            <span>TYPEFACE</span>
            <span style="display:inline-flex;gap:4px">
              <button type="button" class="micro-btn" id="btn-font-upload" title="Import .TTF / .OTF / .WOFF2 font into shared BRUTALBENCH store">+ FONT ↑</button>
              ${
                fonts.find((f) => f.family === c.fontFamily)?.isCustom
                  ? `<button type="button" class="micro-btn" id="btn-font-del" title="Remove active custom font from shared BRUTALBENCH store">×</button>`
                  : ''
              }
            </span>
          </div>
          <select class="field-select" id="sel-font">
            ${fonts
              .map(
                (f) =>
                  `<option value="${escapeAttr(f.family)}"${c.fontFamily === f.family ? ' selected' : ''}>${escapeHtml(f.label)}</option>`
              )
              .join('')}
          </select>
        </div>
        ${sliderGrid}
        <div class="inline-pair">
          <div class="ctrl-row${showAlign ? '' : ' is-disabled'}">
            <div class="ctrl-label"><span>ALIGN</span></div>
            <div class="seg-row">
              ${(['left', 'center', 'right'] as const)
                .map(
                  (a) =>
                    `<button type="button" class="seg-btn${c.align === a ? ' active' : ''}" data-talign="${a}"${showAlign ? '' : ' disabled'}>${a[0].toUpperCase()}</button>`
                )
                .join('')}
            </div>
          </div>
          <div class="ctrl-row${showValign ? '' : ' is-disabled'}">
            <div class="ctrl-label"><span>VERTICAL</span></div>
            <div class="seg-row">
              ${(
                [
                  ['top', 'TOP'],
                  ['middle', 'MID'],
                  ['bottom', 'BOT'],
                ] as const
              )
                .map(
                  ([v, lbl]) =>
                    `<button type="button" class="seg-btn${c.valign === v ? ' active' : ''}" data-tvalign="${v}"${showValign ? '' : ' disabled'}>${lbl}</button>`
                )
                .join('')}
            </div>
          </div>
        </div>
        <div class="inline-pair">
          <div class="ctrl-row">
            <div class="ctrl-label"><span>INK</span></div>
            <div class="seg-row">
              ${(['ink', 'paper', 'spot'] as ColorRole[])
                .map(
                  (r) =>
                    `<button type="button" class="seg-btn${c.ink === r ? ' active' : ''}" data-tink="${r}">${r.toUpperCase()}</button>`
                )
                .join('')}
            </div>
          </div>
          <div class="ctrl-row">
            <div class="ctrl-label"><span>STYLE</span></div>
            <div class="seg-row cols-4">
              <button type="button" class="seg-btn${c.uppercase ? ' active' : ''}" id="btn-tcaps" title="Uppercase">CAPS</button>
              <button type="button" class="seg-btn${c.italic ? ' active' : ''}" id="btn-titalic" title="Italic">ITAL</button>
              <button type="button" class="seg-btn${c.weight >= 700 ? ' active' : ''}" id="btn-tbold" title="Bold weight">BOLD</button>
              <button type="button" class="seg-btn${c.outlineOnly ? ' active' : ''}" id="btn-toutline" title="Stroke outline only">OUTL</button>
            </div>
          </div>
        </div>
        <div class="ctrl-row">
          <div class="ctrl-label"><span>INLINE GLYPH</span></div>
          <select class="field-select" id="sel-glyph">
            ${(
              [
                ['none', 'NONE'],
                ['arrow-right', 'ARROW →'],
                ['arrow-down', 'ARROW ↓'],
                ['circle-down', 'CIRCLE ↓'],
                ['star-4', '4-PT STAR ✦'],
                ['star-rule', 'STAR RULE ✦──✦'],
              ] as [InlineGlyphId, string][]
            )
              .map(([g, l]) => `<option value="${g}"${c.glyph === g ? ' selected' : ''}>${l}</option>`)
              .join('')}
          </select>
        </div>
      `;
    } else if (c.kind === 'primitive') {
      const variants = PRIM_VARIANTS[c.primitiveId];
      const showDir =
        c.primitiveId === 'stripes' ||
        c.primitiveId === 'meter' ||
        (c.primitiveId === 'circles' && c.variant === 0);
      const showFillToggle = c.primitiveId === 'circles';
      const showCount =
        c.primitiveId !== 'x-cross' && !(c.primitiveId === 'meter' && c.variant === 1);
      const showStrokeOrFill =
        c.primitiveId === 'meter' ||
        c.primitiveId === 'x-cross' ||
        c.primitiveId === 'circles' ||
        c.primitiveId === 'hatch' ||
        (c.primitiveId === 'checker' && c.variant === 1);

      const isMeter = c.primitiveId === 'meter';
      const primSliders = `
        <div class="inline-pair">
          ${renderNumSlider({ id: 'pcount', label: 'COUNT', value: c.count, min: 2, max: 28, hardMin: 1, hardMax: 80, step: 1, disabled: !showCount })}
          ${
            isMeter
              ? renderNumSlider({ id: 'psw', label: 'FILL', value: Math.round(Math.max(0, Math.min(100, c.strokeWidth * 10))), min: 0, max: 100, hardMin: 0, hardMax: 100, step: 1, decimals: 0, unit: '%' })
              : renderNumSlider({ id: 'psw', label: 'STROKE', value: c.strokeWidth, min: 0.5, max: 10, hardMin: 0.2, hardMax: 32, step: 0.1, decimals: 1, unit: 'px', disabled: !showStrokeOrFill })
          }
        </div>`;

      modeBody = `
        <div class="ctrl-row">
          <div class="ctrl-label"><span>STRUCTURAL PRIMITIVE</span></div>
          <div class="seg-row">
            ${(
              [
                ['stripes', 'STRIPES'],
                ['x-cross', 'X-CROSS'],
                ['circles', 'CIRCLES'],
                ['checker', 'CHECKER'],
                ['hatch', 'HATCH'],
                ['meter', 'METER'],
              ] as [StructuralPrimitiveId, string][]
            )
              .map(
                ([pid, lbl]) =>
                  `<button type="button" class="seg-btn${c.primitiveId === pid ? ' active' : ''}" data-prim="${pid}">${lbl}</button>`
              )
              .join('')}
          </div>
        </div>
        <div class="ctrl-row${variants ? '' : ' is-disabled'}">
          <div class="ctrl-label"><span>STYLE</span></div>
          <div class="seg-row${variants?.length === 2 ? ' cols-2' : ''}">
            ${(variants ?? ['—'])
              .map(
                (lbl, idx) =>
                  `<button type="button" class="seg-btn${variants && c.variant === idx ? ' active' : ''}" data-pvar="${idx}"${variants ? '' : ' disabled'}>${escapeHtml(lbl)}</button>`
              )
              .join('')}
          </div>
        </div>
        <div class="inline-pair">
          <div class="ctrl-row${showDir ? '' : ' is-disabled'}">
            <div class="ctrl-label"><span>ORIENTATION</span></div>
            <div class="seg-row cols-2">
              <button type="button" class="seg-btn${c.direction === 'h' ? ' active' : ''}" data-pdir="h"${showDir ? '' : ' disabled'}>HORIZ</button>
              <button type="button" class="seg-btn${c.direction === 'v' ? ' active' : ''}" data-pdir="v"${showDir ? '' : ' disabled'}>VERT</button>
            </div>
          </div>
          <div class="ctrl-row${showFillToggle ? '' : ' is-disabled'}">
            <div class="ctrl-label"><span>SOLID</span></div>
            <button type="button" class="seg-btn${showFillToggle && c.filled ? ' active' : ''}" id="btn-pfill"${showFillToggle ? '' : ' disabled'}>${c.filled ? 'FILLED' : 'OUTLINE'}</button>
          </div>
        </div>
        ${primSliders}
        <div class="ctrl-row">
          <div class="ctrl-label"><span>PRIMITIVE INK</span></div>
          <div class="seg-row">
            ${(['ink', 'paper', 'spot'] as ColorRole[])
              .map(
                (r) =>
                  `<button type="button" class="seg-btn${c.ink === r ? ' active' : ''}" data-pink="${r}">${r.toUpperCase()}</button>`
              )
              .join('')}
          </div>
        </div>
        ${
          c.primitiveId === 'x-cross'
            ? `<div class="ctrl-row">
                <div class="ctrl-label"><span>EMBEDDED COLOPHON</span></div>
                <textarea class="field-textarea" id="txt-pcaption" placeholder="Optional caption...">${escapeHtml(c.caption ?? '')}</textarea>
              </div>`
            : ''
        }
      `;
    } else if (c.kind === 'plate') {
      modeBody = `
        <div class="plate-upload-row">
          <button type="button" class="full-btn" id="btn-plate-upload">${c.src ? 'REPLACE IMAGE / SVG ↑' : 'UPLOAD IMAGE / SVG INTO CELL ↑'}</button>
          <button type="button" class="seg-btn" id="btn-plate-clear" title="Clear image from cell"${c.src ? '' : ' disabled'}>CLEAR</button>
        </div>
        <div class="inline-pair">
          <div class="seg-row cols-2">
            <button type="button" class="seg-btn${c.fit === 'contain' ? ' active' : ''}" data-pfit="contain">CONTAIN</button>
            <button type="button" class="seg-btn${c.fit === 'cover' ? ' active' : ''}" data-pfit="cover">COVER</button>
          </div>
          <div class="seg-row">
            <button type="button" class="seg-btn${c.multiplyKnockout ? ' active' : ''}" id="btn-pmult" title="Multiply white paper away on colored stock">MULT</button>
            <button type="button" class="seg-btn${c.invert ? ' active' : ''}" id="btn-pinv">INV</button>
            <button type="button" class="seg-btn${c.flipX ? ' active' : ''}" id="btn-pflip">FLIP</button>
          </div>
        </div>
        ${renderNumSlider({ id: 'pzoom', label: 'ZOOM', value: c.zoom, min: 0.4, max: 2.6, hardMin: 0.1, hardMax: 8.0, step: 0.01, decimals: 2, unit: '×' })}
        <div class="inline-pair">
          ${renderNumSlider({ id: 'ppanx', label: 'PAN X', value: Math.round(c.panX * 100), min: -60, max: 60, hardMin: -150, hardMax: 150, step: 1, decimals: 0, unit: '%', disabled: !c.src })}
          ${renderNumSlider({ id: 'ppany', label: 'PAN Y', value: Math.round(c.panY * 100), min: -60, max: 60, hardMin: -150, hardMax: 150, step: 1, decimals: 0, unit: '%', disabled: !c.src })}
        </div>
        <div class="ctrl-row">
          <div class="ctrl-label"><span>CELL BACKDROP</span></div>
          <div class="seg-row cols-4">
            ${(
              [
                ['none', 'NONE'],
                ['square-grid', 'GRID'],
                ['concentric-rings', 'RINGS'],
                ['diagonal-hatch', 'HATCH'],
              ] as [PlateBackdropId, string][]
            )
              .map(
                ([b, lbl]) =>
                  `<button type="button" class="seg-btn${c.backdrop === b ? ' active' : ''}" data-pback="${b}">${lbl}</button>`
              )
              .join('')}
          </div>
        </div>
        <div class="ctrl-row">
          <div class="ctrl-label"><span>CORNER BADGE (E.G. N1)</span></div>
          <input class="field-input" id="inp-cbadge" type="text" placeholder="Optional corner stamp..." value="${escapeAttr(c.cornerBadge)}" />
        </div>
        <div class="ctrl-row">
          <div class="ctrl-label"><span>SEND PLATE</span></div>
          <div id="plate-sendto-slot"></div>
        </div>
        <div class="ctrl-row" id="tessel-bench-tray"></div>
      `;
    }

    this.cellBodyEl.innerHTML = `
      <div class="ctrl-row">
        <div class="ctrl-label"><span>CONTENT TYPE</span></div>
        <div class="seg-row cols-4">
          ${(['solid', 'type', 'primitive', 'plate'] as const)
            .map(
              (k) =>
                `<button type="button" class="seg-btn${cell.content.kind === k ? ' active' : ''}" data-ckind="${k}">${
                  k === 'primitive' ? 'PRIM' : k.toUpperCase()
                }</button>`
            )
            .join('')}
        </div>
      </div>

      <div class="inline-pair">
        <div class="ctrl-row">
          <div class="ctrl-label"><span>CELL FILL</span></div>
          <div class="seg-row">
            ${(['paper', 'ink', 'spot'] as ColorRole[])
              .map(
                (r) =>
                  `<button type="button" class="seg-btn${cell.bg === r ? ' active' : ''}" data-cbg="${r}">${r.toUpperCase()}</button>`
              )
              .join('')}
          </div>
        </div>
        ${renderNumSlider({ id: 'cpad', label: 'PADDING', value: cell.pad, min: 0, max: 48, hardMin: 0, hardMax: 140, step: 1, unit: 'px' })}
      </div>

      <div class="ctrl-row">
        <div class="ctrl-label"><span>CELL FRAME</span></div>
        <div class="seg-row cols-4">
          ${(['none', 'hairline', 'heavy', 'pill'] as CellFrameStyle[])
            .map(
              (fr) =>
                `<button type="button" class="seg-btn${cell.frame === fr ? ' active' : ''}" data-cframe="${fr}">${fr.toUpperCase()}</button>`
            )
            .join('')}
        </div>
      </div>

      ${modeBody}
    `;

    // Cell base bindings
    this.cellBodyEl.querySelectorAll<HTMLButtonElement>('[data-ckind]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextKind = btn.dataset.ckind as LeafCell['content']['kind'];
        if (nextKind === cell.content.kind) return;
        if (nextKind === 'solid') cell.content = { kind: 'solid' };
        else if (nextKind === 'type') cell.content = defaultType();
        else if (nextKind === 'primitive') cell.content = defaultPrimitive();
        else cell.content = defaultPlate();
        this.renderCellInspector();
        this.scheduleRender();
      });
    });

    this.cellBodyEl.querySelectorAll<HTMLButtonElement>('[data-cbg]').forEach((btn) => {
      btn.addEventListener('click', () => {
        cell.bg = btn.dataset.cbg as ColorRole;
        this.renderCellInspector();
        this.scheduleRender();
      });
    });

    bindNumSlider(this.cellBodyEl, { id: 'cpad', min: 0, max: 48, hardMin: 0, hardMax: 140, step: 1 }, (v) => {
      cell.pad = v;
      this.scheduleRender();
    });

    this.cellBodyEl.querySelectorAll<HTMLButtonElement>('[data-cframe]').forEach((btn) => {
      btn.addEventListener('click', () => {
        cell.frame = btn.dataset.cframe as CellFrameStyle;
        this.renderCellInspector();
        this.scheduleRender();
      });
    });

    // Mode-specific bindings
    if (c.kind === 'type') {
      this.cellBodyEl.querySelector('#txt-val')?.addEventListener('input', (ev) => {
        c.text = (ev.target as HTMLTextAreaElement).value;
        this.scheduleRender();
      });
      this.cellBodyEl.querySelectorAll<HTMLButtonElement>('[data-tmode]').forEach((btn) => {
        btn.addEventListener('click', () => {
          c.mode = btn.dataset.tmode as TypeFlowMode;
          this.renderCellInspector();
          this.scheduleRender();
        });
      });
      this.cellBodyEl.querySelector('#sel-font')?.addEventListener('change', (ev) => {
        c.fontFamily = (ev.target as HTMLSelectElement).value;
        this.renderCellInspector();
        this.scheduleRender();
      });
      this.cellBodyEl.querySelector('#btn-font-upload')?.addEventListener('click', () => {
        this.fileFontInputEl.click();
      });
      this.cellBodyEl.querySelector('#btn-font-del')?.addEventListener('click', () => {
        const activeCustom = getAllFontEntries().find((f) => f.family === c.fontFamily && f.isCustom);
        if (!activeCustom) return;
        void removeBenchFont(activeCustom.id).then(() => {
          c.fontFamily = CURATED_FONTS[0].family;
          this.renderCellInspector();
          this.scheduleRender();
          showBenchToast(`REMOVED CUSTOM FONT: ${activeCustom.label}`);
        });
      });
      bindNumSlider(this.cellBodyEl, { id: 'tsize', min: 1.0, max: 16, hardMin: 0.5, hardMax: 40, step: 0.1, decimals: 1 }, (v) => {
        c.sizePct = v;
        this.scheduleRender();
      });
      bindNumSlider(this.cellBodyEl, { id: 'ttrack', min: -0.08, max: 0.24, hardMin: -0.25, hardMax: 1.0, step: 0.01, decimals: 2 }, (v) => {
        c.trackingEm = v;
        this.scheduleRender();
      });
      bindNumSlider(this.cellBodyEl, { id: 'tlead', min: 0.8, max: 1.8, hardMin: 0.5, hardMax: 3.0, step: 0.01, decimals: 2 }, (v) => {
        c.lineHeight = v;
        this.scheduleRender();
      });
      bindNumSlider(this.cellBodyEl, { id: 'techo', min: 1, max: 4, hardMin: 1, hardMax: 8, step: 1 }, (v) => {
        c.echoCount = Math.round(v);
        this.scheduleRender();
      });
      this.cellBodyEl.querySelectorAll<HTMLButtonElement>('[data-talign]').forEach((btn) => {
        btn.addEventListener('click', () => {
          c.align = btn.dataset.talign as typeof c.align;
          this.renderCellInspector();
          this.scheduleRender();
        });
      });
      this.cellBodyEl.querySelectorAll<HTMLButtonElement>('[data-tvalign]').forEach((btn) => {
        btn.addEventListener('click', () => {
          c.valign = btn.dataset.tvalign as typeof c.valign;
          this.renderCellInspector();
          this.scheduleRender();
        });
      });
      this.cellBodyEl.querySelectorAll<HTMLButtonElement>('[data-tink]').forEach((btn) => {
        btn.addEventListener('click', () => {
          c.ink = btn.dataset.tink as ColorRole;
          this.renderCellInspector();
          this.scheduleRender();
        });
      });
      this.cellBodyEl.querySelector('#btn-tcaps')?.addEventListener('click', () => {
        c.uppercase = !c.uppercase;
        this.renderCellInspector();
        this.scheduleRender();
      });
      this.cellBodyEl.querySelector('#btn-titalic')?.addEventListener('click', () => {
        c.italic = !c.italic;
        this.renderCellInspector();
        this.scheduleRender();
      });
      this.cellBodyEl.querySelector('#btn-toutline')?.addEventListener('click', () => {
        c.outlineOnly = !c.outlineOnly;
        this.renderCellInspector();
        this.scheduleRender();
      });
      this.cellBodyEl.querySelector('#btn-tbold')?.addEventListener('click', () => {
        c.weight = c.weight >= 700 ? 400 : 800;
        this.renderCellInspector();
        this.scheduleRender();
      });
      this.cellBodyEl.querySelector('#sel-glyph')?.addEventListener('change', (ev) => {
        c.glyph = (ev.target as HTMLSelectElement).value as InlineGlyphId;
        this.scheduleRender();
      });
    } else if (c.kind === 'primitive') {
      this.cellBodyEl.querySelectorAll<HTMLButtonElement>('[data-prim]').forEach((btn) => {
        btn.addEventListener('click', () => {
          c.primitiveId = btn.dataset.prim as StructuralPrimitiveId;
          const vars = PRIM_VARIANTS[c.primitiveId];
          if (vars && c.variant >= vars.length) c.variant = 0;
          this.renderCellInspector();
          this.scheduleRender();
        });
      });
      this.cellBodyEl.querySelectorAll<HTMLButtonElement>('[data-pvar]').forEach((btn) => {
        btn.addEventListener('click', () => {
          c.variant = Number(btn.dataset.pvar);
          this.renderCellInspector();
          this.scheduleRender();
        });
      });
      this.cellBodyEl.querySelectorAll<HTMLButtonElement>('[data-pdir]').forEach((btn) => {
        btn.addEventListener('click', () => {
          c.direction = btn.dataset.pdir as 'h' | 'v';
          this.renderCellInspector();
          this.scheduleRender();
        });
      });
      this.cellBodyEl.querySelector('#btn-pfill')?.addEventListener('click', () => {
        c.filled = !c.filled;
        this.renderCellInspector();
        this.scheduleRender();
      });
      bindNumSlider(this.cellBodyEl, { id: 'pcount', min: 2, max: 28, hardMin: 1, hardMax: 80, step: 1 }, (v) => {
        c.count = Math.round(v);
        this.scheduleRender();
      });
      if (c.primitiveId === 'meter') {
        bindNumSlider(this.cellBodyEl, { id: 'psw', min: 0, max: 100, hardMin: 0, hardMax: 100, step: 1, decimals: 0 }, (v) => {
          c.strokeWidth = v / 10;
          this.scheduleRender();
        });
      } else {
        bindNumSlider(this.cellBodyEl, { id: 'psw', min: 0.5, max: 10, hardMin: 0.2, hardMax: 32, step: 0.1, decimals: 1 }, (v) => {
          c.strokeWidth = v;
          this.scheduleRender();
        });
      }
      this.cellBodyEl.querySelectorAll<HTMLButtonElement>('[data-pink]').forEach((btn) => {
        btn.addEventListener('click', () => {
          c.ink = btn.dataset.pink as ColorRole;
          this.renderCellInspector();
          this.scheduleRender();
        });
      });
      this.cellBodyEl.querySelector('#txt-pcaption')?.addEventListener('input', (ev) => {
        c.caption = (ev.target as HTMLTextAreaElement).value;
        this.scheduleRender();
      });
    } else if (c.kind === 'plate') {
      this.cellBodyEl
        .querySelector('#btn-plate-upload')
        ?.addEventListener('click', () => this.fileImgInputEl.click());
      this.cellBodyEl.querySelector('#btn-plate-clear')?.addEventListener('click', () => {
        if (c.src.startsWith('blob:')) {
          URL.revokeObjectURL(c.src);
        }
        c.src = '';
        c.panX = 0;
        c.panY = 0;
        c.zoom = 1;
        this.renderCellInspector();
        this.scheduleRender(false, 'immediate');
      });
      const trayHost = this.cellBodyEl.querySelector<HTMLElement>('#tessel-bench-tray');
      if (trayHost) {
        this.trayHandle = mountBenchTransferTray(trayHost, {
          currentApp: 'tesselator',
          limit: 8,
          filter: (a) => Boolean(a.hasBlob) && !(a.fromApp === 'tesselator' && a.kind === 'cover-preview'),
          onSelectAsset: (asset) => {
            if (asset.blob) {
              this.placePlateUrlInSelectedCell(URL.createObjectURL(asset.blob), asset.label);
            }
          },
        });
      }
      this.cellBodyEl.querySelectorAll<HTMLButtonElement>('[data-pfit]').forEach((btn) => {
        btn.addEventListener('click', () => {
          c.fit = btn.dataset.pfit as 'contain' | 'cover';
          this.renderCellInspector();
          this.scheduleRender();
        });
      });
      this.cellBodyEl.querySelector('#btn-pmult')?.addEventListener('click', () => {
        c.multiplyKnockout = !c.multiplyKnockout;
        this.renderCellInspector();
        this.scheduleRender();
      });
      this.cellBodyEl.querySelector('#btn-pinv')?.addEventListener('click', () => {
        c.invert = !c.invert;
        this.renderCellInspector();
        this.scheduleRender();
      });
      this.cellBodyEl.querySelector('#btn-pflip')?.addEventListener('click', () => {
        c.flipX = !c.flipX;
        this.renderCellInspector();
        this.scheduleRender();
      });
      bindNumSlider(this.cellBodyEl, { id: 'pzoom', min: 0.4, max: 2.6, hardMin: 0.1, hardMax: 8.0, step: 0.01, decimals: 2 }, (v) => {
        c.zoom = v;
        this.scheduleRender();
      });
      bindNumSlider(this.cellBodyEl, { id: 'ppanx', min: -60, max: 60, hardMin: -150, hardMax: 150, step: 1, decimals: 0 }, (v) => {
        c.panX = v / 100;
        this.scheduleRender();
      });
      bindNumSlider(this.cellBodyEl, { id: 'ppany', min: -60, max: 60, hardMin: -150, hardMax: 150, step: 1, decimals: 0 }, (v) => {
        c.panY = v / 100;
        this.scheduleRender();
      });
      this.cellBodyEl.querySelectorAll<HTMLButtonElement>('[data-pback]').forEach((btn) => {
        btn.addEventListener('click', () => {
          c.backdrop = btn.dataset.pback as PlateBackdropId;
          this.renderCellInspector();
          this.scheduleRender();
        });
      });
      this.cellBodyEl.querySelector('#inp-cbadge')?.addEventListener('input', (ev) => {
        c.cornerBadge = (ev.target as HTMLInputElement).value;
        this.scheduleRender();
      });
      const sendSlot = this.cellBodyEl.querySelector<HTMLElement>('#plate-sendto-slot');
      if (sendSlot) {
        const menu = createBenchSendToMenu({
          currentApp: 'tesselator',
          kind: 'plate-image',
          label: 'SEND TO ▾',
          buttonClassName: 'full-btn',
          onSelectTarget: (target) => this.sendSelectedPlateToStudio(target),
        });
        menu.classList.add('is-block');
        const trigger = menu.querySelector('button');
        if (trigger && !c.src) {
          trigger.disabled = true;
          trigger.title = 'Place an image in this cell first';
        }
        sendSlot.replaceWith(menu);
        this.plateSendToMenu = menu;
      }
    }
  }

  /* ==================== LIVE STAGE RENDER & DRAGGABLE DIVIDERS ==================== */

  private scheduleRender(
    fitAfter = false,
    recordHistory: 'immediate' | 'debounced' | false = 'debounced'
  ): void {
    if (recordHistory === 'immediate') {
      this.commitHistory(true);
    } else if (recordHistory === 'debounced') {
      this.commitHistory(false);
    }
    if (this.renderScheduled) return;
    this.renderScheduled = true;
    requestAnimationFrame(() => {
      this.renderScheduled = false;
      this.renderPoster(fitAfter);
    });
  }

  private renderPoster(fitAfter = false): void {
    const res = buildTesselSvg(this.doc, { forExport: false });
    this.lastCells = res.cells;
    this.lastDividers = res.dividers;

    this.artboardSurfaceEl.style.width = `${res.width}px`;
    this.artboardSurfaceEl.style.height = `${res.height}px`;
    this.artboardSvgHostEl.innerHTML = res.svg;
    this.hudDimEl.textContent = `${res.width}×${res.height}`;
    this.hudCellsEl.textContent = String(res.cells.length);

    this.renderInteractiveOverlay();
    if (fitAfter) {
      requestAnimationFrame(() => this.viewport.fit());
    }
  }

  private renderInteractiveOverlay(): void {
    this.artboardOverlayEl.innerHTML = '';
    this.renderGridOverlay();

    // Cell hitboxes
    for (let i = 0; i < this.lastCells.length; i++) {
      const { cell, rect } = this.lastCells[i];
      const div = document.createElement('div');
      div.className = `cell-hit${cell.id === this.selectedCellId ? ' selected' : ''}`;
      div.style.left = `${rect.x}px`;
      div.style.top = `${rect.y}px`;
      div.style.width = `${rect.w}px`;
      div.style.height = `${rect.h}px`;
      div.innerHTML = `<span class="cell-tag">${i + 1} · ${cell.content.kind.toUpperCase()}</span>`;
      div.addEventListener('pointerdown', (ev) => {
        if (ev.button !== 0) return;
        ev.stopPropagation();
        this.selectedCellId = cell.id;
        this.renderCellInspector();
        this.renderInteractiveOverlay();
      });
      div.addEventListener('dblclick', (ev) => {
        ev.stopPropagation();
        this.selectedCellId = cell.id;
        if (!this.openSections.cell) {
          this.openSections.cell = true;
          this.root.querySelector('[data-sec="cell"]')?.classList.remove('collapsed');
        }
        this.renderCellInspector();
        this.renderInteractiveOverlay();
        if (cell.content.kind === 'type') {
          const ta = this.cellBodyEl.querySelector<HTMLTextAreaElement>('#txt-val');
          if (ta) {
            ta.focus();
            ta.select();
          }
        } else if (cell.content.kind === 'plate' && !cell.content.src) {
          this.fileImgInputEl.click();
        }
      });
      this.artboardOverlayEl.appendChild(div);
    }

    // Live draggable BSP divider bars (+ double-click to toggle showRule!)
    const hitThickness = 14;
    for (const d of this.lastDividers) {
      const bar = document.createElement('div');
      bar.className = `divider-handle axis-${d.axis}`;
      bar.title = 'Drag to resize cells · Double-click to toggle hairline rule';
      if (d.axis === 'v') {
        bar.style.left = `${d.x1 - hitThickness * 0.5}px`;
        bar.style.top = `${d.y1}px`;
        bar.style.width = `${hitThickness}px`;
        bar.style.height = `${Math.max(4, d.y2 - d.y1)}px`;
      } else {
        bar.style.left = `${d.x1}px`;
        bar.style.top = `${d.y1 - hitThickness * 0.5}px`;
        bar.style.width = `${Math.max(4, d.x2 - d.x1)}px`;
        bar.style.height = `${hitThickness}px`;
      }

      bar.addEventListener('dblclick', (ev) => {
        ev.stopPropagation();
        this.doc.root = toggleSplitRule(this.doc.root, d.splitId);
        this.scheduleRender(false, 'immediate');
      });

      bar.addEventListener('pointerdown', (ev) => {
        if (ev.button !== 0) return;
        ev.stopPropagation();
        ev.preventDefault();
        bar.classList.add('dragging');
        const startClient = d.axis === 'v' ? ev.clientX : ev.clientY;
        const startPos = d.axis === 'v' ? d.x1 : d.y1;
        const grid = getLayoutGrid(this.doc);
        const geo = computeLayoutGrid(this.doc);
        const gutter = geo.gutter;
        const targets = d.axis === 'v' ? geo.xs : geo.ys;
        let moved = false;
        this.draggingDivider = grid.snap && targets.length > 0;
        if (this.draggingDivider) this.renderInteractiveOverlay();

        const onMove = (me: PointerEvent) => {
          const zoom = this.viewport.getState().zoom || 1;
          const delta = ((d.axis === 'v' ? me.clientX : me.clientY) - startClient) / zoom;
          if (Math.abs(delta) > 1) moved = true;
          let pos = startPos + delta;
          // Snap within ~10 screen px; Alt places freely
          if (grid.snap && !me.altKey) pos = snapToNearest(pos, targets, 10 / zoom) ?? pos;
          this.doc.root = updateSplitRatio(
            this.doc.root,
            d.splitId,
            ratioForDividerPos(d.axis, d.parentRect, gutter, pos)
          );
          this.scheduleRender(false, false);
        };

        const onUp = () => {
          bar.classList.remove('dragging');
          if (this.draggingDivider) {
            this.draggingDivider = false;
            this.renderInteractiveOverlay();
          }
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          if (moved) this.commitHistory(true);
        };

        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
      });

      this.artboardOverlayEl.appendChild(bar);
    }
  }

  /** Column / row bands on the stage only (never in exports). */
  private renderGridOverlay(): void {
    if (!this.showGridOverlay && !this.draggingDivider) return;
    const geo = computeLayoutGrid(this.doc);
    const layer = document.createElement('div');
    layer.className = 'layout-grid-overlay';
    for (const [band, cls] of [
      ...geo.columnBands.map((b) => [b, 'col'] as const),
      ...geo.rowBands.map((b) => [b, 'row'] as const),
    ]) {
      const el = document.createElement('div');
      el.className = `layout-grid-band ${cls}`;
      el.style.left = `${band.x}px`;
      el.style.top = `${band.y}px`;
      el.style.width = `${band.w}px`;
      el.style.height = `${band.h}px`;
      layer.appendChild(el);
    }
    this.artboardOverlayEl.appendChild(layer);
  }

  /* ==================== BRUTALBENCH TWO-WAY HANDOFF ==================== */

  private async initBenchHandoff(): Promise<void> {
    this.busController = createStudioBusController({
      appId: 'tesselator',
      onReceiveAsset: (asset, info) => {
        if (!asset.blob) return;
        if (info.via === 'hash' || asset.kind === 'plate-image') {
          this.placePlateUrlInSelectedCell(URL.createObjectURL(asset.blob), asset.label);
          return;
        }
        showBenchToast(`RECEIVED FROM ${asset.fromApp.toUpperCase()}: ${asset.label}`, {
          tone: 'signal',
          durationMs: 12000,
          actionLabel: 'PLACE IN CELL',
          onAction: () => {
            if (asset.blob) {
              this.placePlateUrlInSelectedCell(URL.createObjectURL(asset.blob), asset.label);
            }
          },
        });
      },
    });
    await this.busController.init();
  }

  private async sendPosterToStudio(target: BenchAppId): Promise<void> {
    // Claim the tab before any await so popup blockers still see the click.
    const tab = reserveStudioWindow(target);
    const name = target.toUpperCase();
    let blob: Blob;
    try {
      blob = await renderPosterPreviewBlobForBench(this.doc);
    } catch {
      cancelReservedStudioWindow(tab);
      showBenchToast(`COULD NOT RENDER POSTER FOR ${name}`, { tone: 'warn' });
      return;
    }
    const dim = getDocDimensions(this.doc);
    await this.sendAssetToStudio(
      target,
      tab,
      {
        kind: 'cover-preview',
        label: `TESSELATOR · ${this.doc.skeletonId.toUpperCase()}`,
        blob,
        mimeType: 'image/png',
        width: dim.width,
        height: dim.height,
        formatId: this.doc.formatId,
        paletteId: this.doc.paletteId,
      },
      `SENT POSTER TO ${name} ↗`
    );
  }

  private async sendSelectedPlateToStudio(target: BenchAppId): Promise<void> {
    const tab = reserveStudioWindow(target);
    const cell = this.getSelectedCell();
    if (!cell || cell.content.kind !== 'plate' || !cell.content.src) {
      cancelReservedStudioWindow(tab);
      showBenchToast('SELECT A CELL WITH A PLATE IMAGE FIRST', { tone: 'warn' });
      return;
    }
    const { label, src } = cell.content;
    let blob: Blob;
    try {
      blob = await (await fetch(src)).blob();
    } catch {
      cancelReservedStudioWindow(tab);
      showBenchToast('COULD NOT READ PLATE IMAGE', { tone: 'warn' });
      return;
    }
    await this.sendAssetToStudio(
      target,
      tab,
      {
        kind: 'plate-image',
        label: label || 'TESSELATOR PLATE',
        blob,
        mimeType: blob.type || 'image/png',
        paletteId: this.doc.paletteId,
      },
      `SENT PLATE TO ${target.toUpperCase()} ↗`
    );
  }

  private async sendAssetToStudio(
    target: BenchAppId,
    tab: ReservedStudioWindow,
    asset: Parameters<StudioBusController['sendToStudio']>[1],
    doneMessage: string
  ): Promise<void> {
    try {
      await this.busController.sendToStudio(target, asset, {
        openTab: true,
        expectReturn: true,
        reservedWindow: tab,
      });
      showBenchToast(doneMessage, { tone: 'signal' });
    } catch {
      cancelReservedStudioWindow(tab);
      showBenchToast(`COULD NOT SEND TO ${target.toUpperCase()}`, { tone: 'warn' });
    }
  }
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function escapeAttr(s: string): string {
  return escapeHtml(s).replace(/"/g, '&quot;');
}
