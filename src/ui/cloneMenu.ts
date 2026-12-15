import {
  EVOLUTION_STAGES,
  POWER_LIST,
  type CloneAggression,
  type CloneConfig,
  type CloneControlSnapshot,
  type CloneFlightMode,
  type CloneOrderMode,
  type CloneScarfStyle,
  type CloneStance,
  type EvolutionStage,
  type PowerId,
} from '../types.ts';

export interface CloneMenuCallbacks {
  onSpawnToggle: () => void;
  onRecall: () => void;
  onSwapPlaces: () => void;
  onAnchorHere: () => void;
  onTriggerAttack: () => void;
  onTriggerShockwave: () => void;
  onPatchConfig: (patch: Partial<CloneConfig>) => void;
  onResetConfig: () => void;
  onClose?: () => void;
}

const ORDER_ITEMS: readonly { id: CloneOrderMode; label: string }[] = [
  { id: 'auto', label: 'Auto' },
  { id: 'follow', label: 'Follow' },
  { id: 'guard', label: 'Guard' },
  { id: 'roam', label: 'Roam' },
  { id: 'mirror', label: 'Mirror' },
  { id: 'aggressive', label: 'Aggro' },
];

const AGGRESSION_ITEMS: readonly { id: CloneAggression; label: string }[] = [
  { id: 'passive', label: 'Passive' },
  { id: 'balanced', label: 'Balanced' },
  { id: 'hyper', label: 'Hyper' },
];

const FLIGHT_ITEMS: readonly { id: CloneFlightMode; label: string }[] = [
  { id: 'auto', label: 'Auto' },
  { id: 'always_fly', label: 'Always Fly' },
  { id: 'grounded', label: 'Grounded' },
];

const SCARF_ITEMS: readonly { id: CloneScarfStyle; label: string; color: string }[] = [
  { id: 'blue', label: 'Blue', color: '#2e8bff' },
  { id: 'cyan', label: 'Cyan', color: '#2eeeff' },
  { id: 'violet', label: 'Violet', color: '#a84dff' },
  { id: 'gold', label: 'Gold', color: '#ffbe2e' },
  { id: 'emerald', label: 'Emerald', color: '#35e67a' },
  { id: 'silver', label: 'Silver', color: '#dcecff' },
];

export class CloneMenu {
  private readonly root: HTMLElement;
  private readonly callbacks: CloneMenuCallbacks;
  private readonly panel: HTMLElement;

  private readonly statusPill: HTMLSpanElement;
  private readonly spawnBtn: HTMLButtonElement;
  private readonly recallBtn: HTMLButtonElement;
  private readonly swapBtn: HTMLButtonElement;
  private readonly anchorBtn: HTMLButtonElement;
  private readonly friendBtn: HTMLButtonElement;
  private readonly enemyBtn: HTMLButtonElement;
  private readonly orderBtns = new Map<CloneOrderMode, HTMLButtonElement>();
  private readonly aggroBtns = new Map<CloneAggression, HTMLButtonElement>();
  private readonly flightBtns = new Map<CloneFlightMode, HTMLButtonElement>();
  private readonly scarfBtns = new Map<CloneScarfStyle, HTMLButtonElement>();

  private readonly syncBtn: HTMLButtonElement;
  private readonly stageDownBtn: HTMLButtonElement;
  private readonly stageValEl: HTMLSpanElement;
  private readonly stageUpBtn: HTMLButtonElement;
  private readonly powerSlider: HTMLInputElement;
  private readonly powerValEl: HTMLSpanElement;
  private readonly distSlider: HTMLInputElement;
  private readonly distValEl: HTMLSpanElement;
  private readonly powerSelect: HTMLSelectElement;
  private readonly attackNowBtn: HTMLButtonElement;
  private readonly clapNowBtn: HTMLButtonElement;

  private readonly auraBtn: HTMLButtonElement;
  private readonly meditateBtn: HTMLButtonElement;
  private readonly recoverBtn: HTMLButtonElement;
  private readonly hazardBtn: HTMLButtonElement;
  private readonly rushBtn: HTMLButtonElement;
  private readonly afterimageBtn: HTMLButtonElement;

  private readonly telemetryEl: HTMLDivElement;

