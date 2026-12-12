export type FractalId =
  | 'mandelbrot'
  | 'julia'
  | 'burning-ship'
  | 'newton'
  | 'apollonian'
  | 'mandelbox'

export interface FractalDef {
  id: FractalId
  name: string
  en: string
  formula: string
  initX: number
  initY: number
}

export const FRACTAL_DEFS: readonly FractalDef[] = [
  {
    id: 'mandelbrot',
    name: '曼德博集',
    en: 'Mandelbrot Set',
    formula: 'z_{n+1} = z_n^2 + c',
    initX: 0.14,
    initY: 0.22,
  },
  {
    id: 'julia',
    name: '朱利亚集',
    en: 'Julia Set',
    formula: 'z_{n+1} = z_n^2 + c + k / z_n',
    initX: 0.31,
    initY: 0.17,
  },
  {
    id: 'burning-ship',
    name: '燃烧船分形',
    en: 'Burning Ship',
    formula: 'z_{n+1} = (x_n^2 - y_n^2 + c_x) + i(2|x_n y_n| + c_y)',
    initX: 0.42,
    initY: 0.28,
  },
  {
    id: 'newton',
    name: '牛顿分形',
    en: 'Newton Fractal',
    formula: 'z_{n+1} = z_n - R (z_n^4 - 1)/(4 z_n^3) + c',
    initX: 0.08,
    initY: 0.36,
  },
  {
    id: 'apollonian',
    name: '阿波罗尼斯垫片',
    en: 'Apollonian Gasket',
    formula: 'p ← max(1.05/|p|^2, 1) (2 clamp(p, -C, C) - p)',
    initX: 0.25,
    initY: 0.25,
  },
  {
    id: 'mandelbox',
    name: '曼德盒',
    en: 'Mandelbox',
    formula: 'p ← -1.82 · ballFold(boxFold(p)) + p_0',
    initX: 0.19,
    initY: 0.19,
  },
]

export const FRACTAL_DEF_MAP: Record<FractalId, FractalDef> = Object.fromEntries(
  FRACTAL_DEFS.map(def => [def.id, def]),
) as Record<FractalId, FractalDef>

export interface FractalCamera {
  level: number
  frac: number
  digitsX: Map<number, number>
  digitsY: Map<number, number>
  initX: number
  initY: number
}

const LOG10_3 = Math.log10(3)

function addScaledBalanced(digits: Map<number, number>, baseLevel: number, delta: number) {
  if (!delta || !Number.isFinite(delta)) return
  const sign = delta < 0 ? -1 : 1
  const rem = Math.abs(delta)
  const topOffset = Math.max(0, Math.floor(Math.log(rem) / Math.log(3)) + 1)
  let val = rem * Math.pow(3, -topOffset)
  const minIdx = baseLevel - topOffset
  const maxIdx = baseLevel + 22
  const adds: [number, number][] = []
  for (let idx = minIdx; idx <= maxIdx; idx++) {
    const d = Math.floor(val)
    val = (val - d) * 3
    if (d !== 0) adds.push([idx, sign * d])
    if (val === 0) break
  }
  for (let i = adds.length - 1; i >= 0; i--) {
    let idx = adds[i][0]
    let carry = adds[i][1]
    while (carry !== 0) {
      const sum = (digits.get(idx) || 0) + carry
      const nextCarry = Math.round(sum / 3)
      const digit = sum - nextCarry * 3
      if (digit === 0) digits.delete(idx)
      else digits.set(idx, digit)
      carry = nextCarry
      idx--
      if (idx < -4096) break
    }
  }
}

export function phaseAt(digits: Map<number, number>, k: number): number {
  let acc = 0
  let w = 1 / 3
  for (let r = 1; r <= 20; r++) {
    const d = digits.get(k + r)
    if (d) acc += d * w
    w /= 3
  }
  return acc - Math.floor(acc)
}

export function createCamera(initX = 0, initY = 0): FractalCamera {
  const cam: FractalCamera = {
    level: 0,
    frac: 0,
    digitsX: new Map(),
    digitsY: new Map(),
    initX,
    initY,
  }
  addScaledBalanced(cam.digitsX, 0, initX)
  addScaledBalanced(cam.digitsY, 0, initY)
  return cam
}

export function panCamera(cam: FractalCamera, du: number, dv: number): void {
  const scaleAtLevel = Math.pow(3, -cam.frac)
  addScaledBalanced(cam.digitsX, cam.level, du * scaleAtLevel)
  addScaledBalanced(cam.digitsY, cam.level, dv * scaleAtLevel)
}

export function zoomCameraAt(cam: FractalCamera, px: number, py: number, deltaZ: number): void {
  if (!deltaZ || !Number.isFinite(deltaZ)) return
  const factor = 1 - Math.pow(3, -deltaZ)
  panCamera(cam, px * factor, py * factor)
  const f = cam.frac + deltaZ
  const step = Math.floor(f)
  cam.level += step
  cam.frac = f - step
}

export function formatMagnification(cam: FractalCamera): string {
  const log10 = (cam.level + cam.frac) * LOG10_3
  if (Math.abs(log10) < 3.5) {
    return '× ' + Math.pow(10, log10).toFixed(2)
  }
  let exp = Math.floor(log10)
  let mant = Math.pow(10, log10 - exp)
  if (mant >= 9.995) {
    mant /= 10
    exp += 1
  }
  return '× ' + mant.toFixed(2) + 'e' + (exp >= 0 ? '+' : '') + exp
}

