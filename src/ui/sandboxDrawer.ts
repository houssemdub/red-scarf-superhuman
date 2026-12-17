import { Mat, MATERIAL_DEFS, type MaterialCategory } from '../sim/materials.ts';
import type { SandboxToolType, WeatherType } from '../types.ts';
import { STRUCTURE_NAMES } from '../world/worldGen.ts';

export type TeleportDestination = 'void' | 'space' | 'sky' | 'surface' | 'caves' | 'lava' | 'core';

export interface SandboxState {
  tool: SandboxToolType;
  material: Mat;
  brushShape: 'circle' | 'square';
  brushRadius: number;
  sprayDensity: number;
  timeOfDay: number; // 0..1
  weather: WeatherType;
  seed: number;
  structureKind: number;
}

export interface SandboxDrawerCallbacks {
  onChangeState: (patch: Partial<SandboxState>) => void;
  onTeleport: (dest: TeleportDestination) => void;
  onNewSeed: (seed: number) => void;
  onToggle?: (open: boolean) => void;
}

const TOOL_ITEMS: readonly { id: SandboxToolType; label: string; badge: string }[] = [
  { id: 'brush', label: 'Brush', badge: '●' },
  { id: 'line', label: 'Line', badge: '╱' },
  { id: 'rect_fill', label: 'Filled Rect', badge: '■' },
  { id: 'rect_hollow', label: 'Hollow Rect', badge: '□' },
  { id: 'flood', label: 'Flood Fill', badge: '◆' },
  { id: 'heat', label: 'Heat Wand', badge: '▲' },
  { id: 'cool', label: 'Cool Wand', badge: '❄' },
  { id: 'wind', label: 'Wind Brush', badge: '≈' },
  { id: 'gravity_flip', label: 'Gravity Flip', badge: '⇅' },
  { id: 'inspect', label: 'Cell Inspector', badge: '⌖' },
  { id: 'structure', label: 'Structure', badge: '⌂' },
];

const CATEGORY_GROUPS: readonly { key: MaterialCategory; label: string }[] = [
  { key: 'earth', label: 'Earth & Rock' },
  { key: 'fluid', label: 'Fluids & Gases' },
  { key: 'flora', label: 'Flora & Organic' },
  { key: 'mineral', label: 'Minerals & Space' },
  { key: 'special', label: 'Energy' },
];

const WEATHER_ITEMS: readonly { id: WeatherType; label: string }[] = [
  { id: 'clear', label: 'Clear' },
  { id: 'rain', label: 'Rain' },
  { id: 'snow', label: 'Snow' },
  { id: 'storm', label: 'Storm' },
];

const TELEPORT_ITEMS: readonly { id: TeleportDestination; label: string }[] = [
  { id: 'void', label: 'The Void' },
  { id: 'space', label: 'Outer Space' },
  { id: 'sky', label: 'Sky Clouds' },
  { id: 'surface', label: 'Surface' },
  { id: 'caves', label: 'Caves' },
  { id: 'lava', label: 'Lava Sea' },
  { id: 'core', label: 'Deep Core' },
];