  private openState = false;
  private lastSig = '';
  private currentConfig: CloneConfig;

  constructor(root: HTMLElement, initial: CloneControlSnapshot, callbacks: CloneMenuCallbacks) {
    this.root = root;
    this.callbacks = callbacks;
    this.currentConfig = { ...initial.config };

    this.panel = document.createElement('aside');
    this.panel.className = 'rs-panel rs-clone-menu hidden';
    this.panel.setAttribute('aria-label', 'Clone Control Menu');

    const stopProp = (e: Event) => e.stopPropagation();
    this.panel.addEventListener('mousedown', stopProp);
    this.panel.addEventListener('pointerdown', stopProp);
    this.panel.addEventListener('wheel', stopProp, { passive: true });
    this.panel.addEventListener('contextmenu', stopProp);

    // Header
    const header = document.createElement('div');
    header.className = 'rs-clone-header';

    const titleWrap = document.createElement('div');
    titleWrap.className = 'rs-drawer-title';
    titleWrap.innerHTML = '<span class="rs-accent-bar is-blue"></span><span>CLONE CONTROL</span>';

    const headerRight = document.createElement('div');
    headerRight.className = 'rs-clone-header-right';

    this.statusPill = document.createElement('span');
    this.statusPill.className = 'rs-clone-pill';
    this.statusPill.textContent = 'OFFLINE';

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'rs-icon-btn';
    closeBtn.textContent = '✕';
    closeBtn.title = 'Close Clone Menu';
    closeBtn.addEventListener('click', () => {
      this.setOpen(false);
      this.callbacks.onClose?.();
    });

    headerRight.append(this.statusPill, closeBtn);
    header.append(titleWrap, headerRight);

    // Scrollable Body
    const body = document.createElement('div');
    body.className = 'rs-clone-body';

    // 1. Spawn / Quick Positioning
    this.spawnBtn = document.createElement('button');
    this.spawnBtn.type = 'button';
    this.spawnBtn.className = 'rs-clone-btn-primary';
    this.spawnBtn.addEventListener('click', () => this.callbacks.onSpawnToggle());

    const posRow = document.createElement('div');
    posRow.className = 'rs-btn-row-3';
    this.recallBtn = this.makeActionChip('Recall', 'Teleport clone beside hero', () => this.callbacks.onRecall());
    this.swapBtn = this.makeActionChip('Swap', 'Swap positions with clone', () => this.callbacks.onSwapPlaces());
    this.anchorBtn = this.makeActionChip('Anchor', 'Hold current position (Guard)', () => this.callbacks.onAnchorHere());
    posRow.append(this.recallBtn, this.swapBtn, this.anchorBtn);

    // 2. Stance (Friend default vs Enemy)
    const stanceLbl = this.makeLabel('Stance');
    const stanceRow = document.createElement('div');
    stanceRow.className = 'rs-btn-row-2';

    this.friendBtn = document.createElement('button');
    this.friendBtn.type = 'button';
    this.friendBtn.className = 'rs-chip-btn rs-stance-friend';
    this.friendBtn.textContent = 'Friend (Ally)';
    this.friendBtn.addEventListener('click', () => this.callbacks.onPatchConfig({ stance: 'friend' }));

    this.enemyBtn = document.createElement('button');
    this.enemyBtn.type = 'button';
    this.enemyBtn.className = 'rs-chip-btn rs-stance-enemy';
    this.enemyBtn.textContent = 'Enemy (Rival)';
    this.enemyBtn.addEventListener('click', () => this.callbacks.onPatchConfig({ stance: 'enemy' }));
    stanceRow.append(this.friendBtn, this.enemyBtn);

    // 3. AI Order Mode
    const orderLbl = this.makeLabel('AI Directive');
    const orderGrid = document.createElement('div');
    orderGrid.className = 'rs-btn-row-3';
    for (const item of ORDER_ITEMS) {
      const btn = this.makeActionChip(item.label, '', () => this.callbacks.onPatchConfig({ order: item.id }));
      this.orderBtns.set(item.id, btn);
      orderGrid.append(btn);
    }

    // 4. Aggression & Flight
    const aggroLbl = this.makeLabel('Aggression');
    const aggroRow = document.createElement('div');
    aggroRow.className = 'rs-btn-row-3';
    for (const item of AGGRESSION_ITEMS) {
      const btn = this.makeActionChip(item.label, '', () => this.callbacks.onPatchConfig({ aggression: item.id }));
      this.aggroBtns.set(item.id, btn);
      aggroRow.append(btn);
    }

    const flightLbl = this.makeLabel('Flight Stance');
    const flightRow = document.createElement('div');
    flightRow.className = 'rs-btn-row-3';
    for (const item of FLIGHT_ITEMS) {
      const btn = this.makeActionChip(item.label, '', () => this.callbacks.onPatchConfig({ flightMode: item.id }));
      this.flightBtns.set(item.id, btn);
      flightRow.append(btn);
    }

    // 5. Evolution & Power Output
    const syncRow = this.makeToggleRow('Match Hero Stage', (on) =>
      this.callbacks.onPatchConfig({ syncStage: on })
    );
    this.syncBtn = syncRow.btn;

    const stageRow = document.createElement('div');
    stageRow.className = 'rs-row-between';
    const stageLbl = this.makeLabel('Manual Stage');
    const stageStepper = document.createElement('div');
    stageStepper.className = 'rs-clone-stepper';
    this.stageDownBtn = this.makeActionChip('-', 'Decrease Clone Stage', () => {
      const next = Math.max(0, this.currentConfig.manualStage - 1) as EvolutionStage;
      this.callbacks.onPatchConfig({ syncStage: false, manualStage: next });
    });
    this.stageValEl = document.createElement('span');
    this.stageValEl.className = 'rs-field-val';
    this.stageUpBtn = this.makeActionChip('+', 'Increase Clone Stage', () => {
      const next = Math.min(10, this.currentConfig.manualStage + 1) as EvolutionStage;
      this.callbacks.onPatchConfig({ syncStage: false, manualStage: next });
    });
    stageStepper.append(this.stageDownBtn, this.stageValEl, this.stageUpBtn);
    stageRow.append(stageLbl, stageStepper);

    const powerRow = this.makeSlider('Power Output', 0, 100, 5, initial.config.powerOutput, (v) =>
      this.callbacks.onPatchConfig({ powerOutput: v })
    );
    this.powerSlider = powerRow.input;
    this.powerValEl = powerRow.valEl;

    const distRow = this.makeSlider('Spacing / Range', 16, 140, 4, initial.config.followDistance, (v) =>
      this.callbacks.onPatchConfig({ followDistance: v })
    );
    this.distSlider = distRow.input;
    this.distValEl = distRow.valEl;

    // 6. Preferred Power Lock + Instant Commands
    const loadoutLbl = this.makeLabel('Power Loadout');
    this.powerSelect = document.createElement('select');
    this.powerSelect.className = 'rs-clone-select';
    this.powerSelect.addEventListener('keydown', (e) => e.stopPropagation());
    const autoOpt = document.createElement('option');
    autoOpt.value = 'auto';
    autoOpt.textContent = 'Smart Auto (Adaptive)';
    this.powerSelect.append(autoOpt);
    for (const p of POWER_LIST) {
      const opt = document.createElement('option');
      opt.value = p.id;
      opt.textContent = `${p.name} (${p.shortName})`;
      this.powerSelect.append(opt);
    }
    this.powerSelect.addEventListener('change', () => {
      this.callbacks.onPatchConfig({ preferredPower: this.powerSelect.value as PowerId | 'auto' });
    });

    const cmdRow = document.createElement('div');
    cmdRow.className = 'rs-btn-row-2';
    this.attackNowBtn = this.makeActionChip('Fire Power', 'Force immediate attack burst', () =>
      this.callbacks.onTriggerAttack()
    );
    this.clapNowBtn = this.makeActionChip('Sonic Clap', 'Trigger instant shockwave', () =>
      this.callbacks.onTriggerShockwave()
    );
    cmdRow.append(this.attackNowBtn, this.clapNowBtn);

    // 7. Tactical Toggles
    const tacticsLbl = this.makeLabel('Tactical Switches');
    const auraRow = this.makeToggleRow('Protective Aura', (on) => this.callbacks.onPatchConfig({ auraActive: on }));
    this.auraBtn = auraRow.btn;
    const medRow = this.makeToggleRow('Force Meditate', (on) => this.callbacks.onPatchConfig({ forceMeditate: on }));
    this.meditateBtn = medRow.btn;
    const recRow = this.makeToggleRow('Auto-Recover', (on) => this.callbacks.onPatchConfig({ autoRecover: on }));
    this.recoverBtn = recRow.btn;
    const hazRow = this.makeToggleRow('Hazard Dodge', (on) => this.callbacks.onPatchConfig({ avoidHazards: on }));
    this.hazardBtn = hazRow.btn;
    const rushRow = this.makeToggleRow('Supersonic Rush', (on) => this.callbacks.onPatchConfig({ supersonicRush: on }));
    this.rushBtn = rushRow.btn;
    const aftRow = this.makeToggleRow('Afterimages', (on) => this.callbacks.onPatchConfig({ showAfterimages: on }));
    this.afterimageBtn = aftRow.btn;

    // 8. Scarf Color Presets
    const scarfLbl = this.makeLabel('Scarf Palette');
    const scarfGrid = document.createElement('div');
    scarfGrid.className = 'rs-btn-row-3';
    for (const sc of SCARF_ITEMS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'rs-chip-btn rs-scarf-chip';
      const dot = document.createElement('span');
      dot.className = 'rs-scarf-dot';
      dot.style.background = sc.color;
      const lbl = document.createElement('span');
      lbl.textContent = sc.label;
      btn.append(dot, lbl);
      btn.addEventListener('click', () => this.callbacks.onPatchConfig({ scarfStyle: sc.id }));
      this.scarfBtns.set(sc.id, btn);
      scarfGrid.append(btn);
    }

    // Reset button
    const resetBtn = document.createElement('button');
    resetBtn.type = 'button';
    resetBtn.className = 'rs-chip-btn';
    resetBtn.textContent = 'Reset Clone Defaults';
    resetBtn.addEventListener('click', () => this.callbacks.onResetConfig());

    // Live Telemetry Footer
    this.telemetryEl = document.createElement('div');
    this.telemetryEl.className = 'rs-clone-telemetry';

    body.append(
      this.spawnBtn,
      posRow,
      stanceLbl,
      stanceRow,
      orderLbl,
      orderGrid,
      aggroLbl,
      aggroRow,
      flightLbl,
      flightRow,
      syncRow.row,
      stageRow,
      powerRow.row,
      distRow.row,
      loadoutLbl,
      this.powerSelect,
      cmdRow,
      tacticsLbl,
      auraRow.row,
      medRow.row,
      recRow.row,
      hazRow.row,
      rushRow.row,
      aftRow.row,
      scarfLbl,
      scarfGrid,
      resetBtn
    );

    this.panel.append(header, body, this.telemetryEl);
    this.root.append(this.panel);

    this.update(initial);
  }

