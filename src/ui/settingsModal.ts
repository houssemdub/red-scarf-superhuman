import {
  createDefaultSettings,
  PRESET_KEY_LABELS,
  type ActionName,
  type ControlPreset,
  type GameSettings,
} from '../types.ts';

export interface SettingsModalCallbacks {
  onChange: (settings: GameSettings) => void;
  onClose?: () => void;
  onResetWorld?: () => void;
}

type SettingsTab = 'controls' | 'graphics' | 'simulation' | 'worldgen' | 'audio';

const ACTION_LABELS: readonly { action: ActionName; label: string }[] = [
  { action: 'up', label: 'Move / Fly Up' },
  { action: 'left', label: 'Move Left' },
  { action: 'down', label: 'Move / Dive Down' },
  { action: 'right', label: 'Move Right' },
  { action: 'jump', label: 'Jump / Flight Toggle' },
  { action: 'sprint', label: 'Supersonic Boost' },
  { action: 'shockwave', label: 'Sonic Shockwave' },
  { action: 'aura', label: 'Protective Aura' },
  { action: 'transformUp', label: 'Transform Stage Up' },
  { action: 'transformDown', label: 'Transform Stage Down' },
  { action: 'charge', label: 'Charge Energy Beam' },
  { action: 'compress', label: 'Compress Meteor Core' },
  { action: 'meditate', label: 'Meditation Pose' },
  { action: 'radialWheel', label: 'Radial Power Wheel' },
  { action: 'sandboxDrawer', label: 'Sandbox Drawer' },
  { action: 'settings', label: 'Settings Menu' },
];

function prettyKey(key: string): string {
  const k = key.toLowerCase();
  if (k === ' ') return 'Space';
  if (k === 'escape') return 'Esc';
  if (k === 'tab') return 'Tab';
  if (k === 'shift') return 'Shift';
  if (k === 'control') return 'Ctrl';
  if (k === 'alt') return 'Alt';
  if (k === 'arrowup') return 'Arrow Up';
  if (k === 'arrowdown') return 'Arrow Down';
  if (k === 'arrowleft') return 'Arrow Left';
  if (k === 'arrowright') return 'Arrow Right';
  return key.length === 1 ? key.toUpperCase() : key;
}

function cloneSettings(s: GameSettings): GameSettings {
  return {
    controls: {
      ...s.controls,
      bindings: { ...s.controls.bindings },
    },
    graphics: { ...s.graphics },
    simulation: { ...s.simulation },
    worldGen: { ...s.worldGen },
    audio: { ...s.audio },
  };
}

export class SettingsModal {
  private readonly root: HTMLElement;
  private readonly callbacks: SettingsModalCallbacks;

  private readonly backdrop: HTMLDivElement;
  private readonly tabButtons = new Map<SettingsTab, HTMLButtonElement>();
  private readonly tabPanels = new Map<SettingsTab, HTMLDivElement>();
  private readonly presetButtons = new Map<ControlPreset, HTMLButtonElement>();
  private readonly rebindButtons = new Map<ActionName, HTMLButtonElement>();

  // Reactive control refs for syncSettings()
  private readonly syncFns: (() => void)[] = [];

  private settings: GameSettings;
  private openState = false;
  private activeTab: SettingsTab = 'controls';
  private listeningAction: ActionName | null = null;

  private readonly onWindowKeyDown: (e: KeyboardEvent) => void;

  constructor(root: HTMLElement, initialSettings: GameSettings, callbacks: SettingsModalCallbacks) {
    this.root = root;
    this.settings = cloneSettings(initialSettings);
    this.callbacks = callbacks;

    this.backdrop = document.createElement('div');
    this.backdrop.className = 'rs-modal-backdrop hidden';
    this.backdrop.addEventListener('mousedown', (e) => {
      e.stopPropagation();
      if (e.target === this.backdrop) {
        this.close();
      }
    });
    this.backdrop.addEventListener('wheel', (e) => e.stopPropagation(), { passive: true });

    const modal = document.createElement('div');
    modal.className = 'rs-panel rs-settings-modal';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-label', 'Game Settings');

    // Header
    const header = document.createElement('div');
    header.className = 'rs-modal-header';
    const title = document.createElement('div');
    title.className = 'rs-drawer-title';
    title.innerHTML = '<span class="rs-accent-bar"></span><span>SETTINGS</span>';
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'rs-icon-btn';
    closeBtn.textContent = '✕';
    closeBtn.title = 'Close (Esc)';
    closeBtn.addEventListener('click', () => this.close());
    header.append(title, closeBtn);

    // Tabs bar
    const tabsBar = document.createElement('div');
    tabsBar.className = 'rs-tabs-bar';
    const tabs: { id: SettingsTab; label: string }[] = [
      { id: 'controls', label: 'Controls' },
      { id: 'graphics', label: 'Graphics' },
      { id: 'simulation', label: 'Simulation' },
      { id: 'worldgen', label: 'World Gen' },
      { id: 'audio', label: 'Audio' },
    ];
    for (const t of tabs) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'rs-tab-btn';
      btn.textContent = t.label;
      btn.addEventListener('click', () => this.selectTab(t.id));
      this.tabButtons.set(t.id, btn);
      tabsBar.append(btn);
    }

