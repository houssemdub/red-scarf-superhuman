import { EVOLUTION_STAGES, POWER_LIST, type CloneControlSnapshot, type CloneStance } from '../types.ts';

export interface CloneMenuCallbacks {
  onSpawnToggle: () => void;
  onRecall: () => void;
  onChangeStance: (stance: CloneStance) => void;
  onToggleSyncStage: (sync: boolean) => void;
  onClose?: () => void;
}

export class CloneMenu {
  private readonly root: HTMLElement;
  private readonly callbacks: CloneMenuCallbacks;
  private readonly panel: HTMLElement;

  private readonly statusPill: HTMLSpanElement;
  private readonly spawnBtn: HTMLButtonElement;
  private readonly recallBtn: HTMLButtonElement;
  private readonly friendBtn: HTMLButtonElement;
  private readonly enemyBtn: HTMLButtonElement;
  private readonly syncBtn: HTMLButtonElement;
  private readonly telemetryEl: HTMLDivElement;

  private openState = false;
  private lastSig = '';

  constructor(root: HTMLElement, initial: CloneControlSnapshot, callbacks: CloneMenuCallbacks) {
    this.root = root;
    this.callbacks = callbacks;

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

    // Body
    const body = document.createElement('div');
    body.className = 'rs-clone-body';

    // Spawn / Recall Row
    const actionRow = document.createElement('div');
    actionRow.className = 'rs-clone-row';

    this.spawnBtn = document.createElement('button');
    this.spawnBtn.type = 'button';
    this.spawnBtn.className = 'rs-clone-btn-primary';
    this.spawnBtn.addEventListener('click', () => this.callbacks.onSpawnToggle());

    this.recallBtn = document.createElement('button');
    this.recallBtn.type = 'button';
    this.recallBtn.className = 'rs-chip-btn';
    this.recallBtn.textContent = 'Recall';
    this.recallBtn.title = 'Teleport clone beside hero';
    this.recallBtn.addEventListener('click', () => this.callbacks.onRecall());

    actionRow.append(this.spawnBtn, this.recallBtn);

    // Stance Row (Friend default vs Enemy)
    const stanceLbl = document.createElement('div');
    stanceLbl.className = 'rs-field-label';
    stanceLbl.textContent = 'Clone Stance';

    const stanceRow = document.createElement('div');
    stanceRow.className = 'rs-btn-row-2';

    this.friendBtn = document.createElement('button');
    this.friendBtn.type = 'button';
    this.friendBtn.className = 'rs-chip-btn rs-stance-friend';
    this.friendBtn.textContent = 'Friend (Ally)';
    this.friendBtn.addEventListener('click', () => this.callbacks.onChangeStance('friend'));

    this.enemyBtn = document.createElement('button');
    this.enemyBtn.type = 'button';
    this.enemyBtn.className = 'rs-chip-btn rs-stance-enemy';
    this.enemyBtn.textContent = 'Enemy (Rival)';
    this.enemyBtn.addEventListener('click', () => this.callbacks.onChangeStance('enemy'));

    stanceRow.append(this.friendBtn, this.enemyBtn);

    // Sync Stage Row
    const syncRow = document.createElement('div');
    syncRow.className = 'rs-row-between';

    const syncLbl = document.createElement('span');
    syncLbl.className = 'rs-field-label';
    syncLbl.textContent = 'Match Hero Stage';

    this.syncBtn = document.createElement('button');
    this.syncBtn.type = 'button';
    this.syncBtn.className = 'rs-chip-btn';
    this.syncBtn.addEventListener('click', () => {
      const next = this.syncBtn.dataset.sync !== '1';
      this.callbacks.onToggleSyncStage(next);
    });

    syncRow.append(syncLbl, this.syncBtn);

    // Live Telemetry
    this.telemetryEl = document.createElement('div');
    this.telemetryEl.className = 'rs-clone-telemetry';

    body.append(actionRow, stanceLbl, stanceRow, syncRow, this.telemetryEl);
    this.panel.append(header, body);
    this.root.append(this.panel);

    this.update(initial);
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
    const sig = `${snap.spawned}|${snap.stance}|${snap.syncStage}|${snap.behavior}|${snap.stage}|${snap.power}`;
    if (sig === this.lastSig) return;
    this.lastSig = sig;

    this.spawnBtn.textContent = snap.spawned ? 'Despawn Clone' : 'Spawn Blue Clone';
    this.spawnBtn.classList.toggle('is-spawned', snap.spawned);
    this.recallBtn.disabled = !snap.spawned;

    this.friendBtn.classList.toggle('is-active', snap.stance === 'friend');
    this.enemyBtn.classList.toggle('is-active', snap.stance === 'enemy');

    this.syncBtn.dataset.sync = snap.syncStage ? '1' : '0';
    this.syncBtn.textContent = snap.syncStage ? 'ON' : 'OFF';
    this.syncBtn.classList.toggle('is-active', snap.syncStage);

    this.statusPill.classList.remove('is-friend', 'is-enemy');
    if (!snap.spawned) {
      this.statusPill.textContent = 'OFFLINE';
    } else if (snap.stance === 'friend') {
      this.statusPill.textContent = 'FRIEND';
      this.statusPill.classList.add('is-friend');
    } else {
      this.statusPill.textContent = 'ENEMY';
      this.statusPill.classList.add('is-enemy');
    }

    if (!snap.spawned) {
      this.telemetryEl.textContent = 'NO CLONE ACTIVE · DEFAULT: FRIEND';
    } else {
      const stageTag = EVOLUTION_STAGES[snap.stage]?.roman ?? 'BASE';
      const powerName = POWER_LIST.find((p) => p.id === snap.power)?.shortName.toUpperCase() ?? snap.power.toUpperCase();
      this.telemetryEl.textContent = `${snap.behavior.toUpperCase()} · ${stageTag} · ${powerName}`;
    }
  }

  public dispose(): void {
    this.panel.remove();
  }
}