function wrapDist(a: number, b: number): number {
  const fa = a - Math.floor(a)
  const fb = b - Math.floor(b)
  const d = Math.abs(fa - fb)
  return Math.min(d, 1 - d)
}

export function isCameraMoved(cam: FractalCamera): boolean {
  if (cam.level !== 0 || Math.abs(cam.frac) > 0.02) return true
  return wrapDist(phaseAt(cam.digitsX, 0), cam.initX) > 0.002 || wrapDist(phaseAt(cam.digitsY, 0), cam.initY) > 0.002
}

const QUAD_VERT = `
  attribute vec2 aPos;
  varying vec2 vUv;
  void main() {
    vUv = aPos * 0.5 + 0.5;
    gl_Position = vec4(aPos, 0.0, 1.0);
  }
`

const BAKE_COMMON = `
  precision highp float;
  varying vec2 vUv;
  uniform vec2 uRes;
  uniform vec4 uWeights;
  uniform vec4 uScales;
  uniform vec4 uLayerIds;
  uniform vec2 uPhase0;
  uniform vec2 uPhase1;
  uniform vec2 uPhase2;
  uniform vec2 uPhase3;

  vec2 cmul(vec2 a, vec2 b) {
    return vec2(a.x * b.x - a.y * b.y, a.x * b.y + a.y * b.x);
  }
  vec2 cdiv(vec2 a, vec2 b) {
    float d = max(dot(b, b), 1e-10);
    return vec2(a.x * b.x + a.y * b.y, a.y * b.x - a.x * b.y) / d;
  }
  void torusMap(vec2 q, out vec2 w, out float jScale) {
    float th = 6.2831853 * q.x;
    float ps = 6.2831853 * q.y;
    float ct = cos(th), st = sin(th);
    float cp = cos(ps), sp = sin(ps);
    float D = ct + cp + 2.35;
    w = vec2(st, sp) / D;
    float jxx = 1.0 + ct * cp + 2.35 * ct;
    float jyy = 1.0 + ct * cp + 2.35 * cp;
    float jxy = st * sp;
    jScale = 6.2831853 * sqrt(max(0.5 * (jxx * jxx + jyy * jyy + 2.0 * jxy * jxy), 0.02)) / (D * D);
  }
  vec2 foldMap(vec2 q) {
    return abs(q * 2.0 - 1.0) * 2.0 - 1.0;
  }
`

