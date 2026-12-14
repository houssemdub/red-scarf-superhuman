import {
  PRESET_KEY_LABELS,
  type ActionName,
  type ControlPreset,
  type KeyBindings,
} from '../types.ts';

const STORAGE_KEY = 'red-scarf-controls-v1';
const DOUBLE_TAP_WINDOW_MS = 260;

const ALL_ACTIONS: readonly ActionName[] = [
  'up',
  'left',
  'down',
  'right',
  'jump',
  'sprint',
  'shockwave',
  'aura',
  'transformUp',
  'transformDown',
  'charge',
  'compress',
  'meditate',
  'radialWheel',
  'sandboxDrawer',
  'settings',
];

const CODE_POWER_PRESETS: Record<string, number> = {
  Backquote: 0,
  Digit1: 10,
  Digit2: 20,
  Digit3: 30,
  Digit4: 40,
  Digit5: 50,
  Digit6: 60,
  Digit7: 70,
  Digit8: 80,
  Digit9: 90,
  Digit0: 100,
  Numpad0: 100,
  Numpad1: 10,
  Numpad2: 20,
  Numpad3: 30,
  Numpad4: 40,
  Numpad5: 50,
  Numpad6: 60,
  Numpad7: 70,
  Numpad8: 80,
  Numpad9: 90,
};

const KEY_POWER_PRESETS: Record<string, number> = {
  '`': 0,
  '²': 0,
  '1': 10,
  '2': 20,
  '3': 30,
  '4': 40,
  '5': 50,
  '6': 60,
  '7': 70,
  '8': 80,
  '9': 90,
  '0': 100,
};

export function normalizeKeyName(raw: string): string {
  if (raw === ' ' || raw === 'Space' || raw === 'Spacebar') return ' ';
  const lower = raw.toLowerCase();
  if (lower === 'shiftleft' || lower === 'shiftright' || lower === 'shift') return 'shift';
  if (lower === 'controlleft' || lower === 'controlright' || lower === 'control') return 'control';
  if (lower === 'altleft' || lower === 'altright' || lower === 'alt') return 'alt';
  if (lower === 'esc' || lower === 'escape') return 'escape';
  if (lower === 'tab') return 'tab';
  if (lower === 'up') return 'arrowup';
  if (lower === 'down') return 'arrowdown';
  if (lower === 'left') return 'arrowleft';
  if (lower === 'right') return 'arrowright';
  return lower;
}

export function formatKeyLabel(key: string): string {
  const norm = normalizeKeyName(key);
  if (norm === ' ') return 'Space';
  if (norm === 'shift') return 'Shift';
  if (norm === 'control') return 'Ctrl';
  if (norm === 'alt') return 'Alt';
  if (norm === 'tab') return 'Tab';
  if (norm === 'escape') return 'Esc';
  if (norm === 'arrowup') return 'Up';
  if (norm === 'arrowdown') return 'Down';
  if (norm === 'arrowleft') return 'Left';
  if (norm === 'arrowright') return 'Right';
  return norm.length === 1 ? norm.toUpperCase() : norm;
}

interface StoredControls {
  preset: ControlPreset;
  bindings: KeyBindings;
}

export class InputManager {
  private preset: ControlPreset = 'zqsd';
  private bindings: KeyBindings = { ...PRESET_KEY_LABELS.zqsd };
  private keyToActions = new Map<string, ActionName[]>();

  private heldKeys = new Set<string>();
  private heldActions = new Set<ActionName>();
  private justPressedActions = new Set<ActionName>();
  private justReleasedActions = new Set<ActionName>();

  private lastTapDir: -1 | 0 | 1 = 0;
  private lastTapTimeMs = 0;
  public doubleTapDir: -1 | 0 | 1 = 0;

