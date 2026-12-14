import type { WorkerLoadProgressMessage } from '../types.ts';

interface LoadedTileState {
  color: string;
  loadedAt: number;
}

const CANVAS_CSS_SIZE = 224;
const TILE_GAP = 2;
const GRID_PAD = 6;
const POP_ANIM_MS = 180;
const FADE_OUT_MS = 220;

const COLOR_BACKDROP = '#0a0b0e';
const COLOR_FRAME = '#1a1d28';
const COLOR_UNLOADED_BG = '#14161e';
const COLOR_UNLOADED_BORDER = '#1f2230';
const COLOR_CRIMSON = '#d91e26';
const COLOR_CRIMSON_BRIGHT = '#ff3844';

function createScarfEmblem(): SVGSVGElement {
  const svgNS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(svgNS, 'svg');
  svg.setAttribute('viewBox', '0 0 16 9');
  svg.setAttribute('width', '32');
  svg.setAttribute('height', '18');
  svg.setAttribute('shape-rendering', 'crispEdges');
  svg.setAttribute('aria-hidden', 'true');
  svg.style.display = 'block';

  // Crisp pixel-art flowing red scarf collar + twin trailing ribbons
  const rects: Array<[number, number, number, number, string]> = [
    // Collar knot
    [1, 2, 4, 3, COLOR_CRIMSON],
    [2, 2, 2, 1, COLOR_CRIMSON_BRIGHT],
    [1, 4, 4, 1, '#8c1017'],
    // Upper flowing tail
    [5, 2, 4, 2, COLOR_CRIMSON],
    [6, 2, 3, 1, COLOR_CRIMSON_BRIGHT],
    [9, 1, 4, 2, COLOR_CRIMSON],
    [10, 1, 3, 1, COLOR_CRIMSON_BRIGHT],
    [13, 1, 2, 1, COLOR_CRIMSON],
    // Lower trailing tail
    [4, 5, 3, 2, '#9e131b'],
    [7, 5, 3, 2, COLOR_CRIMSON],
    [10, 6, 3, 2, COLOR_CRIMSON],
    [13, 7, 2, 1, '#8c1017'],
  ];

  for (const [x, y, w, h, fill] of rects) {
    const r = document.createElementNS(svgNS, 'rect');
    r.setAttribute('x', String(x));
    r.setAttribute('y', String(y));
    r.setAttribute('width', String(w));
    r.setAttribute('height', String(h));
    r.setAttribute('fill', fill);
    svg.appendChild(r);
  }

  return svg;
}

/**
 * Crisp Minecraft-style chunk grid loading overlay rendered inside the UI root.
 * Zero blur, pixel-sharp obsidian & crimson aesthetic, animated per-chunk pop-in.
 */
export class LoadingScreen {
  private readonly overlay: HTMLDivElement;
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D | null;
  private readonly statusEl: HTMLDivElement;
  private readonly barFillEl: HTMLDivElement;

  private readonly tiles = new Map<string, LoadedTileState>();
  private dpr = 1;
  private radius: 1 | 2 | 3 | 4 | 5 = 5;
  private centerCx = Number.NaN;
  private centerCy = Number.NaN;
  private loadedCount = 0;
  private totalCount = 121;
  private statusLabel = 'PRELOADING WORLD';
  private visible = false;
  private rafId: number | null = null;
  private hideTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(root: HTMLElement) {
    this.overlay = document.createElement('div');
    this.overlay.className = 'rs-loading-overlay hidden';
    Object.assign(this.overlay.style, {
      position: 'fixed',
      inset: '0',
      zIndex: '120',
      background: COLOR_BACKDROP,
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      gap: '20px',
      pointerEvents: 'auto',
      opacity: '1',
      transition: `opacity ${FADE_OUT_MS}ms ease`,
      userSelect: 'none',
    });

    // Header: pixel-art Red Scarf emblem + tracked monospace title
    const header = document.createElement('div');
    Object.assign(header.style, {
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      gap: '10px',
    });

    const emblem = createScarfEmblem();
    const titleEl = document.createElement('div');
    titleEl.textContent = 'RED SCARF';
    Object.assign(titleEl.style, {
      fontFamily: "var(--rs-mono, 'JetBrains Mono', ui-monospace, SFMono-Regular, monospace)",
      fontSize: '15px',
      fontWeight: '800',
      letterSpacing: '0.3em',
      paddingLeft: '0.3em',
      color: '#f3f5fa',
      lineHeight: '1',
    });
    header.append(emblem, titleEl);

    // Centered crisp 224x224 Minecraft-style chunk grid canvas (3x3, 5x5, or 7x7)
    this.canvas = document.createElement('canvas');
    this.dpr = Math.max(1, Math.round(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1));
    this.canvas.width = CANVAS_CSS_SIZE * this.dpr;
    this.canvas.height = CANVAS_CSS_SIZE * this.dpr;
    Object.assign(this.canvas.style, {
      width: `${CANVAS_CSS_SIZE}px`,
      height: `${CANVAS_CSS_SIZE}px`,
      display: 'block',
      imageRendering: 'pixelated',
      background: COLOR_BACKDROP,
    });
    this.ctx = this.canvas.getContext('2d');
    if (this.ctx) {
      this.ctx.imageSmoothingEnabled = false;
    }

    // Footer: chunk counter + razor-sharp 2px crimson progress bar
    const footer = document.createElement('div');
    Object.assign(footer.style, {
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      gap: '10px',
      minWidth: '260px',
    });

    this.statusEl = document.createElement('div');
    Object.assign(this.statusEl.style, {
      fontFamily: "var(--rs-mono, 'JetBrains Mono', ui-monospace, SFMono-Regular, monospace)",
      fontSize: '11px',
      fontWeight: '600',
      letterSpacing: '0.12em',
      color: '#9aa3b8',
      textAlign: 'center',
      whiteSpace: 'nowrap',
    });

    const barTrack = document.createElement('div');
    Object.assign(barTrack.style, {
      width: `${CANVAS_CSS_SIZE}px`,
      height: '2px',
      background: '#1a1d28',
      overflow: 'hidden',
    });

    this.barFillEl = document.createElement('div');
    Object.assign(this.barFillEl.style, {
      height: '100%',
      width: '0%',
      background: COLOR_CRIMSON,
      transition: 'width 60ms linear',
    });
    barTrack.appendChild(this.barFillEl);

    footer.append(this.statusEl, barTrack);
    this.overlay.append(header, this.canvas, footer);
    root.appendChild(this.overlay);

    this.syncReadout();
    this.renderGrid(performance.now());
  }