const BAKE_BODIES: Record<FractalId, string> = {
  mandelbrot: `
    vec3 evalLayer(vec2 q, float pxSize) {
      vec2 w; float jScale;
      torusMap(q, w, jScale);
      float tileLod = smoothstep(0.022, 0.005, pxSize);
      vec2 c = vec2(-0.745, 0.118) + 0.030 * w;
      vec2 z = vec2(0.0);
      vec2 dz = vec2(0.0);
      float trap = 1e6;
      float escaped = 0.0;
      float iter = 0.0;
      for (int i = 0; i < 36; i++) {
        dz = 2.0 * cmul(z, dz) + vec2(1.0, 0.0);
        z = cmul(z, z) + c;
        trap = min(trap, min(abs(z.x), abs(z.y)));
        if (dot(z, z) > 256.0) { escaped = 1.0; iter = float(i); break; }
      }
      if (escaped < 0.5) {
        float inner = exp(-trap * 9.0);
        return vec3(0.72 + inner * 0.18, tileLod * inner * 0.32, 0.16 + 0.52 * inner);
      }
      float r = sqrt(max(dot(z, z), 1.0001));
      float de = 0.5 * r * log(max(r, 1.0001)) / max(length(dz), 1e-10);
      float dpx = de / max(0.030 * jScale * pxSize, 1e-10);
      float edge = tileLod * (1.0 - smoothstep(0.30, 1.55, dpx));
      float sm = iter + 1.0 - log(max(log(r) / log(16.0), 1e-6)) / log(2.0);
      vec2 grad = vec2(z.x * dz.x + z.y * dz.y, z.y * dz.x - z.x * dz.y);
      grad = grad / max(length(grad), 1e-10);
      float relief = clamp((dot(grad, normalize(vec2(0.68, 0.73))) + 1.2) / 2.2, 0.0, 1.0);
      float glow = clamp(0.36 * relief + 0.42 * exp(-trap * 12.0) + 0.24 * exp(-dpx * 0.35), 0.0, 0.85);
      return vec3(fract(sm * 0.045), edge, glow);
    }
  `,
  julia: `
    vec3 evalLayer(vec2 q, float pxSize) {
      vec2 w; float jScale;
      torusMap(q, w, jScale);
      float tileLod = smoothstep(0.022, 0.005, pxSize);
      vec2 c = vec2(-0.24, 0.66);
      vec2 k = vec2(0.058, 0.024);
      vec2 z = 1.45 * w;
      vec2 dz = vec2(1.0, 0.0);
      float poleTrap = 1e6;
      float eyeTrap = 1e6;
      float escaped = 0.0;
      float iter = 0.0;
      for (int i = 0; i < 30; i++) {
        float r2 = max(dot(z, z), 1e-9);
        vec2 invZ = vec2(z.x, -z.y) / r2;
        vec2 invZ2 = cmul(invZ, invZ);
        dz = cmul(2.0 * z - cmul(k, invZ2), dz);
        z = cmul(z, z) + c + cmul(k, invZ);
        float lz = length(z);
        poleTrap = min(poleTrap, lz);
        eyeTrap = min(eyeTrap, abs(lz - 0.52));
        if (dot(z, z) > 256.0) { escaped = 1.0; iter = float(i); break; }
      }
      if (escaped < 0.5) {
        float iris = exp(-eyeTrap * 13.0);
        return vec3(0.18 + iris * 0.45, tileLod * iris * 0.36, 0.16 + 0.58 * iris);
      }
      float r = sqrt(max(dot(z, z), 1.0001));
      float de = 0.5 * r * log(max(r, 1.0001)) / max(length(dz), 1e-10);
      float dpx = de / max(1.45 * jScale * pxSize, 1e-10);
      float edge = tileLod * (1.0 - smoothstep(0.28, 1.42, dpx));
      float sm = iter + 1.0 - log(max(log(r) / log(16.0), 1e-6)) / log(2.0);
      float glow = clamp(exp(-poleTrap * 10.0) * 0.52 + exp(-eyeTrap * 14.0) * 0.42 + 0.22 * exp(-dpx * 0.35), 0.0, 0.85);
      return vec3(fract(sm * 0.068 + glow * 0.2), edge, glow);
    }
  `,
  'burning-ship': `
    vec3 evalLayer(vec2 q, float pxSize) {
      vec2 w; float jScale;
      torusMap(q, w, jScale);
      float tileLod = smoothstep(0.022, 0.005, pxSize);
      float rad = 0.085;
      vec2 c = vec2(-1.762, -0.036) + rad * vec2(w.x, -w.y);
      vec2 z = vec2(0.0);
      vec2 dz = vec2(0.0);
      float foldGlow = 0.0;
      float minAxis = 1e6;
      float creaseEdge = 0.0;
      float escaped = 0.0;
      float iter = 0.0;
      for (int i = 0; i < 36; i++) {
        float sgn = (z.x * z.y) >= 0.0 ? 1.0 : -1.0;
        dz = vec2(
          2.0 * (z.x * dz.x - z.y * dz.y) + 1.0,
          2.0 * sgn * (z.y * dz.x + z.x * dz.y)
        );
        float ma = min(abs(z.x), abs(z.y));
        float dLen = max(length(dz), 1.0);
        if (i >= 2) {
          minAxis = min(minAxis, ma);
          foldGlow += exp(-12.0 * ma);
          float lod = smoothstep(0.09, 0.025, dLen * rad * jScale * pxSize);
          if (lod > 0.005) {
            float cpx = (ma / dLen) / max(rad * jScale * pxSize, 1e-10);
            creaseEdge = max(creaseEdge, 0.45 * lod * (1.0 - smoothstep(0.15, 0.90, cpx)));
          }
        }
        z = vec2(z.x * z.x - z.y * z.y + c.x, 2.0 * abs(z.x * z.y) + c.y);
        if (dot(z, z) > 256.0) { escaped = 1.0; iter = float(i); break; }
      }
      float sky = clamp(foldGlow * 0.045, 0.0, 0.72);
      if (escaped < 0.5) {
        float hull = exp(-minAxis * 22.0);
        return vec3(0.08 + hull * 0.25, tileLod * hull * 0.25, 0.12 + hull * 0.45);
      }
      float r = sqrt(max(dot(z, z), 1.0001));
      float de = 0.5 * r * log(max(r, 1.0001)) / max(length(dz), 1e-10);
      float dpx = de / max(rad * jScale * pxSize, 1e-10);
      float hullLine = 1.0 - smoothstep(0.18, 0.95, dpx);
      float edge = tileLod * clamp(max(hullLine, creaseEdge), 0.0, 1.0);
      float sm = iter + 1.0 - log(max(log(r) / log(16.0), 1e-6)) / log(2.0);
      float glow = clamp(sky + 0.20 * exp(-dpx * 0.35), 0.0, 0.78);
      return vec3(fract(sm * 0.055 + sky * 0.16), edge, glow);
    }
  `,
  newton: `
    vec3 evalLayer(vec2 q, float pxSize) {
      vec2 w; float jScale;
      torusMap(q, w, jScale);
      float tileLod = smoothstep(0.022, 0.005, pxSize);
      vec2 z = 1.55 * w;
      vec2 dz = vec2(1.0, 0.0);
      vec2 R = vec2(1.02, 0.20);
      vec2 c = vec2(-0.09, 0.05);
      float prevD2 = 1.0;
      float d2 = 1.0;
      float smoothIter = 26.0;
      float minOrb = 1e6;
      float crossTrap = 1e6;
      float converged = 0.0;
      for (int i = 0; i < 26; i++) {
        vec2 z2 = cmul(z, z);
        vec2 z3 = cmul(z2, z);
        vec2 z4 = cmul(z2, z2);
        vec2 invZ4 = cdiv(vec2(1.0, 0.0), z4);
        vec2 df = vec2(1.0, 0.0) - 0.25 * cmul(R, vec2(1.0, 0.0) + 3.0 * invZ4);
        dz = cmul(df, dz);
        vec2 nextZ = z - cmul(R, cdiv(z4 - vec2(1.0, 0.0), 4.0 * z3)) + c;
        d2 = dot(nextZ - z, nextZ - z);
        z = nextZ;
        minOrb = min(minOrb, length(z));
        crossTrap = min(crossTrap, min(abs(z.x), abs(z.y)));
        if (d2 < 1e-7) {
          float frac = clamp(log(1e-7 / max(prevD2, 1e-12)) / min(log(max(d2 / max(prevD2, 1e-12), 1e-8)), -1e-4), 0.0, 1.0);
          smoothIter = float(i) + frac;
          converged = 1.0;
          break;
        }
        prevD2 = d2;
        if (dot(z, z) > 1e6) break;
      }
      float angle = atan(z.y, z.x) / 6.2831853 + 0.5;
      float rootBand = floor(mod(angle * 4.0 + 0.5, 4.0)) * 0.25;
      float zPx = 1.55 * jScale * pxSize;
      float gradSm = clamp(length(dz) / max(sqrt(max(d2, 1e-12)) * 1.4, 1e-6), 0.05, 180.0);
      float freq = 0.35 * gradSm * zPx;
      float contourPx = abs(fract(smoothIter * 0.35) - 0.5) / max(freq, 1e-5);
      float petalLine = (1.0 - smoothstep(0.20, 0.45, freq)) * 0.65 * (1.0 - smoothstep(0.28, 1.35, contourPx));
      float wadaRidge = smoothstep(0.22, 0.65, freq) * (1.0 - smoothstep(1.8, 6.0, freq)) * 0.90;
      float edge = tileLod * clamp(max(petalLine, wadaRidge), 0.0, 1.0);
      float glow = clamp(exp(-crossTrap * 10.0) * 0.48 + exp(-abs(minOrb - 0.65) * 12.0) * 0.38 + (1.0 - converged) * 0.25, 0.0, 0.80);
      return vec3(fract(rootBand + smoothIter * 0.032), edge, glow);
    }
  `,
  apollonian: `
    vec3 evalLayer(vec2 q, float pxSize) {
      float tileLod = smoothstep(0.022, 0.005, pxSize);
      vec2 p = foldMap(q);
      float dr = 1.0;
      float trap = 1e6;
      float edge = 0.0;
      vec2 cSize = vec2(0.924, 0.908);
      for (int i = 0; i < 11; i++) {
        p = 2.0 * clamp(p, -cSize, cSize) - p;
        float r2 = max(dot(p, p), 1e-5);
        float lod = smoothstep(0.14, 0.045, dr * 4.0 * pxSize);
        if (lod > 0.005) {
          float stepPx = (abs(sqrt(r2) - 1.0247) / max(dr, 1.0)) / max(4.0 * pxSize, 1e-10);
          edge = max(edge, lod * (1.0 - smoothstep(0.18, 1.05, stepPx)));
        }
        float k = max(1.05 / r2, 1.0);
        p *= k;
        dr *= k;
        trap = min(trap, r2);
      }
      edge *= tileLod;
      float glow = clamp(exp(-trap * 2.8) * 0.50, 0.0, 0.70);
      return vec3(fract(trap * 0.62 + length(p) * 0.14), edge, glow);
    }
  `,
  mandelbox: `
    vec3 evalLayer(vec2 q, float pxSize) {
      float tileLod = smoothstep(0.022, 0.005, pxSize);
      vec2 p0 = foldMap(q) * 2.15;
      vec2 p = p0;
      float dr = 1.0;
      float trap = 1e6;
      float axisTrap = 1e6;
      float edge = 0.0;
      for (int i = 0; i < 10; i++) {
        float lod = smoothstep(0.14, 0.045, dr * 8.6 * pxSize);
        float wallBox = min(abs(abs(p.x) - 1.0), abs(abs(p.y) - 1.0));
        p = 2.0 * clamp(p, -1.0, 1.0) - p;
        float r2 = dot(p, p);
        float r = sqrt(max(r2, 1e-8));
        float wallBall = min(abs(r - 0.5), abs(r - 1.0));
        if (lod > 0.005) {
          float stepWall = min(wallBox, wallBall);
          float stepPx = (stepWall / max(dr, 1.0)) / max(8.6 * pxSize, 1e-10);
          edge = max(edge, lod * (1.0 - smoothstep(0.18, 1.02, stepPx)));
        }
        if (r2 < 0.25) {
          p *= 4.0;
          dr *= 4.0;
        } else if (r2 < 1.0) {
          float inv = 1.0 / max(r2, 1e-6);
          p *= inv;
          dr *= inv;
        }
        p = p * (-1.82) + p0;
        dr = dr * 1.82 + 1.0;
        trap = min(trap, r2);
        axisTrap = min(axisTrap, min(abs(p.x), abs(p.y)));
      }
      edge *= tileLod;
      float glow = clamp(exp(-abs(trap - 0.34) * 9.0) * 0.45 + exp(-axisTrap * 12.0) * 0.25, 0.0, 0.72);
      return vec3(fract(trap * 0.48 + axisTrap * 0.18), edge, glow);
    }
  `,
}

