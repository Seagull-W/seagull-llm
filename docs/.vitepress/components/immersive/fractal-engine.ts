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
  focalX: number
  focalY: number
  span: number
}

export const FRACTAL_DEFS: readonly FractalDef[] = [
  {
    id: 'mandelbrot',
    name: '曼德博集',
    en: 'Mandelbrot Set',
    formula: 'z_{n+1} = z_n^2 + c',
    initX: 0,
    initY: 0,
    focalX: -0.7477764280711366,
    focalY: 0.21008987894317868,
    span: 0.085,
  },
  {
    id: 'julia',
    name: '朱利亚集',
    en: 'Julia Set',
    formula: 'z_{n+1} = z_n^2 + c + k / z_n',
    initX: 0,
    initY: 0,
    focalX: -0.1480460591266669,
    focalY: 0.004986708606102394,
    span: 3.10,
  },
  {
    id: 'burning-ship',
    name: '燃烧船分形',
    en: 'Burning Ship',
    formula: 'z_{n+1} = (x_n^2 - y_n^2 + c_x) + i(2|x_n y_n| + c_y)',
    initX: 0,
    initY: 0,
    focalX: -1.756,
    focalY: -0.0238,
    span: 0.18,
  },
  {
    id: 'newton',
    name: '牛顿分形',
    en: 'Newton Fractal',
    formula: 'z_{n+1} = z_n - R (z_n^4 - 1)/(4 z_n^3) + c',
    initX: 0,
    initY: 0,
    focalX: 0.432313557656285,
    focalY: 0.4526178596893024,
    span: 3.40,
  },
  {
    id: 'apollonian',
    name: '阿波罗尼斯垫片',
    en: 'Apollonian Gasket',
    formula: 'p ← max(1.05/|p|^2, 1) (2 clamp(p, -C, C) - p)',
    initX: 0.3279701269918465,
    initY: 0.32661999492272365,
    focalX: 0.35866258416249386,
    focalY: 0.3524519766445288,
    span: 1.15,
  },
  {
    id: 'mandelbox',
    name: '曼德盒',
    en: 'Mandelbox',
    formula: 'p ← -1.82 · ballFold(boxFold(p)) + p_0',
    initX: 0.30513984497008346,
    initY: 0.2975609756097561,
    focalX: 0.4521467287546843,
    focalY: 0.39,
    span: 2.05,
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
  u: number
  v: number
}

const LOG10_3 = Math.log10(3)
const TAU = Math.PI * 2
const INTERACTIVE_MIN_Z = -1.15
const INTERACTIVE_MAX_Z = 24.5
const DEEP_PRECISION_SCALE = 1.25e-4

function wrap01(x: number): number {
  return x - Math.floor(x)
}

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
    u: wrap01(initX),
    v: wrap01(initY),
  }
  addScaledBalanced(cam.digitsX, 0, initX)
  addScaledBalanced(cam.digitsY, 0, initY)
  return cam
}

