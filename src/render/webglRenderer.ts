import { MAT_LUT_DATA } from '../sim/materials.ts';
import {
  Y_CAVES_START,
  Y_DEEP_CORE,
  Y_EXOSPHERE,
  Y_SPACE,
  Y_TROPOSPHERE,
  Y_VOID_START,
  Y_WORLD_TOP,
  type WeatherType,
} from '../types.ts';

export interface WebGLRenderParams {
  cameraX: number;
  cameraY: number;
  zoom: number;
  originX: number;
  originY: number;
  gridW: number;
  gridH: number;
  timeOfDay: number;
  timeSec: number;
  bloom: boolean;
  weather: WeatherType;
}

const FULLSCREEN_VS = `#version 300 es
precision highp float;
out vec2 v_uv;
void main() {
  vec2 pos = vec2(
    float((gl_VertexID & 1) << 2) - 1.0,
    float((gl_VertexID & 2) << 1) - 1.0
  );
  v_uv = pos * 0.5 + 0.5;
  gl_Position = vec4(pos, 0.0, 1.0);
}
`;

const WORLD_FS = `#version 300 es
precision highp float;
precision highp int;

in vec2 v_uv;

uniform sampler2D u_gridTex;
uniform sampler2D u_matLut;
uniform vec2 u_resolution;
uniform vec2 u_camera;
uniform float u_zoom;
uniform ivec2 u_gridOrigin;
uniform ivec2 u_gridSize;
uniform float u_timeOfDay;
uniform float u_timeSec;
uniform int u_weather; // 0=clear, 1=rain, 2=snow, 3=storm

layout(location = 0) out vec4 outColor;
layout(location = 1) out vec4 outEmissive;

const float Y_SPACE = ${Y_SPACE.toFixed(1)};
const float Y_EXOSPHERE = ${Y_EXOSPHERE.toFixed(1)};
const float Y_TROPOSPHERE = ${Y_TROPOSPHERE.toFixed(1)};
const float Y_CAVES_START = ${Y_CAVES_START.toFixed(1)};
const float Y_DEEP_CORE = ${Y_DEEP_CORE.toFixed(1)};
const float Y_VOID_START = ${Y_VOID_START.toFixed(1)};
const float Y_WORLD_TOP = ${Y_WORLD_TOP.toFixed(1)};

float hash21(vec2 p) {
  p = fract(p * vec2(234.34, 435.345));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}

float valueNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

vec3 blackbodyGlow(float tempC) {
  if (tempC <= 450.0) return vec3(0.0);
  float t = clamp((tempC - 450.0) / 2100.0, 0.0, 1.0);
  vec3 c1 = vec3(0.75, 0.06, 0.02);
  vec3 c2 = vec3(1.0, 0.42, 0.06);
  vec3 c3 = vec3(1.0, 0.85, 0.35);
  vec3 c4 = vec3(1.0, 0.98, 0.90);
  vec3 col = mix(c1, c2, smoothstep(0.0, 0.32, t));
  col = mix(col, c3, smoothstep(0.32, 0.7, t));
  col = mix(col, c4, smoothstep(0.7, 1.0, t));
  return col * smoothstep(450.0, 820.0, tempC) * (0.65 + t * 0.95);
}

vec3 computeSkyAndSpace(vec2 worldPos, float screenYNorm, out float dayFactor) {
  float sunAngle = (u_timeOfDay - 0.25) * 6.2831853;
  float sunElev = sin(sunAngle); // -1 midnight .. +1 noon
  dayFactor = smoothstep(-0.22, 0.28, sunElev);
  float goldenFactor = exp(-pow((sunElev - 0.03) * 5.2, 2.0));

  // Crisp high-contrast daylight sky (so dark silhouette hero & crimson scarf pop)
  vec3 dayZenith = vec3(0.33, 0.64, 0.93);
  vec3 dayHorizon = vec3(0.87, 0.94, 0.99);

  vec3 goldZenith = vec3(0.18, 0.25, 0.48);
  vec3 goldHorizon = vec3(0.96, 0.56, 0.34);

  vec3 nightZenith = vec3(0.03, 0.05, 0.12);
  vec3 nightHorizon = vec3(0.09, 0.14, 0.25);

  vec3 zenith = mix(nightZenith, dayZenith, dayFactor);
  vec3 horizon = mix(nightHorizon, dayHorizon, dayFactor);
  zenith = mix(zenith, goldZenith, goldenFactor * 0.72);
  horizon = mix(horizon, goldHorizon, goldenFactor * 0.88);

  // Weather sky modulation
  if (u_weather == 1) {
    zenith = mix(zenith, vec3(0.28, 0.33, 0.40) * mix(0.3, 1.0, dayFactor), 0.48);
    horizon = mix(horizon, vec3(0.46, 0.52, 0.58) * mix(0.3, 1.0, dayFactor), 0.45);
  } else if (u_weather == 2) {
    zenith = mix(zenith, vec3(0.56, 0.65, 0.74) * mix(0.25, 1.0, dayFactor), 0.42);
    horizon = mix(horizon, vec3(0.76, 0.83, 0.90) * mix(0.25, 1.0, dayFactor), 0.42);
  } else if (u_weather == 3) {
    zenith = mix(zenith, vec3(0.13, 0.16, 0.22) * mix(0.35, 1.0, dayFactor), 0.68);
    horizon = mix(horizon, vec3(0.25, 0.29, 0.36) * mix(0.35, 1.0, dayFactor), 0.62);
  }

  float gradT = clamp(screenYNorm * 0.85 + 0.1, 0.0, 1.0);
  vec3 skyCol = mix(zenith, horizon, pow(gradT, 0.85));

  // Stratosphere darkening above troposphere
  float stratoT = smoothstep(Y_TROPOSPHERE, Y_EXOSPHERE, worldPos.y);
  skyCol = mix(skyCol, vec3(0.05, 0.09, 0.22) * mix(0.55, 1.0, dayFactor), stratoT * 0.78);

  // Deep Space transition
  float spaceT = smoothstep(Y_EXOSPHERE, Y_SPACE, worldPos.y);
  vec3 spaceBg = vec3(0.015, 0.02, 0.045);

  // Subtle cosmic nebula wisps in space
  float nebulaMask = max(spaceT, (1.0 - dayFactor) * stratoT * 0.5);
  if (nebulaMask > 0.01) {
    vec2 nebCoord = worldPos * 0.0022;
    float n1 = valueNoise(nebCoord + vec2(3.1, 1.7));
    float n2 = valueNoise(nebCoord * 2.1 - vec2(4.2, 2.5));
    float neb = smoothstep(0.38, 0.86, n1 * 0.65 + n2 * 0.35);
    vec3 nebColor = mix(vec3(0.11, 0.06, 0.24), vec3(0.26, 0.06, 0.16), n2);
    spaceBg += nebColor * neb * 0.65;
  }

  vec3 col = mix(skyCol, spaceBg, spaceT);

  // Twinkling procedural starfield (visible in space + night sky)
  float starVis = clamp(spaceT * 1.15 + (1.0 - dayFactor) * (0.65 + stratoT * 0.35) * (1.0 - goldenFactor * 0.6), 0.0, 1.0);
  if (starVis > 0.02) {
    vec2 starParallax = worldPos * 0.18;
    vec2 cellId = floor(starParallax / 18.0);
    vec2 local = fract(starParallax / 18.0) - 0.5;
    float r = hash21(cellId);
    if (r > 0.905) {
      vec2 jitter = vec2(hash21(cellId + 11.3), hash21(cellId + 27.9)) - 0.5;
      float d = length(local - jitter * 0.65);
      float twinkle = 0.62 + 0.38 * sin(u_timeSec * (1.8 + r * 4.5) + r * 62.8);
      float starBright = smoothstep(0.14, 0.015, d) * twinkle * starVis;
      vec3 starTint = mix(vec3(0.82, 0.9, 1.0), vec3(1.0, 0.9, 0.78), fract(r * 19.7));
      col += starTint * starBright * 1.1;
    }

    // Distant finer star layer
    vec2 cellId2 = floor((worldPos * 0.09) / 11.0);
    vec2 local2 = fract((worldPos * 0.09) / 11.0) - 0.5;
    float r2 = hash21(cellId2 + 91.2);
    if (r2 > 0.945) {
      float d2 = length(local2);
      float twinkle2 = 0.7 + 0.3 * sin(u_timeSec * 2.5 + r2 * 40.0);
      col += vec3(0.75, 0.85, 1.0) * smoothstep(0.12, 0.02, d2) * twinkle2 * starVis * 0.65;
    }
  }

  // The Void: silent, near-black band above outer space, with faint violet ribbons.
  float voidT = 1.0 - smoothstep(Y_WORLD_TOP, Y_VOID_START, worldPos.y);
  if (voidT > 0.001) {
    vec3 voidBg = vec3(0.004, 0.003, 0.014);
    col = mix(col, voidBg, voidT * 0.88);
    float ribbon = valueNoise(worldPos * 0.0014 + vec2(-5.7, 3.9));
    col += vec3(0.07, 0.026, 0.16) * smoothstep(0.58, 0.95, ribbon) * voidT * 0.45;
    col *= 1.0 - voidT * 0.22;
  }

  return col;
}

vec3 computeCavernBg(vec2 worldPos) {
  float depthT = clamp((worldPos.y - Y_CAVES_START) / (Y_DEEP_CORE - Y_CAVES_START), 0.0, 1.0);
  float rockTex = valueNoise(worldPos * 0.045) * 0.65 + valueNoise(worldPos * 0.14) * 0.35;
  vec3 shallowCave = vec3(0.085, 0.082, 0.105);
  vec3 deepCave = vec3(0.032, 0.028, 0.042);
  vec3 col = mix(shallowCave, deepCave, depthT) * (0.78 + rockTex * 0.44);
  // Subtle planetary core heat glow near deep core
  float coreGlow = smoothstep(Y_DEEP_CORE - 360.0, Y_DEEP_CORE + 120.0, worldPos.y);
  col += vec3(0.28, 0.06, 0.02) * coreGlow * (0.55 + 0.45 * rockTex);
  return col;
}

int sampleMatAt(ivec2 gc) {
  if (gc.x < 0 || gc.y < 0 || gc.x >= u_gridSize.x || gc.y >= u_gridSize.y) {
    return 0;
  }
  vec4 c = texelFetch(u_gridTex, gc, 0);
  return int(floor(c.r * 255.0 + 0.5));
}

bool isEmptyOrGas(int matId) {
  if (matId == 0) return true;
  vec4 lut1 = texelFetch(u_matLut, ivec2(matId, 1), 0);
  int st = int(floor(lut1.g * 255.0 / 40.0 + 0.5));
  return st == 0 || st == 4 || st == 5;
}

void main() {
  // Top-left pixel coordinates matching Canvas2D OverlayRenderer
  vec2 screenPx = vec2(gl_FragCoord.x, u_resolution.y - gl_FragCoord.y);
  vec2 worldPos = u_camera + (screenPx - u_resolution * 0.5) / u_zoom;

  float dayFactor = 1.0;
  vec3 skyCol = computeSkyAndSpace(worldPos, screenPx.y / max(u_resolution.y, 1.0), dayFactor);
  vec3 cavernCol = computeCavernBg(worldPos);

  ivec2 cellWorld = ivec2(floor(worldPos));
  ivec2 gc = cellWorld - u_gridOrigin;

  bool inGrid = gc.x >= 0 && gc.y >= 0 && gc.x < u_gridSize.x && gc.y < u_gridSize.y;
  float depthCavernT = smoothstep(48.0, Y_CAVES_START + 80.0, worldPos.y);

  if (!inGrid) {
    vec3 bg = mix(skyCol, cavernCol, depthCavernT);
    outColor = vec4(bg, 1.0);
    outEmissive = vec4(0.0, 0.0, 0.0, 1.0);
    return;
  }

  vec4 cell = texelFetch(u_gridTex, gc, 0);
  int matId = int(floor(cell.r * 255.0 + 0.5));
  float skyLight = cell.a;

  // Underground or enclosed cavern backdrop (smooth transition from twilight into rock shadow)
  float enclosedFactor = smoothstep(0.86, 0.22, skyLight) * smoothstep(10.0, 95.0, worldPos.y);
  float cavernMix = clamp(max(depthCavernT, enclosedFactor), 0.0, 1.0);
  vec3 backdrop = mix(skyCol, cavernCol, cavernMix);

  if (matId == 0) {
    outColor = vec4(backdrop, 1.0);
    outEmissive = vec4(0.0, 0.0, 0.0, 1.0);
    return;
  }

  vec4 lut0 = texelFetch(u_matLut, ivec2(matId, 0), 0);
  vec4 lut1 = texelFetch(u_matLut, ivec2(matId, 1), 0);

  vec3 baseCol = lut0.rgb;
  float emissive = lut0.a;
  float silhouette = lut1.r;
  int stateKind = int(floor(lut1.g * 255.0 / 40.0 + 0.5));
  float electric = lut1.b;

  float tempC = -200.0 + cell.g * 3200.0;
  int bInt = int(floor(cell.b * 255.0 + 0.5));
  // B channel layout matches ChunkManager.packSnapshot: (variant << 6) | (state << 3) | flow
  float variant = float((bInt >> 6) & 3);
  int cellState = (bInt >> 3) & 7;

  // Deterministic subtle shade variation from B channel variant bits + world micro-grain
  float microHash = hash21(vec2(cellWorld));
  float shadeVar = 0.90 + (variant / 3.0) * 0.16 + (microHash - 0.5) * 0.07;
  vec3 col = baseCol * shadeVar;

  // Lighting from sky/cavern A channel + time of day
  float ambientFloor = mix(0.24, 0.42, dayFactor);
  float litFactor = mix(ambientFloor, 1.0, skyLight) * mix(0.48, 1.0, dayFactor);

  // Check neighbor exposure for crisp silhouette rim framing & surface highlights
  int upMat = sampleMatAt(gc + ivec2(0, -1));
  int downMat = sampleMatAt(gc + ivec2(0, 1));
  int leftMat = sampleMatAt(gc + ivec2(-1, 0));
  int rightMat = sampleMatAt(gc + ivec2(1, 0));
  bool upOpen = isEmptyOrGas(upMat);
  bool sideOpen = isEmptyOrGas(leftMat) || isEmptyOrGas(rightMat);
  bool downOpen = isEmptyOrGas(downMat);
  bool isEdge = upOpen || sideOpen || downOpen;

  // High-contrast silhouette framing for foreground solid earth (GDD §2.1 & reference art)
  if (silhouette > 0.01) {
    vec3 deepSilhouette = vec3(0.032, 0.036, 0.048) + baseCol * 0.11;
    // Deep interior cells pull strongly toward rich obsidian near-black
    float interiorDepth = isEdge ? 0.45 : 1.0;
    float silWeight = clamp(silhouette * interiorDepth, 0.0, 0.96);
    col = mix(col * litFactor, deepSilhouette, silWeight);

    // Subtle sunlit rim / edge crest along open air boundary
    if (upOpen) {
      vec3 rimTint = mix(vec3(0.26, 0.34, 0.50), vec3(0.75, 0.84, 0.95), dayFactor);
      col += mix(baseCol, rimTint, 0.38) * (0.16 + 0.24 * skyLight) * (1.0 - silhouette * 0.35);
    } else if (sideOpen) {
      col += baseCol * (0.09 + 0.10 * skyLight);
    }
  } else {
    // Non-silhouette materials (water, snow, ice, crystals, flora flowers, metals)
    col *= mix(litFactor, 1.0, emissive * 0.85);
  }

  // Material-specific shader accents
  vec3 glow = vec3(0.0);

  // Water shimmer & translucency (Mat.WATER = 14)
  if (matId == 14) {
    float wave = sin(worldPos.x * 0.19 + u_timeSec * 3.1 + sin(worldPos.y * 0.12) * 1.5);
    float shimmer = 0.5 + 0.5 * wave;
    vec3 waterTint = col * (0.86 + shimmer * 0.26);
    if (upOpen) {
      waterTint = mix(waterTint, vec3(0.84, 0.95, 1.0), 0.38 + shimmer * 0.22);
    }
    col = mix(backdrop, waterTint, 0.80);
  }
  // Glass (11) & Ice (15) crystalline translucency (static spatial facets, zero blinking)
  else if (matId == 11 || matId == 15) {
    float glint = smoothstep(0.65, 0.98, sin(worldPos.x * 0.28 + worldPos.y * 0.28));
    col = mix(backdrop, col + vec3(0.08, 0.12, 0.16) * glint, matId == 11 ? 0.58 : 0.86);
  }
  // Gases (Steam 17, Cloud 18, Natural Gas 21, Smoke 22) soft blend over sky
  else if (stateKind == 4) {
    float alpha = (matId == 18) ? 0.82 : (matId == 17 ? 0.58 : (matId == 22 ? 0.65 : 0.42));
    // Slow advected density so clouds, smoke, and steam billow between simulation ticks.
    float drift = valueNoise(worldPos * 0.055 + vec2(u_timeSec * 0.55, -u_timeSec * 0.18));
    alpha *= 0.82 + 0.18 * drift;
    col = mix(backdrop, col * (0.92 + 0.16 * drift), alpha);
  }
  // Fire (23) animated flame core
  else if (matId == 23) {
    float flick = 0.75 + 0.25 * sin(u_timeSec * 18.0 + microHash * 12.0 + worldPos.y * 0.4);
    col = mix(vec3(1.0, 0.32, 0.04), vec3(1.0, 0.94, 0.52), flick * 0.85);
    glow += col * (1.05 + flick * 0.4);
  }
  // Magma (19) & Molten metals (12, 35, 37, 39) convective heat pulse
  else if (matId == 19 || matId == 12 || matId == 35 || matId == 37 || matId == 39) {
    float churn = valueNoise(worldPos * 0.05 + vec2(u_timeSec * 0.4, -u_timeSec * 0.27));
    float pulse = 0.66 + 0.34 * sin(u_timeSec * 5.2 + worldPos.x * 0.14 - worldPos.y * 0.11 + churn * 4.0);
    col = mix(col * 0.85, col * 1.25 + vec3(0.25, 0.1, 0.0), pulse);
    glow += col * emissive * (0.85 + 0.35 * pulse);
  }
  // Base emissive glow (Glowing Moss 30, Quartz 40, Comet Ice 42, Space Dust 43)
  else if (emissive > 0.15) {
    float pulse = 0.86 + 0.14 * sin(u_timeSec * 2.4 + microHash * 6.28);
    glow += baseCol * emissive * pulse * 0.95;
  }

  // Blackbody thermal incandescence (red -> orange -> yellow-white for temp > 450°C)
  if (tempC > 450.0) {
    vec3 thermal = blackbodyGlow(tempC);
    col = col + thermal * 0.82;
    glow += thermal * 1.15;
  }

  // Electric cyan spark flash (Mat.SPARK = 24 or charged electric conductor)
  if (matId == 24 || (electric > 0.1 && cellState > 0)) {
    float arcFlick = 0.75 + 0.25 * sin(u_timeSec * 42.0 + microHash * 25.0);
    vec3 sparkCol = vec3(0.56, 0.96, 1.0) * (1.1 + 0.35 * arcFlick);
    col = mix(col, sparkCol, matId == 24 ? 1.0 : 0.82);
    glow += sparkCol * 1.25;
  }

  outColor = vec4(col, 1.0);
  outEmissive = vec4(glow, 1.0);
}
`;