const BAKE_MAIN = `
  void stepCascade(
    vec2 phase, float sc, float w, float lid, vec2 pScreen,
    inout float weightSum, inout vec2 phaseVec, inout float edgeUnion, inout float reliefAcc
  ) {
    if (w <= 0.0005) return;
    vec2 q = fract(phase + pScreen * sc);
    float pxSize = sc / max(uRes.y, 1.0);
    vec3 res = evalLayer(q, pxSize);
    float layerPhase = fract(res.x + lid * 0.1666667);
    float a = 6.2831853 * layerPhase;
    phaseVec += w * vec2(cos(a), sin(a));
    float wEdge = w * w * 0.85;
    edgeUnion = 1.0 - (1.0 - edgeUnion) * (1.0 - clamp(res.y * wEdge, 0.0, 0.94));
    reliefAcc += w * res.z;
    weightSum += w;
  }

  void main() {
    float aspect = uRes.x / max(uRes.y, 1.0);
    vec2 pScreen = vec2((vUv.x - 0.5) * aspect, vUv.y - 0.5);

    float weightSum = 0.0;
    vec2 phaseVec = vec2(0.0);
    float edgeUnion = 0.0;
    float reliefAcc = 0.0;

    stepCascade(uPhase0, uScales.x, uWeights.x, uLayerIds.x, pScreen, weightSum, phaseVec, edgeUnion, reliefAcc);
    stepCascade(uPhase1, uScales.y, uWeights.y, uLayerIds.y, pScreen, weightSum, phaseVec, edgeUnion, reliefAcc);
    stepCascade(uPhase2, uScales.z, uWeights.z, uLayerIds.z, pScreen, weightSum, phaseVec, edgeUnion, reliefAcc);
    stepCascade(uPhase3, uScales.w, uWeights.w, uLayerIds.w, pScreen, weightSum, phaseVec, edgeUnion, reliefAcc);

    float invW = 1.0 / max(weightSum, 1e-5);
    phaseVec *= invW;
    reliefAcc *= invW;

    float dither = (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
    vec2 rg = clamp(phaseVec * 0.5 + 0.5 + dither, 0.0, 1.0);
    gl_FragColor = vec4(rg, clamp(edgeUnion, 0.0, 1.0), clamp(reliefAcc, 0.0, 1.0));
  }
`

