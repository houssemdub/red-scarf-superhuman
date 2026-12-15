import { MAT_NAME, MAT_STATE, MATERIAL_DEFS, StateKind } from '../sim/materials.ts';
import {
  BIOME_LABELS,
  EVOLUTION_STAGES,
  POWER_CATEGORIES,
  POWER_LIST,
  Y_SEA_LEVEL,
  Y_SPACE,
  type BiomeId,
  type CellInspectInfo,
  type EvolutionStage,
  type KeyBindings,
  type PowerCategoryId,
  type PowerId,
} from '../types.ts';

export interface HUDState {
  powerOutput: number; // 0..100
  stage: EvolutionStage;
  mastery: number;
  activePower: PowerId;
  altitudeY: number;
  biome: BiomeId;
  fps: number;
  activeChunks: number;
  hudOpacity: number; // 0.2..1
  inspectInfo?: CellInspectInfo | null;
  inspectScreenX?: number;
  inspectScreenY?: number;
  hoverInfo?: CellInspectInfo | null;
  bindings?: KeyBindings;
  auraActive?: boolean;
  meditating?: boolean;
  zoom?: number;
  /** Non-null when the simulation worker failed or stalled; shown as a red warning. */
  warning?: string | null;
}

export interface HUDCallbacks {
  onSelectPower: (power: PowerId) => void;
  onToggleWheel?: () => void;
  onZoomChange?: (zoom: number) => void;
}

const STATE_KIND_LABEL: Record<number, string> = {
  [StateKind.EMPTY]: 'Empty',
  [StateKind.SOLID]: 'Solid',
  [StateKind.POWDER]: 'Powder',
  [StateKind.LIQUID]: 'Fluid',
  [StateKind.GAS]: 'Gas',
  [StateKind.ENERGY]: 'Energy',
};

const POWER_SEGMENTS = 10;

const MAT_COLOR_BY_ID: string[] = new Array(256).fill('#111522');
for (const def of MATERIAL_DEFS) {
  MAT_COLOR_BY_ID[def.id] = def.color;
}

function formatKeyCap(raw: string | undefined, fallback: string): string {
  if (!raw) return fallback;
  const k = raw.toLowerCase();
  if (k === ' ') return 'SPACE';
  if (k === 'escape') return 'ESC';
  if (k === 'tab') return 'TAB';
  if (k === 'shift') return 'SHIFT';
  if (k === 'arrowup') return '↑';
  if (k === 'arrowdown') return '↓';
  if (k === 'arrowleft') return '←';
  if (k === 'arrowright') return '→';
  return raw.toUpperCase();
}

export class HUD {
  private readonly root: HTMLElement;
  private readonly callbacks: HUDCallbacks;

  private readonly hudLayer: HTMLDivElement;
  private readonly topLeft: HTMLDivElement;
  private readonly topRight: HTMLDivElement;
  private readonly zoomSlider: HTMLInputElement;
  private readonly zoomValEl: HTMLSpanElement;
  private readonly bottomLeft: HTMLDivElement;
  private readonly bottomRight: HTMLDivElement;
  private readonly hoverMatEl: HTMLDivElement;
  private readonly hoverMatSwatch: HTMLSpanElement;
  private readonly hoverMatName: HTMLSpanElement;
  private readonly hoverMatTemp: HTMLSpanElement;

  // Top-left minimalist telemetry line
  private readonly altEl: HTMLSpanElement;
  private readonly biomeEl: HTMLSpanElement;
  private readonly perfEl: HTMLDivElement;
  private readonly warningEl: HTMLDivElement;
  private lastWarning: string | null = null;

  // Bottom-left compact horizontal power & evolution bar
  private readonly powerSegments: HTMLSpanElement[] = [];
  private readonly powerValEl: HTMLSpanElement;
  private readonly stageTagEl: HTMLSpanElement;
  private readonly masteryFillEl: HTMLDivElement;
  private readonly powerBtn: HTMLButtonElement;
  private readonly powerDotEl: HTMLSpanElement;
  private readonly powerNameEl: HTMLSpanElement;
  private readonly powerHintEl: HTMLSpanElement;
  private readonly statusBadgesEl: HTMLDivElement;
  private readonly auraBadgeEl: HTMLSpanElement;
  private readonly meditateBadgeEl: HTMLSpanElement;