const BLUR_FS = `#version 300 es
precision highp float;
in vec2 v_uv;
uniform sampler2D u_tex;
uniform vec2 u_dir;
out vec4 outColor;

void main() {
  // 9-tap separable Gaussian blur with smooth wide radius
  vec3 acc = texture(u_tex, v_uv).rgb * 0.227027;
  acc += texture(u_tex, v_uv + u_dir * 1.384615).rgb * 0.316216;
  acc += texture(u_tex, v_uv - u_dir * 1.384615).rgb * 0.316216;
  acc += texture(u_tex, v_uv + u_dir * 3.230769).rgb * 0.070270;
  acc += texture(u_tex, v_uv - u_dir * 3.230769).rgb * 0.070270;
  outColor = vec4(acc, 1.0);
}
`;

const COMPOSITE_FS = `#version 300 es
precision highp float;
in vec2 v_uv;
uniform sampler2D u_sceneTex;
uniform sampler2D u_bloomTex;
uniform float u_bloomStrength;
out vec4 outColor;

void main() {
  vec3 scene = texture(u_sceneTex, v_uv).rgb;
  vec3 bloom = texture(u_bloomTex, v_uv).rgb * u_bloomStrength;
  vec3 combined = scene + bloom;
  // Soft highlight compression to avoid harsh RGB clipping on intense cores
  combined = combined / (1.0 + max(vec3(0.0), combined - 1.0) * 0.35);
  outColor = vec4(combined, 1.0);
}
`;