  public mouseScreenX = 0;
  public mouseScreenY = 0;
  public mouseWorldX = 0;
  public mouseWorldY = 0;
  public isPointerInCanvas = false;
  public mouseLeft = false;
  public mouseRight = false;
  public mouseMiddle = false;
  public mouseLeftPressed = false;
  public mouseLeftReleased = false;
  public mouseRightPressed = false;
  public mouseRightReleased = false;
  public mouseMiddlePressed = false;
  public mouseMiddleReleased = false;
  public wheelDelta = 0;
  public requestedPowerPreset: number | null = null;

  private canvas: HTMLCanvasElement | null = null;
  private attached = false;
  private rebindCallback: ((key: string) => void) | null = null;

  constructor(initialPreset?: ControlPreset, initialBindings?: Partial<KeyBindings>, loadPersisted = true) {
    if (loadPersisted) {
      this.loadFromStorage();
    }
    if (initialPreset) {
      this.preset = initialPreset;
      this.bindings = { ...PRESET_KEY_LABELS[initialPreset] };
    }
    if (initialBindings) {
      for (const action of ALL_ACTIONS) {
        const val = initialBindings[action];
        if (typeof val === 'string' && val.length > 0) {
          this.bindings[action] = normalizeKeyName(val);
        }
      }
    }
    this.rebuildReverseMap();
  }

  private rebuildReverseMap(): void {
    this.keyToActions.clear();
    for (const action of ALL_ACTIONS) {
      const key = normalizeKeyName(this.bindings[action]);
      this.bindings[action] = key;
      const list = this.keyToActions.get(key);
      if (list) {
        list.push(action);
      } else {
        this.keyToActions.set(key, [action]);
      }
    }
  }