  // Cell Inspector floating box
  private readonly inspectPill: HTMLDivElement;
  private readonly inspectSwatch: HTMLSpanElement;
  private readonly inspectMat: HTMLSpanElement;
  private readonly inspectTemp: HTMLSpanElement;
  private readonly inspectState: HTMLSpanElement;
  private readonly inspectCoords: HTMLSpanElement;

  // Unified Two-Ring Categorized Radial Power Wheel
  private readonly wheelOverlay: HTMLDivElement;
  private readonly wheelSlices: SVGPathElement[] = [];
  private readonly wheelRimArcs: SVGPathElement[] = [];
  private readonly wheelCatSlices: Map<PowerCategoryId, SVGPathElement> = new Map();
  private readonly wheelLabels: HTMLDivElement[] = [];
  private readonly wheelHubIcon: HTMLDivElement;
  private readonly wheelHubTitle: HTMLDivElement;
  private readonly wheelHubTrigger: HTMLDivElement;
  private readonly wheelHubDesc: HTMLDivElement;
  private readonly wheelHubCat: HTMLDivElement;

  private wheelOpen = false;
  private hoveredIndex = 0;
  private activePower: PowerId = 'heat_vision';

  // Cached values to avoid redundant DOM writes
  private lastAltText = '';
  private lastBiome: BiomeId | '' = '';
  private lastPerfText = '';
  private lastPowerVal = -1;
  private lastStage: EvolutionStage | -1 = -1;
  private lastMasteryPct = -1;
  private lastActivePower: PowerId | '' = '';
  private lastOpacity = -1;
  private lastHintsSig = '';
  private lastAuraActive = false;
  private lastMeditating = false;

  private readonly onWheelMouseMove: (e: MouseEvent) => void;
  private readonly onWheelMouseDown: (e: MouseEvent) => void;