  private makeLabel(text: string): HTMLDivElement {
    const el = document.createElement('div');
    el.className = 'rs-field-label';
    el.textContent = text;
    return el;
  }

  private makeActionChip(label: string, title: string, onClick: () => void): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'rs-chip-btn';
    btn.textContent = label;
    if (title) btn.title = title;
    btn.addEventListener('click', onClick);
    return btn;
  }

  private makeToggleRow(
    label: string,
    onToggle: (next: boolean) => void
  ): { row: HTMLDivElement; btn: HTMLButtonElement } {
    const row = document.createElement('div');
    row.className = 'rs-row-between';
    const lbl = document.createElement('span');
    lbl.className = 'rs-field-label';
    lbl.textContent = label;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'rs-chip-btn';
    btn.addEventListener('click', () => {
      const next = btn.dataset.on !== '1';
      onToggle(next);
    });
    row.append(lbl, btn);
    return { row, btn };
  }

  private makeSlider(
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
    input.addEventListener('input', () => onInput(parseFloat(input.value)));

    row.append(top, input);
    return { row, input, valEl };
  }

  private syncToggle(btn: HTMLButtonElement, on: boolean): void {
    btn.dataset.on = on ? '1' : '0';
    btn.textContent = on ? 'ON' : 'OFF';
    btn.classList.toggle('is-active', on);
  }

  public isOpen(): boolean {
    return this.openState;
  }

  public setOpen(open: boolean): void {
    if (this.openState === open) return;
    this.openState = open;
    this.panel.classList.toggle('hidden', !open);
  }

  public toggle(): boolean {
    this.setOpen(!this.openState);
    return this.openState;
  }

  public update(snap: CloneControlSnapshot): void {
    const c = snap.config;
    this.currentConfig = { ...c };

    const sig = `${snap.spawned}|${snap.behavior}|${snap.stage}|${snap.power}|${snap.x},${snap.y},${snap.speed}|${JSON.stringify(c)}`;
    if (sig === this.lastSig) return;
    this.lastSig = sig;

    this.spawnBtn.textContent = snap.spawned ? 'Despawn Clone' : 'Spawn Blue Clone';
    this.spawnBtn.classList.toggle('is-spawned', snap.spawned);
    this.recallBtn.disabled = !snap.spawned;
    this.swapBtn.disabled = !snap.spawned;
    this.anchorBtn.disabled = !snap.spawned;
    this.attackNowBtn.disabled = !snap.spawned;
    this.clapNowBtn.disabled = !snap.spawned;

    this.friendBtn.classList.toggle('is-active', c.stance === 'friend');
    this.enemyBtn.classList.toggle('is-active', c.stance === 'enemy');

    for (const [id, btn] of this.orderBtns) btn.classList.toggle('is-active', id === c.order);
    for (const [id, btn] of this.aggroBtns) btn.classList.toggle('is-active', id === c.aggression);
    for (const [id, btn] of this.flightBtns) btn.classList.toggle('is-active', id === c.flightMode);
    for (const [id, btn] of this.scarfBtns) btn.classList.toggle('is-active', id === c.scarfStyle);

    this.syncToggle(this.syncBtn, c.syncStage);
    this.syncToggle(this.auraBtn, c.auraActive);
    this.syncToggle(this.meditateBtn, c.forceMeditate);
    this.syncToggle(this.recoverBtn, c.autoRecover);
    this.syncToggle(this.hazardBtn, c.avoidHazards);
    this.syncToggle(this.rushBtn, c.supersonicRush);
    this.syncToggle(this.afterimageBtn, c.showAfterimages);

    const stageMeta = EVOLUTION_STAGES[c.manualStage] ?? EVOLUTION_STAGES[0];
    this.stageValEl.textContent = `${stageMeta.roman}`;
    this.stageDownBtn.disabled = c.manualStage <= 0;
    this.stageUpBtn.disabled = c.manualStage >= 10;

    if (document.activeElement !== this.powerSlider) {
      this.powerSlider.value = String(c.powerOutput);
    }
    this.powerValEl.textContent = `${c.powerOutput}%`;

    if (document.activeElement !== this.distSlider) {
      this.distSlider.value = String(c.followDistance);
    }
    this.distValEl.textContent = `${c.followDistance} px`;

    if (document.activeElement !== this.powerSelect) {
      this.powerSelect.value = c.preferredPower;
    }

    this.statusPill.classList.remove('is-friend', 'is-enemy');
    if (!snap.spawned) {
      this.statusPill.textContent = 'OFFLINE';
    } else if (c.stance === 'friend') {
      this.statusPill.textContent = 'FRIEND';
      this.statusPill.classList.add('is-friend');
    } else {
      this.statusPill.textContent = 'ENEMY';
      this.statusPill.classList.add('is-enemy');
    }

    if (!snap.spawned) {
      this.telemetryEl.textContent = 'OFFLINE · DEFAULT: FRIEND · BLUE SCARF';
    } else {
      const activeStage = EVOLUTION_STAGES[snap.stage]?.roman ?? 'BASE';
      const powerName = POWER_LIST.find((p) => p.id === snap.power)?.shortName.toUpperCase() ?? snap.power.toUpperCase();
      this.telemetryEl.textContent = `${snap.behavior.toUpperCase()} · ${activeStage} · ${powerName} · (${snap.x},${snap.y}) · ${snap.speed}u/s`;
    }
  }

  public dispose(): void {
    this.panel.remove();
  }
}