function weatherToInt(w: WeatherType): number {
  switch (w) {
    case 'rain':
      return 1;
    case 'snow':
      return 2;
    case 'storm':
      return 3;
    default:
      return 0;
  }
}

export class WebGLRenderer {
  private readonly canvas: HTMLCanvasElement;
  private gl: WebGL2RenderingContext | null = null;
  private fallbackCtx: CanvasRenderingContext2D | null = null;

  private width = 1;
  private height = 1;
  private contextLost = false;
  private fullUploadPending = false;

  // WebGL2 resources
  private vao: WebGLVertexArrayObject | null = null;
  private worldProg: WebGLProgram | null = null;
  private blurProg: WebGLProgram | null = null;
  private compositeProg: WebGLProgram | null = null;

  private gridTex: WebGLTexture | null = null;
  private gridTexW = 0;
  private gridTexH = 0;
  private matLutTex: WebGLTexture | null = null;

  // FBOs for separable half-res bloom
  private sceneFbo: WebGLFramebuffer | null = null;
  private sceneTex: WebGLTexture | null = null;
  private emissiveTex: WebGLTexture | null = null;
  private bloomFboA: WebGLFramebuffer | null = null;
  private bloomTexA: WebGLTexture | null = null;
  private bloomFboB: WebGLFramebuffer | null = null;
  private bloomTexB: WebGLTexture | null = null;
  private fboW = 0;
  private fboH = 0;