  constructor(root: HTMLElement, callbacks: HUDCallbacks) {
    this.root = root;
    this.callbacks = callbacks;

    this.hudLayer = document.createElement('div');
    this.hudLayer.className = 'rs-hud';

    // --- TOP-LEFT: SINGLE BORDERLESS TRANSLUCENT TELEMETRY LINE ---
    this.topLeft = document.createElement('div');
    this.topLeft.className = 'rs-hud-top-left';

    // --- TOP-RIGHT: ZOOM BAR SLIDER ---
    this.topRight = document.createElement('div');
    this.topRight.className = 'rs-hud-top-right';

    const zoomLabel = document.createElement('span');
    zoomLabel.className = 'rs-zoom-label';
    zoomLabel.textContent = 'ZOOM';

    this.zoomSlider = document.createElement('input');
    this.zoomSlider.type = 'range';
    this.zoomSlider.min = '1';
    this.zoomSlider.max = '8';
    this.zoomSlider.step = '0.1';
    this.zoomSlider.value = '2.6';
    this.zoomSlider.className = 'rs-range rs-zoom-slider';
    this.zoomSlider.setAttribute('aria-label', 'Camera zoom');

    this.zoomValEl = document.createElement('span');
    this.zoomValEl.className = 'rs-zoom-val';
    this.zoomValEl.textContent = '2.6x';

    const resetBtn = document.createElement('button');
    resetBtn.type = 'button';
    resetBtn.className = 'rs-zoom-reset';
    resetBtn.textContent = 'RESET';
    resetBtn.title = 'Reset zoom to default (2.6x)';
    resetBtn.addEventListener('click', () => {
      const defZoom = 2.6;
      this.zoomSlider.value = String(defZoom);
      this.zoomValEl.textContent = '2.6x';
      this.callbacks.onZoomChange?.(defZoom);
    });

    this.zoomSlider.addEventListener('input', () => {
      const z = Number(this.zoomSlider.value);
      this.zoomValEl.textContent = `${z.toFixed(1)}x`;
      this.callbacks.onZoomChange?.(z);
    });

    this.topRight.append(zoomLabel, this.zoomSlider, this.zoomValEl, resetBtn);
    this.hudLayer.appendChild(this.topRight);

    const teleMain = document.createElement('div');
    teleMain.className = 'rs-tele-line';

    this.altEl = document.createElement('span');
    this.altEl.className = 'rs-tele-alt';
    this.altEl.textContent = '0M';

    const sep = document.createElement('span');
    sep.className = 'rs-tele-sep';
    sep.textContent = '·';

    this.biomeEl = document.createElement('span');
    this.biomeEl.className = 'rs-tele-biome';
    this.biomeEl.textContent = BIOME_LABELS.meadow.toUpperCase();

    teleMain.append(this.altEl, sep, this.biomeEl);

    this.perfEl = document.createElement('div');
    this.perfEl.className = 'rs-tele-perf';
    this.perfEl.textContent = '60 FPS · 25 CHUNKS';

    this.warningEl = document.createElement('div');
    this.warningEl.className = 'rs-tele-warning';
    this.warningEl.style.display = 'none';

    this.topLeft.append(teleMain, this.perfEl, this.warningEl);

    // --- BOTTOM-LEFT: COMPACT SEGMENTED POWER BAR + STAGE + ACTIVE POWER ---
    this.bottomLeft = document.createElement('div');
    this.bottomLeft.className = 'rs-hud-bottom-left';

    // Subtle status badges row (AURA / MEDITATING)
    this.statusBadgesEl = document.createElement('div');
    this.statusBadgesEl.className = 'rs-status-badges';

    this.auraBadgeEl = document.createElement('span');
    this.auraBadgeEl.className = 'rs-status-tag is-aura hidden';
    this.auraBadgeEl.textContent = 'AURA';

    this.meditateBadgeEl = document.createElement('span');
    this.meditateBadgeEl.className = 'rs-status-tag is-meditate hidden';
    this.meditateBadgeEl.textContent = 'MEDITATING';

    this.statusBadgesEl.append(this.auraBadgeEl, this.meditateBadgeEl);

    // Main compact ink block
    const heroPanel = document.createElement('div');
    heroPanel.className = 'rs-panel rs-hero-panel';

    // Top row: Stage tag + 10-segment Power bar + numeric readout
    const powerRow = document.createElement('div');
    powerRow.className = 'rs-power-row';

    this.stageTagEl = document.createElement('span');
    this.stageTagEl.className = 'rs-stage-tag';
    this.stageTagEl.textContent = 'BASE';

    const segTrack = document.createElement('div');
    segTrack.className = 'rs-power-segments';
    for (let i = 0; i < POWER_SEGMENTS; i++) {
      const seg = document.createElement('span');
      seg.className = 'rs-power-seg';
      this.powerSegments.push(seg);
      segTrack.append(seg);
    }

    this.powerValEl = document.createElement('span');
    this.powerValEl.className = 'rs-power-val';
    this.powerValEl.textContent = '50';

    powerRow.append(this.stageTagEl, segTrack, this.powerValEl);

    // 2px Mastery hairline
    const masteryTrack = document.createElement('div');
    masteryTrack.className = 'rs-mastery-hairline';
    this.masteryFillEl = document.createElement('div');
    this.masteryFillEl.className = 'rs-mastery-hairline-fill';
    masteryTrack.append(this.masteryFillEl);

    // Clickable Active Power readout (HEAT VISION · HOLD LMB)
    this.powerBtn = document.createElement('button');
    this.powerBtn.type = 'button';
    this.powerBtn.className = 'rs-power-readout';
    this.powerBtn.title = 'Click or press Tab to switch power';
    this.powerBtn.addEventListener('mousedown', (e) => {
      e.stopPropagation();
    });
    this.powerBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onToggleWheel?.();
    });

    this.powerDotEl = document.createElement('span');
    this.powerDotEl.className = 'rs-power-dot';

    this.powerNameEl = document.createElement('span');
    this.powerNameEl.className = 'rs-power-name';
    this.powerNameEl.textContent = POWER_LIST[0].name.toUpperCase();

    const pSep = document.createElement('span');
    pSep.className = 'rs-power-sep';
    pSep.textContent = '·';

    this.powerHintEl = document.createElement('span');
    this.powerHintEl.className = 'rs-power-hint';
    this.powerHintEl.textContent = POWER_LIST[0].triggerHint;

    this.powerBtn.append(this.powerDotEl, this.powerNameEl, pSep, this.powerHintEl);

    heroPanel.append(powerRow, masteryTrack, this.powerBtn);
    this.bottomLeft.append(this.statusBadgesEl, heroPanel);

    // --- BOTTOM-RIGHT: WHISPER-QUIET HOTKEY STRIP ---
    this.bottomRight = document.createElement('div');
    this.bottomRight.className = 'rs-hud-bottom-right';
    this.renderKeyHints();

    this.hoverMatEl = document.createElement('div');
    this.hoverMatEl.className = 'rs-hover-mat hidden';
    this.hoverMatSwatch = document.createElement('span');
    this.hoverMatSwatch.className = 'rs-hover-mat-swatch';
    this.hoverMatName = document.createElement('span');
    this.hoverMatTemp = document.createElement('span');
    this.hoverMatTemp.className = 'rs-hover-mat-temp';
    this.hoverMatEl.append(this.hoverMatSwatch, this.hoverMatName, this.hoverMatTemp);

    // --- FLOATING CELL INSPECTOR BOX ---
    this.inspectPill = document.createElement('div');
    this.inspectPill.className = 'rs-panel rs-inspect-box hidden';

    const inspectTop = document.createElement('div');
    inspectTop.className = 'rs-inspect-top';
    this.inspectSwatch = document.createElement('span');
    this.inspectSwatch.className = 'rs-inspect-swatch';
    this.inspectMat = document.createElement('span');
    this.inspectMat.className = 'rs-inspect-mat';
    this.inspectState = document.createElement('span');
    this.inspectState.className = 'rs-inspect-state';
    inspectTop.append(this.inspectSwatch, this.inspectMat, this.inspectState);

    const inspectBot = document.createElement('div');
    inspectBot.className = 'rs-inspect-bot';
    this.inspectTemp = document.createElement('span');
    this.inspectTemp.className = 'rs-inspect-temp';
    this.inspectCoords = document.createElement('span');
    this.inspectCoords.className = 'rs-inspect-coords';
    inspectBot.append(this.inspectTemp, this.inspectCoords);

    this.inspectPill.append(inspectTop, inspectBot);

    // --- TWO-RING CATEGORIZED RADIAL POWER WHEEL ---
    this.wheelOverlay = document.createElement('div');
    this.wheelOverlay.className = 'rs-wheel-overlay hidden';

    const wheelContainer = document.createElement('div');
    wheelContainer.className = 'rs-wheel-container';

    const svgNS = 'http://www.w3.org/2000/svg';
    const wheelSvg = document.createElementNS(svgNS, 'svg');
    wheelSvg.setAttribute('viewBox', '-350 -350 700 700');
    wheelSvg.classList.add('rs-wheel-svg');

    const sliceCount = POWER_LIST.length;
    const wheelSize = 700;
    const wheelHalf = 350;
    const step = (Math.PI * 2) / sliceCount;

    const makeArcPath = (rIn: number, rOut: number, a0: number, a1: number): string => {
      const largeArc = a1 - a0 > Math.PI ? 1 : 0;
      const x0i = Math.cos(a0) * rIn;
      const y0i = Math.sin(a0) * rIn;
      const x0o = Math.cos(a0) * rOut;
      const y0o = Math.sin(a0) * rOut;
      const x1o = Math.cos(a1) * rOut;
      const y1o = Math.sin(a1) * rOut;
      const x1i = Math.cos(a1) * rIn;
      const y1i = Math.sin(a1) * rIn;
      return [
        `M ${x0i.toFixed(2)} ${y0i.toFixed(2)}`,
        `L ${x0o.toFixed(2)} ${y0o.toFixed(2)}`,
        `A ${rOut} ${rOut} 0 ${largeArc} 1 ${x1o.toFixed(2)} ${y1o.toFixed(2)}`,
        `L ${x1i.toFixed(2)} ${y1i.toFixed(2)}`,
        `A ${rIn} ${rIn} 0 ${largeArc} 0 ${x0i.toFixed(2)} ${y0i.toFixed(2)}`,
        'Z',
      ].join(' ');
    };

    // Inner Category Ring (r = 114..190)
    const catInR = 114;
    const catOutR = 190;
    const catById = new Map(POWER_CATEGORIES.map((c) => [c.id, c]));

    for (const cat of POWER_CATEGORIES) {
      const firstIdx = POWER_LIST.findIndex((p) => p.category === cat.id);
      let lastIdx = firstIdx;
      while (lastIdx + 1 < sliceCount && POWER_LIST[lastIdx + 1].category === cat.id) {
        lastIdx++;
      }
      if (firstIdx < 0) continue;

      const ca0 = -Math.PI * 0.5 + firstIdx * step - step * 0.5 + 0.016;
      const ca1 = -Math.PI * 0.5 + (lastIdx + 1) * step - step * 0.5 - 0.016;

      const catPath = document.createElementNS(svgNS, 'path');
      catPath.setAttribute('d', makeArcPath(catInR, catOutR, ca0, ca1));
      catPath.classList.add('rs-wheel-cat-slice');
      catPath.style.setProperty('--cat-color', cat.color);
      catPath.style.setProperty('--cat-fill', cat.fill);
      catPath.addEventListener('mousedown', (e) => {
        e.stopPropagation();
        e.preventDefault();
        this.hoveredIndex = firstIdx;
        this.syncWheelVisuals();
      });
      wheelSvg.append(catPath);
      this.wheelCatSlices.set(cat.id, catPath);

      const midA = (ca0 + ca1) * 0.5;
      const midR = (catInR + catOutR) * 0.5;
      const catLbl = document.createElement('div');
      catLbl.className = 'rs-wheel-cat-label';
      catLbl.style.left = `${((wheelHalf + Math.cos(midA) * midR) / wheelSize) * 100}%`;
      catLbl.style.top = `${((wheelHalf + Math.sin(midA) * midR) / wheelSize) * 100}%`;
      catLbl.innerHTML = `<span class="rs-wheel-cat-name">${cat.label}</span><span class="rs-wheel-cat-key">[${cat.hotkey}]</span>`;
      wheelContainer.append(catLbl);
    }

    // Outer Power Ring (r = 196..334) + Colored Outer Rim Arc (r = 334..344)
    const innerR = 196;
    const outerR = 334;
    const rimOuterR = 344;
    const gapRad = 0.008;

    for (let i = 0; i < sliceCount; i++) {
      const power = POWER_LIST[i];
      const cat = catById.get(power.category);
      const catColor = cat?.color ?? power.color;
      const a0 = -Math.PI * 0.5 + i * step - step * 0.5 + gapRad;
      const a1 = -Math.PI * 0.5 + (i + 1) * step - step * 0.5 - gapRad;

      const path = document.createElementNS(svgNS, 'path');
      path.setAttribute('d', makeArcPath(innerR, outerR, a0, a1));
      path.classList.add('rs-wheel-slice');
      path.dataset.powerId = power.id;
      path.dataset.index = String(i);
      path.style.setProperty('--slice-color', catColor);
      path.addEventListener('mousedown', (e) => {
        e.stopPropagation();
        e.preventDefault();
        this.hoveredIndex = i;
        this.callbacks.onSelectPower(power.id);
      });
      wheelSvg.append(path);
      this.wheelSlices.push(path);

      const rimPath = document.createElementNS(svgNS, 'path');
      rimPath.setAttribute('d', makeArcPath(outerR, rimOuterR, a0 - gapRad * 0.6, a1 + gapRad * 0.6));
      rimPath.classList.add('rs-wheel-rim');
      rimPath.style.setProperty('--cat-color', catColor);
      wheelSvg.append(rimPath);
      this.wheelRimArcs.push(rimPath);

      const midA = (a0 + a1) * 0.5;
      const midR = innerR + (outerR - innerR) * 0.54;
      const lx = wheelHalf + Math.cos(midA) * midR;
      const ly = wheelHalf + Math.sin(midA) * midR;

      const lbl = document.createElement('div');
      lbl.className = 'rs-wheel-label';
      lbl.style.left = `${(lx / wheelSize) * 100}%`;
      lbl.style.top = `${(ly / wheelSize) * 100}%`;
      const iconEl = document.createElement('span');
      iconEl.className = 'rs-wheel-label-icon';
      iconEl.textContent = power.icon;
      const txt = document.createElement('span');
      txt.textContent = power.shortName.toUpperCase();
      lbl.append(iconEl, txt);
      wheelContainer.append(lbl);
      this.wheelLabels.push(lbl);
    }

    const wheelHub = document.createElement('div');
    wheelHub.className = 'rs-wheel-hub';

    this.wheelHubIcon = document.createElement('div');
    this.wheelHubIcon.className = 'rs-wheel-hub-icon';

    this.wheelHubTitle = document.createElement('div');
    this.wheelHubTitle.className = 'rs-wheel-hub-title';

    this.wheelHubTrigger = document.createElement('div');
    this.wheelHubTrigger.className = 'rs-wheel-hub-trigger';

    this.wheelHubDesc = document.createElement('div');
    this.wheelHubDesc.className = 'rs-wheel-hub-desc';

    this.wheelHubCat = document.createElement('div');
    this.wheelHubCat.className = 'rs-wheel-hub-cat';

    wheelHub.append(
      this.wheelHubIcon,
      this.wheelHubTitle,
      this.wheelHubTrigger,
      this.wheelHubDesc,
      this.wheelHubCat
    );

    const wheelFooter = document.createElement('div');
    wheelFooter.className = 'rs-wheel-footer';
    wheelFooter.textContent = '[Scroll] Cycle Powers  |  [Click Category] Focus  |  [Click Slice] Select Power';

    wheelContainer.append(wheelSvg, wheelHub);
    this.wheelOverlay.append(wheelContainer, wheelFooter);

    this.hudLayer.append(
      this.topLeft,
      this.bottomLeft,
      this.bottomRight,
      this.hoverMatEl,
      this.inspectPill,
      this.wheelOverlay
    );
    this.root.append(this.hudLayer);

    this.onWheelMouseMove = (e: MouseEvent) => {
      if (!this.wheelOpen) return;
      this.updateWheelPointer(e.clientX, e.clientY);
    };

    this.onWheelMouseDown = (e: MouseEvent) => {
      if (!this.wheelOpen) return;
      e.stopPropagation();
      e.preventDefault();
      this.updateWheelPointer(e.clientX, e.clientY);
      const picked = POWER_LIST[this.hoveredIndex]?.id;
      if (picked) {
        this.callbacks.onSelectPower(picked);
      }
    };

    this.wheelOverlay.addEventListener('mousemove', this.onWheelMouseMove);
    this.wheelOverlay.addEventListener('mousedown', this.onWheelMouseDown);
  }

  private renderKeyHints(bindings?: KeyBindings): void {
    const tabKey = formatKeyCap(bindings?.radialWheel, 'TAB');
    const medKey = formatKeyCap(bindings?.meditate, 'M');
    const bKey = formatKeyCap(bindings?.sandboxDrawer, 'B');
    const escKey = formatKeyCap(bindings?.settings, 'ESC');
    const sig = `${tabKey}|${medKey}|${bKey}|${escKey}`;
    if (sig === this.lastHintsSig) return;
    this.lastHintsSig = sig;

    this.bottomRight.textContent = `[${tabKey}] POWERS · [${medKey}] MEDITATE · [${bKey}] TOOLS · [${escKey}] MENU`;
  }

  public update(state: HUDState): void {
    if (state.zoom !== undefined && document.activeElement !== this.zoomSlider) {
      if (Math.abs(Number(this.zoomSlider.value) - state.zoom) > 0.01) {
        this.zoomSlider.value = String(state.zoom);
        this.zoomValEl.textContent = `${state.zoom.toFixed(1)}x`;
      }
    }

    // HUD opacity
    const op = Math.max(0.2, Math.min(1, state.hudOpacity));
    if (Math.abs(op - this.lastOpacity) > 0.005) {
      this.lastOpacity = op;
      const opStr = op.toFixed(2);
      this.topLeft.style.opacity = opStr;
      this.bottomLeft.style.opacity = opStr;
      this.bottomRight.style.opacity = (op * 0.85).toFixed(2);
    }

    // Top-left altitude & biome
    const isSpace = state.altitudeY <= Y_SPACE;
    const altText = isSpace
      ? '0G'
      : `${Math.round(Y_SEA_LEVEL - state.altitudeY)}m`;
    if (altText !== this.lastAltText) {
      this.lastAltText = altText;
      this.altEl.textContent = altText;
      this.altEl.classList.toggle('is-space', isSpace);
    }

    if (state.biome !== this.lastBiome) {
      this.lastBiome = state.biome;
      const label = state.biome === 'outer_space' ? 'OUTER SPACE' : (BIOME_LABELS[state.biome] ?? state.biome).toUpperCase();
      this.biomeEl.textContent = label;
    }

    const perfText = `${Math.round(state.fps)} FPS · ${state.activeChunks} CHUNKS`;
    if (perfText !== this.lastPerfText) {
      this.lastPerfText = perfText;
      this.perfEl.textContent = perfText;
    }

    if (state.bindings) {
      this.renderKeyHints(state.bindings);
    }

    // Power output 0..100 horizontal segmented bar
    const pwr = Math.max(0, Math.min(100, Math.round(state.powerOutput)));
    if (pwr !== this.lastPowerVal) {
      this.lastPowerVal = pwr;
      this.powerValEl.textContent = String(pwr).padStart(2, '0');
      const litCount = Math.ceil((pwr / 100) * POWER_SEGMENTS);
      for (let i = 0; i < POWER_SEGMENTS; i++) {
        this.powerSegments[i].classList.toggle('is-lit', i < litCount);
        this.powerSegments[i].classList.toggle('is-high', i < litCount && i >= 7);
      }
    }

    // Evolution stage tag & 2px Mastery hairline (Stages 0..6)
    const stageMeta = EVOLUTION_STAGES[state.stage] ?? EVOLUTION_STAGES[0];
    if (state.stage !== this.lastStage) {
      this.lastStage = state.stage;
      this.stageTagEl.textContent = stageMeta.roman;
      this.stageTagEl.style.borderColor = stageMeta.auraColor;
      this.stageTagEl.style.color = state.stage === 0 ? '#f0ede6' : stageMeta.auraColor;
      this.masteryFillEl.style.background = stageMeta.auraColor;
    }

    const maxStage = EVOLUTION_STAGES.length - 1;
    const nextStage = EVOLUTION_STAGES[Math.min(maxStage, state.stage + 1)];
    let masteryPct = 100;
    if (state.stage < maxStage) {
      const span = Math.max(1, nextStage.unlockMastery - stageMeta.unlockMastery);
      masteryPct = Math.max(
        0,
        Math.min(100, Math.round(((state.mastery - stageMeta.unlockMastery) / span) * 100))
      );
    }
    if (masteryPct !== this.lastMasteryPct) {
      this.lastMasteryPct = masteryPct;
      this.masteryFillEl.style.width = `${masteryPct}%`;
    }

    // Status badges (AURA / MEDITATING)
    const auraOn = Boolean(state.auraActive);
    if (auraOn !== this.lastAuraActive) {
      this.lastAuraActive = auraOn;
      this.auraBadgeEl.classList.toggle('hidden', !auraOn);
    }
    const meditatingOn = Boolean(state.meditating);
    if (meditatingOn !== this.lastMeditating) {
      this.lastMeditating = meditatingOn;
      this.meditateBadgeEl.classList.toggle('hidden', !meditatingOn);
    }

    // Active Power readout
    this.activePower = state.activePower;
    if (state.activePower !== this.lastActivePower) {
      this.lastActivePower = state.activePower;
      const meta = POWER_LIST.find((p) => p.id === state.activePower) ?? POWER_LIST[0];
      this.powerDotEl.style.background = meta.color;
      this.powerNameEl.textContent = meta.name.toUpperCase();
      this.powerHintEl.textContent = meta.triggerHint;
      this.syncWheelVisuals();
    }

    // Floating Cell Inspector box
    this.updateInspectPill(state.inspectInfo ?? null, state.inspectScreenX, state.inspectScreenY);
    this.updateHoverMat(state.hoverInfo ?? null);
  }

  private updateHoverMat(info: CellInspectInfo | null): void {
    if (!info) {
      this.hoverMatEl.classList.add('hidden');
      return;
    }
    this.hoverMatEl.classList.remove('hidden');
    this.hoverMatSwatch.style.background = MAT_COLOR_BY_ID[info.mat] ?? '#8fb8ff';
    this.hoverMatName.textContent = (MAT_NAME[info.mat] ?? `Mat #${info.mat}`).toUpperCase();
    this.hoverMatTemp.textContent = `${Math.round(info.tempC)}°C`;
  }

  private updateInspectPill(
    info: CellInspectInfo | null,
    screenX?: number,
    screenY?: number
  ): void {
    if (!info) {
      this.inspectPill.classList.add('hidden');
      return;
    }

    this.inspectPill.classList.remove('hidden');
    this.inspectSwatch.style.background = MAT_COLOR_BY_ID[info.mat] ?? '#111522';
    this.inspectMat.textContent = MAT_NAME[info.mat] ?? `Mat #${info.mat}`;

    const stateKind = MAT_STATE[info.mat] ?? StateKind.EMPTY;
    this.inspectState.textContent = STATE_KIND_LABEL[stateKind] ?? (info.solid ? 'Solid' : 'Fluid');

    const tempVal = Math.round(info.tempC);
    this.inspectTemp.textContent = `${tempVal}°C`;
    this.inspectTemp.classList.toggle('is-hot', tempVal >= 250);
    this.inspectTemp.classList.toggle('is-cold', tempVal <= -5);

    this.inspectCoords.textContent = `(${info.wx}, ${info.wy}) · C(${info.cx},${info.cy})`;

    if (screenX !== undefined && screenY !== undefined) {
      const x = Math.min(window.innerWidth - 224, Math.max(12, screenX + 16));
      const y = Math.min(window.innerHeight - 72, Math.max(12, screenY + 16));
      this.inspectPill.style.left = `${x}px`;
      this.inspectPill.style.top = `${y}px`;
    }
  }

  /**
   * Single source of truth sync driven by PowerSystem.wheel state.
   */
  public syncWheel(open: boolean, hoveredIndex: number, activePower: PowerId): void {
    const safeIdx =
      hoveredIndex >= 0 && hoveredIndex < POWER_LIST.length
        ? hoveredIndex
        : Math.max(0, POWER_LIST.findIndex((p) => p.id === activePower));

    const changed =
      open !== this.wheelOpen ||
      safeIdx !== this.hoveredIndex ||
      activePower !== this.activePower;

    this.wheelOpen = open;
    this.hoveredIndex = safeIdx;
    this.activePower = activePower;

    this.wheelOverlay.classList.toggle('hidden', !open);
    if (open && changed) {
      this.syncWheelVisuals();
    }
  }

  // Thin compatibility wrappers for callers not yet migrated to syncWheel()
  public openWheel(): void {
    const idx = Math.max(0, POWER_LIST.findIndex((p) => p.id === this.activePower));
    this.syncWheel(true, idx, this.activePower);
  }

  public closeWheel(commitHover = true): void {
    const wasOpen = this.wheelOpen;
    const picked = POWER_LIST[this.hoveredIndex]?.id ?? this.activePower;
    this.syncWheel(false, this.hoveredIndex, this.activePower);
    if (wasOpen && commitHover && picked) {
      this.callbacks.onSelectPower(picked);
    }
  }

  public isWheelOpen(): boolean {
    return this.wheelOpen;
  }

  public updateWheelPointer(clientX: number, clientY: number): void {
    if (!this.wheelOpen) return;
    const cx = window.innerWidth * 0.5;
    const cy = window.innerHeight * 0.5;
    const dx = clientX - cx;
    const dy = clientY - cy;
    if (Math.hypot(dx, dy) < 22) return;

    const step = (Math.PI * 2) / POWER_LIST.length;
    let angle = Math.atan2(dy, dx) + Math.PI * 0.5 + step * 0.5;
    while (angle < 0) angle += Math.PI * 2;
    const idx = Math.floor(angle / step) % POWER_LIST.length;
    if (idx !== this.hoveredIndex) {
      this.hoveredIndex = idx;
      this.syncWheelVisuals();
    }
  }

  private syncWheelVisuals(): void {
    const focusMeta = POWER_LIST[this.hoveredIndex] ?? POWER_LIST[0];
    const focusCat = POWER_CATEGORIES.find((c) => c.id === focusMeta.category);

    for (let i = 0; i < POWER_LIST.length; i++) {
      const p = POWER_LIST[i];
      const isHovered = i === this.hoveredIndex;
      const isActive = p.id === this.activePower;
      this.wheelSlices[i].classList.toggle('is-hovered', isHovered);
      this.wheelSlices[i].classList.toggle('is-active', isActive);
      this.wheelRimArcs[i]?.classList.toggle('is-hovered', isHovered);
      this.wheelLabels[i].classList.toggle('is-hovered', isHovered);
      this.wheelLabels[i].classList.toggle('is-active', isActive);
    }

    for (const [catId, el] of this.wheelCatSlices) {
      el.classList.toggle('is-hovered', catId === focusMeta.category);
    }

    this.wheelHubIcon.textContent = focusMeta.icon;
    this.wheelHubTitle.textContent = focusMeta.name.toUpperCase();
    this.wheelHubTrigger.textContent = `[${focusMeta.triggerHint}]`;
    this.wheelHubDesc.textContent = focusMeta.description;
    this.wheelHubCat.textContent = `◆ ${focusCat?.label ?? focusMeta.category.toUpperCase()} ◆`;
    this.wheelHubCat.style.color = focusCat?.color ?? focusMeta.color;
  }

  public dispose(): void {
    this.wheelOverlay.removeEventListener('mousemove', this.onWheelMouseMove);
    this.wheelOverlay.removeEventListener('mousedown', this.onWheelMouseDown);
    this.hudLayer.remove();
  }
}