    // Body with 4 tab panels
    const body = document.createElement('div');
    body.className = 'rs-modal-body';

    const controlsPanel = this.buildControlsTab();
    const graphicsPanel = this.buildGraphicsTab();
    const simPanel = this.buildSimulationTab();
    const worldGenPanel = this.buildWorldGenTab();
    const audioPanel = this.buildAudioTab();

    this.tabPanels.set('controls', controlsPanel);
    this.tabPanels.set('graphics', graphicsPanel);
    this.tabPanels.set('simulation', simPanel);
    this.tabPanels.set('worldgen', worldGenPanel);
    this.tabPanels.set('audio', audioPanel);
    body.append(controlsPanel, graphicsPanel, simPanel, worldGenPanel, audioPanel);

    // Footer
    const footer = document.createElement('div');
    footer.className = 'rs-modal-footer';

    const footerActions = document.createElement('div');
    footerActions.className = 'rs-modal-footer-actions';

    const resetBtn = document.createElement('button');
    resetBtn.type = 'button';
    resetBtn.className = 'rs-chip-btn';
    resetBtn.textContent = 'Reset Settings';
    resetBtn.addEventListener('click', () => {
      this.settings = createDefaultSettings();
      this.cancelRebind();
      this.refreshAllControls();
      this.emitChange();
    });

    const footerResetWorldBtn = document.createElement('button');
    footerResetWorldBtn.type = 'button';
    footerResetWorldBtn.className = 'rs-btn-danger';
    footerResetWorldBtn.textContent = 'RESET WORLD';
    footerResetWorldBtn.addEventListener('click', () => {
      this.close();
      this.callbacks.onResetWorld?.();
    });

    footerActions.append(resetBtn, footerResetWorldBtn);

    const doneBtn = document.createElement('button');
    doneBtn.type = 'button';
    doneBtn.className = 'rs-primary-btn';
    doneBtn.textContent = 'Resume';
    doneBtn.addEventListener('click', () => this.close());

    footer.append(footerActions, doneBtn);

    modal.append(header, tabsBar, body, footer);
    this.backdrop.append(modal);
    this.root.append(this.backdrop);

    // Key capture for click-to-rebind
    this.onWindowKeyDown = (e: KeyboardEvent) => {
      if (!this.openState || !this.listeningAction) return;
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();

      if (e.key === 'Escape') {
        this.cancelRebind();
        return;
      }

      const normalized = e.key === ' ' ? ' ' : e.key.toLowerCase();
      this.settings.controls.bindings[this.listeningAction] = normalized;
      this.listeningAction = null;
      this.refreshAllControls();
      this.emitChange();
    };
    window.addEventListener('keydown', this.onWindowKeyDown, true);