const SCREEN_FRAG = `
  precision highp float;
  varying vec2 vUv;
  uniform sampler2D uField;
  uniform float uColorShift;
  uniform float uIsLight;

  vec3 oklabToSrgb(float L, float a, float b) {
    float l_ = L + 0.3963377774 * a + 0.2158037573 * b;
    float m_ = L - 0.1055613458 * a - 0.0638541728 * b;
    float s_ = L - 0.0894841775 * a - 1.2914855480 * b;
    float l = l_ * l_ * l_;
    float m = m_ * m_ * m_;
    float s = s_ * s_ * s_;
    vec3 lin = vec3(
      +4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
      -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
      -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s
    );
    return pow(clamp(lin, 0.0, 1.0), vec3(0.45454545));
  }

  void main() {
    vec4 f = texture2D(uField, vUv);
    vec2 pVec = f.rg * 2.0 - 1.0;
    float coherence = clamp(length(pVec), 0.0, 1.0);
    float edge = f.b;
    float glow = f.a;

    float H = 6.2831853 * uColorShift + 1.65 * pVec.x + 1.35 * pVec.y + 1.75 * edge + 0.55 * glow;
    float L;
    float rawC;
    if (uIsLight > 0.5) {
      float g = pow(max(glow, 0.0), 1.55) * (0.45 + 0.55 * coherence);
      L = 0.958 - 0.08 * g - 0.40 * edge;
      rawC = 0.008 + 0.050 * g + 0.095 * edge;
    } else {
      float g = pow(max(glow, 0.0), 1.45) * (0.45 + 0.55 * coherence);
      L = 0.12 + 0.17 * g + 0.52 * edge;
      rawC = 0.018 + 0.075 * g + 0.092 * edge * (1.0 - 0.30 * edge);
    }
    float redGuard = 1.0 - 0.45 * smoothstep(0.10, 1.0, cos(H - 0.48));
    float C = min(rawC * redGuard, 0.13);
    gl_FragColor = vec4(oklabToSrgb(L, C * cos(H), C * sin(H)), 1.0);
  }
`

interface BakeProgramEntry {
  prog: WebGLProgram
  aPos: number
  uRes: WebGLUniformLocation | null
  uWeights: WebGLUniformLocation | null
  uScales: WebGLUniformLocation | null
  uLayerIds: WebGLUniformLocation | null
  uPhase0: WebGLUniformLocation | null
  uPhase1: WebGLUniformLocation | null
  uPhase2: WebGLUniformLocation | null
  uPhase3: WebGLUniformLocation | null
}

interface ScreenProgramEntry {
  prog: WebGLProgram
  aPos: number
  uField: WebGLUniformLocation | null
  uColorShift: WebGLUniformLocation | null
  uIsLight: WebGLUniformLocation | null
}

export interface FractalEngineCallbacks {
  onReady?: () => void
  onTelemetry?: (payload: { magnification: string; moved: boolean }) => void
}