  // Cached uniform locations
  private uWorld!: {
    gridTex: WebGLUniformLocation | null;
    matLut: WebGLUniformLocation | null;
    resolution: WebGLUniformLocation | null;
    camera: WebGLUniformLocation | null;
    zoom: WebGLUniformLocation | null;
    gridOrigin: WebGLUniformLocation | null;
    gridSize: WebGLUniformLocation | null;
    timeOfDay: WebGLUniformLocation | null;
    timeSec: WebGLUniformLocation | null;
    weather: WebGLUniformLocation | null;
  };
  private uBlur!: {
    tex: WebGLUniformLocation | null;
    dir: WebGLUniformLocation | null;
  };
  private uComp!: {
    sceneTex: WebGLUniformLocation | null;
    bloomTex: WebGLUniformLocation | null;
    bloomStrength: WebGLUniformLocation | null;
  };

  // Canvas2D fallback buffers
  private fallbackCanvas: HTMLCanvasElement | null = null;
  private fallbackGridCtx: CanvasRenderingContext2D | null = null;
  private fallbackImgData: ImageData | null = null;
  private fallbackW = 0;
  private fallbackH = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    canvas.addEventListener('webglcontextlost', this.onContextLost);
    canvas.addEventListener('webglcontextrestored', this.onContextRestored);
    this.initWebGL2();
    if (!this.gl) {
      this.initFallback2D();
    }
  }

  private onContextLost = (event: Event): void => {
    event.preventDefault();
    this.contextLost = true;
  };

  private onContextRestored = (): void => {
    this.contextLost = false;
    // Every GPU handle from the lost context is invalid. Drop them so the next upload
    // re-sends the full snapshot instead of texSubImage2D into a dead texture.
    this.vao = null;
    this.worldProg = null;
    this.blurProg = null;
    this.compositeProg = null;
    this.gridTex = null;
    this.matLutTex = null;
    this.gridTexW = 0;
    this.gridTexH = 0;
    this.fboW = 0;
    this.fboH = 0;
    this.sceneFbo = null;
    this.sceneTex = null;
    this.emissiveTex = null;
    this.bloomFboA = null;
    this.bloomTexA = null;
    this.bloomFboB = null;
    this.bloomTexB = null;
    this.gl = null;
    this.fullUploadPending = true;
    this.initWebGL2();
  };

  /** True after a context restore, so the caller re-sends the whole snapshot texture. */
  public needsFullGridUpload(): boolean {
    return this.fullUploadPending;
  }

  public markFullGridUploaded(): void {
    this.fullUploadPending = false;
  }

  private initWebGL2(): void {
    const gl = this.canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    });
    if (!gl) return;

    try {
      const worldProg = this.createProgram(gl, FULLSCREEN_VS, WORLD_FS);
      const blurProg = this.createProgram(gl, FULLSCREEN_VS, BLUR_FS);
      const compositeProg = this.createProgram(gl, FULLSCREEN_VS, COMPOSITE_FS);

      const vao = gl.createVertexArray();
      if (!vao) throw new Error('Failed to create VAO');

      // Material LUT texture (256 x 2 RGBA8)
      const matLutTex = gl.createTexture();
      if (!matLutTex) throw new Error('Failed to create LUT texture');
      gl.bindTexture(gl.TEXTURE_2D, matLutTex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 256, 2, 0, gl.RGBA, gl.UNSIGNED_BYTE, MAT_LUT_DATA);

      // Cellular snapshot texture
      const gridTex = gl.createTexture();
      if (!gridTex) throw new Error('Failed to create grid texture');
      gl.bindTexture(gl.TEXTURE_2D, gridTex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);

      this.gl = gl;
      this.vao = vao;
      this.worldProg = worldProg;
      this.blurProg = blurProg;
      this.compositeProg = compositeProg;
      this.matLutTex = matLutTex;
      this.gridTex = gridTex;

      this.uWorld = {
        gridTex: gl.getUniformLocation(worldProg, 'u_gridTex'),
        matLut: gl.getUniformLocation(worldProg, 'u_matLut'),
        resolution: gl.getUniformLocation(worldProg, 'u_resolution'),
        camera: gl.getUniformLocation(worldProg, 'u_camera'),
        zoom: gl.getUniformLocation(worldProg, 'u_zoom'),
        gridOrigin: gl.getUniformLocation(worldProg, 'u_gridOrigin'),
        gridSize: gl.getUniformLocation(worldProg, 'u_gridSize'),
        timeOfDay: gl.getUniformLocation(worldProg, 'u_timeOfDay'),
        timeSec: gl.getUniformLocation(worldProg, 'u_timeSec'),
        weather: gl.getUniformLocation(worldProg, 'u_weather'),
      };
      this.uBlur = {
        tex: gl.getUniformLocation(blurProg, 'u_tex'),
        dir: gl.getUniformLocation(blurProg, 'u_dir'),
      };
      this.uComp = {
        sceneTex: gl.getUniformLocation(compositeProg, 'u_sceneTex'),
        bloomTex: gl.getUniformLocation(compositeProg, 'u_bloomTex'),
        bloomStrength: gl.getUniformLocation(compositeProg, 'u_bloomStrength'),
      };
    } catch (err) {
      console.warn('[WebGLRenderer] WebGL2 init failed, using Canvas2D fallback:', err);
      this.gl = null;
    }
  }

  private initFallback2D(): void {
    this.fallbackCtx = this.canvas.getContext('2d', { alpha: false });
    this.fallbackCanvas = document.createElement('canvas');
    this.fallbackGridCtx = this.fallbackCanvas.getContext('2d');
  }

  private createShader(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader {
    const shader = gl.createShader(type);
    if (!shader) throw new Error('Shader creation failed');
    gl.shaderSource(shader, src);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(shader) ?? 'Unknown shader compile error';
      gl.deleteShader(shader);
      throw new Error(log);
    }
    return shader;
  }

  private createProgram(gl: WebGL2RenderingContext, vsSrc: string, fsSrc: string): WebGLProgram {
    const vs = this.createShader(gl, gl.VERTEX_SHADER, vsSrc);
    const fs = this.createShader(gl, gl.FRAGMENT_SHADER, fsSrc);
    const prog = gl.createProgram();
    if (!prog) throw new Error('Program creation failed');
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      const log = gl.getProgramInfoLog(prog) ?? 'Unknown program link error';
      gl.deleteProgram(prog);
      throw new Error(log);
    }
    return prog;
  }

  private createLinearTexture(gl: WebGL2RenderingContext, w: number, h: number): WebGLTexture {
    const tex = gl.createTexture();
    if (!tex) throw new Error('Texture creation failed');
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    return tex;
  }

  private rebuildFBOs(w: number, h: number): void {
    const gl = this.gl;
    if (!gl) return;
    const safeW = Math.max(2, w);
    const safeH = Math.max(2, h);
    if (this.fboW === safeW && this.fboH === safeH && this.sceneFbo) return;

    this.destroyFBOs();
    this.fboW = safeW;
    this.fboH = safeH;

    const halfW = Math.max(1, safeW >> 1);
    const halfH = Math.max(1, safeH >> 1);

    this.sceneTex = this.createLinearTexture(gl, safeW, safeH);
    this.emissiveTex = this.createLinearTexture(gl, safeW, safeH);
    this.sceneFbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.sceneFbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.sceneTex, 0);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, this.emissiveTex, 0);
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);

    this.bloomTexA = this.createLinearTexture(gl, halfW, halfH);
    this.bloomFboA = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.bloomFboA);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.bloomTexA, 0);
    gl.drawBuffers([gl.COLOR_ATTACHMENT0]);

    this.bloomTexB = this.createLinearTexture(gl, halfW, halfH);
    this.bloomFboB = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.bloomFboB);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.bloomTexB, 0);
    gl.drawBuffers([gl.COLOR_ATTACHMENT0]);

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  private destroyFBOs(): void {
    const gl = this.gl;
    if (!gl) return;
    if (this.sceneFbo) gl.deleteFramebuffer(this.sceneFbo);
    if (this.bloomFboA) gl.deleteFramebuffer(this.bloomFboA);
    if (this.bloomFboB) gl.deleteFramebuffer(this.bloomFboB);
    if (this.sceneTex) gl.deleteTexture(this.sceneTex);
    if (this.emissiveTex) gl.deleteTexture(this.emissiveTex);
    if (this.bloomTexA) gl.deleteTexture(this.bloomTexA);
    if (this.bloomTexB) gl.deleteTexture(this.bloomTexB);
    this.sceneFbo = null;
    this.bloomFboA = null;
    this.bloomFboB = null;
    this.sceneTex = null;
    this.emissiveTex = null;
    this.bloomTexA = null;
    this.bloomTexB = null;
  }

  public resize(w: number, h: number): void {
    const cw = Math.max(1, Math.floor(w));
    const ch = Math.max(1, Math.floor(h));
    this.width = cw;
    this.height = ch;
    if (this.canvas.width !== cw) this.canvas.width = cw;
    if (this.canvas.height !== ch) this.canvas.height = ch;
    if (this.gl && !this.contextLost) {
      this.rebuildFBOs(cw, ch);
    }
  }

  /**
   * Uploads the snapshot texture. When `rect` is given only that sub-rectangle is sent to
   * the GPU, which cuts upload bandwidth by ~70-90% for localized edits. `data` is a
   * full-width snapshot buffer, so UNPACK_ROW_LENGTH is required.
   */
  public uploadGrid(
    data: Uint8Array,
    width: number,
    height: number,
    rect?: { x: number; y: number; w: number; h: number }
  ): void {
    if (this.contextLost) return;
    if (this.gl && this.gridTex) {
      const gl = this.gl;
      gl.bindTexture(gl.TEXTURE_2D, this.gridTex);
      const partial = rect && rect.w > 0 && rect.h > 0 && (rect.w < width || rect.h < height);
      if (this.gridTexW !== width || this.gridTexH !== height) {
        this.gridTexW = width;
        this.gridTexH = height;
        gl.pixelStorei(gl.UNPACK_ROW_LENGTH, 0);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
      } else if (partial && rect) {
        gl.pixelStorei(gl.UNPACK_ROW_LENGTH, width);
        gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, rect.x);
        gl.pixelStorei(gl.UNPACK_SKIP_ROWS, rect.y);
        gl.texSubImage2D(
          gl.TEXTURE_2D,
          0,
          rect.x,
          rect.y,
          rect.w,
          rect.h,
          gl.RGBA,
          gl.UNSIGNED_BYTE,
          data
        );
        gl.pixelStorei(gl.UNPACK_ROW_LENGTH, 0);
        gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, 0);
        gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0);
      } else {
        gl.pixelStorei(gl.UNPACK_ROW_LENGTH, 0);
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, data);
      }
      return;
    }

    // Canvas2D fallback grid rasterization
    if (this.fallbackCanvas && this.fallbackGridCtx) {
      if (this.fallbackW !== width || this.fallbackH !== height || !this.fallbackImgData) {
        this.fallbackW = width;
        this.fallbackH = height;
        this.fallbackCanvas.width = width;
        this.fallbackCanvas.height = height;
        this.fallbackImgData = this.fallbackGridCtx.createImageData(width, height);
      }
      if (rect && rect.w > 0 && rect.h > 0) {
        this.rasterizeFallbackRect(data, width, rect);
        this.fallbackGridCtx.putImageData(this.fallbackImgData, 0, 0);
        return;
      }
      const out = this.fallbackImgData.data;
      const total = width * height;
      for (let i = 0; i < total; i++) {
        this.shadeFallbackPixel(data, out, i);
      }
      this.fallbackGridCtx.putImageData(this.fallbackImgData, 0, 0);
    }
  }

  /** Rasterizes only the dirty rectangle of the Canvas2D fallback image. */
  private rasterizeFallbackRect(
    data: Uint8Array,
    width: number,
    rect: { x: number; y: number; w: number; h: number }
  ): void {
    const out = this.fallbackImgData!.data;
    for (let y = rect.y; y < rect.y + rect.h; y++) {
      const rowBase = y * width;
      for (let x = rect.x; x < rect.x + rect.w; x++) {
        this.shadeFallbackPixel(data, out, rowBase + x);
      }
    }
  }

  /** Converts one RGBA8 snapshot cell into its shaded Canvas2D fallback color. */
  private shadeFallbackPixel(data: Uint8Array, out: Uint8ClampedArray, i: number): void {
    const o = i * 4;
    const mat = data[o];
    if (mat === 0) {
      out[o] = 0;
      out[o + 1] = 0;
      out[o + 2] = 0;
      out[o + 3] = 0;
      return;
    }
    const l0 = mat * 4;
    const l1 = (256 + mat) * 4;
    const sil = MAT_LUT_DATA[l1] / 255;
    const light = 0.25 + (data[o + 3] / 255) * 0.75;
    const r = MAT_LUT_DATA[l0] * light * (1 - sil * 0.75) + 8 * sil;
    const g = MAT_LUT_DATA[l0 + 1] * light * (1 - sil * 0.75) + 9 * sil;
    const b = MAT_LUT_DATA[l0 + 2] * light * (1 - sil * 0.75) + 12 * sil;
    out[o] = r > 255 ? 255 : r;
    out[o + 1] = g > 255 ? 255 : g;
    out[o + 2] = b > 255 ? 255 : b;
    out[o + 3] = 255;
  }

  public render(params: WebGLRenderParams): void {
    if (this.contextLost) return;
    const gl = this.gl;
    if (gl && this.worldProg && this.blurProg && this.compositeProg && this.vao && this.gridTex && this.matLutTex) {
      this.renderWebGL2(gl, params);
      return;
    }
    this.renderFallback2D(params);
  }

  private renderWebGL2(gl: WebGL2RenderingContext, p: WebGLRenderParams): void {
    if (p.bloom && (!this.sceneFbo || this.fboW !== this.width || this.fboH !== this.height)) {
      this.rebuildFBOs(this.width, this.height);
    }

    gl.bindVertexArray(this.vao);

    // Pass 1: World + Sky + Cellular materials
    if (p.bloom && this.sceneFbo) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.sceneFbo);
      gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
    } else {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }

    gl.viewport(0, 0, this.width, this.height);
    gl.useProgram(this.worldProg);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.gridTex);
    gl.uniform1i(this.uWorld.gridTex, 0);

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.matLutTex);
    gl.uniform1i(this.uWorld.matLut, 1);

    gl.uniform2f(this.uWorld.resolution, this.width, this.height);
    gl.uniform2f(this.uWorld.camera, p.cameraX, p.cameraY);
    gl.uniform1f(this.uWorld.zoom, p.zoom);
    gl.uniform2i(this.uWorld.gridOrigin, Math.floor(p.originX), Math.floor(p.originY));
    gl.uniform2i(this.uWorld.gridSize, p.gridW, p.gridH);
    gl.uniform1f(this.uWorld.timeOfDay, p.timeOfDay);
    gl.uniform1f(this.uWorld.timeSec, p.timeSec);
    gl.uniform1i(this.uWorld.weather, weatherToInt(p.weather));

    gl.drawArrays(gl.TRIANGLES, 0, 3);

    if (!p.bloom || !this.bloomFboA || !this.bloomFboB || !this.emissiveTex || !this.bloomTexA || !this.bloomTexB || !this.sceneTex) {
      gl.bindVertexArray(null);
      return;
    }

    const halfW = Math.max(1, this.width >> 1);
    const halfH = Math.max(1, this.height >> 1);

    // Pass 2: Horizontal Gaussian blur into half-res FBO A
    gl.useProgram(this.blurProg);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.bloomFboA);
    gl.viewport(0, 0, halfW, halfH);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.emissiveTex);
    gl.uniform1i(this.uBlur.tex, 0);
    gl.uniform2f(this.uBlur.dir, 1.35 / halfW, 0.0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // Pass 3: Vertical Gaussian blur into half-res FBO B
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.bloomFboB);
    gl.bindTexture(gl.TEXTURE_2D, this.bloomTexA);
    gl.uniform2f(this.uBlur.dir, 0.0, 1.35 / halfH);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // Pass 4: Additive composite to default framebuffer
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.width, this.height);
    gl.useProgram(this.compositeProg);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.sceneTex);
    gl.uniform1i(this.uComp.sceneTex, 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.bloomTexB);
    gl.uniform1i(this.uComp.bloomTex, 1);
    gl.uniform1f(this.uComp.bloomStrength, 0.92);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.bindVertexArray(null);
  }

  private renderFallback2D(p: WebGLRenderParams): void {
    const ctx = this.fallbackCtx;
    if (!ctx) return;

    const w = this.width;
    const h = this.height;
    const sunElev = Math.sin((p.timeOfDay - 0.25) * Math.PI * 2);
    const day = Math.max(0, Math.min(1, (sunElev + 0.2) / 0.5));
    const spaceT = Math.max(0, Math.min(1, (Y_EXOSPHERE - p.cameraY) / (Y_EXOSPHERE - Y_SPACE)));

    const grad = ctx.createLinearGradient(0, 0, 0, h);
    if (p.cameraY > Y_CAVES_START + 80) {
      grad.addColorStop(0, '#0d0e14');
      grad.addColorStop(1, '#07070c');
    } else if (spaceT > 0.5) {
      grad.addColorStop(0, '#04060d');
      grad.addColorStop(1, '#0c1226');
    } else if (day > 0.35) {
      grad.addColorStop(0, '#5a9ee6');
      grad.addColorStop(1, '#e1f0fc');
    } else {
      grad.addColorStop(0, '#090e20');
      grad.addColorStop(1, '#1a2744');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    if (this.fallbackCanvas && this.fallbackW > 0) {
      ctx.imageSmoothingEnabled = false;
      const sx = (p.originX - p.cameraX) * p.zoom + w * 0.5;
      const sy = (p.originY - p.cameraY) * p.zoom + h * 0.5;
      ctx.drawImage(this.fallbackCanvas, sx, sy, p.gridW * p.zoom, p.gridH * p.zoom);
    }
  }

  public dispose(): void {
    const gl = this.gl;
    if (!gl) return;
    this.destroyFBOs();
    if (this.gridTex) gl.deleteTexture(this.gridTex);
    if (this.matLutTex) gl.deleteTexture(this.matLutTex);
    if (this.worldProg) gl.deleteProgram(this.worldProg);
    if (this.blurProg) gl.deleteProgram(this.blurProg);
    if (this.compositeProg) gl.deleteProgram(this.compositeProg);
    if (this.vao) gl.deleteVertexArray(this.vao);
    this.gl = null;
  }
}
