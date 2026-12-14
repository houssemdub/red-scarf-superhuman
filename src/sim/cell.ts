// Flat 32-bit cell encoding for 128x128 chunks (64 KB per chunk)
// Bits 0..7   : materialId (0..255)
// Bits 8..23  : temperature (uint16, 0.1°C precision offset by +200°C -> -200°C..6353.5°C, clamped -200..3000°C)
// Bit  24     : tickParity (0/1 to prevent double-stepping moved cells)
// Bits 25..26 : flowDir (0=none, 1=left, 2=right, 3=fast/airborne)
// Bits 27..29 : state (0..7: structural overhang span, electrical charge, or burn/spark life)
// Bits 30..31 : variant (0..3 deterministic color variation)

export const CHUNK_SIZE = 128;
export const CHUNK_MASK = 127;
export const CHUNK_SHIFT = 7;
export const CHUNK_CELLS = CHUNK_SIZE * CHUNK_SIZE;

export const MIN_TEMP_C = -200;
export const MAX_TEMP_C = 3000;
export const AMBIENT_TEMP_C = 20;

export const MAT_MASK = 0xff;
export const TEMP_SHIFT = 8;
export const TEMP_MASK = 0xffff;
export const PARITY_BIT = 1 << 24;
export const FLOW_SHIFT = 25;
export const FLOW_MASK = 0x3;
export const STATE_SHIFT = 27;
export const STATE_MASK = 0x7;
export const VARIANT_SHIFT = 30;
export const VARIANT_MASK = 0x3;

export function encodeTempRaw(tempC: number): number {
  const clamped = tempC < MIN_TEMP_C ? MIN_TEMP_C : tempC > MAX_TEMP_C ? MAX_TEMP_C : tempC;
  return Math.round((clamped - MIN_TEMP_C) * 10) & TEMP_MASK;
}

export function decodeTempRaw(raw: number): number {
  return raw * 0.1 + MIN_TEMP_C;
}

export function packCell(
  mat: number,
  tempC = AMBIENT_TEMP_C,
  variant = 0,
  state = 0,
  flow = 0,
  parity = 0
): number {
  return (
    ((mat & MAT_MASK) |
      (encodeTempRaw(tempC) << TEMP_SHIFT) |
      ((parity & 1) << 24) |
      ((flow & FLOW_MASK) << FLOW_SHIFT) |
      ((state & STATE_MASK) << STATE_SHIFT) |
      ((variant & VARIANT_MASK) << VARIANT_SHIFT)) >>>
    0
  );
}

export function getMat(cell: number): number {
  return cell & MAT_MASK;
}

export function getTempRaw(cell: number): number {
  return (cell >>> TEMP_SHIFT) & TEMP_MASK;
}

export function getTempC(cell: number): number {
  return ((cell >>> TEMP_SHIFT) & TEMP_MASK) * 0.1 + MIN_TEMP_C;
}

export function setTempC(cell: number, tempC: number): number {
  return ((cell & ~(TEMP_MASK << TEMP_SHIFT)) | (encodeTempRaw(tempC) << TEMP_SHIFT)) >>> 0;
}

export function getParity(cell: number): number {
  return (cell >>> 24) & 1;
}

export function setParity(cell: number, parity: number): number {
  return (parity & 1 ? cell | PARITY_BIT : cell & ~PARITY_BIT) >>> 0;
}

export function getFlow(cell: number): number {
  return (cell >>> FLOW_SHIFT) & FLOW_MASK;
}

export function setFlow(cell: number, flow: number): number {
  return ((cell & ~(FLOW_MASK << FLOW_SHIFT)) | ((flow & FLOW_MASK) << FLOW_SHIFT)) >>> 0;
}

export function getState(cell: number): number {
  return (cell >>> STATE_SHIFT) & STATE_MASK;
}

export function setState(cell: number, state: number): number {
  return ((cell & ~(STATE_MASK << STATE_SHIFT)) | ((state & STATE_MASK) << STATE_SHIFT)) >>> 0;
}

export function getVariant(cell: number): number {
  return (cell >>> VARIANT_SHIFT) & VARIANT_MASK;
}

export function withMat(cell: number, mat: number): number {
  return ((cell & ~MAT_MASK) | (mat & MAT_MASK)) >>> 0;
}

// Compact temperature encoding for the 640x640 RGBA8 GPU/collision snapshot:
// 0..255 maps -200°C..3000°C linearly (12.55°C per step)
export function encodeTempByte(tempC: number): number {
  const norm = (tempC - MIN_TEMP_C) / (MAX_TEMP_C - MIN_TEMP_C);
  const clamped = norm < 0 ? 0 : norm > 1 ? 1 : norm;
  return Math.round(clamped * 255);
}

export function decodeTempByte(byte: number): number {
  return MIN_TEMP_C + (byte / 255) * (MAX_TEMP_C - MIN_TEMP_C);
}

export function hashVariant(x: number, y: number): number {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = ((h ^ (h >>> 13)) * 1274126177) | 0;
  return (h >>> 30) & 3;
}