export class FractalStageEngine {
  private canvas: HTMLCanvasElement
  private callbacks: FractalEngineCallbacks
  private gl: WebGLRenderingContext | null
  private bakeCache: Partial<Record<FractalId, BakeProgramEntry>> = {}
  private screenProg: ScreenProgramEntry | null = null
  private quadBuf: WebGLBuffer | null = null
  private fbo: WebGLFramebuffer | null = null
  private fboTex: WebGLTexture | null = null
  private fboW = 0
  private fboH = 0

  private cameras: Record<FractalId, FractalCamera>
  private activeId: FractalId = 'mandelbrot'
  private isLight = false
  private colorShift = 0.14
  private dirty = true
  private isMoving = false
  private paused = false
  private reducedMotion = false
  private adaptiveScale = 1.0
  private hasEmittedReady = false

  private velX = 0
  private velY = 0
  private zoomAnim: {
    px: number
    py: number
    remaining: number
  } | null = null

  private rafId = 0
  private lastTs = 0
  private settleTimer: number | undefined
  private destroyed = false
  private motionMedia: MediaQueryList | undefined
  private onMotionChangeBound: () => void
  private onResizeBound: () => void
  private onVisibilityBound: () => void

  constructor(canvas: HTMLCanvasElement, callbacks: FractalEngineCallbacks = {}) {
    this.canvas = canvas
    this.callbacks = callbacks
    this.cameras = Object.fromEntries(
      FRACTAL_DEFS.map(def => [def.id, createCamera(def.initX, def.initY)]),
    ) as Record<FractalId, FractalCamera>

    this.gl = canvas.getContext('webgl', { antialias: false, alpha: false })
    if (this.gl) {
      const gl = this.gl
      this.quadBuf = gl.createBuffer()
      gl.bindBuffer(gl.ARRAY_BUFFER, this.quadBuf)
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)

      this.fbo = gl.createFramebuffer()
      this.fboTex = gl.createTexture()
      gl.bindTexture(gl.TEXTURE_2D, this.fboTex)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    }

    this.motionMedia = typeof matchMedia !== 'undefined' ? matchMedia('(prefers-reduced-motion: reduce)') : undefined
    this.reducedMotion = Boolean(this.motionMedia?.matches)
    this.onMotionChangeBound = () => {
      this.reducedMotion = Boolean(this.motionMedia?.matches)
    }
    this.motionMedia?.addEventListener?.('change', this.onMotionChangeBound)

    this.onResizeBound = () => {
      this.markDirty(false)
    }
    this.onVisibilityBound = () => {
      if (!document.hidden && !this.paused && !this.destroyed) {
        this.lastTs = performance.now()
      }
    }
    window.addEventListener('resize', this.onResizeBound)
    document.addEventListener('visibilitychange', this.onVisibilityBound)