  show(title?: string): void {
    if (this.hideTimer !== null) {
      clearTimeout(this.hideTimer);
      this.hideTimer = null;
    }

    this.statusLabel =
      title && title.trim().length > 0 ? title.trim().toUpperCase() : 'PRELOADING WORLD';
    this.tiles.clear();
    this.centerCx = Number.NaN;
    this.centerCy = Number.NaN;
    this.loadedCount = 0;
    this.totalCount = (this.radius * 2 + 1) * (this.radius * 2 + 1);
    this.visible = true;

    this.overlay.classList.remove('hidden');
    this.overlay.style.pointerEvents = 'auto';
    // Force crisp full opacity immediately when showing
    this.overlay.style.opacity = '1';

    this.syncReadout();
    this.renderGrid(performance.now());
    this.ensureAnimating();
  }

  updateProgress(msg: WorkerLoadProgressMessage): void {
    const windowChanged =
      msg.centerCx !== this.centerCx ||
      msg.centerCy !== this.centerCy ||
      msg.radius !== this.radius;

    const batch = msg.tiles && msg.tiles.length > 0 ? msg.tiles : [msg.tile];
    if (windowChanged || msg.loaded <= batch.length) {
      this.tiles.clear();
      this.centerCx = msg.centerCx;
      this.centerCy = msg.centerCy;
      this.radius = msg.radius;
    }

    const now = performance.now();
    const side = msg.radius * 2 + 1;
    for (const tile of batch) {
      const gx = tile.cx - msg.centerCx + msg.radius;
      const gy = tile.cy - msg.centerCy + msg.radius;
      if (gx >= 0 && gy >= 0 && gx < side && gy < side) {
        this.tiles.set(`${gx},${gy}`, {
          color: tile.color,
          loadedAt: now,
        });
      }
    }

    this.loadedCount = msg.loaded;
    this.totalCount = Math.max(1, msg.total);
    this.syncReadout();

    if (this.visible) {
      this.renderGrid(performance.now());
      this.ensureAnimating();
    }
  }

  hide(): void {
    if (!this.visible) return;
    this.visible = false;
    this.overlay.style.pointerEvents = 'none';
    this.overlay.style.opacity = '0';

    if (this.hideTimer !== null) {
      clearTimeout(this.hideTimer);
    }
    this.hideTimer = setTimeout(() => {
      this.hideTimer = null;
      if (!this.visible) {
        this.overlay.classList.add('hidden');
        this.stopAnimating();
      }
    }, FADE_OUT_MS);
  }

  isVisible(): boolean {
    return this.visible;
  }

  dispose(): void {
    if (this.hideTimer !== null) {
      clearTimeout(this.hideTimer);
      this.hideTimer = null;
    }
    this.stopAnimating();
    this.tiles.clear();
    this.visible = false;
    this.overlay.remove();
  }

  private syncReadout(): void {
    const total = Math.max(1, this.totalCount);
    const loaded = Math.min(total, Math.max(0, this.loadedCount));
    const pct = Math.round((loaded / total) * 100);
    this.statusEl.textContent = `${this.statusLabel} \u00b7 ${loaded} / ${total} CHUNKS \u00b7 ${pct}%`;
    this.barFillEl.style.width = `${pct}%`;
  }

