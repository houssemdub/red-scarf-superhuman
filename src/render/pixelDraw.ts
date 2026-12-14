/**
 * World-grid-locked integer pixel rasterizer for Canvas2D.
 * All coordinates snap to Math.floor() so every pixel locks 1:1 to the cellular world grid.
 */

export function fillPixel(
  ctx: CanvasRenderingContext2D,
  wx: number,
  wy: number,
  color: string
): void {
  ctx.fillStyle = color;
  ctx.fillRect(Math.floor(wx), Math.floor(wy), 1, 1);
}

/**
 * Crisp Bresenham integer pixel line rasterizer.
 * thickness = 1 draws exact 1px stepped line; thickness = 2 stamps an extra adjacent
 * perpendicular pixel at each step for a clean 2px stroke without diagonal bloat.
 */
export function drawPixelLine(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  thickness: 1 | 2,
  color: string
): void {
  let ix = Math.floor(x0);
  let iy = Math.floor(y0);
  const ex = Math.floor(x1);
  const ey = Math.floor(y1);

  const dx = Math.abs(ex - ix);
  const dy = Math.abs(ey - iy);
  const sx = ix < ex ? 1 : -1;
  const sy = iy < ey ? 1 : -1;
  let err = dx - dy;

  // For thickness 2, expand perpendicular to the dominant axis
  const expandX = thickness === 2 && dy >= dx ? 1 : 0;
  const expandY = thickness === 2 && dx > dy ? 1 : 0;

  ctx.fillStyle = color;

  for (;;) {
    if (thickness === 2) {
      ctx.fillRect(ix, iy, 1 + expandX, 1 + expandY);
    } else {
      ctx.fillRect(ix, iy, 1, 1);
    }
    if (ix === ex && iy === ey) break;
    const e2 = err * 2;
    if (e2 > -dy) {
      err -= dy;
      ix += sx;
    }
    if (e2 < dx) {
      err += dx;
      iy += sy;
    }
  }
}

/**
 * Filled integer pixel disk (span-batched).
 * Uses chamfered pixel-art circle threshold (r*r + r*0.5) so r=2 produces
 * a classic rounded 5x5 pixel-art stickman head instead of a sharp diamond.
 */
export function drawPixelCircle(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  color: string
): void {
  const icx = Math.floor(cx);
  const icy = Math.floor(cy);
  const r = Math.max(0, Math.round(radius));

  ctx.fillStyle = color;
  if (r === 0) {
    ctx.fillRect(icx, icy, 1, 1);
    return;
  }

  const threshold = r * r + r * 0.5;
  for (let dy = -r; dy <= r; dy++) {
    const rem = threshold - dy * dy;
    if (rem < 0) continue;
    const span = Math.floor(Math.sqrt(rem));
    ctx.fillRect(icx - span, icy + dy, span * 2 + 1, 1);
  }
}

/**
 * 1px midpoint integer pixel circle outline (8-way symmetric).
 */
export function drawPixelRing(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  color: string
): void {
  const icx = Math.floor(cx);
  const icy = Math.floor(cy);
  const r = Math.max(1, Math.round(radius));

  ctx.fillStyle = color;
  let x = r;
  let y = 0;
  let err = 1 - x;

  while (x >= y) {
    ctx.fillRect(icx + x, icy + y, 1, 1);
    ctx.fillRect(icx + y, icy + x, 1, 1);
    ctx.fillRect(icx - y, icy + x, 1, 1);
    ctx.fillRect(icx - x, icy + y, 1, 1);
    ctx.fillRect(icx - x, icy - y, 1, 1);
    ctx.fillRect(icx - y, icy - x, 1, 1);
    ctx.fillRect(icx + y, icy - x, 1, 1);
    ctx.fillRect(icx + x, icy - y, 1, 1);

    y++;
    if (err < 0) {
      err += 2 * y + 1;
    } else {
      x--;
      err += 2 * (y - x + 1);
    }
  }
}

/**
 * Renders a hand-crafted ASCII pixel-art sprite frame snapped strictly to integer world coordinates.
 * Characters '.' and ' ' are treated as transparent.
 */
export function drawPixelSprite(
  ctx: CanvasRenderingContext2D,
  wx: number,
  wy: number,
  rows: readonly string[],
  palette: Record<string, string>,
  flipX = false,
  anchorX = 0,
  anchorY = 0
): void {
  const ox = Math.floor(wx) - Math.round(anchorX);
  const oy = Math.floor(wy) - Math.round(anchorY);
  let lastColor = '';

  for (let r = 0; r < rows.length; r++) {
    const row = rows[r];
    const len = row.length;
    const py = oy + r;
    for (let c = 0; c < len; c++) {
      const ch = row[c];
      if (ch === '.' || ch === ' ') continue;
      const color = palette[ch];
      if (!color) continue;
      if (color !== lastColor) {
        ctx.fillStyle = color;
        lastColor = color;
      }
      const px = flipX ? ox + (len - 1 - c) : ox + c;
      ctx.fillRect(px, py, 1, 1);
    }
  }
}