    this.lastTs = performance.now()
    this.startLoop()
  }

  private compileShader(type: number, src: string): WebGLShader | null {
    const gl = this.gl
    if (!gl) return null
    const sh = gl.createShader(type)
    if (!sh) return null
    gl.shaderSource(sh, src)
    gl.compileShader(sh)
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      gl.deleteShader(sh)
      return null
    }
    return sh
  }

  private linkProgram(fsSrc: string): WebGLProgram | null {
    const gl = this.gl
    if (!gl) return null
    const vs = this.compileShader(gl.VERTEX_SHADER, QUAD_VERT)
    const fs = this.compileShader(gl.FRAGMENT_SHADER, fsSrc)
    if (!vs || !fs) return null
    const prog = gl.createProgram()
    if (!prog) return null
    gl.attachShader(prog, vs)
    gl.attachShader(prog, fs)
    gl.linkProgram(prog)
    gl.deleteShader(vs)
    gl.deleteShader(fs)
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      gl.deleteProgram(prog)
      return null
    }
    return prog
  }

  private getBakeProgram(id: FractalId): BakeProgramEntry | null {
    const cached = this.bakeCache[id]
    if (cached) return cached
    const gl = this.gl
    const body = BAKE_BODIES[id]
    if (!gl || !body) return null
    const prog = this.linkProgram(BAKE_COMMON + body + BAKE_MAIN)
    if (!prog) return null
    const entry: BakeProgramEntry = {
      prog,
      aPos: gl.getAttribLocation(prog, 'aPos'),
      uRes: gl.getUniformLocation(prog, 'uRes'),
      uWeights: gl.getUniformLocation(prog, 'uWeights'),
      uScales: gl.getUniformLocation(prog, 'uScales'),
      uLayerIds: gl.getUniformLocation(prog, 'uLayerIds'),
      uPhase0: gl.getUniformLocation(prog, 'uPhase0'),
      uPhase1: gl.getUniformLocation(prog, 'uPhase1'),
      uPhase2: gl.getUniformLocation(prog, 'uPhase2'),
      uPhase3: gl.getUniformLocation(prog, 'uPhase3'),
    }
    this.bakeCache[id] = entry
    return entry
  }

  private getScreenProgram(): ScreenProgramEntry | null {
    if (this.screenProg) return this.screenProg
    const gl = this.gl
    if (!gl) return null
    const prog = this.linkProgram(SCREEN_FRAG)
    if (!prog) return null
    this.screenProg = {
      prog,
      aPos: gl.getAttribLocation(prog, 'aPos'),
      uField: gl.getUniformLocation(prog, 'uField'),
      uColorShift: gl.getUniformLocation(prog, 'uColorShift'),
      uIsLight: gl.getUniformLocation(prog, 'uIsLight'),
    }
    return this.screenProg
  }

  private ensureFboSize(w: number, h: number) {
    const gl = this.gl
    if (!gl || !this.fboTex || !this.fbo || (this.fboW === w && this.fboH === h)) return
    this.fboW = w
    this.fboH = h
    gl.bindTexture(gl.TEXTURE_2D, this.fboTex)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.fboTex, 0)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
  }

  public markDirty(moving: boolean) {
    this.dirty = true
    if (moving) {
      this.isMoving = true
      window.clearTimeout(this.settleTimer)
      this.settleTimer = window.setTimeout(() => {
        if (this.destroyed) return
        this.isMoving = false
        this.dirty = true
      }, 95)
    }
  }

  public setFractal(id: FractalId) {
    if (id !== this.activeId) {
      this.activeId = id
      this.colorShift = (this.colorShift + 1 / 6) % 100
      this.velX = 0
      this.velY = 0
      this.zoomAnim = null
      this.markDirty(false)
      this.emitTelemetry()
    }
  }

  public setLightMode(isLight: boolean, syncRedraw = false) {
    if (this.isLight === isLight && !syncRedraw) return
    this.isLight = isLight
    if (syncRedraw && this.gl && !this.destroyed) {
      if (this.dirty) this.bakeField()
      this.renderScreen()
    }
  }

  public setPaused(paused: boolean) {
    if (this.paused === paused) return
    this.paused = paused
    if (paused) {
      cancelAnimationFrame(this.rafId)
      this.rafId = 0
    } else if (!this.destroyed) {
      this.lastTs = performance.now()
      if (this.dirty) {
        this.bakeField()
        this.renderScreen()
      }
      this.startLoop()
    }
  }

  public setVelocity(vx: number, vy: number) {
    this.velX = vx
    this.velY = vy
  }

  public panByPixels(dx: number, dy: number, viewHeight: number) {
    const h = Math.max(viewHeight, 1)
    const du = -dx / h
    const dv = dy / h
    panCamera(this.cameras[this.activeId], du, dv)
    this.markDirty(true)
    this.emitTelemetry()
  }

  public zoomAtClient(clientX: number, clientY: number, rect: DOMRect, deltaZ: number) {
    const h = Math.max(rect.height, 1)
    const px = (clientX - rect.left - rect.width * 0.5) / h
    const py = -(clientY - rect.top - rect.height * 0.5) / h
    zoomCameraAt(this.cameras[this.activeId], px, py, deltaZ)
    this.markDirty(true)
    this.emitTelemetry()
  }

  public zoomCenter(deltaZ: number) {
    if (this.reducedMotion) {
      zoomCameraAt(this.cameras[this.activeId], 0, 0, deltaZ)
      this.markDirty(true)
      this.emitTelemetry()
      return
    }
    this.zoomAnim = { px: 0, py: 0, remaining: deltaZ }
  }

  public animateZoomAt(clientX: number, clientY: number, rect: DOMRect, totalDeltaZ: number) {
    if (this.reducedMotion) {
      this.zoomAtClient(clientX, clientY, rect, totalDeltaZ)
      return
    }
    const h = Math.max(rect.height, 1)
    const px = (clientX - rect.left - rect.width * 0.5) / h
    const py = -(clientY - rect.top - rect.height * 0.5) / h
    this.zoomAnim = { px, py, remaining: totalDeltaZ }
  }

  public resetCurrent(syncRedraw = false) {
    const def = FRACTAL_DEF_MAP[this.activeId]
    this.cameras[this.activeId] = createCamera(def.initX, def.initY)
    this.velX = 0
    this.velY = 0
    this.zoomAnim = null
    this.markDirty(false)
    this.emitTelemetry()
    if (syncRedraw && this.gl && !this.destroyed) {
      this.bakeField()
      this.renderScreen()
    }
  }

  public getTelemetry() {
    const cam = this.cameras[this.activeId]
    return {
      magnification: formatMagnification(cam),
      moved: isCameraMoved(cam),
    }
  }

  private emitTelemetry() {
    this.callbacks.onTelemetry?.(this.getTelemetry())
  }

  private bakeField() {
    const gl = this.gl
    if (!gl || !this.quadBuf || !this.fbo) return
    const rect = this.canvas.getBoundingClientRect()
    const cssW = Math.max(rect.width, this.canvas.clientWidth, 2)
    const cssH = Math.max(rect.height, this.canvas.clientHeight, 2)
    const isMobile = (typeof window !== 'undefined' && window.innerWidth < 640) || ('ontouchstart' in window)
    const devDpr = (typeof window !== 'undefined' ? window.devicePixelRatio : 1) || 1
    const targetDpr = this.isMoving
      ? Math.min(devDpr, isMobile ? 1.0 : 1.35) * this.adaptiveScale
      : Math.min(devDpr, isMobile ? 1.75 : 2.0)

    const w = Math.max(2, Math.round(cssW * targetDpr))
    const h = Math.max(2, Math.round(cssH * targetDpr))
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w
      this.canvas.height = h
    }
    this.ensureFboSize(w, h)

    const entry = this.getBakeProgram(this.activeId)
    if (!entry) return
    const cam = this.cameras[this.activeId]
    const t0 = performance.now()

    const weights = [0, 0, 0, 0]
    const scales = [1, 1, 1, 1]
    const lids = [0, 0, 0, 0]
    const phases: [number, number][] = [[0, 0], [0, 0], [0, 0], [0, 0]]

    for (let j = 0; j < 4; j++) {
      const k = cam.level - 1 + j
      const sigma = j - 1 - cam.frac
      weights[j] = Math.abs(sigma) < 2 ? 0.5 * (1 + Math.cos(1.57079632679 * sigma)) : 0
      scales[j] = Math.pow(3, sigma)
      lids[j] = ((k % 6) + 6) % 6
      phases[j][0] = phaseAt(cam.digitsX, k)
      phases[j][1] = phaseAt(cam.digitsY, k)
    }

    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo)
    gl.viewport(0, 0, w, h)
    gl.useProgram(entry.prog)
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadBuf)
    gl.enableVertexAttribArray(entry.aPos)
    gl.vertexAttribPointer(entry.aPos, 2, gl.FLOAT, false, 0, 0)

    gl.uniform2f(entry.uRes, w, h)
    gl.uniform4f(entry.uWeights, weights[0], weights[1], weights[2], weights[3])
    gl.uniform4f(entry.uScales, scales[0], scales[1], scales[2], scales[3])
    gl.uniform4f(entry.uLayerIds, lids[0], lids[1], lids[2], lids[3])
    gl.uniform2f(entry.uPhase0, phases[0][0], phases[0][1])
    gl.uniform2f(entry.uPhase1, phases[1][0], phases[1][1])
    gl.uniform2f(entry.uPhase2, phases[2][0], phases[2][1])
    gl.uniform2f(entry.uPhase3, phases[3][0], phases[3][1])

    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)

    const dtMs = performance.now() - t0
    if (this.isMoving) {
      if (dtMs > 20) this.adaptiveScale = Math.max(0.68, this.adaptiveScale * 0.88)
      else if (dtMs < 9) this.adaptiveScale = Math.min(1.0, this.adaptiveScale * 1.05)
    }
    this.dirty = false
  }

  private renderScreen() {
    const gl = this.gl
    const scr = this.getScreenProgram()
    if (!gl || !scr || !this.quadBuf || !this.fboTex) return
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.viewport(0, 0, this.canvas.width, this.canvas.height)
    gl.useProgram(scr.prog)
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadBuf)
    gl.enableVertexAttribArray(scr.aPos)
    gl.vertexAttribPointer(scr.aPos, 2, gl.FLOAT, false, 0, 0)
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, this.fboTex)
    gl.uniform1i(scr.uField, 0)
    gl.uniform1f(scr.uColorShift, this.colorShift)
    gl.uniform1f(scr.uIsLight, this.isLight ? 1.0 : 0.0)
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
  }

  private startLoop() {
    const tick = (now: number) => {
      if (this.destroyed || this.paused) return
      const dt = Math.min(0.05, (now - this.lastTs) / 1000)
      this.lastTs = now

      if (!this.reducedMotion && !document.hidden) {
        this.colorShift += dt * 0.030
      }

      if (this.zoomAnim) {
        const step = this.zoomAnim.remaining * Math.min(1, dt * 11)
        if (Math.abs(this.zoomAnim.remaining) < 0.008) {
          zoomCameraAt(this.cameras[this.activeId], this.zoomAnim.px, this.zoomAnim.py, this.zoomAnim.remaining)
          this.zoomAnim = null
        } else {
          zoomCameraAt(this.cameras[this.activeId], this.zoomAnim.px, this.zoomAnim.py, step)
          this.zoomAnim.remaining -= step
        }
        this.markDirty(true)
        this.emitTelemetry()
      }

      if (Math.abs(this.velX) > 1e-4 || Math.abs(this.velY) > 1e-4) {
        panCamera(this.cameras[this.activeId], this.velX, this.velY)
        this.velX *= 0.88
        this.velY *= 0.88
        if (Math.abs(this.velX) <= 1e-4 && Math.abs(this.velY) <= 1e-4) {
          this.velX = 0
          this.velY = 0
        }
        this.markDirty(true)
        this.emitTelemetry()
      }

      if (this.gl) {
        if (this.dirty) this.bakeField()
        this.renderScreen()
        if (!this.hasEmittedReady) {
          this.hasEmittedReady = true
          this.emitTelemetry()
          this.callbacks.onReady?.()
        }
      }
      this.rafId = requestAnimationFrame(tick)
    }
    this.rafId = requestAnimationFrame(tick)
  }

  public destroy() {
    this.destroyed = true
    cancelAnimationFrame(this.rafId)
    window.clearTimeout(this.settleTimer)
    this.motionMedia?.removeEventListener?.('change', this.onMotionChangeBound)
    window.removeEventListener('resize', this.onResizeBound)
    document.removeEventListener('visibilitychange', this.onVisibilityBound)
    if (this.gl) {
      const gl = this.gl
      if (this.quadBuf) gl.deleteBuffer(this.quadBuf)
      if (this.fbo) gl.deleteFramebuffer(this.fbo)
      if (this.fboTex) gl.deleteTexture(this.fboTex)
      if (this.screenProg) gl.deleteProgram(this.screenProg.prog)
      for (const entry of Object.values(this.bakeCache)) {
        if (entry) gl.deleteProgram(entry.prog)
      }
    }
  }
}