  private ensureAnimating(): void {
    if (this.rafId !== null) return;
    const step = (now: number) => {
      this.rafId = null;
      const keepGoing = this.renderGrid(now);
      if (keepGoing && (this.visible || this.hideTimer !== null)) {
        this.rafId = requestAnimationFrame(step);
      }
    };
    this.rafId = requestAnimationFrame(step);
  }

  private stopAnimating(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private renderGrid(now: number): boolean {
    const ctx = this.ctx;
    if (!ctx) return false;

    const s = this.dpr;
    const size = CANVAS_CSS_SIZE;
    ctx.save();
    ctx.setTransform(s, 0, 0, s, 0, 0);
    ctx.imageSmoothingEnabled = false;

    // Sharp dark backdrop + crisp 1px outer border
    ctx.fillStyle = COLOR_BACKDROP;
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = COLOR_FRAME;
    ctx.fillRect(0, 0, size, 1);
    ctx.fillRect(0, size - 1, size, 1);
    ctx.fillRect(0, 0, 1, size);
    ctx.fillRect(size - 1, 0, 1, size);

    const side = this.radius * 2 + 1;
    const avail = size - GRID_PAD * 2 - (side - 1) * TILE_GAP;
    const tileSize = Math.floor(avail / side);
    const gridSpan = side * tileSize + (side - 1) * TILE_GAP;
    const startX = Math.floor((size - gridSpan) * 0.5);
    const startY = Math.floor((size - gridSpan) * 0.5);

    let hasActiveAnim = false;

    for (let gy = 0; gy < side; gy++) {
      const y = startY + gy * (tileSize + TILE_GAP);
      for (let gx = 0; gx < side; gx++) {
        const x = startX + gx * (tileSize + TILE_GAP);
        const entry = this.tiles.get(`${gx},${gy}`);

        if (!entry) {
          // Unloaded tile: recessed dark slate + crisp 1px border
          ctx.fillStyle = COLOR_UNLOADED_BG;
          ctx.fillRect(x, y, tileSize, tileSize);
          ctx.fillStyle = COLOR_UNLOADED_BORDER;
          ctx.fillRect(x, y, tileSize, 1);
          ctx.fillRect(x, y + tileSize - 1, tileSize, 1);
          ctx.fillRect(x, y, 1, tileSize);
          ctx.fillRect(x + tileSize - 1, y, 1, tileSize);
        } else {
          const age = Math.max(0, now - entry.loadedAt);
          const animT = Math.min(1, age / POP_ANIM_MS);
          if (animT < 1) {
            hasActiveAnim = true;
          }

          // Crisp 1px pop-in inset on first frames, then snaps to full tile
          const inset = age < 35 ? 1 : 0;
          const tx = x + inset;
          const ty = y + inset;
          const tw = tileSize - inset * 2;
          const th = tileSize - inset * 2;

          ctx.fillStyle = entry.color;
          ctx.fillRect(tx, ty, tw, th);

          // Subtle 1px inner bevel highlight (top/left) & shade (bottom/right)
          ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
          ctx.fillRect(tx, ty, tw, 1);
          ctx.fillRect(tx, ty, 1, th);
          ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
          ctx.fillRect(tx, ty + th - 1, tw, 1);
          ctx.fillRect(tx + tw - 1, ty, 1, th);

          // Crisp white pop-in flash decaying into true terrain color
          const flash = (1 - animT) * (1 - animT);
          if (flash > 0.01) {
            ctx.fillStyle = `rgba(255, 255, 255, ${(flash * 0.85).toFixed(3)})`;
            ctx.fillRect(tx, ty, tw, th);
          }
        }

        // Center spawn chunk: crisp 2px crimson corner brackets
        if (gx === this.radius && gy === this.radius) {
          const arm = Math.max(5, Math.floor(tileSize * 0.24));
          const thick = 2;
          ctx.fillStyle = COLOR_CRIMSON_BRIGHT;
          // Top-left
          ctx.fillRect(x, y, arm, thick);
          ctx.fillRect(x, y, thick, arm);
          // Top-right
          ctx.fillRect(x + tileSize - arm, y, arm, thick);
          ctx.fillRect(x + tileSize - thick, y, thick, arm);
          // Bottom-left
          ctx.fillRect(x, y + tileSize - thick, arm, thick);
          ctx.fillRect(x, y + tileSize - arm, thick, arm);
          // Bottom-right
          ctx.fillRect(x + tileSize - arm, y + tileSize - thick, arm, thick);
          ctx.fillRect(x + tileSize - thick, y + tileSize - arm, thick, arm);
        }
      }
    }

    ctx.restore();
    return hasActiveAnim;
  }
}