function formatHours(timeOfDay: number): string {
  const totalMinutes = Math.round((((timeOfDay % 1) + 1) % 1) * 24 * 60) % (24 * 60);
  const hh = Math.floor(totalMinutes / 60);
  const mm = totalMinutes % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export class SandboxDrawer {
  private readonly root: HTMLElement;
  private readonly callbacks: SandboxDrawerCallbacks;
  private readonly drawer: HTMLElement;

  private open = false;
  private state: SandboxState;

  private readonly toolButtons = new Map<SandboxToolType, HTMLButtonElement>();
  private readonly structureButtons = new Map<number, HTMLButtonElement>();
  private readonly matButtons = new Map<Mat, HTMLButtonElement>();
  private readonly weatherButtons = new Map<WeatherType, HTMLButtonElement>();
  private readonly shapeCircleBtn: HTMLButtonElement;
  private readonly shapeSquareBtn: HTMLButtonElement;
  private readonly radiusSlider: HTMLInputElement;
  private readonly radiusVal: HTMLSpanElement;
  private readonly densitySlider: HTMLInputElement;
  private readonly densityVal: HTMLSpanElement;
  private readonly todSlider: HTMLInputElement;
  private readonly todVal: HTMLSpanElement;
  private readonly seedInput: HTMLInputElement;

  constructor(root: HTMLElement, initialState: SandboxState, callbacks: SandboxDrawerCallbacks) {
    this.root = root;
    this.state = { ...initialState };
    this.callbacks = callbacks;

    this.drawer = document.createElement('aside');
    this.drawer.className = 'rs-panel rs-sandbox-drawer';
    this.drawer.setAttribute('aria-label', 'Sandbox Tools Drawer');

    // Stop pointer/wheel events from affecting game canvas beneath
    const stopProp = (e: Event) => e.stopPropagation();
    this.drawer.addEventListener('mousedown', stopProp);
    this.drawer.addEventListener('pointerdown', stopProp);
    this.drawer.addEventListener('wheel', stopProp, { passive: true });
    this.drawer.addEventListener('contextmenu', stopProp);

    // Header
    const header = document.createElement('div');
    header.className = 'rs-drawer-header';
    const title = document.createElement('div');
    title.className = 'rs-drawer-title';
    title.innerHTML = '<span class="rs-accent-bar"></span><span>SANDBOX TOOLS</span>';
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'rs-icon-btn';
    closeBtn.textContent = '✕';
    closeBtn.title = 'Close Drawer (B)';
    closeBtn.addEventListener('click', () => this.setOpen(false));
    header.append(title, closeBtn);

    const scrollBody = document.createElement('div');
    scrollBody.className = 'rs-drawer-body';

    // --- 1. TOOLS ---
    const toolSection = this.makeSection('Tools');
    const toolGrid = document.createElement('div');
    toolGrid.className = 'rs-tool-grid';
    for (const item of TOOL_ITEMS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'rs-chip-btn rs-tool-btn';
      btn.innerHTML = `<span class="rs-tool-icon">${item.badge}</span><span>${item.label}</span>`;
      btn.addEventListener('click', () => this.patchState({ tool: item.id }));
      this.toolButtons.set(item.id, btn);
      toolGrid.append(btn);
    }
    toolSection.append(toolGrid);

    // --- 1b. STRUCTURES ---
    const structSection = this.makeSection('Structures (Click World to Stamp)');
    const structGrid = document.createElement('div');
    structGrid.className = 'rs-tool-grid';
    STRUCTURE_NAMES.forEach((name, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'rs-chip-btn rs-tool-btn';
      btn.textContent = name;
      btn.addEventListener('click', () => this.patchState({ tool: 'structure', structureKind: idx }));
      this.structureButtons.set(idx, btn);
      structGrid.append(btn);
    });
    structSection.append(structGrid);

    // --- 2. BRUSH PROPERTIES ---
    const brushSection = this.makeSection('Brush');

    const shapeRow = document.createElement('div');
    shapeRow.className = 'rs-row-between';
    const shapeLbl = document.createElement('span');
    shapeLbl.className = 'rs-field-label';
    shapeLbl.textContent = 'Shape';
    const shapeSeg = document.createElement('div');
    shapeSeg.className = 'rs-segmented';
    this.shapeCircleBtn = document.createElement('button');
    this.shapeCircleBtn.type = 'button';
    this.shapeCircleBtn.textContent = 'Circle';
    this.shapeCircleBtn.addEventListener('click', () => this.patchState({ brushShape: 'circle' }));
    this.shapeSquareBtn = document.createElement('button');
    this.shapeSquareBtn.type = 'button';
    this.shapeSquareBtn.textContent = 'Square';
    this.shapeSquareBtn.addEventListener('click', () => this.patchState({ brushShape: 'square' }));
    shapeSeg.append(this.shapeCircleBtn, this.shapeSquareBtn);
    shapeRow.append(shapeLbl, shapeSeg);

    const radSlider = this.makeSliderRow('Radius', 1, 32, 1, this.state.brushRadius, (v) =>
      this.patchState({ brushRadius: Math.round(v) })
    );
    this.radiusSlider = radSlider.input;
    this.radiusVal = radSlider.valEl;

    const denSlider = this.makeSliderRow('Spray Density', 0.1, 1.0, 0.05, this.state.sprayDensity, (v) =>
      this.patchState({ sprayDensity: Math.round(v * 100) / 100 })
    );
    this.densitySlider = denSlider.input;
    this.densityVal = denSlider.valEl;

    brushSection.append(shapeRow, radSlider.row, denSlider.row);

    // --- 3. MATERIAL PALETTE ---
    const matSection = this.makeSection('Materials');
    for (const group of CATEGORY_GROUPS) {
      const mats = MATERIAL_DEFS.filter((m) => m.category === group.key);
      if (mats.length === 0) continue;

      const catWrap = document.createElement('div');
      catWrap.className = 'rs-mat-group';
      const catTitle = document.createElement('div');
      catTitle.className = 'rs-mat-group-title';
      catTitle.textContent = group.label;
      const grid = document.createElement('div');
      grid.className = 'rs-mat-grid';

      for (const m of mats) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'rs-mat-btn';
        btn.title = `${m.name} (${m.defaultTemp}°C)`;
        const dot = document.createElement('span');
        dot.className = 'rs-mat-dot';
        dot.style.background = m.id === Mat.AIR ? 'transparent' : m.color;
        if (m.id === Mat.AIR) dot.classList.add('is-air');
        const name = document.createElement('span');
        name.className = 'rs-mat-name';
        name.textContent = m.id === Mat.AIR ? 'Erase (Air)' : m.name;
        btn.append(dot, name);
        btn.addEventListener('click', () => {
          const tool =
            this.state.tool === 'inspect' ||
            this.state.tool === 'heat' ||
            this.state.tool === 'cool' ||
            this.state.tool === 'wind' ||
            this.state.tool === 'gravity_flip' ||
            this.state.tool === 'structure'
              ? 'brush'
              : this.state.tool;
          this.patchState({ material: m.id, tool });
        });
        this.matButtons.set(m.id, btn);
        grid.append(btn);
      }

      catWrap.append(catTitle, grid);
      matSection.append(catWrap);
    }

    // --- 4. WORLD CONTROLS ---
    const worldSection = this.makeSection('World Controls');

    // Time of Day scrubber (0..24h)
    const todSlider = this.makeSliderRow('Time of Day', 0, 24, 0.1, this.state.timeOfDay * 24, (v) =>
      this.patchState({ timeOfDay: (v / 24) % 1 })
    );
    this.todSlider = todSlider.input;
    this.todVal = todSlider.valEl;
    worldSection.append(todSlider.row);

    // Weather buttons
    const weatherLbl = document.createElement('div');
    weatherLbl.className = 'rs-field-label';
    weatherLbl.textContent = 'Weather';
    const weatherRow = document.createElement('div');
    weatherRow.className = 'rs-btn-row-4';
    for (const w of WEATHER_ITEMS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'rs-chip-btn';
      btn.textContent = w.label;
      btn.addEventListener('click', () => this.patchState({ weather: w.id }));
      this.weatherButtons.set(w.id, btn);
      weatherRow.append(btn);
    }
    worldSection.append(weatherLbl, weatherRow);

    // Teleport Bookmarks
    const tpLbl = document.createElement('div');
    tpLbl.className = 'rs-field-label';
    tpLbl.textContent = 'Teleport Bookmarks';
    const tpGrid = document.createElement('div');
    tpGrid.className = 'rs-tp-grid';
    for (const tp of TELEPORT_ITEMS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'rs-chip-btn rs-tp-btn';
      btn.textContent = tp.label;
      btn.addEventListener('click', () => this.callbacks.onTeleport(tp.id));
      tpGrid.append(btn);
    }
    worldSection.append(tpLbl, tpGrid);

    // World Seed input + New Seed button
    const seedLbl = document.createElement('div');
    seedLbl.className = 'rs-field-label';
    seedLbl.textContent = 'World Seed';
    const seedRow = document.createElement('div');
    seedRow.className = 'rs-seed-row';
    this.seedInput = document.createElement('input');
    this.seedInput.type = 'number';
    this.seedInput.className = 'rs-input';
    this.seedInput.value = String(this.state.seed);
    this.seedInput.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') {
        const parsed = parseInt(this.seedInput.value, 10);
        if (!Number.isNaN(parsed)) {
          this.state.seed = parsed;
          this.callbacks.onNewSeed(parsed);
        }
      }
    });

    const applySeedBtn = document.createElement('button');
    applySeedBtn.type = 'button';
    applySeedBtn.className = 'rs-chip-btn';
    applySeedBtn.textContent = 'Go';
    applySeedBtn.addEventListener('click', () => {
      const parsed = parseInt(this.seedInput.value, 10);
      if (!Number.isNaN(parsed)) {
        this.state.seed = parsed;
        this.callbacks.onNewSeed(parsed);
      }
    });

    const newSeedBtn = document.createElement('button');
    newSeedBtn.type = 'button';
    newSeedBtn.className = 'rs-primary-btn';
    newSeedBtn.textContent = 'New Seed';
    newSeedBtn.addEventListener('click', () => {
      const rand = Math.floor(Math.random() * 900000) + 100000;
      this.state.seed = rand;
      this.seedInput.value = String(rand);
      this.callbacks.onNewSeed(rand);
    });

    seedRow.append(this.seedInput, applySeedBtn, newSeedBtn);
    worldSection.append(seedLbl, seedRow);

    scrollBody.append(toolSection, structSection, brushSection, matSection, worldSection);
    this.drawer.append(header, scrollBody);
    this.root.append(this.drawer);

    this.syncUI();
  }

  private makeSection(title: string): HTMLElement {
    const sec = document.createElement('section');
    sec.className = 'rs-section';
    const h = document.createElement('h3');
    h.className = 'rs-section-title';
    h.textContent = title;
    sec.append(h);
    return sec;
  }

  private makeSliderRow(
    label: string,
    min: number,
    max: number,
    step: number,
    initial: number,
    onInput: (val: number) => void
  ): { row: HTMLDivElement; input: HTMLInputElement; valEl: HTMLSpanElement } {
    const row = document.createElement('div');
    row.className = 'rs-slider-row';
    const top = document.createElement('div');
    top.className = 'rs-row-between';
    const lbl = document.createElement('span');
    lbl.className = 'rs-field-label';
    lbl.textContent = label;
    const valEl = document.createElement('span');
    valEl.className = 'rs-field-val';
    top.append(lbl, valEl);

    const input = document.createElement('input');
    input.type = 'range';
    input.className = 'rs-range';
    input.min = String(min);
    input.max = String(max);
    input.step = String(step);
    input.value = String(initial);
    input.addEventListener('input', () => {
      onInput(parseFloat(input.value));
    });

    row.append(top, input);
    return { row, input, valEl };
  }

  private patchState(patch: Partial<SandboxState>): void {
    this.state = { ...this.state, ...patch };
    this.syncUI();
    this.callbacks.onChangeState(patch);
  }

  public syncState(state: Partial<SandboxState>): void {
    this.state = { ...this.state, ...state };
    this.syncUI();
  }

  private syncUI(): void {
    for (const [id, btn] of this.toolButtons) {
      btn.classList.toggle('is-active', id === this.state.tool);
    }
    for (const [idx, btn] of this.structureButtons) {
      btn.classList.toggle('is-active', this.state.tool === 'structure' && idx === this.state.structureKind);
    }
    for (const [id, btn] of this.matButtons) {
      btn.classList.toggle('is-active', id === this.state.material);
    }
    for (const [id, btn] of this.weatherButtons) {
      btn.classList.toggle('is-active', id === this.state.weather);
    }

    this.shapeCircleBtn.classList.toggle('is-active', this.state.brushShape === 'circle');
    this.shapeSquareBtn.classList.toggle('is-active', this.state.brushShape === 'square');

    this.radiusSlider.value = String(this.state.brushRadius);
    this.radiusVal.textContent = `${this.state.brushRadius} px`;

    this.densitySlider.value = String(this.state.sprayDensity);
    this.densityVal.textContent = `${Math.round(this.state.sprayDensity * 100)}%`;

    const hours = (((this.state.timeOfDay % 1) + 1) % 1) * 24;
    if (document.activeElement !== this.todSlider) {
      this.todSlider.value = hours.toFixed(1);
    }
    this.todVal.textContent = formatHours(this.state.timeOfDay);

    if (document.activeElement !== this.seedInput) {
      this.seedInput.value = String(this.state.seed);
    }
  }

  public toggle(): boolean {
    this.setOpen(!this.open);
    return this.open;
  }

  public setOpen(open: boolean): void {
    if (this.open === open) return;
    this.open = open;
    this.drawer.classList.toggle('is-open', open);
    this.callbacks.onToggle?.(open);
  }

  public isOpen(): boolean {
    return this.open;
  }

  public dispose(): void {
    this.drawer.remove();
  }
}