export function panCamera(cam: FractalCamera, du: number, dv: number): void {
  const scaleAtLevel = Math.pow(3, -cam.frac)
  addScaledBalanced(cam.digitsX, cam.level, du * scaleAtLevel)
  addScaledBalanced(cam.digitsY, cam.level, dv * scaleAtLevel)
  const worldScale = Math.pow(3, -(cam.level + cam.frac))
  cam.u = wrap01(cam.u + du * worldScale)
  cam.v = wrap01(cam.v + dv * worldScale)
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

function clampInteractiveDeltaZ(cam: FractalCamera, rawDeltaZ: number): number {
  if (!rawDeltaZ || !Number.isFinite(rawDeltaZ)) return 0
  const curZ = cam.level + cam.frac
  const nextZ = Math.min(INTERACTIVE_MAX_Z, Math.max(INTERACTIVE_MIN_Z, curZ + rawDeltaZ))
  return nextZ - curZ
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
  const d = Math.abs(wrap01(a) - wrap01(b))
  return Math.min(d, 1 - d)
}

export function isCameraMoved(cam: FractalCamera): boolean {
  if (cam.level !== 0 || Math.abs(cam.frac) > 0.02) return true
  return wrapDist(cam.u, cam.initX) > 0.002 || wrapDist(cam.v, cam.initY) > 0.002
}

function splitDf64(val: number): [number, number] {
  const hi = Math.fround(val)
  const lo = Math.fround(val - hi)
  return [hi, lo]
}

function foldAnchor(q: number, span: number): { p: number; rem: number; par: number } {
  const wq = wrap01(q)
  const h = 2 * wq
  const k = Math.round(h)
  const rem = (h - k) * 0.5
  const par = (k & 1) === 0 ? -1 : 1
  const tri = 1 - 2 * Math.abs(wq - 0.5)
  const p = span * (2 * tri - 1)
  return { p, rem, par }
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
  uniform float uCssH;
  uniform float uScale;
  uniform float uIterBudget;
  uniform vec2 uCamUV;
  uniform vec4 uTorus0;
  uniform vec3 uTorusW0;
  uniform vec2 uCenterX;
  uniform vec2 uCenterY;
  uniform vec2 uFoldRem;
  uniform vec2 uFoldPar;
  uniform float uZero;

  vec2 cmul(vec2 a, vec2 b) {
    return vec2(a.x * b.x - a.y * b.y, a.x * b.y + a.y * b.x);
  }
  vec2 cdiv(vec2 a, vec2 b) {
    float d = max(dot(b, b), 1e-18);
    return vec2(a.x * b.x + a.y * b.y, a.y * b.x - a.x * b.y) / d;
  }
  float safeLen(vec2 v) {
    float m = max(abs(v.x), abs(v.y));
    if (m < 1e-30) return 0.0;
    return m * length(v / m);
  }

  vec2 df_set(float a) {
    return vec2(a, 0.0);
  }
  vec2 df_quickTwoSum(float a, float b) {
    float s = a + b;
    float e = b - ((s + uZero) - a);
    return vec2(s, e);
  }
  vec2 df_add(vec2 a, vec2 b) {
    float s = a.x + b.x;
    float v = (s + uZero) - a.x;
    float e = (a.x - ((s - v) + uZero)) + (b.x - v);
    float t = e + a.y + b.y;
    float hi = s + t;
    float lo = t - ((hi + uZero) - s);
    return vec2(hi, lo);
  }
  vec2 df_sub(vec2 a, vec2 b) {
    return df_add(a, vec2(-b.x, -b.y));
  }
  vec2 df_split(float a) {
    float c = 4097.0 * a;
    float aBig = (c + uZero) - a;
    float aHi = (c + uZero) - aBig;
    return vec2(aHi, a - aHi);
  }
  vec2 df_mul(vec2 a, vec2 b) {
    float p = a.x * b.x;
    vec2 sa = df_split(a.x);
    vec2 sb = df_split(b.x);
    float err = ((sa.x * sb.x - p) + sa.x * sb.y + sa.y * sb.x) + sa.y * sb.y;
    float t = err + a.x * b.y + a.y * b.x;
    float hi = p + t;
    float lo = t - ((hi + uZero) - p);
    return vec2(hi, lo);
  }
  vec2 df_div(vec2 a, vec2 b) {
    float q1 = a.x / b.x;
    vec2 r = df_sub(a, df_mul(df_set(q1), b));
    float q2 = r.x / b.x;
    return df_quickTwoSum(q1, q2);
  }

  void torusOffset(vec2 dp, out vec2 dw, out float jScale) {
    float hdu = 3.14159265359 * dp.x;
    float hdv = 3.14159265359 * dp.y;
    float sdu = sin(hdu), cdu = cos(hdu);
    float sdv = sin(hdv), cdv = cos(hdv);
    float dSinX = 2.0 * (uTorus0.x * cdu - uTorus0.y * sdu) * sdu;
    float dCosX = -2.0 * (uTorus0.y * cdu + uTorus0.x * sdu) * sdu;
    float dSinY = 2.0 * (uTorus0.z * cdv - uTorus0.w * sdv) * sdv;
    float dCosY = -2.0 * (uTorus0.w * cdv + uTorus0.z * sdv) * sdv;
    float dD = dCosX + dCosY;
    float D = max(uTorusW0.z + dD, 0.25);
    dw = (vec2(dSinX, dSinY) - uTorusW0.xy * dD) / D;
    float ct = uTorus0.x + dCosX;
    float st = uTorus0.y + dSinX;
    float cp = uTorus0.z + dCosY;
    float sp = uTorus0.w + dSinY;
    float jxx = 1.0 + ct * cp + 2.35 * ct;
    float jyy = 1.0 + ct * cp + 2.35 * cp;
    float jxy = st * sp;
    jScale = 6.28318530718 * sqrt(max(0.5 * (jxx * jxx + jyy * jyy + 2.0 * jxy * jxy), 0.02)) / (D * D);
  }

  vec2 foldMacro(vec2 pScreen, float span) {
    vec2 q = fract(uCamUV + pScreen * uScale);
    float triX = 1.0 - 2.0 * abs(q.x - 0.5);
    float triY = 1.0 - 2.0 * abs(q.y - 0.5);
    return vec2(triX * 2.0 - 1.0, triY * 2.0 - 1.0) * span;
  }

  void foldMicro(vec2 pScreen, float span, out vec2 px, out vec2 py) {
    vec2 dq = pScreen * uScale;
    vec2 dp;
    dp.x = (abs(uFoldRem.x) > abs(dq.x) * 2.0)
      ? (-uFoldPar.x * span * 4.0 * (uFoldRem.x >= 0.0 ? dq.x : -dq.x))
      : (-uFoldPar.x * span * 4.0 * (abs(uFoldRem.x + dq.x) - abs(uFoldRem.x)));
    dp.y = (abs(uFoldRem.y) > abs(dq.y) * 2.0)
      ? (-uFoldPar.y * span * 4.0 * (uFoldRem.y >= 0.0 ? dq.y : -dq.y))
      : (-uFoldPar.y * span * 4.0 * (abs(uFoldRem.y + dq.y) - abs(uFoldRem.y)));
    px = df_add(uCenterX, df_set(dp.x));
    py = df_add(uCenterY, df_set(dp.y));
  }
`

const BAKE_BODIES_32: Record<FractalId, string> = {
  mandelbrot: `
    vec3 evalWorld(vec2 pScreen, float pxSize) {
      vec2 dw; float jScale;
      torusOffset(pScreen * uScale, dw, jScale);
      vec2 c = vec2(uCenterX.x + uCenterX.y, uCenterY.x + uCenterY.y) + 0.085 * dw;
      vec2 z = vec2(0.0);
      vec2 dz = vec2(0.0);
      float trap = 1e6;
      float escaped = 0.0;
      float iter = 0.0;
      for (int i = 0; i < 160; i++) {
        if (float(i) >= uIterBudget) break;
        dz = 2.0 * cmul(z, dz) + vec2(1.0, 0.0);
        z = cmul(z, z) + c;
        trap = min(trap, min(abs(z.x), abs(z.y)));
        if (dot(z, z) > 256.0) { escaped = 1.0; iter = float(i); break; }
      }
      if (escaped < 0.5) {
        float inner = exp(-trap * 9.0);
        return vec3(0.72 + inner * 0.18, inner * 0.28, 0.14 + 0.52 * inner);
      }
      float r = sqrt(max(dot(z, z), 1.0001));
      float dLen = max(safeLen(dz), 1e-22);
      float de = 0.5 * r * log(max(r, 1.0001)) / dLen;
      float dpx = de / max(0.085 * jScale * pxSize, 1e-22);
      float sm = iter + 1.0 - log(max(log(r) / log(16.0), 1e-6)) / log(2.0);
      float tail = clamp(uIterBudget - sm + 1.0, 0.0, 1.0);
      float edge = tail * (1.0 - smoothstep(0.28, 1.48, dpx));
      vec2 dzN = dz / dLen;
      vec2 grad = vec2(z.x * dzN.x + z.y * dzN.y, z.y * dzN.x - z.x * dzN.y);
      grad = grad / max(length(grad), 1e-10);
      float relief = clamp((dot(grad, normalize(vec2(0.68, 0.73))) + 1.2) / 2.2, 0.0, 1.0);
      float glow = clamp(0.36 * relief + 0.42 * exp(-trap * 12.0) + 0.24 * exp(-dpx * 0.35), 0.0, 0.85);
      return vec3(fract(sm * 0.045), edge, glow);
    }
  `,
  julia: `
    vec3 evalWorld(vec2 pScreen, float pxSize) {
      vec2 dw; float jScale;
      torusOffset(pScreen * uScale, dw, jScale);
      vec2 c = vec2(-0.24, 0.66);
      vec2 k = vec2(0.058, 0.024);
      vec2 z = vec2(uCenterX.x + uCenterX.y, uCenterY.x + uCenterY.y) + 3.10 * dw;
      vec2 dz = vec2(1.0, 0.0);
      float poleTrap = 1e6;
      float eyeTrap = 1e6;
      float escaped = 0.0;
      float iter = 0.0;
      for (int i = 0; i < 140; i++) {
        if (float(i) >= uIterBudget) break;
        float r2 = max(dot(z, z), 1e-12);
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
        return vec3(0.18 + iris * 0.45, iris * 0.32, 0.14 + 0.56 * iris);
      }
      float r = sqrt(max(dot(z, z), 1.0001));
      float dLen = max(safeLen(dz), 1e-22);
      float de = 0.5 * r * log(max(r, 1.0001)) / dLen;
      float dpx = de / max(3.10 * jScale * pxSize, 1e-22);
      float sm = iter + 1.0 - log(max(log(r) / log(16.0), 1e-6)) / log(2.0);
      float tail = clamp(uIterBudget - sm + 1.0, 0.0, 1.0);
      float edge = tail * (1.0 - smoothstep(0.28, 1.42, dpx));
      float glow = clamp(exp(-poleTrap * 10.0) * 0.52 + exp(-eyeTrap * 14.0) * 0.42 + 0.22 * exp(-dpx * 0.35), 0.0, 0.85);
      return vec3(fract(sm * 0.068 + glow * 0.2), edge, glow);
    }
  `,
  'burning-ship': `
    vec3 evalWorld(vec2 pScreen, float pxSize) {
      vec2 dw; float jScale;
      torusOffset(pScreen * uScale, dw, jScale);
      float rad = 0.18;
      vec2 c = vec2(uCenterX.x + uCenterX.y, uCenterY.x + uCenterY.y) + rad * vec2(dw.x, -dw.y);
      vec2 z = vec2(0.0);
      vec2 dz = vec2(0.0);
      float foldGlow = 0.0;
      float minAxis = 1e6;
      float creaseEdge = 0.0;
      float escaped = 0.0;
      float iter = 0.0;
      for (int i = 0; i < 160; i++) {
        if (float(i) >= uIterBudget) break;
        float sgn = (z.x * z.y) >= 0.0 ? 1.0 : -1.0;
        dz = vec2(
          2.0 * (z.x * dz.x - z.y * dz.y) + 1.0,
          2.0 * sgn * (z.y * dz.x + z.x * dz.y)
        );
        float ma = min(abs(z.x), abs(z.y));
        float dLen = max(safeLen(dz), 1.0);
        if (i >= 2) {
          minAxis = min(minAxis, ma);
          foldGlow += exp(-12.0 * ma);
          float lod = smoothstep(0.11, 0.028, dLen * rad * jScale * pxSize);
          if (lod > 0.005) {
            float cpx = (ma / dLen) / max(rad * jScale * pxSize, 1e-22);
            creaseEdge = max(creaseEdge, 0.45 * lod * (1.0 - smoothstep(0.16, 0.92, cpx)));
          }
        }
        z = vec2(z.x * z.x - z.y * z.y + c.x, 2.0 * abs(z.x * z.y) + c.y);
        if (dot(z, z) > 256.0) { escaped = 1.0; iter = float(i); break; }
      }
      float sky = clamp(foldGlow * 0.045, 0.0, 0.72);
      if (escaped < 0.5) {
        float hull = exp(-minAxis * 22.0);
        return vec3(0.08 + hull * 0.25, hull * 0.25, 0.12 + hull * 0.45);
      }
      float r = sqrt(max(dot(z, z), 1.0001));
      float de = 0.5 * r * log(max(r, 1.0001)) / max(safeLen(dz), 1e-22);
      float dpx = de / max(rad * jScale * pxSize, 1e-22);
      float sm = iter + 1.0 - log(max(log(r) / log(16.0), 1e-6)) / log(2.0);
      float tail = clamp(uIterBudget - sm + 1.0, 0.0, 1.0);
      float hullLine = tail * (1.0 - smoothstep(0.18, 0.96, dpx));
      float edge = clamp(max(hullLine, creaseEdge), 0.0, 1.0);
      float glow = clamp(sky + 0.20 * exp(-dpx * 0.35), 0.0, 0.78);
      return vec3(fract(sm * 0.055 + sky * 0.16), edge, glow);
    }
  `,
  newton: `
    vec3 evalWorld(vec2 pScreen, float pxSize) {
      vec2 dw; float jScale;
      torusOffset(pScreen * uScale, dw, jScale);
      vec2 z = vec2(uCenterX.x + uCenterX.y, uCenterY.x + uCenterY.y) + 3.40 * dw;
      vec2 dz = vec2(1.0, 0.0);
      vec2 R = vec2(1.02, 0.20);
      vec2 c = vec2(-0.09, 0.05);
      float prevD2 = 1.0;
      float d2 = 1.0;
      float smoothIter = uIterBudget;
      float minOrb = 1e6;
      float crossTrap = 1e6;
      float converged = 0.0;
      for (int i = 0; i < 64; i++) {
        if (float(i) >= uIterBudget) break;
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
        if (d2 < 1e-8) {
          float frac = clamp(log(1e-8 / max(prevD2, 1e-14)) / min(log(max(d2 / max(prevD2, 1e-14), 1e-9)), -1e-4), 0.0, 1.0);
          smoothIter = float(i) + frac;
          converged = 1.0;
          break;
        }
        prevD2 = d2;
        if (dot(z, z) > 1e6) break;
      }
      float angle = atan(z.y, z.x) / 6.28318530718 + 0.5;
      float rootBand = floor(mod(angle * 4.0 + 0.5, 4.0)) * 0.25;
      float zPx = 3.40 * jScale * pxSize;
      float gradSm = clamp(safeLen(dz) / max(sqrt(max(d2, 1e-14)) * 1.4, 1e-7), 0.05, 1e8);
      float freq = 0.35 * gradSm * zPx;
      float contourPx = abs(fract(smoothIter * 0.35) - 0.5) / max(freq, 1e-5);
      float petalLine = (1.0 - smoothstep(0.20, 0.45, freq)) * 0.62 * (1.0 - smoothstep(0.28, 1.35, contourPx));
      float wadaRidge = smoothstep(0.22, 0.65, freq) * (1.0 - smoothstep(1.8, 6.0, freq)) * 0.90;
      float edge = clamp(max(petalLine, wadaRidge), 0.0, 1.0);
      float glow = clamp(exp(-crossTrap * 10.0) * 0.48 + exp(-abs(minOrb - 0.65) * 12.0) * 0.38 + (1.0 - converged) * 0.25, 0.0, 0.80);
      return vec3(fract(rootBand + smoothIter * 0.032), edge, glow);
    }
  `,
  apollonian: `
    vec3 evalWorld(vec2 pScreen, float pxSize) {
      vec2 p = foldMacro(pScreen, 1.15);
      float dr = 1.0;
      float trap = 1e6;
      float edge = 0.0;
      vec2 cSize = vec2(0.924, 0.908);
      for (int i = 0; i < 56; i++) {
        p = 2.0 * clamp(p, -cSize, cSize) - p;
        float r2 = max(dot(p, p), 1e-10);
        float lod = smoothstep(1.35, 0.28, dr * 4.6 * pxSize);
        if (lod > 0.005) {
          float stepPx = (abs(sqrt(r2) - 1.0246950766) / max(dr, 1.0)) / max(4.6 * pxSize, 1e-22);
          edge = max(edge, lod * (1.0 - smoothstep(0.18, 1.05, stepPx)));
        }
        trap = min(trap, r2);
        if (r2 >= 1.05) break;
        float k = 1.05 / r2;
        p *= k;
        dr *= k;
      }
      float glow = clamp(exp(-trap * 2.8) * 0.50, 0.0, 0.70);
      return vec3(fract(trap * 0.62 + length(p) * 0.14), edge, glow);
    }
  `,
  mandelbox: `
    vec3 evalWorld(vec2 pScreen, float pxSize) {
      vec2 p0 = foldMacro(pScreen, 2.05);
      vec2 p = p0;
      float dr = 1.0;
      float trap = 1e6;
      float axisTrap = 1e6;
      float wallEdge = 0.0;
      float escaped = 0.0;
      float iter = 0.0;
      for (int i = 0; i < 84; i++) {
        if (float(i) >= uIterBudget) break;
        float wallBox = min(abs(abs(p.x) - 1.0), abs(abs(p.y) - 1.0));
        p = 2.0 * clamp(p, -1.0, 1.0) - p;
        float r2 = dot(p, p);
        float r = sqrt(max(r2, 1e-10));
        float wallBall = min(abs(r - 0.5), abs(r - 1.0));
        float lod = smoothstep(1.35, 0.28, dr * 8.2 * pxSize);
        if (lod > 0.005) {
          float stepPx = (min(wallBox, wallBall) / max(dr, 1.0)) / max(8.2 * pxSize, 1e-22);
          wallEdge = max(wallEdge, lod * (1.0 - smoothstep(0.18, 1.02, stepPx)));
        }
        if (r2 < 0.25) {
          p *= 4.0;
          dr *= 4.0;
        } else if (r2 < 1.0) {
          float inv = 1.0 / max(r2, 1e-10);
          p *= inv;
          dr *= inv;
        }
        p = p * (-1.82) + p0;
        dr = dr * 1.82 + 1.0;
        trap = min(trap, r2);
        axisTrap = min(axisTrap, min(abs(p.x), abs(p.y)));
        if (dot(p, p) > 64.0) { escaped = 1.0; iter = float(i); break; }
      }
      if (escaped > 0.5) {
        float r = sqrt(dot(p, p));
        float de = r / max(dr, 1.0);
        float dpx = de / max(8.2 * pxSize, 1e-22);
        float sm = iter + 1.0 - log(max(log(r) / log(8.0), 1e-6)) / log(1.82);
        float tail = clamp(uIterBudget - sm + 1.0, 0.0, 1.0);
        float edge = clamp(max(wallEdge * 0.72, tail * (1.0 - smoothstep(0.20, 1.15, dpx))), 0.0, 1.0);
        float glow = clamp(exp(-abs(trap - 0.34) * 9.0) * 0.42 + exp(-axisTrap * 12.0) * 0.25 + 0.20 * exp(-dpx * 0.35), 0.0, 0.78);
        return vec3(fract(sm * 0.075 + axisTrap * 0.14), edge, glow);
      }
      float glow = clamp(exp(-abs(trap - 0.34) * 9.0) * 0.46 + exp(-axisTrap * 12.0) * 0.26, 0.0, 0.74);
      return vec3(fract(trap * 0.48 + axisTrap * 0.18), wallEdge, glow);
    }
  `,
}

const BAKE_BODIES_64: Record<FractalId, string> = {
  mandelbrot: `
    vec3 evalWorld(vec2 pScreen, float pxSize) {
      vec2 dw; float jScale;
      torusOffset(pScreen * uScale, dw, jScale);
      vec2 cX = df_add(uCenterX, df_set(0.085 * dw.x));
      vec2 cY = df_add(uCenterY, df_set(0.085 * dw.y));
      vec2 zX = vec2(0.0), zY = vec2(0.0);
      vec2 dz = vec2(0.0);
      float trap = 1e6;
      float escaped = 0.0;
      float iter = 0.0;
      for (int i = 0; i < 160; i++) {
        if (float(i) >= uIterBudget) break;
        vec2 zS = vec2(zX.x, zY.x);
        dz = 2.0 * cmul(zS, dz) + vec2(1.0, 0.0);
        vec2 x2 = df_mul(zX, zX);
        vec2 y2 = df_mul(zY, zY);
        vec2 xy = df_mul(zX, zY);
        vec2 nX = df_add(df_sub(x2, y2), cX);
        vec2 nY = df_add(vec2(2.0 * xy.x, 2.0 * xy.y), cY);
        zX = nX; zY = nY;
        trap = min(trap, min(abs(zX.x), abs(zY.x)));
        if (zX.x * zX.x + zY.x * zY.x > 256.0) { escaped = 1.0; iter = float(i); break; }
      }
      if (escaped < 0.5) {
        float inner = exp(-trap * 9.0);
        return vec3(0.72 + inner * 0.18, inner * 0.28, 0.14 + 0.52 * inner);
      }
      float r = sqrt(max(zX.x * zX.x + zY.x * zY.x, 1.0001));
      float dLen = max(safeLen(dz), 1e-22);
      float de = 0.5 * r * log(max(r, 1.0001)) / dLen;
      float dpx = de / max(0.085 * jScale * pxSize, 1e-22);
      float sm = iter + 1.0 - log(max(log(r) / log(16.0), 1e-6)) / log(2.0);
      float tail = clamp(uIterBudget - sm + 1.0, 0.0, 1.0);
      float edge = tail * (1.0 - smoothstep(0.28, 1.48, dpx));
      vec2 dzN = dz / dLen;
      vec2 grad = vec2(zX.x * dzN.x + zY.x * dzN.y, zY.x * dzN.x - zX.x * dzN.y);
      grad = grad / max(length(grad), 1e-10);
      float relief = clamp((dot(grad, normalize(vec2(0.68, 0.73))) + 1.2) / 2.2, 0.0, 1.0);
      float glow = clamp(0.36 * relief + 0.42 * exp(-trap * 12.0) + 0.24 * exp(-dpx * 0.35), 0.0, 0.85);
      return vec3(fract(sm * 0.045), edge, glow);
    }
  `,
  julia: `
    vec3 evalWorld(vec2 pScreen, float pxSize) {
      vec2 dw; float jScale;
      torusOffset(pScreen * uScale, dw, jScale);
      vec2 cX = df_set(-0.24), cY = df_set(0.66);
      vec2 kX = df_set(0.058), kY = df_set(0.024);
      vec2 zX = df_add(uCenterX, df_set(3.10 * dw.x));
      vec2 zY = df_add(uCenterY, df_set(3.10 * dw.y));
      vec2 dz = vec2(1.0, 0.0);
      float poleTrap = 1e6;
      float eyeTrap = 1e6;
      float escaped = 0.0;
      float iter = 0.0;
      for (int i = 0; i < 140; i++) {
        if (float(i) >= uIterBudget) break;
        vec2 zS = vec2(zX.x, zY.x);
        float sr2 = max(dot(zS, zS), 1e-12);
        vec2 invZS = vec2(zS.x, -zS.y) / sr2;
        vec2 invZ2 = cmul(invZS, invZS);
        dz = cmul(2.0 * zS - cmul(vec2(0.058, 0.024), invZ2), dz);

        vec2 x2 = df_mul(zX, zX);
        vec2 y2 = df_mul(zY, zY);
        vec2 r2 = df_add(x2, y2);
        if (r2.x < 1e-12) r2 = df_set(1e-12);
        vec2 invX = df_div(zX, r2);
        vec2 invY = df_div(vec2(-zY.x, -zY.y), r2);
        vec2 kInvX = df_sub(df_mul(kX, invX), df_mul(kY, invY));
        vec2 kInvY = df_add(df_mul(kX, invY), df_mul(kY, invX));
        vec2 xy = df_mul(zX, zY);
        vec2 nX = df_add(df_add(df_sub(x2, y2), cX), kInvX);
        vec2 nY = df_add(df_add(vec2(2.0 * xy.x, 2.0 * xy.y), cY), kInvY);
        zX = nX; zY = nY;
        float lz = length(vec2(zX.x, zY.x));
        poleTrap = min(poleTrap, lz);
        eyeTrap = min(eyeTrap, abs(lz - 0.52));
        if (zX.x * zX.x + zY.x * zY.x > 256.0) { escaped = 1.0; iter = float(i); break; }
      }
      if (escaped < 0.5) {
        float iris = exp(-eyeTrap * 13.0);
        return vec3(0.18 + iris * 0.45, iris * 0.32, 0.14 + 0.56 * iris);
      }
      float r = sqrt(max(zX.x * zX.x + zY.x * zY.x, 1.0001));
      float dLen = max(safeLen(dz), 1e-22);
      float de = 0.5 * r * log(max(r, 1.0001)) / dLen;
      float dpx = de / max(3.10 * jScale * pxSize, 1e-22);
      float sm = iter + 1.0 - log(max(log(r) / log(16.0), 1e-6)) / log(2.0);
      float tail = clamp(uIterBudget - sm + 1.0, 0.0, 1.0);
      float edge = tail * (1.0 - smoothstep(0.28, 1.42, dpx));
      float glow = clamp(exp(-poleTrap * 10.0) * 0.52 + exp(-eyeTrap * 14.0) * 0.42 + 0.22 * exp(-dpx * 0.35), 0.0, 0.85);
      return vec3(fract(sm * 0.068 + glow * 0.2), edge, glow);
    }
  `,
  'burning-ship': `
    vec3 evalWorld(vec2 pScreen, float pxSize) {
      vec2 dw; float jScale;
      torusOffset(pScreen * uScale, dw, jScale);
      float rad = 0.18;
      vec2 cX = df_add(uCenterX, df_set(rad * dw.x));
      vec2 cY = df_add(uCenterY, df_set(-rad * dw.y));
      vec2 zX = vec2(0.0), zY = vec2(0.0);
      vec2 dz = vec2(0.0);
      float foldGlow = 0.0;
      float minAxis = 1e6;
      float creaseEdge = 0.0;
      float escaped = 0.0;
      float iter = 0.0;
      for (int i = 0; i < 160; i++) {
        if (float(i) >= uIterBudget) break;
        float sgn = (zX.x * zY.x) >= 0.0 ? 1.0 : -1.0;
        dz = vec2(
          2.0 * (zX.x * dz.x - zY.x * dz.y) + 1.0,
          2.0 * sgn * (zY.x * dz.x + zX.x * dz.y)
        );
        float ma = min(abs(zX.x), abs(zY.x));
        float dLen = max(safeLen(dz), 1.0);
        if (i >= 2) {
          minAxis = min(minAxis, ma);
          foldGlow += exp(-12.0 * ma);
          float lod = smoothstep(0.11, 0.028, dLen * rad * jScale * pxSize);
          if (lod > 0.005) {
            float cpx = (ma / dLen) / max(rad * jScale * pxSize, 1e-22);
            creaseEdge = max(creaseEdge, 0.45 * lod * (1.0 - smoothstep(0.16, 0.92, cpx)));
          }
        }
        vec2 x2 = df_mul(zX, zX);
        vec2 y2 = df_mul(zY, zY);
        vec2 xy = df_mul(zX, zY);
        if (xy.x < 0.0 || (xy.x == 0.0 && xy.y < 0.0)) xy = -xy;
        zX = df_add(df_sub(x2, y2), cX);
        zY = df_add(vec2(2.0 * xy.x, 2.0 * xy.y), cY);
        if (zX.x * zX.x + zY.x * zY.x > 256.0) { escaped = 1.0; iter = float(i); break; }
      }
      float sky = clamp(foldGlow * 0.045, 0.0, 0.72);
      if (escaped < 0.5) {
        float hull = exp(-minAxis * 22.0);
        return vec3(0.08 + hull * 0.25, hull * 0.25, 0.12 + hull * 0.45);
      }
      float r = sqrt(max(zX.x * zX.x + zY.x * zY.x, 1.0001));
      float de = 0.5 * r * log(max(r, 1.0001)) / max(safeLen(dz), 1e-22);
      float dpx = de / max(rad * jScale * pxSize, 1e-22);
      float sm = iter + 1.0 - log(max(log(r) / log(16.0), 1e-6)) / log(2.0);
      float tail = clamp(uIterBudget - sm + 1.0, 0.0, 1.0);
      float hullLine = tail * (1.0 - smoothstep(0.18, 0.96, dpx));
      float edge = clamp(max(hullLine, creaseEdge), 0.0, 1.0);
      float glow = clamp(sky + 0.20 * exp(-dpx * 0.35), 0.0, 0.78);
      return vec3(fract(sm * 0.055 + sky * 0.16), edge, glow);
    }
  `,
  newton: `
    vec3 evalWorld(vec2 pScreen, float pxSize) {
      vec2 dw; float jScale;
      torusOffset(pScreen * uScale, dw, jScale);
      vec2 zX = df_add(uCenterX, df_set(3.40 * dw.x));
      vec2 zY = df_add(uCenterY, df_set(3.40 * dw.y));
      vec2 dz = vec2(1.0, 0.0);
      vec2 R = vec2(1.02, 0.20);
      vec2 Rx = df_set(1.02), Ry = df_set(0.20);
      vec2 cX = df_set(-0.09), cY = df_set(0.05);
      float prevD2 = 1.0;
      float d2 = 1.0;
      float smoothIter = uIterBudget;
      float minOrb = 1e6;
      float crossTrap = 1e6;
      float converged = 0.0;
      for (int i = 0; i < 64; i++) {
        if (float(i) >= uIterBudget) break;
        vec2 zS = vec2(zX.x, zY.x);
        vec2 zs2 = cmul(zS, zS);
        vec2 zs4 = cmul(zs2, zs2);
        vec2 invZS4 = cdiv(vec2(1.0, 0.0), zs4);
        vec2 df = vec2(1.0, 0.0) - 0.25 * cmul(R, vec2(1.0, 0.0) + 3.0 * invZS4);
        dz = cmul(df, dz);

        vec2 x2 = df_mul(zX, zX), y2 = df_mul(zY, zY), xy = df_mul(zX, zY);
        vec2 z2X = df_sub(x2, y2), z2Y = vec2(2.0 * xy.x, 2.0 * xy.y);
        vec2 z3X = df_sub(df_mul(z2X, zX), df_mul(z2Y, zY));
        vec2 z3Y = df_add(df_mul(z2X, zY), df_mul(z2Y, zX));
        vec2 z4X = df_sub(df_mul(z2X, z2X), df_mul(z2Y, z2Y));
        vec2 z4Y = df_mul(vec2(2.0 * z2X.x, 2.0 * z2X.y), z2Y);
        vec2 numX = df_sub(z4X, df_set(1.0));
        vec2 numY = z4Y;
        vec2 denX = vec2(4.0 * z3X.x, 4.0 * z3X.y);
        vec2 denY = vec2(4.0 * z3Y.x, 4.0 * z3Y.y);
        vec2 dd = df_add(df_mul(denX, denX), df_mul(denY, denY));
        if (dd.x < 1e-18) dd = df_set(1e-18);
        vec2 qX = df_div(df_add(df_mul(numX, denX), df_mul(numY, denY)), dd);
        vec2 qY = df_div(df_sub(df_mul(numY, denX), df_mul(numX, denY)), dd);
        vec2 stX = df_sub(df_mul(Rx, qX), df_mul(Ry, qY));
        vec2 stY = df_add(df_mul(Rx, qY), df_mul(Ry, qX));
        vec2 nX = df_add(df_sub(zX, stX), cX);
        vec2 nY = df_add(df_sub(zY, stY), cY);
        vec2 stepX = df_sub(nX, zX);
        vec2 stepY = df_sub(nY, zY);
        d2 = stepX.x * stepX.x + stepY.x * stepY.x;
        zX = nX; zY = nY;
        minOrb = min(minOrb, length(vec2(zX.x, zY.x)));
        crossTrap = min(crossTrap, min(abs(zX.x), abs(zY.x)));
        if (d2 < 1e-8) {
          float frac = clamp(log(1e-8 / max(prevD2, 1e-14)) / min(log(max(d2 / max(prevD2, 1e-14), 1e-9)), -1e-4), 0.0, 1.0);
          smoothIter = float(i) + frac;
          converged = 1.0;
          break;
        }
        prevD2 = d2;
        if (zX.x * zX.x + zY.x * zY.x > 1e6) break;
      }
      float angle = atan(zY.x, zX.x) / 6.28318530718 + 0.5;
      float rootBand = floor(mod(angle * 4.0 + 0.5, 4.0)) * 0.25;
      float zPx = 3.40 * jScale * pxSize;
      float gradSm = clamp(safeLen(dz) / max(sqrt(max(d2, 1e-14)) * 1.4, 1e-7), 0.05, 1e14);
      float freq = 0.35 * gradSm * zPx;
      float contourPx = abs(fract(smoothIter * 0.35) - 0.5) / max(freq, 1e-5);
      float petalLine = (1.0 - smoothstep(0.20, 0.45, freq)) * 0.62 * (1.0 - smoothstep(0.28, 1.35, contourPx));
      float wadaRidge = smoothstep(0.22, 0.65, freq) * (1.0 - smoothstep(1.8, 6.0, freq)) * 0.90;
      float edge = clamp(max(petalLine, wadaRidge), 0.0, 1.0);
      float glow = clamp(exp(-crossTrap * 10.0) * 0.48 + exp(-abs(minOrb - 0.65) * 12.0) * 0.38 + (1.0 - converged) * 0.25, 0.0, 0.80);
      return vec3(fract(rootBand + smoothIter * 0.032), edge, glow);
    }
  `,
  apollonian: `
    vec2 dfFoldSym(vec2 a, float lim) {
      if (a.x > lim || (a.x == lim && a.y > 0.0)) return df_sub(df_set(2.0 * lim), a);
      if (a.x < -lim || (a.x == -lim && a.y < 0.0)) return df_sub(df_set(-2.0 * lim), a);
      return a;
    }
    vec3 evalWorld(vec2 pScreen, float pxSize) {
      vec2 pX, pY;
      foldMicro(pScreen, 1.15, pX, pY);
      float dr = 1.0;
      float trap = 1e6;
      float edge = 0.0;
      for (int i = 0; i < 56; i++) {
        pX = dfFoldSym(pX, 0.924);
        pY = dfFoldSym(pY, 0.908);
        vec2 r2d = df_add(df_mul(pX, pX), df_mul(pY, pY));
        float r2 = max(r2d.x, 1e-10);
        float lod = smoothstep(1.35, 0.28, dr * 4.6 * pxSize);
        if (lod > 0.005) {
          float stepPx = (abs(sqrt(r2) - 1.0246950766) / max(dr, 1.0)) / max(4.6 * pxSize, 1e-22);
          edge = max(edge, lod * (1.0 - smoothstep(0.18, 1.05, stepPx)));
        }
        trap = min(trap, r2);
        if (r2 >= 1.05) break;
        vec2 k = df_div(df_set(1.05), r2d);
        pX = df_mul(pX, k);
        pY = df_mul(pY, k);
        dr *= k.x;
      }
      float glow = clamp(exp(-trap * 2.8) * 0.50, 0.0, 0.70);
      return vec3(fract(trap * 0.62 + length(vec2(pX.x, pY.x)) * 0.14), edge, glow);
    }
  `,
  mandelbox: `
    vec2 dfBoxFold(vec2 a) {
      if (a.x > 1.0 || (a.x == 1.0 && a.y > 0.0)) return df_sub(df_set(2.0), a);
      if (a.x < -1.0 || (a.x == -1.0 && a.y < 0.0)) return df_sub(df_set(-2.0), a);
      return a;
    }
    vec3 evalWorld(vec2 pScreen, float pxSize) {
      vec2 p0X, p0Y;
      foldMicro(pScreen, 2.05, p0X, p0Y);
      vec2 pX = p0X, pY = p0Y;
      float dr = 1.0;
      float trap = 1e6;
      float axisTrap = 1e6;
      float wallEdge = 0.0;
      float escaped = 0.0;
      float iter = 0.0;
      vec2 negScale = df_set(-1.82);
      for (int i = 0; i < 84; i++) {
        if (float(i) >= uIterBudget) break;
        float wallBox = min(abs(abs(pX.x) - 1.0), abs(abs(pY.x) - 1.0));
        pX = dfBoxFold(pX);
        pY = dfBoxFold(pY);
        vec2 r2d = df_add(df_mul(pX, pX), df_mul(pY, pY));
        float r2 = r2d.x;
        float r = sqrt(max(r2, 1e-10));
        float wallBall = min(abs(r - 0.5), abs(r - 1.0));
        float lod = smoothstep(1.35, 0.28, dr * 8.2 * pxSize);
        if (lod > 0.005) {
          float stepPx = (min(wallBox, wallBall) / max(dr, 1.0)) / max(8.2 * pxSize, 1e-22);
          wallEdge = max(wallEdge, lod * (1.0 - smoothstep(0.18, 1.02, stepPx)));
        }
        if (r2 < 0.25) {
          pX = vec2(4.0 * pX.x, 4.0 * pX.y);
          pY = vec2(4.0 * pY.x, 4.0 * pY.y);
          dr *= 4.0;
        } else if (r2 < 1.0) {
          vec2 inv = df_div(df_set(1.0), r2d);
          pX = df_mul(pX, inv);
          pY = df_mul(pY, inv);
          dr *= inv.x;
        }
        pX = df_add(df_mul(pX, negScale), p0X);
        pY = df_add(df_mul(pY, negScale), p0Y);
        dr = dr * 1.82 + 1.0;
        trap = min(trap, r2);
        axisTrap = min(axisTrap, min(abs(pX.x), abs(pY.x)));
        if (pX.x * pX.x + pY.x * pY.x > 64.0) { escaped = 1.0; iter = float(i); break; }
      }
      if (escaped > 0.5) {
        float r = sqrt(pX.x * pX.x + pY.x * pY.x);
        float de = r / max(dr, 1.0);
        float dpx = de / max(8.2 * pxSize, 1e-22);
        float sm = iter + 1.0 - log(max(log(r) / log(8.0), 1e-6)) / log(1.82);
        float tail = clamp(uIterBudget - sm + 1.0, 0.0, 1.0);
        float edge = clamp(max(wallEdge * 0.72, tail * (1.0 - smoothstep(0.20, 1.15, dpx))), 0.0, 1.0);
        float glow = clamp(exp(-abs(trap - 0.34) * 9.0) * 0.42 + exp(-axisTrap * 12.0) * 0.25 + 0.20 * exp(-dpx * 0.35), 0.0, 0.78);
        return vec3(fract(sm * 0.075 + axisTrap * 0.14), edge, glow);
      }
      float glow = clamp(exp(-abs(trap - 0.34) * 9.0) * 0.46 + exp(-axisTrap * 12.0) * 0.26, 0.0, 0.74);
      return vec3(fract(trap * 0.48 + axisTrap * 0.18), wallEdge, glow);
    }
  `,
}

const BAKE_MAIN = `
  void main() {
    float aspect = uRes.x / max(uRes.y, 1.0);
    vec2 pScreen = vec2((vUv.x - 0.5) * aspect, vUv.y - 0.5);
    float pxSize = uScale / max(uCssH, 1.0);
    vec3 res = evalWorld(pScreen, pxSize);
    float a = 6.28318530718 * res.x;
    float dither = (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
    vec2 rg = clamp(vec2(cos(a), sin(a)) * 0.5 + 0.5 + dither, 0.0, 1.0);
    gl_FragColor = vec4(rg, clamp(res.y, 0.0, 0.96), clamp(res.z, 0.0, 0.88));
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

    float H = 6.28318530718 * uColorShift + 1.65 * pVec.x + 1.35 * pVec.y + 1.75 * edge + 0.55 * glow;
    float L;
    float rawC;
    if (uIsLight > 0.5) {
      float g = pow(max(glow, 0.0), 1.50);
      L = 0.968 - 0.052 * g - 0.220 * edge;
      rawC = 0.010 + 0.048 * g + 0.088 * edge;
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
  uCssH: WebGLUniformLocation | null
  uScale: WebGLUniformLocation | null
  uIterBudget: WebGLUniformLocation | null
  uCamUV: WebGLUniformLocation | null
  uTorus0: WebGLUniformLocation | null
  uTorusW0: WebGLUniformLocation | null
  uCenterX: WebGLUniformLocation | null
  uCenterY: WebGLUniformLocation | null
  uFoldRem: WebGLUniformLocation | null
  uFoldPar: WebGLUniformLocation | null
  uZero: WebGLUniformLocation | null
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
  private bakeCache32: Partial<Record<FractalId, BakeProgramEntry>> = {}
  private bakeCache64: Partial<Record<FractalId, BakeProgramEntry>> = {}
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

  private getBakeProgram(id: FractalId, useDf64: boolean): BakeProgramEntry | null {
    const cache = useDf64 ? this.bakeCache64 : this.bakeCache32
    const cached = cache[id]
    if (cached) return cached
    const gl = this.gl
    const body = useDf64 ? BAKE_BODIES_64[id] : BAKE_BODIES_32[id]
    if (!gl || !body) return null
    const prog = this.linkProgram(BAKE_COMMON + body + BAKE_MAIN)
    if (!prog) return null
    const entry: BakeProgramEntry = {
      prog,
      aPos: gl.getAttribLocation(prog, 'aPos'),
      uRes: gl.getUniformLocation(prog, 'uRes'),
      uCssH: gl.getUniformLocation(prog, 'uCssH'),
      uScale: gl.getUniformLocation(prog, 'uScale'),
      uIterBudget: gl.getUniformLocation(prog, 'uIterBudget'),
      uCamUV: gl.getUniformLocation(prog, 'uCamUV'),
      uTorus0: gl.getUniformLocation(prog, 'uTorus0'),
      uTorusW0: gl.getUniformLocation(prog, 'uTorusW0'),
      uCenterX: gl.getUniformLocation(prog, 'uCenterX'),
      uCenterY: gl.getUniformLocation(prog, 'uCenterY'),
      uFoldRem: gl.getUniformLocation(prog, 'uFoldRem'),
      uFoldPar: gl.getUniformLocation(prog, 'uFoldPar'),
      uZero: gl.getUniformLocation(prog, 'uZero'),
    }
    cache[id] = entry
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
    const cam = this.cameras[this.activeId]
    const dz = clampInteractiveDeltaZ(cam, deltaZ)
    if (!dz) return
    const h = Math.max(rect.height, 1)
    const px = (clientX - rect.left - rect.width * 0.5) / h
    const py = -(clientY - rect.top - rect.height * 0.5) / h
    zoomCameraAt(cam, px, py, dz)
    this.markDirty(true)
    this.emitTelemetry()
  }

  public zoomCenter(deltaZ: number) {
    const cam = this.cameras[this.activeId]
    const dz = clampInteractiveDeltaZ(cam, deltaZ)
    if (!dz) return
    if (this.reducedMotion) {
      zoomCameraAt(cam, 0, 0, dz)
      this.markDirty(true)
      this.emitTelemetry()
      return
    }
    const existing = this.zoomAnim ? this.zoomAnim.remaining : 0
    const clampedTotal = clampInteractiveDeltaZ(cam, existing + dz)
    if (clampedTotal) {
      this.zoomAnim = { px: 0, py: 0, remaining: clampedTotal }
    }
  }

  public animateZoomAt(clientX: number, clientY: number, rect: DOMRect, totalDeltaZ: number) {
    const cam = this.cameras[this.activeId]
    const dz = clampInteractiveDeltaZ(cam, totalDeltaZ)
    if (!dz) return
    if (this.reducedMotion) {
      this.zoomAtClient(clientX, clientY, rect, dz)
      return
    }
    const h = Math.max(rect.height, 1)
    const px = (clientX - rect.left - rect.width * 0.5) / h
    const py = -(clientY - rect.top - rect.height * 0.5) / h
    this.zoomAnim = { px, py, remaining: dz }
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

  private computeIterBudget(id: FractalId, zoomLog10: number): number {
    if (id === 'mandelbrot') return Math.min(156, 48 + 9.0 * zoomLog10)
    if (id === 'julia') return Math.min(136, 40 + 8.0 * zoomLog10)
    if (id === 'burning-ship') return Math.min(156, 48 + 9.5 * zoomLog10)
    if (id === 'newton') return Math.min(62, 28 + 3.0 * zoomLog10)
    if (id === 'apollonian') return 56
    return Math.min(80, 22 + 5.0 * zoomLog10)
  }

  private bakeField() {
    const gl = this.gl
    if (!gl || !this.quadBuf || !this.fbo) return
    const rect = this.canvas.getBoundingClientRect()
    const cssW = Math.max(rect.width, this.canvas.clientWidth, 2)
    const cssH = Math.max(rect.height, this.canvas.clientHeight, 2)

    const cam = this.cameras[this.activeId]
    const def = FRACTAL_DEF_MAP[this.activeId]
    const zTotal = cam.level + cam.frac
    const worldScale = Math.pow(3, -zTotal)
    const zoomLog10 = Math.max(0, zTotal * LOG10_3)
    const useDf64 = worldScale < DEEP_PRECISION_SCALE

    const isMobile = (typeof window !== 'undefined' && window.innerWidth < 640) || ('ontouchstart' in window)
    const devDpr = (typeof window !== 'undefined' ? window.devicePixelRatio : 1) || 1
    const fullDpr = Math.min(devDpr, isMobile ? 1.75 : 2.0)
    const targetDpr = this.isMoving && (isMobile || useDf64)
      ? Math.min(devDpr, isMobile ? 1.0 : 1.35) * this.adaptiveScale
      : fullDpr

    const w = Math.max(2, Math.round(cssW * targetDpr))
    const h = Math.max(2, Math.round(cssH * targetDpr))
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w
      this.canvas.height = h
    }
    this.ensureFboSize(w, h)

    const entry = this.getBakeProgram(this.activeId, useDf64)
    if (!entry) return
    const t0 = performance.now()
    const iterBudget = this.computeIterBudget(this.activeId, zoomLog10)

    let torus0: [number, number, number, number] = [1, 0, 1, 0]
    let torusW0: [number, number, number] = [0, 0, 4.35]
    let centerX: [number, number] = [0, 0]
    let centerY: [number, number] = [0, 0]
    let foldRem: [number, number] = [0, 0]
    let foldPar: [number, number] = [-1, -1]

    if (this.activeId === 'apollonian' || this.activeId === 'mandelbox') {
      const fx = foldAnchor(cam.u, def.span)
      const fy = foldAnchor(cam.v, def.span)
      centerX = splitDf64(fx.p)
      centerY = splitDf64(fy.p)
      foldRem = [fx.rem, fy.rem]
      foldPar = [fx.par, fy.par]
    } else {
      const th0 = TAU * cam.u
      const ps0 = TAU * cam.v
      const ct0 = Math.cos(th0)
      const st0 = Math.sin(th0)
      const cp0 = Math.cos(ps0)
      const sp0 = Math.sin(ps0)
      const d0 = ct0 + cp0 + 2.35
      const wx0 = st0 / d0
      const wy0 = sp0 / d0
      const signY = this.activeId === 'burning-ship' ? -1 : 1
      torus0 = [ct0, st0, cp0, sp0]
      torusW0 = [wx0, wy0, d0]
      centerX = splitDf64(def.focalX + def.span * wx0)
      centerY = splitDf64(def.focalY + signY * def.span * wy0)
    }

    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo)
    gl.viewport(0, 0, w, h)
    gl.useProgram(entry.prog)
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadBuf)
    gl.enableVertexAttribArray(entry.aPos)
    gl.vertexAttribPointer(entry.aPos, 2, gl.FLOAT, false, 0, 0)

    gl.uniform2f(entry.uRes, w, h)
    gl.uniform1f(entry.uCssH, cssH)
    gl.uniform1f(entry.uScale, worldScale)
    gl.uniform1f(entry.uIterBudget, iterBudget)
    gl.uniform2f(entry.uCamUV, cam.u, cam.v)
    gl.uniform4f(entry.uTorus0, torus0[0], torus0[1], torus0[2], torus0[3])
    gl.uniform3f(entry.uTorusW0, torusW0[0], torusW0[1], torusW0[2])
    gl.uniform2f(entry.uCenterX, centerX[0], centerX[1])
    gl.uniform2f(entry.uCenterY, centerY[0], centerY[1])
    gl.uniform2f(entry.uFoldRem, foldRem[0], foldRem[1])
    gl.uniform2f(entry.uFoldPar, foldPar[0], foldPar[1])
    gl.uniform1f(entry.uZero, 0.0)

    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)

    const dtMs = performance.now() - t0
    if (this.isMoving && (isMobile || useDf64)) {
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
        const cam = this.cameras[this.activeId]
        const step = this.zoomAnim.remaining * Math.min(1, dt * 11)
        if (Math.abs(this.zoomAnim.remaining) < 0.008) {
          const dz = clampInteractiveDeltaZ(cam, this.zoomAnim.remaining)
          if (dz) zoomCameraAt(cam, this.zoomAnim.px, this.zoomAnim.py, dz)
          this.zoomAnim = null
        } else {
          const dz = clampInteractiveDeltaZ(cam, step)
          if (dz) {
            zoomCameraAt(cam, this.zoomAnim.px, this.zoomAnim.py, dz)
            this.zoomAnim.remaining -= dz
          } else {
            this.zoomAnim = null
          }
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
      for (const entry of Object.values(this.bakeCache32)) {
        if (entry) gl.deleteProgram(entry.prog)
      }
      for (const entry of Object.values(this.bakeCache64)) {
        if (entry) gl.deleteProgram(entry.prog)
      }
    }
  }
}