  private loadFromStorage(): void {
    if (typeof localStorage === 'undefined') return;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<StoredControls>;
      if (parsed.preset === 'zqsd' || parsed.preset === 'wasd' || parsed.preset === 'arrows') {
        this.preset = parsed.preset;
        this.bindings = { ...PRESET_KEY_LABELS[parsed.preset] };
      }
      if (parsed.bindings && typeof parsed.bindings === 'object') {
        for (const action of ALL_ACTIONS) {
          const k = parsed.bindings[action];
          if (typeof k === 'string' && k.length > 0) {
            this.bindings[action] = normalizeKeyName(k);
          }
        }
      }
    } catch {
      // Ignore malformed localStorage entries
    }
  }

  private persistToStorage(): void {
    if (typeof localStorage === 'undefined') return;
    try {
      const payload: StoredControls = {
        preset: this.preset,
        bindings: { ...this.bindings },
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore quota / private-mode storage errors
    }
  }

  public getPreset(): ControlPreset {
    return this.preset;
  }

  public getBindings(): KeyBindings {
    return { ...this.bindings };
  }

  public getBinding(action: ActionName): string {
    return this.bindings[action];
  }

  public setPreset(preset: ControlPreset, persist = true): void {
    this.preset = preset;
    this.bindings = { ...PRESET_KEY_LABELS[preset] };
    this.rebuildReverseMap();
    this.clearTransientStates();
    if (persist) this.persistToStorage();
  }

  public rebind(action: ActionName, key: string, persist = true): void {
    const normalized = normalizeKeyName(key);
    this.bindings[action] = normalized;
    this.rebuildReverseMap();
    this.clearTransientStates();
    if (persist) this.persistToStorage();
  }

  public applyBindings(preset: ControlPreset, bindings: KeyBindings, persist = true): void {
    this.preset = preset;
    this.bindings = { ...bindings };
    this.rebuildReverseMap();
    this.clearTransientStates();
    if (persist) this.persistToStorage();
  }

  public captureNextKey(callback: (key: string) => void): void {
    this.rebindCallback = callback;
  }

  public cancelKeyCapture(): void {
    this.rebindCallback = null;
  }

  public isDown(action: ActionName): boolean {
    return this.heldActions.has(action);
  }

  public wasPressed(action: ActionName): boolean {
    return this.justPressedActions.has(action);
  }

  public wasReleased(action: ActionName): boolean {
    return this.justReleasedActions.has(action);
  }

  public consumeDoubleTap(): -1 | 0 | 1 {
    const dir = this.doubleTapDir;
    this.doubleTapDir = 0;
    return dir;
  }

  public consumeWheelDelta(): number {
    const delta = this.wheelDelta;
    this.wheelDelta = 0;
    return delta;
  }

  public consumePowerPreset(): number | null {
    const preset = this.requestedPowerPreset;
    this.requestedPowerPreset = null;
    return preset;
  }

  public updateMouseWorld(
    camX: number,
    camY: number,
    zoom: number,
    viewWidth: number,
    viewHeight: number
  ): void {
    const safeZoom = zoom > 1e-4 ? zoom : 1;
    this.mouseWorldX = camX + (this.mouseScreenX - viewWidth * 0.5) / safeZoom;
    this.mouseWorldY = camY + (this.mouseScreenY - viewHeight * 0.5) / safeZoom;
  }

  public handleKeyDown(key: string, code = '', nowMs = Date.now(), repeat = false): void {
    const norm = normalizeKeyName(key);

    if (this.rebindCallback) {
      const cb = this.rebindCallback;
      this.rebindCallback = null;
      if (norm !== 'escape') {
        cb(norm);
      }
      return;
    }

    if (!repeat) {
      if (code && Object.prototype.hasOwnProperty.call(CODE_POWER_PRESETS, code)) {
        this.requestedPowerPreset = CODE_POWER_PRESETS[code];
      } else if (Object.prototype.hasOwnProperty.call(KEY_POWER_PRESETS, norm)) {
        this.requestedPowerPreset = KEY_POWER_PRESETS[norm];
      }
    }

    const wasHeld = this.heldKeys.has(norm);
    this.heldKeys.add(norm);

    const actions = this.keyToActions.get(norm);
    if (!actions) return;

    for (const action of actions) {
      this.heldActions.add(action);
      if (!wasHeld && !repeat) {
        this.justPressedActions.add(action);
        if (action === 'left' || action === 'right') {
          const dir: -1 | 1 = action === 'left' ? -1 : 1;
          if (this.lastTapDir === dir && nowMs - this.lastTapTimeMs <= DOUBLE_TAP_WINDOW_MS) {
            this.doubleTapDir = dir;
            this.lastTapDir = 0;
            this.lastTapTimeMs = 0;
          } else {
            this.lastTapDir = dir;
            this.lastTapTimeMs = nowMs;
          }
        }
      }
    }
  }

  public handleKeyUp(key: string): void {
    const norm = normalizeKeyName(key);
    this.heldKeys.delete(norm);
    const actions = this.keyToActions.get(norm);
    if (!actions) return;

    for (const action of actions) {
      // Check if another held key still maps to this action
      const boundKey = this.bindings[action];
      if (!this.heldKeys.has(boundKey)) {
        if (this.heldActions.has(action)) {
          this.heldActions.delete(action);
          this.justReleasedActions.add(action);
        }
      }
    }
  }

  public endFrame(): void {
    this.justPressedActions.clear();
    this.justReleasedActions.clear();
    this.doubleTapDir = 0;
    this.mouseLeftPressed = false;
    this.mouseLeftReleased = false;
    this.mouseRightPressed = false;
    this.mouseRightReleased = false;
    this.mouseMiddlePressed = false;
    this.mouseMiddleReleased = false;
    this.wheelDelta = 0;
    this.requestedPowerPreset = null;
  }

  public clearTransientStates(): void {
    this.heldKeys.clear();
    this.heldActions.clear();
    this.justPressedActions.clear();
    this.justReleasedActions.clear();
    this.doubleTapDir = 0;
    this.mouseLeft = false;
    this.mouseRight = false;
    this.mouseMiddle = false;
    this.mouseLeftPressed = false;
    this.mouseLeftReleased = false;
    this.mouseRightPressed = false;
    this.mouseRightReleased = false;
    this.mouseMiddlePressed = false;
    this.mouseMiddleReleased = false;
    this.wheelDelta = 0;
    this.requestedPowerPreset = null;
  }

  private isEditableTarget(target: EventTarget | null): boolean {
    if (!target || typeof HTMLElement === 'undefined') return false;
    if (!(target instanceof HTMLElement)) return false;
    const tag = target.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    if (this.isEditableTarget(e.target) && !this.rebindCallback) return;
    if (e.key === 'Tab' || e.key === ' ' || e.code === 'Space') {
      e.preventDefault();
    }
    this.handleKeyDown(e.key, e.code, performance.now(), e.repeat);
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.handleKeyUp(e.key);
  };

  private onMouseMove = (e: MouseEvent): void => {
    if (!this.canvas) return;
    const rect = this.canvas.getBoundingClientRect();
    this.mouseScreenX = e.clientX - rect.left;
    this.mouseScreenY = e.clientY - rect.top;
    this.isPointerInCanvas =
      e.target === this.canvas &&
      this.mouseScreenX >= 0 &&
      this.mouseScreenY >= 0 &&
      this.mouseScreenX <= rect.width &&
      this.mouseScreenY <= rect.height;
  };

  private onMouseDown = (e: MouseEvent): void => {
    if (!this.canvas || e.target !== this.canvas) return;
    const rect = this.canvas.getBoundingClientRect();
    this.mouseScreenX = e.clientX - rect.left;
    this.mouseScreenY = e.clientY - rect.top;
    this.isPointerInCanvas = true;

    if (e.button === 0) {
      this.mouseLeft = true;
      this.mouseLeftPressed = true;
    } else if (e.button === 1) {
      e.preventDefault();
      this.mouseMiddle = true;
      this.mouseMiddlePressed = true;
    } else if (e.button === 2) {
      this.mouseRight = true;
      this.mouseRightPressed = true;
    }
  };

  private onMouseUp = (e: MouseEvent): void => {
    if (this.canvas) {
      const rect = this.canvas.getBoundingClientRect();
      this.mouseScreenX = e.clientX - rect.left;
      this.mouseScreenY = e.clientY - rect.top;
    }
    if (e.button === 0) {
      if (this.mouseLeft) this.mouseLeftReleased = true;
      this.mouseLeft = false;
    } else if (e.button === 1) {
      if (this.mouseMiddle) this.mouseMiddleReleased = true;
      this.mouseMiddle = false;
    } else if (e.button === 2) {
      if (this.mouseRight) this.mouseRightReleased = true;
      this.mouseRight = false;
    }
  };

  private onWheel = (e: WheelEvent): void => {
    e.preventDefault();
    // Scroll up (negative deltaY) increases power output (+1), scroll down decreases (-1)
    if (e.deltaY !== 0) {
      this.wheelDelta += e.deltaY < 0 ? 1 : -1;
    }
  };

  private onContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
  };

  private onBlur = (): void => {
    this.clearTransientStates();
  };

  public attach(canvas: HTMLCanvasElement): void {
    if (typeof window === 'undefined') return;
    if (this.attached) this.detach();
    this.canvas = canvas;
    this.attached = true;

    window.addEventListener('keydown', this.onKeyDown, { passive: false });
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('blur', this.onBlur);

    canvas.addEventListener('mousedown', this.onMouseDown);
    canvas.addEventListener('wheel', this.onWheel, { passive: false });
    canvas.addEventListener('contextmenu', this.onContextMenu);
  }

  public detach(): void {
    if (typeof window === 'undefined' || !this.attached) return;
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('blur', this.onBlur);

    if (this.canvas) {
      this.canvas.removeEventListener('mousedown', this.onMouseDown);
      this.canvas.removeEventListener('wheel', this.onWheel);
      this.canvas.removeEventListener('contextmenu', this.onContextMenu);
    }

    this.canvas = null;
    this.attached = false;
    this.isPointerInCanvas = false;
    this.clearTransientStates();
  }
}