    this.selectTab('controls');
    this.refreshAllControls();
  }

  private buildControlsTab(): HTMLDivElement {
    const panel = document.createElement('div');
    panel.className = 'rs-tab-panel';

    // 1-Click Presets
    const presetGroup = document.createElement('div');
    presetGroup.className = 'rs-setting-block';
    const presetRow = document.createElement('div');
    presetRow.className = 'rs-row-between';
    const presetLbl = document.createElement('span');
    presetLbl.className = 'rs-field-label';
    presetLbl.textContent = 'Keyboard Layout Preset';

    const seg = document.createElement('div');
    seg.className = 'rs-segmented';
    const presets: { id: ControlPreset; label: string }[] = [
      { id: 'zqsd', label: 'ZQSD' },
      { id: 'wasd', label: 'WASD' },
      { id: 'arrows', label: 'Arrows' },
    ];
    for (const pr of presets) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = pr.label;
      btn.addEventListener('click', () => {
        this.settings.controls.preset = pr.id;
        this.settings.controls.bindings = { ...PRESET_KEY_LABELS[pr.id] };
        this.cancelRebind();
        this.refreshAllControls();
        this.emitChange();
      });
      this.presetButtons.set(pr.id, btn);
      seg.append(btn);
    }
    presetRow.append(presetLbl, seg);
    presetGroup.append(presetRow);

    // Mouse Sensitivity & Scroll Step sliders
    const sens = this.createSliderControl(
      'Mouse Sensitivity',
      0.2,
      2.5,
      0.05,
      () => this.settings.controls.mouseSensitivity,
      (v) => `${v.toFixed(2)}×`,
      (v) => {
        this.settings.controls.mouseSensitivity = v;
        this.emitChange();
      }
    );

    const scrollStep = this.createSliderControl(
      'Scroll Power Output Step',
      1,
      20,
      1,
      () => this.settings.controls.scrollThrottleStep,
      (v) => `${Math.round(v)}%`,
      (v) => {
        this.settings.controls.scrollThrottleStep = Math.round(v);
        this.emitChange();
      }
    );

    // Keybinding list
    const bindTitle = document.createElement('div');
    bindTitle.className = 'rs-section-title';
    bindTitle.textContent = 'Keybindings (Click to Rebind)';

    const bindList = document.createElement('div');
    bindList.className = 'rs-bind-list';

    for (const item of ACTION_LABELS) {
      const row = document.createElement('div');
      row.className = 'rs-bind-row';
      const lbl = document.createElement('span');
      lbl.className = 'rs-bind-label';
      lbl.textContent = item.label;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'rs-keycap-btn';
      btn.addEventListener('click', () => {
        if (this.listeningAction === item.action) {
          this.cancelRebind();
        } else {
          this.listeningAction = item.action;
          this.refreshAllControls();
        }
      });

      this.rebindButtons.set(item.action, btn);
      row.append(lbl, btn);
      bindList.append(row);
    }

    panel.append(presetGroup, sens, scrollStep, bindTitle, bindList);
    return panel;
  }

  private buildGraphicsTab(): HTMLDivElement {
    const panel = document.createElement('div');
    panel.className = 'rs-tab-panel';

    panel.append(
      this.createSliderControl(
        'Camera Zoom',
        1.2,
        5.0,
        0.1,
        () => this.settings.graphics.zoom,
        (v) => `${v.toFixed(1)}×`,
        (v) => {
          this.settings.graphics.zoom = v;
          this.emitChange();
        }
      ),
      this.createSliderControl(
        'Camera Smoothing',
        0.04,
        0.4,
        0.01,
        () => this.settings.graphics.cameraSmoothing,
        (v) => v.toFixed(2),
        (v) => {
          this.settings.graphics.cameraSmoothing = v;
          this.emitChange();
        }
      ),
      this.createSliderControl(
        'Screen Shake',
        0,
        100,
        5,
        () => this.settings.graphics.screenShake * 100,
        (v) => `${Math.round(v)}%`,
        (v) => {
          this.settings.graphics.screenShake = v / 100;
          this.emitChange();
        }
      ),
      this.createToggleControl(
        'WebGL2 Emissive Bloom',
        'Half-resolution Gaussian bloom on magma, beams, and sparks.',
        () => this.settings.graphics.bloom,
        (checked) => {
          this.settings.graphics.bloom = checked;
          this.emitChange();
        }
      ),
      this.createToggleControl(
        'Supersonic Afterimages',
        'Translucent silhouette trails during Mach flight & Blink Dash.',
        () => this.settings.graphics.afterimages,
        (checked) => {
          this.settings.graphics.afterimages = checked;
          this.emitChange();
        }
      ),
      this.createSliderControl(
        'HUD Opacity',
        20,
        100,
        5,
        () => this.settings.graphics.hudOpacity * 100,
        (v) => `${Math.round(v)}%`,
        (v) => {
          this.settings.graphics.hudOpacity = v / 100;
          this.emitChange();
        }
      )
    );

    return panel;
  }

  private buildSimulationTab(): HTMLDivElement {
    const panel = document.createElement('div');
    panel.className = 'rs-tab-panel';

    // Tick rate 30 / 60 Hz
    const tickControl = this.createSegmentedControl<30 | 60>(
      'Cellular Simulation Tick Rate',
      [
        { value: 30, label: '30 Hz' },
        { value: 60, label: '60 Hz' },
      ],
      () => this.settings.simulation.tickRate,
      (val) => {
        this.settings.simulation.tickRate = val;
        this.emitChange();
      }
    );

    // Active Chunk Grid 5x5 / 7x7 / 9x9 / 11x11
    const chunkControl = this.createSegmentedControl<1 | 2 | 3 | 4 | 5>(
      'Loaded Window (physics simulates the central 5×5)',
      [
        { value: 2, label: '5×5' },
        { value: 3, label: '7×7' },
        { value: 4, label: '9×9' },
        { value: 5, label: '11×11' },
      ],
      () => this.settings.simulation.chunkRadius,
      (val) => {
        this.settings.simulation.chunkRadius = val;
        this.emitChange();
      }
    );

    const borderControl = this.createSegmentedControl<number>(
      'World Border (half-width, applies to newly generated chunks)',
      [
        { value: 1500, label: '1.5k' },
        { value: 3000, label: '3k' },
        { value: 6000, label: '6k' },
        { value: 12000, label: '12k' },
        { value: 0, label: 'None' },
      ],
      () => this.settings.simulation.worldBorder,
      (val) => {
        this.settings.simulation.worldBorder = val;
        this.emitChange();
      }
    );

    panel.append(
      tickControl,
      chunkControl,
      borderControl,
      this.createSliderControl(
        'Wildlife Density Cap',
        0,
        1.5,
        0.1,
        () => this.settings.simulation.wildlifeDensity,
        (v) => `${v.toFixed(1)}×`,
        (v) => {
          this.settings.simulation.wildlifeDensity = v;
          this.emitChange();
        }
      ),
      this.createToggleControl(
        'Structural Collapse Physics',
        'Unsupported rocky overhangs and roofs crumble into debris.',
        () => this.settings.simulation.structuralCollapse,
        (checked) => {
          this.settings.simulation.structuralCollapse = checked;
          this.emitChange();
        }
      ),
      this.createToggleControl(
        'Sandbox Unlock All Forms',
        'Allow immediate transformation across all 7 Evolution Stages.',
        () => this.settings.simulation.sandboxUnlockForms,
        (checked) => {
          this.settings.simulation.sandboxUnlockForms = checked;
          this.emitChange();
        }
      ),
      this.createResetWorldControl()
    );

    return panel;
  }

  private buildWorldGenTab(): HTMLDivElement {
    const panel = document.createElement('div');
    panel.className = 'rs-tab-panel';

    // World Seed input + Randomize
    const seedWrap = document.createElement('div');
    seedWrap.className = 'rs-setting-block';
    const seedRow = document.createElement('div');
    seedRow.className = 'rs-setting-row-head';
    const seedLabel = document.createElement('span');
    seedLabel.className = 'rs-setting-label';
    seedLabel.textContent = 'World Seed';
    seedRow.append(seedLabel);

    const seedControls = document.createElement('div');
    seedControls.style.display = 'flex';
    seedControls.style.gap = '8px';
    seedControls.style.marginTop = '6px';

    const seedInput = document.createElement('input');
    seedInput.type = 'number';
    seedInput.className = 'rs-input';
    seedInput.style.flex = '1';
    seedInput.value = String(this.settings.worldGen.seed);
    seedInput.addEventListener('change', () => {
      const parsed = parseInt(seedInput.value, 10);
      if (Number.isFinite(parsed)) {
        this.settings.worldGen.seed = parsed | 0;
        this.emitChange();
      } else {
        seedInput.value = String(this.settings.worldGen.seed);
      }
    });

    const randBtn = document.createElement('button');
    randBtn.type = 'button';
    randBtn.className = 'rs-chip-btn';
    randBtn.textContent = 'Randomize';
    randBtn.addEventListener('click', () => {
      this.settings.worldGen.seed = Math.floor(Math.random() * 0x7fffffff);
      seedInput.value = String(this.settings.worldGen.seed);
      this.emitChange();
    });

    this.syncFns.push(() => {
      seedInput.value = String(this.settings.worldGen.seed);
    });

    seedControls.append(seedInput, randBtn);
    seedWrap.append(seedRow, seedControls);

    panel.append(
      seedWrap,
      this.createSliderControl(
        'Terrain Relief',
        0.5,
        2.0,
        0.1,
        () => this.settings.worldGen.terrainScale,
        (v) => `${v.toFixed(1)}×`,
        (v) => {
          this.settings.worldGen.terrainScale = v;
          this.emitChange();
        }
      ),
      this.createSliderControl(
        'Cave Density',
        0.0,
        2.0,
        0.1,
        () => this.settings.worldGen.caveDensity,
        (v) => `${v.toFixed(1)}×`,
        (v) => {
          this.settings.worldGen.caveDensity = v;
          this.emitChange();
        }
      ),
      this.createSliderControl(
        'Foliage & Trees',
        0.0,
        2.0,
        0.1,
        () => this.settings.worldGen.foliageDensity,
        (v) => `${v.toFixed(1)}×`,
        (v) => {
          this.settings.worldGen.foliageDensity = v;
          this.emitChange();
        }
      ),
      this.createSliderControl(
        'Cloud Density',
        0.0,
        2.0,
        0.1,
        () => this.settings.worldGen.cloudDensity,
        (v) => `${v.toFixed(1)}×`,
        (v) => {
          this.settings.worldGen.cloudDensity = v;
          this.emitChange();
        }
      ),
      this.createSliderControl(
        'Asteroid & Space Density',
        0.0,
        2.0,
        0.1,
        () => this.settings.worldGen.asteroidDensity,
        (v) => `${v.toFixed(1)}×`,
        (v) => {
          this.settings.worldGen.asteroidDensity = v;
          this.emitChange();
        }
      ),
      this.createSliderControl(
        'Ore & Oil Richness',
        0.0,
        2.0,
        0.1,
        () => this.settings.worldGen.oreRichness,
        (v) => `${v.toFixed(1)}×`,
        (v) => {
          this.settings.worldGen.oreRichness = v;
          this.emitChange();
        }
      ),
      this.createResetWorldControl()
    );

    return panel;
  }

  private createResetWorldControl(): HTMLDivElement {
    const wrap = document.createElement('div');
    wrap.className = 'rs-setting-block rs-toggle-row rs-danger-block';

    const textWrap = document.createElement('div');
    textWrap.className = 'rs-toggle-text';
    const lbl = document.createElement('div');
    lbl.className = 'rs-field-label';
    lbl.textContent = 'Reset World';
    const sub = document.createElement('div');
    sub.className = 'rs-field-desc';
    sub.textContent =
      'Clears all generated chunks & starts a fresh world — world also resets automatically when closing browser tab';
    textWrap.append(lbl, sub);

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'rs-btn-danger';
    btn.textContent = 'RESET WORLD';
    btn.addEventListener('click', () => {
      this.close();
      this.callbacks.onResetWorld?.();
    });

    wrap.append(textWrap, btn);
    return wrap;
  }

  private buildAudioTab(): HTMLDivElement {
    const panel = document.createElement('div');
    panel.className = 'rs-tab-panel';

    panel.append(
      this.createSliderControl(
        'Master Volume',
        0,
        100,
        1,
        () => this.settings.audio.master * 100,
        (v) => `${Math.round(v)}%`,
        (v) => {
          this.settings.audio.master = v / 100;
          this.emitChange();
        }
      ),
      this.createSliderControl(
        'Ambient Volume',
        0,
        100,
        1,
        () => this.settings.audio.ambient * 100,
        (v) => `${Math.round(v)}%`,
        (v) => {
          this.settings.audio.ambient = v / 100;
          this.emitChange();
        }
      ),
      this.createSliderControl(
        'SFX Volume',
        0,
        100,
        1,
        () => this.settings.audio.sfx * 100,
        (v) => `${Math.round(v)}%`,
        (v) => {
          this.settings.audio.sfx = v / 100;
          this.emitChange();
        }
      ),
      this.createToggleControl(
        'Procedural Bass-Boom Limiter',
        'Dynamic compressor protecting speakers from sonic booms & explosions.',
        () => this.settings.audio.bassLimiter,
        (checked) => {
          this.settings.audio.bassLimiter = checked;
          this.emitChange();
        }
      )
    );

    return panel;
  }

  private createSliderControl(
    label: string,
    min: number,
    max: number,
    step: number,
    getter: () => number,
    formatter: (v: number) => string,
    setter: (v: number) => void
  ): HTMLDivElement {
    const wrap = document.createElement('div');
    wrap.className = 'rs-setting-block';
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
    input.addEventListener('input', () => {
      const num = parseFloat(input.value);
      valEl.textContent = formatter(num);
      setter(num);
    });

    const sync = () => {
      const v = getter();
      input.value = String(v);
      valEl.textContent = formatter(v);
    };
    this.syncFns.push(sync);

    wrap.append(top, input);
    return wrap;
  }

  private createToggleControl(
    label: string,
    desc: string,
    getter: () => boolean,
    setter: (checked: boolean) => void
  ): HTMLDivElement {
    const wrap = document.createElement('div');
    wrap.className = 'rs-setting-block rs-toggle-row';

    const textWrap = document.createElement('div');
    textWrap.className = 'rs-toggle-text';
    const lbl = document.createElement('div');
    lbl.className = 'rs-field-label';
    lbl.textContent = label;
    const sub = document.createElement('div');
    sub.className = 'rs-field-desc';
    sub.textContent = desc;
    textWrap.append(lbl, sub);

    const switchLbl = document.createElement('label');
    switchLbl.className = 'rs-switch';
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.addEventListener('change', () => setter(input.checked));
    const track = document.createElement('span');
    track.className = 'rs-switch-track';
    switchLbl.append(input, track);

    const sync = () => {
      input.checked = getter();
    };
    this.syncFns.push(sync);

    wrap.append(textWrap, switchLbl);
    return wrap;
  }

  private createSegmentedControl<T extends string | number>(
    label: string,
    options: readonly { value: T; label: string }[],
    getter: () => T,
    setter: (val: T) => void
  ): HTMLDivElement {
    const wrap = document.createElement('div');
    wrap.className = 'rs-setting-block rs-row-between';
    const lbl = document.createElement('span');
    lbl.className = 'rs-field-label';
    lbl.textContent = label;

    const seg = document.createElement('div');
    seg.className = 'rs-segmented';
    const btns: { value: T; btn: HTMLButtonElement }[] = [];

    for (const opt of options) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = opt.label;
      btn.addEventListener('click', () => {
        setter(opt.value);
        sync();
      });
      btns.push({ value: opt.value, btn });
      seg.append(btn);
    }

    const sync = () => {
      const cur = getter();
      for (const b of btns) {
        b.btn.classList.toggle('is-active', b.value === cur);
      }
    };
    this.syncFns.push(sync);

    wrap.append(lbl, seg);
    return wrap;
  }

  private selectTab(tab: SettingsTab): void {
    this.activeTab = tab;
    this.cancelRebind();
    for (const [id, btn] of this.tabButtons) {
      btn.classList.toggle('is-active', id === tab);
    }
    for (const [id, panel] of this.tabPanels) {
      panel.classList.toggle('hidden', id !== tab);
    }
  }

  private refreshAllControls(): void {
    for (const fn of this.syncFns) fn();

    for (const [preset, btn] of this.presetButtons) {
      btn.classList.toggle('is-active', this.settings.controls.preset === preset);
    }
    for (const [action, btn] of this.rebindButtons) {
      const isListening = this.listeningAction === action;
      btn.classList.toggle('is-listening', isListening);
      btn.textContent = isListening
        ? 'Press key...'
        : prettyKey(this.settings.controls.bindings[action] ?? '');
    }
  }

  private cancelRebind(): void {
    if (this.listeningAction !== null) {
      this.listeningAction = null;
      this.refreshAllControls();
    }
  }

  private emitChange(): void {
    this.callbacks.onChange(cloneSettings(this.settings));
  }

  public syncSettings(settings: GameSettings): void {
    this.settings = cloneSettings(settings);
    this.refreshAllControls();
  }

  public open(): void {
    if (this.openState) return;
    this.openState = true;
    this.backdrop.classList.remove('hidden');
    this.refreshAllControls();
  }

  public close(): void {
    if (!this.openState) return;
    this.cancelRebind();
    this.openState = false;
    this.backdrop.classList.add('hidden');
    this.callbacks.onClose?.();
  }

  public toggle(): boolean {
    if (this.openState) this.close();
    else this.open();
    return this.openState;
  }

  public isOpen(): boolean {
    return this.openState;
  }

  public isRebinding(): boolean {
    return this.listeningAction !== null;
  }

  public dispose(): void {
    window.removeEventListener('keydown', this.onWindowKeyDown, true);
    this.backdrop.remove();
  }
}
