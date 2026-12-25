import { isSoftwareRenderer } from '../../theme/render-capability.ts'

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
  initScale: number
}

export const FRACTAL_DEFS: readonly FractalDef[] = [
  {
    id: 'mandelbrot',
    name: '曼德博集',
    en: 'Mandelbrot Set',
    formula: 'z_{n+1} = z_n^2 + c',
    initX: -0.06935,
    initY: 0.09765,
    initScale: 0.018,
  },
  {
    id: 'julia',
    name: '朱利亚集',
    en: 'Julia Set',
    formula: 'z_{n+1} = z_n^2 + c + k / z_n',
    initX: -0.06,
    initY: 0.04,
    initScale: 0.92,
  },
  {
    id: 'burning-ship',
    name: '燃烧船分形',
    en: 'Burning Ship',
    formula: 'z_{n+1} = (x_n^2 - y_n^2 + c_x) + i(2|x_n y_n| + c_y)',
    initX: -0.04,
    initY: -0.06,
    initScale: 0.88,
  },
  {
    id: 'newton',
    name: '牛顿分形',
    en: 'Newton Fractal',
    formula: 'z_{n+1} = z_n - (z_n^4 - 1)/(4 z_n^3)',
    initX: 0.028,
    initY: 0.019,
    initScale: 1.25,
  },
  {
    id: 'apollonian',
    name: '阿波罗尼斯垫片',
    en: 'Apollonian Gasket',
    formula: 'p ← max(1.30/|p|^2, 1) (2 clamp(p, -1, 1) - p)',
    initX: 0.46,
    initY: 0.38,
    initScale: 1.15,
  },
  {
    id: 'mandelbox',
    name: '曼德盒',
    en: 'Mandelbox',
    formula: 'p ← -1.82 · ballFold(boxFold(p)) + p_0',
    initX: 0.22,
    initY: 0.18,
    initScale: 0.95,
  },
]

export const FRACTAL_DEF_MAP: Record<FractalId, FractalDef> = Object.fromEntries(
  FRACTAL_DEFS.map(def => [def.id, def]),
) as Record<FractalId, FractalDef>

const TAU = Math.PI * 2
const BAIL_R = Math.exp(TAU)
const BAIL_R2 = BAIL_R * BAIL_R
const SQRT13 = Math.sqrt(13)
const LOG10_SQRT13 = 0.5 * Math.log10(13)
const INIT_CHART_SCALE = 1.55
const MAX_MACRO_CHART_SCALE = 1.65
const MAX_BAKE_GENS = 5

const HOME_POCKETS: Record<FractalId, { wx: number; wy: number; r: number }> = {
  mandelbrot: { wx: 0.35, wy: 0.0, r: 0.16 },
  julia: { wx: -0.19, wy: 0.22, r: 0.16 },
  'burning-ship': { wx: -0.09, wy: -0.21, r: 0.075 },
  newton: { wx: 1.0 / 1.35, wy: 0.0, r: 0.055 },
  apollonian: { wx: 0.0, wy: 0.0, r: 0.16 },
  mandelbox: { wx: 0.90, wy: 0.90, r: 0.06 },
}

export interface PeelFrame {
  parentX: number
  parentY: number
  childX: number
  childY: number
  invPeelM: [number, number, number, number]
  unpeelScale: number
  emergency: boolean
}

export interface FractalCamera {
  fractalId: FractalId
  level: number
  frac: number
  digitsX: Map<number, number>
  digitsY: Map<number, number>
  initX: number
  initY: number
  chartX: number
  chartY: number
  // 2x2 conformal chart Jacobian D(chart)/D(pScreen): [j00, j01, j10, j11]
  chartJ: [number, number, number, number]
  genOffset: number
  peelStack: PeelFrame[]
}

function clamp(x: number, a: number, b: number): number {
  return x < a ? a : x > b ? b : x
}

function fract(x: number): number {
  return x - Math.floor(x)
}

function smoothstep(e0: number, e1: number, x: number): number {
  const t = clamp((x - e0) / (e1 - e0), 0, 1)
  return t * t * (3 - 2 * t)
}

export function fastSrgbGamma(x: number): number {
  const c = clamp(x, 0, 1)
  const s = Math.sqrt(c)
  const q = Math.sqrt(s)
  return (0.0159854 * q + 1.5737423 * s + 3.0876415 * (q * s)) / (1.0 + 3.4289003 * q + 0.2485992 * s)
}

export function fastGlow135(glow: number): number {
  const g0 = Math.max(glow, 0)
  const gs = Math.sqrt(g0)
  const gq = Math.sqrt(gs)
  return (g0 * (0.3834582 * gq + 1.1664578 * gs)) / (1.0 + 0.55 * gq)
}

// Period-4 symmetric triangle wave equal to identity on [-1, 1]
function tri(u: number): number {
  return 1.0 - 4.0 * Math.abs(fract((u + 1.0) * 0.25) - 0.5)
}

function triDeriv(u: number): number {
  return fract((u + 1.0) * 0.25) < 0.5 ? 1.0 : -1.0
}

function fold01(t: number): number {
  return 1.0 - 2.0 * Math.abs(2.0 * fract(t) - 1.0)
}

function fold01Deriv(t: number): number {
  return fract(t) < 0.5 ? 4.0 : -4.0
}

function wrapMod4(u: number): number {
  const m = u - 4.0 * Math.floor((u + 2.0) * 0.25)
  return clamp(m, -2.0, 2.0)
}

function wrapSigned4(d: number): number {
  return d - 4.0 * Math.round(d * 0.25)
}

function invMat2(m: readonly [number, number, number, number]): [number, number, number, number] | null {
  const det = m[0] * m[3] - m[1] * m[2]
  if (!Number.isFinite(det) || Math.abs(det) < 1e-30) return null
  const inv = 1 / det
  return [m[3] * inv, -m[1] * inv, -m[2] * inv, m[0] * inv]
}

function splitDf64(val: number): [number, number] {
  const hi = Math.fround(val)
  const lo = Math.fround(val - hi)
  return [hi, lo]
}

function chartScaleOf(J: readonly [number, number, number, number]): number {
  return Math.hypot(J[0], J[2])
}

function mulMat2(
  a: readonly [number, number, number, number],
  b: readonly [number, number, number, number],
): [number, number, number, number] {
  return [
    a[0] * b[0] + a[1] * b[2],
    a[0] * b[1] + a[1] * b[3],
    a[2] * b[0] + a[3] * b[2],
    a[2] * b[1] + a[3] * b[3],
  ]
}

// Balanced Base-3 mantissa tracking kept for telemetry compatibility
function addScaledBalanced(digits: Map<number, number>, baseLevel: number, delta: number) {
  if (!delta || !Number.isFinite(delta)) return
  const sign = delta < 0 ? -1 : 1
  const rem = Math.abs(delta)
  const topOffset = Math.max(0, Math.floor(Math.log(rem) / Math.log(SQRT13)) + 1)
  let val = rem * Math.pow(SQRT13, -topOffset)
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
  return fract(acc)
}

interface CpuStepResult {
  branch: string
  dpx: number
  resX: number
  resY: number
  nextWx: number
  nextWy: number
  childScale: number
  outEdge: number
  outOpen: number
  J: [number, number, number, number]
}

const VIEWPORT_SAMPLES: readonly [number, number][] = [
  [0, 0],
  [-1.08, -0.56], [0, -0.56], [1.08, -0.56],
  [-1.08, 0], [1.08, 0],
  [-1.08, 0.56], [0, 0.56], [1.08, 0.56],
  [-0.54, -0.28], [0.54, -0.28], [-0.54, 0.28], [0.54, 0.28],
]

function stepOneGenCpu(id: FractalId, wx: number, wy: number, wPx: number): CpuStepResult {
  const hp = HOME_POCKETS[id]

  if (id === 'mandelbrot') {
    const span = 1.35
    const cPx = span * wPx
    const cx = -0.65 + span * wx
    const cy = span * wy
    let zx = 0, zy = 0, dzx = 0, dzy = 0, zOldX = 1e9, zOldY = 1e9
    let pCheck = 8, pCnt = 0, trap = 1e6, ringTrap = 1e6, escaped = false, iter = 0
    for (let i = 0; i < 220; i++) {
      const ndx = 2 * (zx * dzx - zy * dzy) + 1
      const ndy = 2 * (zx * dzy + zy * dzx)
      dzx = ndx
      dzy = ndy
      const nzx = zx * zx - zy * zy + cx
      const nzy = 2 * zx * zy + cy
      zx = nzx
      zy = nzy
      trap = Math.min(trap, Math.min(Math.abs(zx), Math.abs(zy)))
      const r2i = zx * zx + zy * zy
      ringTrap = Math.min(ringTrap, Math.abs(r2i - 0.35))
      if (r2i > BAIL_R2) {
        escaped = true
        iter = i
        break
      }
      if (i >= 8) {
        const zdx = zx - zOldX
        const zdy = zy - zOldY
        if (zdx * zdx + zdy * zdy < 1e-9) break
        pCnt++
        if (pCnt >= pCheck) {
          zOldX = zx
          zOldY = zy
          pCnt = 0
          if (pCheck < 64) pCheck *= 2
        }
      }
    }
    const relief = clamp(Math.exp(-ringTrap * 6.5) * 0.60 + Math.exp(-trap * 14.0) * 0.45, 0, 1)
    if (!escaped) {
      const inner = Math.exp(-trap * 7.5)
      const u = (wx - hp.wx) / hp.r
      const v = (wy - hp.wy) / hp.r
      const su = triDeriv(u)
      const sv = triDeriv(v)
      return {
        branch: `int:${su}:${sv}`,
        dpx: 1e6,
        resX: fract(0.68 + inner * 0.20),
        resY: 0.10 + 0.24 * inner,
        nextWx: tri(u),
        nextWy: tri(v),
        childScale: 6.25,
        outEdge: 0,
        outOpen: 1,
        J: [su / hp.r, 0, 0, sv / hp.r],
      }
    }
    const r2 = zx * zx + zy * zy
    const r = Math.sqrt(Math.max(r2, 1.0001))
    const dLen = Math.max(Math.hypot(dzx, dzy), 1e-28)
    const de = (0.5 * r * Math.log(Math.max(r, 1.0001))) / dLen
    const dpx = de / Math.max(cPx, 1e-28)
    const sm = iter + 1.0 - Math.log(Math.max(Math.log(r) / TAU, 1e-6)) / Math.log(2.0)
    const bBlend = smoothstep(217.5, 219.8, sm)
    const inner = Math.exp(-trap * 7.5)
    const outEdge = (1.0 - bBlend) * (1.0 - smoothstep(0.05, 0.92, dpx))
    const u = clamp(Math.log(Math.max(r, 1.0001)) / TAU - 1.0, 0.0, 1.0)
    const v = fract((r2 > 1e-12 ? Math.atan2(zy, zx) : 0.0) / TAU)
    const bandMask = smoothstep(0.0, 0.09, Math.min(u, 1.0 - u))
    const outOpen = (1.0 - bBlend) * (smoothstep(18.0, 56.0, dpx) * bandMask) + bBlend
    const extPhase = fract(sm * 0.036 + relief * 0.10)
    const extGlow = clamp(0.32 * relief * Math.exp(-dpx * 0.04) + 0.34 * Math.exp(-trap * 9.0) + 0.36 * Math.exp(-dpx * 0.18), 0.0, 0.86)
    const kFactor = span / (TAU * r2)
    const ax = (dzx * zx + dzy * zy) * kFactor
    const ay = (dzy * zx - dzx * zy) * kFactor
    const fu = fold01Deriv(u)
    const fv = fold01Deriv(v)
    return {
      branch: bBlend > 0 ? 'blend' : `ext:${iter}:${fu}:${fv}`,
      dpx,
      resX: extPhase * (1.0 - bBlend) + fract(0.68 + inner * 0.20) * bBlend,
      resY: extGlow * (1.0 - bBlend) + (0.10 + 0.24 * inner) * bBlend,
      nextWx: fold01(u) * (1.0 - bBlend) + tri((wx - hp.wx) / hp.r) * bBlend,
      nextWy: fold01(v) * (1.0 - bBlend) + tri((wy - hp.wy) / hp.r) * bBlend,
      childScale: ((4.0 * span * (dLen / r)) / TAU) * (1.0 - bBlend) + 6.25 * bBlend,
      outEdge,
      outOpen,
      J: [fu * ax, -fu * ay, fv * ay, fv * ax],
    }
  }

  if (id === 'julia') {
    const span = 1.45
    const zPx = span * wPx
    const cJx = -0.24, cJy = 0.655, kx = 0.046, ky = 0.019
    let zx = span * wx, zy = span * wy, dzx = 1, dzy = 0, zOldX = 1e9, zOldY = 1e9
    let pCheck = 8, pCnt = 0, poleTrap = 1e6, eyeTrap = 1e6, escaped = false, iter = 0
    for (let i = 0; i < 140; i++) {
      const r2 = Math.max(zx * zx + zy * zy, 1e-10)
      const invx = zx / r2
      const invy = -zy / r2
      const inv2x = invx * invx - invy * invy
      const inv2y = 2 * invx * invy
      const dfx = 2 * zx - (kx * inv2x - ky * inv2y)
      const dfy = 2 * zy - (kx * inv2y + ky * inv2x)
      const ndzx = dfx * dzx - dfy * dzy
      const ndzy = dfx * dzy + dfy * dzx
      dzx = ndzx
      dzy = ndzy
      const nzx = zx * zx - zy * zy + cJx + (kx * invx - ky * invy)
      const nzy = 2 * zx * zy + cJy + (kx * invy + ky * invx)
      zx = nzx
      zy = nzy
      const lz = Math.hypot(zx, zy)
      poleTrap = Math.min(poleTrap, lz)
      eyeTrap = Math.min(eyeTrap, Math.abs(lz - 0.52))
      if (zx * zx + zy * zy > BAIL_R2) {
        escaped = true
        iter = i
        break
      }
      if (i >= 8) {
        const zdx = zx - zOldX
        const zdy = zy - zOldY
        if (zdx * zdx + zdy * zdy < 1e-9) break
        pCnt++
        if (pCnt >= pCheck) {
          zOldX = zx
          zOldY = zy
          pCnt = 0
          if (pCheck < 64) pCheck *= 2
        }
      }
    }
    const iris = Math.exp(-eyeTrap * 12.0)
    if (!escaped) {
      const u = (wx - hp.wx) / hp.r
      const v = (wy - hp.wy) / hp.r
      const su = triDeriv(u)
      const sv = triDeriv(v)
      return {
        branch: `int:${su}:${sv}`,
        dpx: 1e6,
        resX: fract(0.18 + iris * 0.42),
        resY: 0.10 + 0.30 * iris,
        nextWx: tri(u),
        nextWy: tri(v),
        childScale: 6.25,
        outEdge: 0,
        outOpen: 1,
        J: [su / hp.r, 0, 0, sv / hp.r],
      }
    }
    const r2 = zx * zx + zy * zy
    const r = Math.sqrt(Math.max(r2, 1.0001))
    const dLen = Math.max(Math.hypot(dzx, dzy), 1e-28)
    const de = (0.5 * r * Math.log(Math.max(r, 1.0001))) / dLen
    const dpx = de / Math.max(zPx, 1e-28)
    const sm = iter + 1.0 - Math.log(Math.max(Math.log(r) / TAU, 1e-6)) / Math.log(2.0)
    const bBlend = smoothstep(137.5, 139.8, sm)
    const outEdge = (1.0 - bBlend) * (1.0 - smoothstep(0.05, 0.90, dpx))
    const u = clamp(Math.log(Math.max(r, 1.0001)) / TAU - 1.0, 0.0, 1.0)
    const v = fract((r2 > 1e-12 ? Math.atan2(zy, zx) : 0.0) / TAU)
    const bandMask = smoothstep(0.0, 0.09, Math.min(u, 1.0 - u))
    const outOpen = (1.0 - bBlend) * (smoothstep(18.0, 56.0, dpx) * bandMask) + bBlend
    const extGlow = clamp(Math.exp(-poleTrap * 8.0) * 0.40 + Math.exp(-eyeTrap * 12.0) * 0.32 + 0.30 * Math.exp(-dpx * 0.18), 0.0, 0.82)
    const extPhase = fract(sm * 0.048 + extGlow * 0.22)
    const kFactor = span / (TAU * r2)
    const ax = (dzx * zx + dzy * zy) * kFactor
    const ay = (dzy * zx - dzx * zy) * kFactor
    const fu = fold01Deriv(u)
    const fv = fold01Deriv(v)
    return {
      branch: bBlend > 0 ? 'blend' : `ext:${iter}:${fu}:${fv}`,
      dpx,
      resX: extPhase * (1.0 - bBlend) + fract(0.18 + iris * 0.42) * bBlend,
      resY: extGlow * (1.0 - bBlend) + (0.10 + 0.30 * iris) * bBlend,
      nextWx: fold01(u) * (1.0 - bBlend) + tri((wx - hp.wx) / hp.r) * bBlend,
      nextWy: fold01(v) * (1.0 - bBlend) + tri((wy - hp.wy) / hp.r) * bBlend,
      childScale: ((4.0 * span * (dLen / r)) / TAU) * (1.0 - bBlend) + 6.25 * bBlend,
      outEdge,
      outOpen,
      J: [fu * ax, -fu * ay, fv * ay, fv * ax],
    }
  }

  if (id === 'burning-ship') {
    const span = 0.088
    const cPx = span * wPx
    const cx = -1.758 + span * wx
    const cy = -0.028 - span * wy
    let zx = 0, zy = 0, j00 = 0, j01 = 0, j10 = 0, j11 = 0, zOldX = 1e9, zOldY = 1e9
    let pCheck = 8, pCnt = 0, foldGlow = 0, minAxis = 1e6, creaseEdge = 0, escaped = false, iter = 0
    for (let i = 0; i < 160; i++) {
      const sxy = zx * zy >= 0 ? 1 : -1
      const nj00 = 2 * (zx * j00 - zy * j10) + span
      const nj01 = 2 * (zx * j01 - zy * j11)
      const nj10 = 2 * sxy * (zy * j00 + zx * j10)
      const nj11 = 2 * sxy * (zy * j01 + zx * j11) - span
      j00 = nj00
      j01 = nj01
      j10 = nj10
      j11 = nj11
      const ma = Math.min(Math.abs(zx), Math.abs(zy))
      const dLen = Math.max(Math.hypot(j00, j10) / span, 1.0)
      if (i >= 2) {
        minAxis = Math.min(minAxis, ma)
        foldGlow += Math.exp(-14.0 * ma)
        const lod = smoothstep(0.08, 0.02, dLen * cPx)
        if (lod > 0.005) {
          const cpx = (ma / dLen) / Math.max(cPx, 1e-28)
          creaseEdge = Math.max(creaseEdge, 0.42 * lod * (1.0 - smoothstep(0.08, 0.78, cpx)))
        }
      }
      const nzx = zx * zx - zy * zy + cx
      const nzy = 2 * Math.abs(zx * zy) + cy
      zx = nzx
      zy = nzy
      if (zx * zx + zy * zy > BAIL_R2) {
        escaped = true
        iter = i
        break
      }
      if (i >= 8) {
        const zdx = zx - zOldX
        const zdy = zy - zOldY
        if (zdx * zdx + zdy * zdy < 1e-9) break
        pCnt++
        if (pCnt >= pCheck) {
          zOldX = zx
          zOldY = zy
          pCnt = 0
          if (pCheck < 64) pCheck *= 2
        }
      }
    }
    const sky = clamp(foldGlow * 0.036, 0, 0.62)
    const hull = Math.exp(-minAxis * 20.0)
    if (!escaped) {
      const u = (wx - hp.wx) / hp.r
      const v = (wy - hp.wy) / hp.r
      const su = triDeriv(u)
      const sv = triDeriv(v)
      return {
        branch: `int:${su}:${sv}`,
        dpx: 1e6,
        resX: fract(0.08 + hull * 0.25),
        resY: 0.10 + hull * 0.28,
        nextWx: tri(u),
        nextWy: tri(v),
        childScale: 13.333333,
        outEdge: 0,
        outOpen: 1,
        J: [su / hp.r, 0, 0, sv / hp.r],
      }
    }
    const r2 = zx * zx + zy * zy
    const r = Math.sqrt(Math.max(r2, 1.0001))
    const dLen = Math.max(Math.hypot(j00, j10) / span, 1e-28)
    const de = (0.5 * r * Math.log(Math.max(r, 1.0001))) / dLen
    const dpx = de / Math.max(cPx, 1e-28)
    const sm = iter + 1.0 - Math.log(Math.max(Math.log(r) / TAU, 1e-6)) / Math.log(2.0)
    const bBlend = smoothstep(157.5, 159.8, sm)
    const hullLine = (1.0 - bBlend) * (1.0 - smoothstep(0.05, 0.90, dpx))
    const outEdge = clamp(Math.max(hullLine, creaseEdge * (1.0 - bBlend)), 0, 1)
    const lr = Math.log(Math.max(r, 1.0001)) / Math.PI
    const u = fract(lr)
    const v = fract((r2 > 1e-12 ? Math.atan2(zy, zx) : 0.0) / Math.PI)
    const bandMask = smoothstep(0.0, 0.09, Math.min(u, 1.0 - u))
    const outOpen = (1.0 - bBlend) * (smoothstep(18.0, 56.0, dpx) * (1.0 - creaseEdge) * bandMask) + bBlend
    const extPhase = fract(sm * 0.052 + sky * 0.15)
    const extGlow = clamp(sky + 0.30 * Math.exp(-dpx * 0.18), 0, 0.80)
    const invPiR2 = 1 / (Math.PI * r2)
    const ux = (zx * j00 + zy * j10) * invPiR2
    const uy = (zx * j01 + zy * j11) * invPiR2
    const vx = (-zy * j00 + zx * j10) * invPiR2
    const vy = (-zy * j01 + zx * j11) * invPiR2
    const fu = fold01Deriv(u)
    const fv = fold01Deriv(v)
    return {
      branch: bBlend > 0 ? 'blend' : `ext:${iter}:${Math.floor(lr)}:${fu}:${fv}`,
      dpx: creaseEdge > 0.05 ? 0 : dpx,
      resX: extPhase * (1.0 - bBlend) + fract(0.08 + hull * 0.25) * bBlend,
      resY: extGlow * (1.0 - bBlend) + (0.10 + hull * 0.28) * bBlend,
      nextWx: fold01(u) * (1.0 - bBlend) + tri((wx - hp.wx) / hp.r) * bBlend,
      nextWy: fold01(v) * (1.0 - bBlend) + tri((wy - hp.wy) / hp.r) * bBlend,
      childScale: ((4.0 * span * (dLen / r)) / Math.PI) * (1.0 - bBlend) + 13.333333 * bBlend,
      outEdge,
      outOpen,
      J: [fu * ux, fu * uy, fv * vx, fv * vy],
    }
  }

  if (id === 'newton') {
    const span = 1.35
    const zPx = span * wPx
    const z0x = span * wx
    const z0y = span * wy
    const roots = [[1, 0], [0, 1], [-1, 0], [0, -1]]
    let nearM = 0
    let minD0 = 1e6
    for (let m = 0; m < 4; m++) {
      const d = Math.hypot(z0x - roots[m][0], z0y - roots[m][1])
      if (d < minD0) {
        minD0 = d
        nearM = m
      }
    }
    if (minD0 <= 0.11) {
      const u = (wx - roots[nearM][0] / span) / hp.r
      const v = (wy - roots[nearM][1] / span) / hp.r
      const su = triDeriv(u)
      const sv = triDeriv(v)
      return {
        branch: `root:${nearM}:${su}:${sv}`,
        dpx: (0.11 - minD0) / Math.max(zPx, 1e-28),
        resX: fract(nearM * 0.25 + 0.10),
        resY: 0.16,
        nextWx: tri(u),
        nextWy: tri(v),
        childScale: 18.181818,
        outEdge: 0,
        outOpen: smoothstep(0.11, 0.075, minD0),
        J: [su / hp.r, 0, 0, sv / hp.r],
      }
    }
    let zx = z0x, zy = z0y, dzx = 1, dzy = 0, crossTrap = 1e6, hitRoot = -1, iter = 0
    const convEps = 0.00124497
    const convEps2 = convEps * convEps
    for (let i = 0; i < 56; i++) {
      for (let m = 0; m < 4; m++) {
        const dx = zx - roots[m][0]
        const dy = zy - roots[m][1]
        if (dx * dx + dy * dy < convEps2) {
          hitRoot = m
          iter = i
          break
        }
      }
      if (hitRoot >= 0) break
      const z2x = zx * zx - zy * zy
      const z2y = 2 * zx * zy
      const z3x = z2x * zx - z2y * zy
      const z3y = z2x * zy + z2y * zx
      const z4x = z2x * z2x - z2y * z2y
      const z4y = 2 * z2x * z2y
      const invD = Math.max(z4x * z4x + z4y * z4y, 1e-18)
      const dfx = 0.75 * (1 - z4x / invD)
      const dfy = 0.75 * (z4y / invD)
      const ndzx = dfx * dzx - dfy * dzy
      const ndzy = dfx * dzy + dfy * dzx
      dzx = ndzx
      dzy = ndzy
      const numX = 3 * z4x + 1
      const numY = 3 * z4y
      const denX = 4 * z3x
      const denY = 4 * z3y
      const dd = Math.max(denX * denX + denY * denY, 1e-18)
      zx = (numX * denX + numY * denY) / dd
      zy = (numY * denX - numX * denY) / dd
      crossTrap = Math.min(crossTrap, Math.min(Math.abs(zx), Math.abs(zy)))
    }
    if (hitRoot < 0) {
      return {
        branch: 'fail',
        dpx: 0,
        resX: 0.5,
        resY: 0.48,
        nextWx: 0,
        nextWy: 0,
        childScale: 1,
        outEdge: 0.92,
        outOpen: 0,
        J: [1, 0, 0, 1],
      }
    }
    const rx = roots[hitRoot][0], ry = roots[hitRoot][1]
    const dx = zx - rx, dy = zy - ry
    const dist2 = Math.max(dx * dx + dy * dy, 1e-36)
    const dist = Math.sqrt(dist2)
    const rStar = 2.0 / (3.0 * dist)
    const dLen = Math.max(Math.hypot(dzx, dzy), 1e-28)
    const de = iter < 0.5 ? 0.55 : (0.5 * dist * Math.log(Math.max(rStar, 1.0001))) / dLen
    const dpx = Math.min(de / Math.max(zPx, 1e-28), Math.max(0, minD0 - 0.11) / Math.max(zPx, 1e-28))
    const collar = smoothstep(0.11, 0.28, minD0)
    const sm = iter + 1.0 - Math.log(Math.max(Math.log(Math.max(rStar, 1.0001)) / TAU, 1e-6)) / Math.log(2.0)
    const lr = Math.log(Math.max(rStar, 1.0001)) / TAU
    const u = fract(lr)
    const bandMask = smoothstep(0.0, 0.09, Math.min(u, 1.0 - u))
    const petalRib = collar * 0.22 * Math.exp(-Math.pow((fract(sm * 0.5) - 0.5) * 5.5, 2.0)) * smoothstep(2.0, 12.0, dpx)
    const outEdge = collar * clamp(Math.max(1.0 - smoothstep(0.05, 0.92, dpx), petalRib), 0, 1)
    const outOpen = smoothstep(8.0, 26.0, dpx) * collar * bandMask
    const extGlow = clamp(Math.exp(-crossTrap * 10.0) * 0.30 + Math.exp(-dpx * 0.20) * 0.28, 0, 0.72)
    const v = fract((hitRoot * 1.57079632679 - (dist2 > 1e-18 ? Math.atan2(dy, dx) : 0.0)) / TAU)
    const kFactor = -span / (TAU * dist2)
    const ax = (dzx * dx + dzy * dy) * kFactor
    const ay = (dzy * dx - dzx * dy) * kFactor
    const fu = fold01Deriv(u)
    const fv = fold01Deriv(v)
    return {
      branch: `ext:${hitRoot}:${iter}:${Math.floor(lr)}:${fu}:${fv}`,
      dpx,
      resX: fract(hitRoot * 0.25 + (0.10 * (1.0 - collar) + (fract(sm * 0.042) * 0.35 + 0.10) * collar)),
      resY: 0.16 * (1.0 - collar) + extGlow * collar,
      nextWx: fold01(u),
      nextWy: fold01(v),
      childScale: (4.0 * span * (dLen / dist)) / TAU,
      outEdge,
      outOpen,
      J: [fu * ax, -fu * ay, fv * ay, fv * ax],
    }
  }

  if (id === 'apollonian') {
    let px = tri(wx + 1.0)
    let py = tri(wy + 1.0)
    let m00 = triDeriv(wx + 1.0), m01 = 0, m10 = 0, m11 = triDeriv(wy + 1.0)
    let dr = 1.0
    let trap = 1e6
    let edge = 0.0
    let hitCrease = false
    for (let i = 0; i < 24; i++) {
      const fx = Math.abs(px) > 1.0 ? -1.0 : 1.0
      const fy = Math.abs(py) > 1.0 ? -1.0 : 1.0
      if (Math.abs(Math.abs(px) - 1.0) < 12 * dr * wPx || Math.abs(Math.abs(py) - 1.0) < 12 * dr * wPx) {
        hitCrease = true
      }
      px = 2 * clamp(px, -1, 1) - px
      py = 2 * clamp(py, -1, 1) - py
      m00 *= fx
      m01 *= fx
      m10 *= fy
      m11 *= fy
      const r2 = Math.max(px * px + py * py, 1e-12)
      const r = Math.sqrt(r2)
      const lod = smoothstep(0.08, 0.015, dr * wPx)
      const stepPx = Math.abs(r - 1.140175425) / Math.max(dr * wPx, 1e-24)
      if (lod > 0.002) {
        edge = Math.max(edge, lod * (1.0 - smoothstep(0.05, 0.90, stepPx)))
      }
      trap = Math.min(trap, r2)
      if (r2 >= 1.30) {
        const rimDpx = (r - 1.140175425) / Math.max(dr * wPx, 1e-24)
        const qx = tri(px - 1.0)
        const qy = tri(py - 1.0)
        const sqx = triDeriv(px - 1.0)
        const sqy = triDeriv(py - 1.0)
        const u = qx / hp.r
        const v = qy / hp.r
        const du = (triDeriv(u) / hp.r) * sqx
        const dv = (triDeriv(v) / hp.r) * sqy
        return {
          branch: `ap:${i}:${du > 0 ? 1 : -1}:${dv > 0 ? 1 : -1}`,
          dpx: hitCrease ? 0 : rimDpx,
          resX: fract(trap * 0.55 + i * 0.13),
          resY: clamp(Math.exp(-trap * 2.0) * 0.44, 0, 0.66),
          nextWx: tri(u),
          nextWy: tri(v),
          childScale: dr * 6.25,
          outEdge: edge,
          outOpen: smoothstep(6.0, 20.0, rimDpx) * (1.0 - edge),
          J: [du * m00, du * m01, dv * m10, dv * m11],
        }
      }
      const k = 1.30 / r2
      const nx = px / r
      const ny = py / r
      const r00 = 1 - 2 * nx * nx
      const r01 = -2 * nx * ny
      const r11 = 1 - 2 * ny * ny
      const nm00 = k * (r00 * m00 + r01 * m10)
      const nm01 = k * (r00 * m01 + r01 * m11)
      const nm10 = k * (r01 * m00 + r11 * m10)
      const nm11 = k * (r01 * m01 + r11 * m11)
      m00 = nm00
      m01 = nm01
      m10 = nm10
      m11 = nm11
      px *= k
      py *= k
      dr *= k
    }
    return {
      branch: 'fail',
      dpx: 0,
      resX: 0,
      resY: 0,
      nextWx: 0,
      nextWy: 0,
      childScale: 1,
      outEdge: 1,
      outOpen: 0,
      J: [1, 0, 0, 1],
    }
  }

  // mandelbox
  const scaleP0 = 2.45
  const p0x = scaleP0 * wx
  const p0y = scaleP0 * wy
  let px = p0x, py = p0y, dr = scaleP0, trap = 1e6, axisTrap = 1e6, edge = 0, minWallDpx = 1e6
  for (let i = 0; i < 8; i++) {
    const lod = smoothstep(0.08, 0.015, dr * wPx)
    const wallBox = Math.min(Math.abs(Math.abs(px) - 1), Math.abs(Math.abs(py) - 1))
    px = 2 * clamp(px, -1, 1) - px
    py = 2 * clamp(py, -1, 1) - py
    const r2 = px * px + py * py
    const r = Math.sqrt(Math.max(r2, 1e-10))
    const wallBall = Math.min(Math.abs(r - 0.5), Math.abs(r - 1.0))
    const stepDpx = Math.min(wallBox, wallBall) / Math.max(dr * wPx, 1e-24)
    if (stepDpx < minWallDpx) minWallDpx = stepDpx
    if (lod > 0.002) {
      edge = Math.max(edge, lod * (1.0 - smoothstep(0.05, 0.88, stepDpx)))
    }
    if (r2 < 0.25) {
      px *= 4
      py *= 4
      dr *= 4
    } else if (r2 < 1.0) {
      const inv = 1 / Math.max(r2, 1e-8)
      px *= inv
      py *= inv
      dr *= inv
    }
    px = px * -1.82 + p0x
    py = py * -1.82 + p0y
    dr = dr * 1.82 + scaleP0
    const nextR2 = px * px + py * py
    trap = Math.min(trap, nextR2)
    axisTrap = Math.min(axisTrap, Math.min(Math.abs(px), Math.abs(py)))
    if (nextR2 > 256) break
  }
  const u = (wx - hp.wx) / hp.r
  const v = (wy - hp.wy) / hp.r
  const su = triDeriv(u)
  const sv = triDeriv(v)
  return {
    branch: `mb:${su}:${sv}`,
    dpx: minWallDpx,
    resX: fract(trap * 0.48 + axisTrap * 0.18),
    resY: clamp(Math.exp(-Math.abs(trap - 0.34) * 9.0) * 0.42 + Math.exp(-axisTrap * 12.0) * 0.28, 0, 0.74),
    nextWx: tri(u),
    nextWy: tri(v),
    childScale: 16.666667,
    outEdge: edge,
    outOpen: smoothstep(8.0, 24.0, minWallDpx) * (1.0 - edge),
    J: [su / hp.r, 0, 0, sv / hp.r],
  }
}

function evalBakeAt(
  id: FractalId,
  chartX: number,
  chartY: number,
  chartJ: readonly [number, number, number, number],
  genOffset: number,
  psx: number,
  psy: number,
  cssH = 900,
): [number, number, number, number] {
  const dWx = chartJ[0] * psx + chartJ[1] * psy
  const dWy = chartJ[2] * psx + chartJ[3] * psy
  let wx = tri(chartX + dWx)
  let wy = tri(chartY + dWy)
  let wPx = chartScaleOf(chartJ) / cssH
  let pvx = 0, pvy = 0, wSq = 0, wSum = 0, accGlow = 0, edgeU = 0, basinGate = 1.0
  for (let gen = 0; gen < MAX_BAKE_GENS; gen++) {
    const genLod = gen === 0 ? 1.0 : smoothstep(0.068, 0.014, wPx)
    if (genLod <= 0.002 || basinGate <= 0.002) break
    const r = stepOneGenCpu(id, wx, wy, wPx)
    const nextWpx = wPx * r.childScale
    const nextLod = gen === MAX_BAKE_GENS - 1 ? 0.0 : smoothstep(0.068, 0.014, nextWpx)
    const handoff = 1.0 - nextLod * r.outOpen
    const effColorW = genLod * basinGate * Math.max(handoff, r.outEdge)
    const effEdge = genLod * basinGate * r.outEdge
    const a = TAU * fract(r.resX + (gen + genOffset) * 0.17)
    pvx += effColorW * Math.cos(a)
    pvy += effColorW * Math.sin(a)
    wSq += effColorW * effColorW
    wSum += effColorW
    accGlow += effColorW * r.resY
    edgeU = 1.0 - (1.0 - edgeU) * (1.0 - clamp(effEdge, 0, 0.96))
    basinGate *= r.outOpen
    wx = r.nextWx
    wy = r.nextWy
    wPx = nextWpx
  }
  const invL2 = 1.0 / Math.max(Math.sqrt(wSq), 1e-4)
  const invL1 = 1.0 / Math.max(wSum, 1e-4)
  const pnx = clamp(pvx * invL2 * 0.78, -1, 1)
  const pny = clamp(pvy * invL2 * 0.78, -1, 1)
  return [
    clamp(pnx * 0.5 + 0.5, 0, 1) * 255,
    clamp(pny * 0.5 + 0.5, 0, 1) * 255,
    clamp(edgeU, 0, 0.96) * 255,
    clamp(accGlow * invL1, 0, 0.88) * 255,
  ]
}

export function evaluateFractalBakeSample(
  cam: FractalCamera,
  psx: number,
  psy: number,
  cssH = 900,
): [number, number, number, number] {
  return evalBakeAt(cam.fractalId, cam.chartX, cam.chartY, cam.chartJ, cam.genOffset, psx, psy, cssH)
}

function maxViewportBakeDiff(
  id: FractalId,
  xA: number,
  yA: number,
  jA: readonly [number, number, number, number],
  gA: number,
  xB: number,
  yB: number,
  jB: readonly [number, number, number, number],
  gB: number,
  limit = Infinity,
  cssH = 900,
): number {
  let maxD = 0
  for (const [psx, psy] of VIEWPORT_SAMPLES) {
    const a = evalBakeAt(id, xA, yA, jA, gA, psx, psy, cssH)
    const b = evalBakeAt(id, xB, yB, jB, gB, psx, psy, cssH)
    for (let k = 0; k < 4; k++) {
      const d = Math.abs(a[k] - b[k])
      if (d > maxD) {
        maxD = d
        if (maxD > limit) return maxD
      }
    }
  }
  return maxD
}

function nextChartJac(
  cam: FractalCamera,
  step: CpuStepResult,
  x: number,
  y: number,
): [number, number, number, number] {
  const peelM = mulMat2(step.J, [triDeriv(x), 0, 0, triDeriv(y)])
  return mulMat2(peelM, cam.chartJ)
}

function jacDetRatio(J: readonly [number, number, number, number]): number {
  return Math.abs(J[0] * J[3] - J[1] * J[2]) / Math.max(J[0] * J[0] + J[2] * J[2], 1e-30)
}

function trySeamlessPeel(cam: FractalCamera, id: FractalId): boolean {
  const sc = chartScaleOf(cam.chartJ)
  const wPx = sc / 600
  const cStep = stepOneGenCpu(id, tri(cam.chartX), tri(cam.chartY), wPx)
  if (cStep.outOpen < 0.999 || cStep.outEdge > 0.001) return false
  const nextSc = sc * cStep.childScale
  if (!Number.isFinite(nextSc) || nextSc > 0.42 || nextSc <= sc * 1.05) return false
  const peelM = mulMat2(cStep.J, [triDeriv(cam.chartX), 0, 0, triDeriv(cam.chartY)])
  const nextJ = mulMat2(peelM, cam.chartJ)
  if (jacDetRatio(nextJ) < 0.12) return false
  const invPeelM = invMat2(peelM)
  if (!invPeelM) return false
  const nextX = wrapMod4(cStep.nextWx)
  const nextY = wrapMod4(cStep.nextWy)
  const childPx = chartScaleOf(nextJ) / 1080
  for (let i = 1; i < VIEWPORT_SAMPLES.length; i++) {
    const [psx, psy] = VIEWPORT_SAMPLES[i]
    const dWx = cam.chartJ[0] * psx + cam.chartJ[1] * psy
    const dWy = cam.chartJ[2] * psx + cam.chartJ[3] * psy
    const s = stepOneGenCpu(id, tri(cam.chartX + dWx), tri(cam.chartY + dWy), wPx)
    if (s.branch !== cStep.branch || s.outOpen < 0.999 || s.outEdge > 0.001) return false
    const predWx = tri(nextX + nextJ[0] * psx + nextJ[1] * psy)
    const predWy = tri(nextY + nextJ[2] * psx + nextJ[3] * psy)
    if (Math.hypot(s.nextWx - predWx, s.nextWy - predWy) / Math.max(childPx, 1e-30) > 0.35) return false
  }
  if (maxViewportBakeDiff(id, cam.chartX, cam.chartY, cam.chartJ, cam.genOffset, nextX, nextY, nextJ, cam.genOffset + 1, 1.5, 900) > 1.5) {
    return false
  }
  cam.peelStack.push({
    parentX: cam.chartX,
    parentY: cam.chartY,
    childX: nextX,
    childY: nextY,
    invPeelM,
    unpeelScale: chartScaleOf(nextJ) * 0.9999,
    emergency: false,
  })
  cam.chartX = nextX
  cam.chartY = nextY
  cam.chartJ = nextJ
  cam.genOffset += 1
  return true
}

function tryEmergencyFloorPeel(cam: FractalCamera, id: FractalId, x: number, y: number, sc: number, minDpx: number): boolean {
  const step = stepOneGenCpu(id, tri(x), tri(y), sc / 900)
  const nextSc = sc * step.childScale
  if (!Number.isFinite(nextSc) || step.dpx <= minDpx || nextSc > 1.25 || nextSc <= sc * 1.05) return false
  const peelM = mulMat2(step.J, [triDeriv(x), 0, 0, triDeriv(y)])
  const nextJ = mulMat2(peelM, cam.chartJ)
  if (jacDetRatio(nextJ) < (sc < 1e-12 ? 0.01 : 0.12)) return false
  const invPeelM = invMat2(peelM)
  if (!invPeelM) return false
  const nextX = wrapMod4(step.nextWx)
  const nextY = wrapMod4(step.nextWy)
  cam.peelStack.push({
    parentX: x,
    parentY: y,
    childX: nextX,
    childY: nextY,
    invPeelM,
    unpeelScale: chartScaleOf(nextJ) * 0.9999,
    emergency: true,
  })
  cam.chartX = nextX
  cam.chartY = nextY
  cam.chartJ = nextJ
  cam.genOffset += 1
  return true
}

function rebalanceCameraChart(
  cam: FractalCamera,
  mode: 'in' | 'out' | 'pan' = 'pan',
  id: FractalId = cam.fractalId,
): void {
  if (mode === 'out') {
    for (let guard = 0; guard < 12 && cam.peelStack.length > 0; guard++) {
      const sc = chartScaleOf(cam.chartJ)
      const top = cam.peelStack[cam.peelStack.length - 1]
      if (sc < top.unpeelScale) break
      const dx = wrapSigned4(cam.chartX - top.childX)
      const dy = wrapSigned4(cam.chartY - top.childY)
      const candX = wrapMod4(top.parentX + top.invPeelM[0] * dx + top.invPeelM[1] * dy)
      const candY = wrapMod4(top.parentY + top.invPeelM[2] * dx + top.invPeelM[3] * dy)
      const candJ = mulMat2(top.invPeelM, cam.chartJ)
      if (!top.emergency) {
        const diff = maxViewportBakeDiff(id, cam.chartX, cam.chartY, cam.chartJ, cam.genOffset, candX, candY, candJ, cam.genOffset - 1, 4.0, 900)
        if (diff > 4.0) {
          cam.peelStack.length = 0
          break
        }
      }
      cam.peelStack.pop()
      cam.chartX = candX
      cam.chartY = candY
      cam.chartJ = candJ
      cam.genOffset -= 1
    }
    return
  }

  for (let guard = 0; guard < 12; guard++) {
    const sc = chartScaleOf(cam.chartJ)
    if (sc >= 0.42) break
    if (trySeamlessPeel(cam, id)) {
      continue
    }
    // Near the df64 precision floor (< 3.5e-12), guide chart uphill into the deepest peelable pocket
    if (sc < 3.5e-12) {
      const peelThresh = sc < 9e-13 ? 40 : 180
      if (tryEmergencyFloorPeel(cam, id, cam.chartX, cam.chartY, sc, peelThresh)) {
        continue
      }
      const radii = sc < 6.5e-13 ? [1.6, 4, 16, 64, 256, 1024, 4096] : sc < 9e-13 ? [1.6, 4] : [0.18]
      let peeled = false
      for (const mult of radii) {
        const rProbe = mult * sc
        const thresh = mult > 2 ? 12 : peelThresh
        let bestScore = -1
        let bestX = cam.chartX
        let bestY = cam.chartY
        for (let k = 0; k < 8; k++) {
          const ang = (k * Math.PI) / 4
          const tx = wrapMod4(cam.chartX + Math.cos(ang) * rProbe)
          const ty = wrapMod4(cam.chartY + Math.sin(ang) * rProbe)
          const probe = stepOneGenCpu(id, tri(tx), tri(ty), sc / 900)
          const pNextSc = sc * probe.childScale
          if (
            Number.isFinite(pNextSc)
            && probe.dpx > thresh
            && pNextSc <= 1.25
            && pNextSc > sc * 1.05
            && jacDetRatio(nextChartJac(cam, probe, tx, ty)) >= (sc < 1e-12 ? 0.01 : 0.12)
            && probe.dpx > bestScore
          ) {
            bestScore = probe.dpx
            bestX = tx
            bestY = ty
          }
        }
        if (bestScore > 0 && tryEmergencyFloorPeel(cam, id, bestX, bestY, sc, thresh)) {
          peeled = true
          break
        }
      }
      if (peeled) continue
    }
    break
  }
}

export function createCamera(
  initX = 0,
  initY = 0,
  fractalId: FractalId = 'mandelbrot',
  initScale = INIT_CHART_SCALE,
): FractalCamera {
  const cam: FractalCamera = {
    fractalId,
    level: 0,
    frac: 0,
    digitsX: new Map(),
    digitsY: new Map(),
    initX,
    initY,
    chartX: wrapMod4(initX),
    chartY: wrapMod4(initY),
    chartJ: [initScale, 0, 0, initScale],
    genOffset: 0,
    peelStack: [],
  }
  addScaledBalanced(cam.digitsX, 0, initX)
  addScaledBalanced(cam.digitsY, 0, initY)
  return cam
}

export function panCamera(cam: FractalCamera, du: number, dv: number): void {
  const scaleAtLevel = Math.pow(SQRT13, -cam.frac)
  addScaledBalanced(cam.digitsX, cam.level, du * scaleAtLevel)
  addScaledBalanced(cam.digitsY, cam.level, dv * scaleAtLevel)

  const dx = cam.chartJ[0] * du + cam.chartJ[1] * dv
  const dy = cam.chartJ[2] * du + cam.chartJ[3] * dv
  cam.chartX = wrapMod4(cam.chartX + dx)
  cam.chartY = wrapMod4(cam.chartY + dy)
  rebalanceCameraChart(cam, 'pan')
}

function relaxChartConformal(
  J: readonly [number, number, number, number],
  alpha: number,
): [number, number, number, number] {
  const [a, b, c, d] = J
  const det = a * d - b * c
  const targetNorm = Math.sqrt(0.5 * (a * a + b * b + c * c + d * d))
  let sa: number, sb: number, sc: number, sd: number
  if (det >= 0) {
    sa = 0.5 * (a + d)
    sb = 0.5 * (b - c)
    sc = -sb
    sd = sa
  } else {
    sa = 0.5 * (a - d)
    sb = 0.5 * (b + c)
    sc = sb
    sd = -sa
  }
  const sNorm = Math.hypot(sa, sc)
  const k = sNorm > 1e-30 ? targetNorm / sNorm : 0
  sa *= k
  sb *= k
  sc *= k
  sd *= k
  return [
    a + (sa - a) * alpha,
    b + (sb - b) * alpha,
    c + (sc - c) * alpha,
    d + (sd - d) * alpha,
  ]
}

export function zoomCameraAt(cam: FractalCamera, px: number, py: number, deltaZ: number): void {
  if (!deltaZ || !Number.isFinite(deltaZ)) return
  let dz = deltaZ
  if (dz < 0 && cam.peelStack.length === 0) {
    const maxRatio = MAX_MACRO_CHART_SCALE / Math.max(chartScaleOf(cam.chartJ), 1e-30)
    if (maxRatio <= 1.000001) return
    const minDz = -Math.log(maxRatio) / Math.log(SQRT13)
    if (dz < minDz) dz = minDz
  }
  const s = Math.pow(SQRT13, -dz)
  const factor = 1 - s
  const scaleAtLevel = Math.pow(SQRT13, -cam.frac)
  addScaledBalanced(cam.digitsX, cam.level, px * factor * scaleAtLevel)
  addScaledBalanced(cam.digitsY, cam.level, py * factor * scaleAtLevel)

  const dx = (cam.chartJ[0] * px + cam.chartJ[1] * py) * factor
  const dy = (cam.chartJ[2] * px + cam.chartJ[3] * py) * factor
  cam.chartX = wrapMod4(cam.chartX + dx)
  cam.chartY = wrapMod4(cam.chartY + dy)
  cam.chartJ = [cam.chartJ[0] * s, cam.chartJ[1] * s, cam.chartJ[2] * s, cam.chartJ[3] * s]
  if (cam.fractalId === 'burning-ship' && (chartScaleOf(cam.chartJ) < 1e-11 || jacDetRatio(cam.chartJ) < 0.20)) {
    cam.chartJ = relaxChartConformal(cam.chartJ, 1 - Math.exp(-0.28 * Math.abs(dz)))
  }

  const f = cam.frac + dz
  const step = Math.floor(f)
  cam.level += step
  cam.frac = f - step
  rebalanceCameraChart(cam, dz > 0 ? 'in' : 'out')
}

export function formatMagnification(cam: FractalCamera): string {
  const log10 = (cam.level + cam.frac) * LOG10_SQRT13
  if (log10 > -2.0 && log10 < 3.5) {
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

function wrapDist4(a: number, b: number): number {
  const da = Math.abs(wrapMod4(a) - wrapMod4(b))
  return Math.min(da, 4.0 - da)
}

export function isCameraMoved(cam: FractalCamera): boolean {
  if (cam.level !== 0 || Math.abs(cam.frac) > 0.02 || cam.genOffset !== 0) return true
  return wrapDist4(cam.chartX, cam.initX) > 0.004 || wrapDist4(cam.chartY, cam.initY) > 0.004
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
  uniform vec2 uCenter;
  uniform vec4 uChartJ;
  uniform float uGenOffset;

  const float TAU = 6.28318530718;
  const float PI = 3.14159265359;
  const float BAIL_R2 = 286751.31317;

  vec2 cmul(vec2 a, vec2 b) {
    return vec2(a.x * b.x - a.y * b.y, a.x * b.y + a.y * b.x);
  }
  float safeLen(vec2 v) {
    float m = max(abs(v.x), abs(v.y));
    if (m < 1e-30) return 0.0;
    return m * length(v / m);
  }
  vec2 tri2(vec2 u) {
    return 1.0 - 4.0 * abs(fract((u + 1.0) * 0.25) - 0.5);
  }
  vec2 fold01_2(vec2 t) {
    return 1.0 - 2.0 * abs(2.0 * fract(t) - 1.0);
  }
`

const BAKE_DEEP_COMMON = `
  uniform vec2 uCenterX;
  uniform vec2 uCenterY;
  uniform float uZero;

  vec2 df_set(float a) {
    return vec2(a, 0.0);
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
  vec2 df_abs(vec2 a) {
    return (a.x + a.y) < 0.0 ? vec2(-a.x, -a.y) : a;
  }
  vec2 df_div(vec2 a, vec2 b) {
    float bx = abs(b.x) < 1e-30 ? (b.x < 0.0 ? -1e-30 : 1e-30) : b.x;
    float q1 = a.x / bx;
    vec2 r = df_sub(a, df_mul(df_set(q1), b));
    float q2 = (r.x + r.y) / bx;
    return df_add(df_set(q1), df_set(q2));
  }
  vec2 df_boxFold(vec2 a) {
    float v = a.x + a.y;
    if (v > 1.0) return df_sub(df_set(2.0), a);
    if (v < -1.0) return df_sub(df_set(-2.0), a);
    return a;
  }
  vec2 df_tri(vec2 u) {
    float k = floor(((u.x + u.y) + 1.0) * 0.25);
    vec2 t = df_sub(u, df_set(4.0 * k + 1.0));
    return df_sub(df_set(1.0), df_abs(t));
  }
`

const BAKE_BODIES: Record<FractalId, string> = {
  mandelbrot: `
    vec4 stepGen(
      vec2 w, float wPx, out vec2 nextW, out float childScale, out float outEdge, out float outOpen
    ) {
      float span = 1.35;
      float cPx = span * wPx;
      vec2 c = vec2(-0.65, 0.0) + span * w;
      vec2 z = vec2(0.0);
      vec2 dz = vec2(0.0);
      vec2 zOld = vec2(1e9);
      int pCheck = 8;
      int pCnt = 0;
      float trap = 1e6;
      float ringTrap = 1e6;
      float escaped = 0.0;
      float iter = 0.0;
      for (int i = 0; i < 220; i++) {
        dz = 2.0 * cmul(z, dz) + vec2(1.0, 0.0);
        z = cmul(z, z) + c;
        trap = min(trap, min(abs(z.x), abs(z.y)));
        ringTrap = min(ringTrap, abs(dot(z, z) - 0.35));
        if (dot(z, z) > BAIL_R2) { escaped = 1.0; iter = float(i); break; }
        if (i >= 8) {
          vec2 zd = z - zOld;
          if (dot(zd, zd) < 1e-9) break;
          pCnt++;
          if (pCnt >= pCheck) { zOld = z; pCnt = 0; if (pCheck < 64) pCheck = pCheck * 2; }
        }
      }
      float relief = clamp(exp(-ringTrap * 6.5) * 0.60 + exp(-trap * 14.0) * 0.45, 0.0, 1.0);
      if (escaped < 0.5) {
        float inner = exp(-trap * 7.5);
        nextW = tri2((w - vec2(0.35, 0.0)) / 0.16);
        childScale = 6.25;
        outEdge = 0.0;
        outOpen = 1.0;
        return vec4(fract(0.68 + inner * 0.20), 0.10 + 0.24 * inner, 0.0, 0.0);
      }
      float r2 = dot(z, z);
      float r = sqrt(max(r2, 1.0001));
      float dLen = max(safeLen(dz), 1e-28);
      float de = 0.5 * r * log(max(r, 1.0001)) / dLen;
      float dpx = de / max(cPx, 1e-28);
      float sm = iter + 1.0 - log(max(log(r) / TAU, 1e-6)) / log(2.0);
      float bBlend = smoothstep(217.5, 219.8, sm);
      float inner = exp(-trap * 7.5);
      outEdge = (1.0 - bBlend) * (1.0 - smoothstep(0.05, 0.92, dpx));
      float u = clamp(log(max(r, 1.0001)) / TAU - 1.0, 0.0, 1.0);
      float v = fract((r2 > 1e-12 ? atan(z.y, z.x) : 0.0) / TAU);
      float bandMask = smoothstep(0.0, 0.09, min(u, 1.0 - u));
      outOpen = mix(smoothstep(18.0, 56.0, dpx) * bandMask, 1.0, bBlend);
      float extPhase = fract(sm * 0.036 + relief * 0.10);
      float extGlow = clamp(0.32 * relief * exp(-dpx * 0.04) + 0.34 * exp(-trap * 9.0) + 0.36 * exp(-dpx * 0.18), 0.0, 0.86);
      vec2 extNext = fold01_2(vec2(u, v));
      vec2 intNext = tri2((w - vec2(0.35, 0.0)) / 0.16);
      nextW = mix(extNext, intNext, bBlend);
      childScale = mix(4.0 * span * (dLen / r) / TAU, 6.25, bBlend);
      return vec4(mix(extPhase, fract(0.68 + inner * 0.20), bBlend), mix(extGlow, 0.10 + 0.24 * inner, bBlend), 0.0, 0.0);
    }
  `,
  julia: `
    vec4 stepGen(
      vec2 w, float wPx, out vec2 nextW, out float childScale, out float outEdge, out float outOpen
    ) {
      float span = 1.45;
      float zPx = span * wPx;
      vec2 c = vec2(-0.24, 0.655);
      vec2 k = vec2(0.046, 0.019);
      vec2 z = span * w;
      vec2 dz = vec2(1.0, 0.0);
      vec2 zOld = vec2(1e9);
      int pCheck = 8;
      int pCnt = 0;
      float poleTrap = 1e6;
      float eyeTrap = 1e6;
      float escaped = 0.0;
      float iter = 0.0;
      for (int i = 0; i < 140; i++) {
        float r2 = max(dot(z, z), 1e-10);
        vec2 invZ = vec2(z.x, -z.y) / r2;
        vec2 invZ2 = cmul(invZ, invZ);
        dz = cmul(2.0 * z - cmul(k, invZ2), dz);
        z = cmul(z, z) + c + cmul(k, invZ);
        float lz = length(z);
        poleTrap = min(poleTrap, lz);
        eyeTrap = min(eyeTrap, abs(lz - 0.52));
        if (dot(z, z) > BAIL_R2) { escaped = 1.0; iter = float(i); break; }
        if (i >= 8) {
          vec2 zd = z - zOld;
          if (dot(zd, zd) < 1e-9) break;
          pCnt++;
          if (pCnt >= pCheck) { zOld = z; pCnt = 0; if (pCheck < 64) pCheck = pCheck * 2; }
        }
      }
      float iris = exp(-eyeTrap * 12.0);
      if (escaped < 0.5) {
        nextW = tri2((w - vec2(-0.19, 0.22)) / 0.16);
        childScale = 6.25;
        outEdge = 0.0;
        outOpen = 1.0;
        return vec4(fract(0.18 + iris * 0.42), 0.10 + 0.30 * iris, 0.0, 0.0);
      }
      float r2 = dot(z, z);
      float r = sqrt(max(r2, 1.0001));
      float dLen = max(safeLen(dz), 1e-28);
      float de = 0.5 * r * log(max(r, 1.0001)) / dLen;
      float dpx = de / max(zPx, 1e-28);
      float sm = iter + 1.0 - log(max(log(r) / TAU, 1e-6)) / log(2.0);
      float bBlend = smoothstep(137.5, 139.8, sm);
      outEdge = (1.0 - bBlend) * (1.0 - smoothstep(0.05, 0.90, dpx));
      float u = clamp(log(max(r, 1.0001)) / TAU - 1.0, 0.0, 1.0);
      float v = fract((r2 > 1e-12 ? atan(z.y, z.x) : 0.0) / TAU);
      float bandMask = smoothstep(0.0, 0.09, min(u, 1.0 - u));
      outOpen = mix(smoothstep(18.0, 56.0, dpx) * bandMask, 1.0, bBlend);
      float extGlow = clamp(exp(-poleTrap * 8.0) * 0.40 + exp(-eyeTrap * 12.0) * 0.32 + 0.30 * exp(-dpx * 0.18), 0.0, 0.82);
      float extPhase = fract(sm * 0.048 + extGlow * 0.22);
      nextW = mix(fold01_2(vec2(u, v)), tri2((w - vec2(-0.19, 0.22)) / 0.16), bBlend);
      childScale = mix(4.0 * span * (dLen / r) / TAU, 6.25, bBlend);
      return vec4(mix(extPhase, fract(0.18 + iris * 0.42), bBlend), mix(extGlow, 0.10 + 0.30 * iris, bBlend), 0.0, 0.0);
    }
  `,
  'burning-ship': `
    vec4 stepGen(
      vec2 w, float wPx, out vec2 nextW, out float childScale, out float outEdge, out float outOpen
    ) {
      float span = 0.088;
      float cPx = span * wPx;
      vec2 c = vec2(-1.758, -0.028) + span * vec2(w.x, -w.y);
      vec2 z = vec2(0.0);
      vec2 j0 = vec2(0.0);
      vec2 j1 = vec2(0.0);
      vec2 zOld = vec2(1e9);
      int pCheck = 8;
      int pCnt = 0;
      float foldGlow = 0.0;
      float minAxis = 1e6;
      float creaseEdge = 0.0;
      float escaped = 0.0;
      float iter = 0.0;
      for (int i = 0; i < 160; i++) {
        float sxy = (z.x * z.y) >= 0.0 ? 1.0 : -1.0;
        vec2 nj0 = vec2(2.0 * (z.x * j0.x - z.y * j1.x) + span, 2.0 * (z.x * j0.y - z.y * j1.y));
        vec2 nj1 = vec2(2.0 * sxy * (z.y * j0.x + z.x * j1.x), 2.0 * sxy * (z.y * j0.y + z.x * j1.y) - span);
        j0 = nj0;
        j1 = nj1;
        float ma = min(abs(z.x), abs(z.y));
        float dLen = max(safeLen(vec2(j0.x, j1.x)) / span, 1.0);
        if (i >= 2) {
          minAxis = min(minAxis, ma);
          foldGlow += exp(-14.0 * ma);
          float lod = smoothstep(0.08, 0.02, dLen * cPx);
          if (lod > 0.005) {
            float cpx = (ma / dLen) / max(cPx, 1e-28);
            creaseEdge = max(creaseEdge, 0.42 * lod * (1.0 - smoothstep(0.08, 0.78, cpx)));
          }
        }
        z = vec2(z.x * z.x - z.y * z.y + c.x, 2.0 * abs(z.x * z.y) + c.y);
        if (dot(z, z) > BAIL_R2) { escaped = 1.0; iter = float(i); break; }
        if (i >= 8) {
          vec2 zd = z - zOld;
          if (dot(zd, zd) < 1e-9) break;
          pCnt++;
          if (pCnt >= pCheck) { zOld = z; pCnt = 0; if (pCheck < 64) pCheck = pCheck * 2; }
        }
      }
      float sky = clamp(foldGlow * 0.036, 0.0, 0.62);
      float hull = exp(-minAxis * 20.0);
      if (escaped < 0.5) {
        nextW = tri2((w - vec2(-0.09, -0.21)) / 0.075);
        childScale = 13.333333;
        outEdge = 0.0;
        outOpen = 1.0;
        return vec4(fract(0.08 + hull * 0.25), 0.10 + hull * 0.28, 0.0, 0.0);
      }
      float r2 = dot(z, z);
      float r = sqrt(max(r2, 1.0001));
      float dLen = max(safeLen(vec2(j0.x, j1.x)) / span, 1e-28);
      float de = 0.5 * r * log(max(r, 1.0001)) / dLen;
      float dpx = de / max(cPx, 1e-28);
      float sm = iter + 1.0 - log(max(log(r) / TAU, 1e-6)) / log(2.0);
      float bBlend = smoothstep(157.5, 159.8, sm);
      float hullLine = (1.0 - bBlend) * (1.0 - smoothstep(0.05, 0.90, dpx));
      outEdge = clamp(max(hullLine, creaseEdge * (1.0 - bBlend)), 0.0, 1.0);
      float u = fract(log(max(r, 1.0001)) / PI);
      float v = fract((r2 > 1e-12 ? atan(z.y, z.x) : 0.0) / PI);
      float bandMask = smoothstep(0.0, 0.09, min(u, 1.0 - u));
      outOpen = mix(smoothstep(18.0, 56.0, dpx) * (1.0 - creaseEdge) * bandMask, 1.0, bBlend);
      float extPhase = fract(sm * 0.052 + sky * 0.15);
      float extGlow = clamp(sky + 0.30 * exp(-dpx * 0.18), 0.0, 0.80);
      nextW = mix(fold01_2(vec2(u, v)), tri2((w - vec2(-0.09, -0.21)) / 0.075), bBlend);
      childScale = mix(4.0 * span * (dLen / r) / PI, 13.333333, bBlend);
      return vec4(mix(extPhase, fract(0.08 + hull * 0.25), bBlend), mix(extGlow, 0.10 + hull * 0.28, bBlend), 0.0, 0.0);
    }
  `,
  newton: `
    vec4 stepGen(
      vec2 w, float wPx, out vec2 nextW, out float childScale, out float outEdge, out float outOpen
    ) {
      float span = 1.35;
      float zPx = span * wPx;
      vec2 z0 = span * w;

      float d0 = length(z0 - vec2(1.0, 0.0));
      float d1 = length(z0 - vec2(0.0, 1.0));
      float d2 = length(z0 - vec2(-1.0, 0.0));
      float d3 = length(z0 - vec2(0.0, -1.0));
      vec2 nearRoot = vec2(1.0, 0.0);
      float nearM = 0.0;
      float minD0 = d0;
      if (d1 < minD0) { minD0 = d1; nearRoot = vec2(0.0, 1.0); nearM = 1.0; }
      if (d2 < minD0) { minD0 = d2; nearRoot = vec2(-1.0, 0.0); nearM = 2.0; }
      if (d3 < minD0) { minD0 = d3; nearRoot = vec2(0.0, -1.0); nearM = 3.0; }

      if (minD0 <= 0.11) {
        nextW = tri2((w - nearRoot / span) / 0.055);
        childScale = 18.181818;
        outEdge = 0.0;
        outOpen = smoothstep(0.11, 0.075, minD0);
        return vec4(fract(nearM * 0.25 + 0.10), 0.16, 0.0, 0.0);
      }

      vec2 z = z0;
      vec2 dz = vec2(1.0, 0.0);
      float crossTrap = 1e6;
      float hitRoot = -1.0;
      vec2 hitRootVec = nearRoot;
      float iter = 0.0;
      float convEps = 0.00124497;
      float convEps2 = convEps * convEps;
      for (int i = 0; i < 56; i++) {
        vec2 r0 = z - vec2(1.0, 0.0);
        vec2 r1 = z - vec2(0.0, 1.0);
        vec2 r2v = z - vec2(-1.0, 0.0);
        vec2 r3 = z - vec2(0.0, -1.0);
        if (dot(r0, r0) < convEps2) { hitRoot = 0.0; hitRootVec = vec2(1.0, 0.0); iter = float(i); break; }
        if (dot(r1, r1) < convEps2) { hitRoot = 1.0; hitRootVec = vec2(0.0, 1.0); iter = float(i); break; }
        if (dot(r2v, r2v) < convEps2) { hitRoot = 2.0; hitRootVec = vec2(-1.0, 0.0); iter = float(i); break; }
        if (dot(r3, r3) < convEps2) { hitRoot = 3.0; hitRootVec = vec2(0.0, -1.0); iter = float(i); break; }

        vec2 z2 = cmul(z, z);
        vec2 z3 = cmul(z2, z);
        vec2 z4 = cmul(z2, z2);
        float invD = max(dot(z4, z4), 1e-18);
        vec2 invZ4 = vec2(z4.x, -z4.y) / invD;
        vec2 df = vec2(0.75 * (1.0 - invZ4.x), -0.75 * invZ4.y);
        dz = cmul(df, dz);

        vec2 num = 3.0 * z4 + vec2(1.0, 0.0);
        vec2 den = 4.0 * z3;
        float dd = max(dot(den, den), 1e-18);
        z = vec2(num.x * den.x + num.y * den.y, num.y * den.x - num.x * den.y) / dd;
        crossTrap = min(crossTrap, min(abs(z.x), abs(z.y)));
      }
      if (hitRoot < 0.0) {
        nextW = vec2(0.0);
        childScale = 1.0;
        outEdge = 0.92;
        outOpen = 0.0;
        return vec4(0.5, 0.48, 0.0, 0.0);
      }
      vec2 dVec = z - hitRootVec;
      float dist2 = max(dot(dVec, dVec), 1e-36);
      float dist = sqrt(dist2);
      float rStar = 2.0 / (3.0 * dist);
      float dLen = max(safeLen(dz), 1e-28);
      float de = iter < 0.5 ? 0.55 : (0.5 * dist * log(max(rStar, 1.0001)) / dLen);
      float dpx = de / max(zPx, 1e-28);
      float collar = smoothstep(0.11, 0.28, minD0);
      float sm = iter + 1.0 - log(max(log(max(rStar, 1.0001)) / TAU, 1e-6)) / log(2.0);
      float u = fract(log(max(rStar, 1.0001)) / TAU);
      float bandMask = smoothstep(0.0, 0.09, min(u, 1.0 - u));
      float petalRib = collar * 0.22 * exp(-pow((fract(sm * 0.5) - 0.5) * 5.5, 2.0)) * smoothstep(2.0, 12.0, dpx);
      outEdge = collar * clamp(max(1.0 - smoothstep(0.05, 0.92, dpx), petalRib), 0.0, 1.0);
      outOpen = smoothstep(8.0, 26.0, dpx) * collar * bandMask;
      float extGlow = clamp(exp(-crossTrap * 10.0) * 0.30 + exp(-dpx * 0.20) * 0.28, 0.0, 0.72);
      float glow = mix(0.16, extGlow, collar);
      float rootAng = hitRoot * 1.57079632679;
      float dAng = dist2 > 1e-18 ? atan(dVec.y, dVec.x) : 0.0;
      float v = fract((rootAng - dAng) / TAU);
      nextW = fold01_2(vec2(u, v));
      childScale = 4.0 * span * (dLen / dist) / TAU;
      float ph = fract(hitRoot * 0.25 + mix(0.10, fract(sm * 0.042) * 0.35 + 0.10, collar));
      return vec4(ph, glow, 0.0, 0.0);
    }
  `,
  apollonian: `
    vec4 stepGen(
      vec2 w, float wPx, out vec2 nextW, out float childScale, out float outEdge, out float outOpen
    ) {
      vec2 p = tri2(w + 1.0);
      float dr = 1.0;
      float trap = 1e6;
      float edge = 0.0;
      float rimDpx = 1e6;
      float hitStep = 0.0;
      float stopped = 0.0;
      for (int i = 0; i < 24; i++) {
        p = 2.0 * clamp(p, -1.0, 1.0) - p;
        float r2 = max(dot(p, p), 1e-12);
        float r = sqrt(r2);
        float lod = smoothstep(0.08, 0.015, dr * wPx);
        float stepPx = abs(r - 1.140175425) / max(dr * wPx, 1e-24);
        if (lod > 0.002) {
          edge = max(edge, lod * (1.0 - smoothstep(0.05, 0.90, stepPx)));
        }
        trap = min(trap, r2);
        if (r2 >= 1.30) {
          rimDpx = (r - 1.140175425) / max(dr * wPx, 1e-24);
          hitStep = float(i);
          stopped = 1.0;
          break;
        }
        float k = 1.30 / r2;
        p *= k;
        dr *= k;
      }
      outEdge = edge;
      outOpen = stopped > 0.5 ? (smoothstep(6.0, 20.0, rimDpx) * (1.0 - edge)) : 0.0;
      nextW = tri2(tri2(p - 1.0) / 0.16);
      childScale = dr * 6.25;
      float glow = clamp(exp(-trap * 2.0) * 0.44, 0.0, 0.66);
      return vec4(fract(trap * 0.55 + hitStep * 0.13), glow, 0.0, 0.0);
    }
  `,
  mandelbox: `
    vec4 stepGen(
      vec2 w, float wPx, out vec2 nextW, out float childScale, out float outEdge, out float outOpen
    ) {
      float scaleP0 = 2.45;
      vec2 p0 = scaleP0 * w;
      vec2 p = p0;
      float dr = scaleP0;
      float trap = 1e6;
      float axisTrap = 1e6;
      float edge = 0.0;
      float minWallDpx = 1e6;
      for (int i = 0; i < 8; i++) {
        float lod = smoothstep(0.08, 0.015, dr * wPx);
        float wallBox = min(abs(abs(p.x) - 1.0), abs(abs(p.y) - 1.0));
        p = 2.0 * clamp(p, -1.0, 1.0) - p;
        float r2 = dot(p, p);
        float r = sqrt(max(r2, 1e-10));
        float wallBall = min(abs(r - 0.5), abs(r - 1.0));
        float stepDpx = min(wallBox, wallBall) / max(dr * wPx, 1e-24);
        minWallDpx = min(minWallDpx, stepDpx);
        if (lod > 0.002) {
          edge = max(edge, lod * (1.0 - smoothstep(0.05, 0.88, stepDpx)));
        }
        if (r2 < 0.25) {
          p *= 4.0;
          dr *= 4.0;
        } else if (r2 < 1.0) {
          float inv = 1.0 / max(r2, 1e-8);
          p *= inv;
          dr *= inv;
        }
        p = p * (-1.82) + p0;
        dr = dr * 1.82 + scaleP0;
        trap = min(trap, r2);
        axisTrap = min(axisTrap, min(abs(p.x), abs(p.y)));
        if (r2 > 256.0) break;
      }
      outEdge = edge;
      outOpen = smoothstep(8.0, 24.0, minWallDpx) * (1.0 - edge);
      nextW = tri2((w - vec2(0.90, 0.90)) / 0.06);
      childScale = 16.666667;
      float glow = clamp(exp(-abs(trap - 0.34) * 9.0) * 0.42 + exp(-axisTrap * 12.0) * 0.28, 0.0, 0.74);
      return vec4(fract(trap * 0.48 + axisTrap * 0.18), glow, 0.0, 0.0);
    }
  `,
}

const BAKE_DEEP_BODIES: Record<FractalId, string> = {
  mandelbrot: `
    vec4 stepGenDf(
      float wPx, vec2 dW, out vec2 nextW, out float childScale, out float outEdge, out float outOpen
    ) {
      float span = 1.35;
      float cPx = span * wPx;
      vec2 wxDf = df_tri(df_add(uCenterX, df_set(dW.x)));
      vec2 wyDf = df_tri(df_add(uCenterY, df_set(dW.y)));
      vec2 w = vec2(wxDf.x + wxDf.y, wyDf.x + wyDf.y);
      vec2 cx = df_add(df_set(-0.65), df_mul(df_set(span), wxDf));
      vec2 cy = df_mul(df_set(span), wyDf);
      vec2 zx = vec2(0.0);
      vec2 zy = vec2(0.0);
      vec2 z = vec2(0.0);
      vec2 dz = vec2(0.0);
      vec2 zOld = vec2(1e9);
      int pCheck = 8;
      int pCnt = 0;
      float trap = 1e6;
      float ringTrap = 1e6;
      float escaped = 0.0;
      float iter = 0.0;
      for (int i = 0; i < 220; i++) {
        vec2 zf = vec2(zx.x + zx.y, zy.x + zy.y);
        dz = 2.0 * cmul(zf, dz) + vec2(1.0, 0.0);
        vec2 zx2 = df_mul(zx, zx);
        vec2 zy2 = df_mul(zy, zy);
        vec2 nzx = df_add(df_sub(zx2, zy2), cx);
        vec2 nzy = df_add(df_mul(df_set(2.0), df_mul(zx, zy)), cy);
        zx = nzx;
        zy = nzy;
        z = vec2(zx.x + zx.y, zy.x + zy.y);
        trap = min(trap, min(abs(z.x), abs(z.y)));
        ringTrap = min(ringTrap, abs(dot(z, z) - 0.35));
        if (dot(z, z) > BAIL_R2) { escaped = 1.0; iter = float(i); break; }
        if (i >= 8) {
          vec2 zd = z - zOld;
          if (dot(zd, zd) < 1e-9) break;
          pCnt++;
          if (pCnt >= pCheck) { zOld = z; pCnt = 0; if (pCheck < 64) pCheck = pCheck * 2; }
        }
      }
      float relief = clamp(exp(-ringTrap * 6.5) * 0.60 + exp(-trap * 14.0) * 0.45, 0.0, 1.0);
      if (escaped < 0.5) {
        float inner = exp(-trap * 7.5);
        nextW = tri2((w - vec2(0.35, 0.0)) / 0.16);
        childScale = 6.25;
        outEdge = 0.0;
        outOpen = 1.0;
        return vec4(fract(0.68 + inner * 0.20), 0.10 + 0.24 * inner, 0.0, 0.0);
      }
      float r2 = dot(z, z);
      float r = sqrt(max(r2, 1.0001));
      float dLen = max(safeLen(dz), 1e-28);
      float de = 0.5 * r * log(max(r, 1.0001)) / dLen;
      float dpx = de / max(cPx, 1e-28);
      float sm = iter + 1.0 - log(max(log(r) / TAU, 1e-6)) / log(2.0);
      float bBlend = smoothstep(217.5, 219.8, sm);
      float inner = exp(-trap * 7.5);
      outEdge = (1.0 - bBlend) * (1.0 - smoothstep(0.05, 0.92, dpx));
      float u = clamp(log(max(r, 1.0001)) / TAU - 1.0, 0.0, 1.0);
      float v = fract((r2 > 1e-12 ? atan(z.y, z.x) : 0.0) / TAU);
      float bandMask = smoothstep(0.0, 0.09, min(u, 1.0 - u));
      outOpen = mix(smoothstep(18.0, 56.0, dpx) * bandMask, 1.0, bBlend);
      float extPhase = fract(sm * 0.036 + relief * 0.10);
      float extGlow = clamp(0.32 * relief * exp(-dpx * 0.04) + 0.34 * exp(-trap * 9.0) + 0.36 * exp(-dpx * 0.18), 0.0, 0.86);
      vec2 extNext = fold01_2(vec2(u, v));
      vec2 intNext = tri2((w - vec2(0.35, 0.0)) / 0.16);
      nextW = mix(extNext, intNext, bBlend);
      childScale = mix(4.0 * span * (dLen / r) / TAU, 6.25, bBlend);
      return vec4(mix(extPhase, fract(0.68 + inner * 0.20), bBlend), mix(extGlow, 0.10 + 0.24 * inner, bBlend), 0.0, 0.0);
    }
  `,
  julia: `
    vec4 stepGenDf(
      float wPx, vec2 dW, out vec2 nextW, out float childScale, out float outEdge, out float outOpen
    ) {
      float span = 1.45;
      float zPx = span * wPx;
      vec2 c = vec2(-0.24, 0.655);
      vec2 k = vec2(0.046, 0.019);
      vec2 wxDf = df_tri(df_add(uCenterX, df_set(dW.x)));
      vec2 wyDf = df_tri(df_add(uCenterY, df_set(dW.y)));
      vec2 w = vec2(wxDf.x + wxDf.y, wyDf.x + wyDf.y);
      vec2 zx = df_mul(df_set(span), wxDf);
      vec2 zy = df_mul(df_set(span), wyDf);
      vec2 z = vec2(zx.x + zx.y, zy.x + zy.y);
      vec2 dz = vec2(1.0, 0.0);
      vec2 zOld = vec2(1e9);
      int pCheck = 8;
      int pCnt = 0;
      float poleTrap = 1e6;
      float eyeTrap = 1e6;
      float escaped = 0.0;
      float iter = 0.0;
      for (int i = 0; i < 140; i++) {
        vec2 r2d = df_add(df_mul(zx, zx), df_mul(zy, zy));
        if (r2d.x + r2d.y < 1e-10) r2d = df_set(1e-10);
        vec2 invZx = df_div(zx, r2d);
        vec2 invZy = df_div(vec2(-zy.x, -zy.y), r2d);
        vec2 invZ = vec2(invZx.x + invZx.y, invZy.x + invZy.y);
        vec2 invZ2 = cmul(invZ, invZ);
        dz = cmul(2.0 * z - cmul(k, invZ2), dz);
        vec2 kInvX = df_sub(df_mul(df_set(k.x), invZx), df_mul(df_set(k.y), invZy));
        vec2 kInvY = df_add(df_mul(df_set(k.x), invZy), df_mul(df_set(k.y), invZx));
        vec2 zx2 = df_mul(zx, zx);
        vec2 zy2 = df_mul(zy, zy);
        vec2 nzx = df_add(df_sub(zx2, zy2), df_add(df_set(c.x), kInvX));
        vec2 nzy = df_add(df_mul(df_set(2.0), df_mul(zx, zy)), df_add(df_set(c.y), kInvY));
        zx = nzx;
        zy = nzy;
        z = vec2(zx.x + zx.y, zy.x + zy.y);
        float lz = length(z);
        poleTrap = min(poleTrap, lz);
        eyeTrap = min(eyeTrap, abs(lz - 0.52));
        if (dot(z, z) > BAIL_R2) { escaped = 1.0; iter = float(i); break; }
        if (i >= 8) {
          vec2 zd = z - zOld;
          if (dot(zd, zd) < 1e-9) break;
          pCnt++;
          if (pCnt >= pCheck) { zOld = z; pCnt = 0; if (pCheck < 64) pCheck = pCheck * 2; }
        }
      }
      float iris = exp(-eyeTrap * 12.0);
      if (escaped < 0.5) {
        nextW = tri2((w - vec2(-0.19, 0.22)) / 0.16);
        childScale = 6.25;
        outEdge = 0.0;
        outOpen = 1.0;
        return vec4(fract(0.18 + iris * 0.42), 0.10 + 0.30 * iris, 0.0, 0.0);
      }
      float r2 = dot(z, z);
      float r = sqrt(max(r2, 1.0001));
      float dLen = max(safeLen(dz), 1e-28);
      float de = 0.5 * r * log(max(r, 1.0001)) / dLen;
      float dpx = de / max(zPx, 1e-28);
      float sm = iter + 1.0 - log(max(log(r) / TAU, 1e-6)) / log(2.0);
      float bBlend = smoothstep(137.5, 139.8, sm);
      outEdge = (1.0 - bBlend) * (1.0 - smoothstep(0.05, 0.90, dpx));
      float u = clamp(log(max(r, 1.0001)) / TAU - 1.0, 0.0, 1.0);
      float v = fract((r2 > 1e-12 ? atan(z.y, z.x) : 0.0) / TAU);
      float bandMask = smoothstep(0.0, 0.09, min(u, 1.0 - u));
      outOpen = mix(smoothstep(18.0, 56.0, dpx) * bandMask, 1.0, bBlend);
      float extGlow = clamp(exp(-poleTrap * 8.0) * 0.40 + exp(-eyeTrap * 12.0) * 0.32 + 0.30 * exp(-dpx * 0.18), 0.0, 0.82);
      float extPhase = fract(sm * 0.048 + extGlow * 0.22);
      nextW = mix(fold01_2(vec2(u, v)), tri2((w - vec2(-0.19, 0.22)) / 0.16), bBlend);
      childScale = mix(4.0 * span * (dLen / r) / TAU, 6.25, bBlend);
      return vec4(mix(extPhase, fract(0.18 + iris * 0.42), bBlend), mix(extGlow, 0.10 + 0.30 * iris, bBlend), 0.0, 0.0);
    }
  `,
  'burning-ship': `
    vec4 stepGenDf(
      float wPx, vec2 dW, out vec2 nextW, out float childScale, out float outEdge, out float outOpen
    ) {
      float span = 0.088;
      float cPx = span * wPx;
      vec2 wxDf = df_tri(df_add(uCenterX, df_set(dW.x)));
      vec2 wyDf = df_tri(df_add(uCenterY, df_set(dW.y)));
      vec2 w = vec2(wxDf.x + wxDf.y, wyDf.x + wyDf.y);
      vec2 cx = df_add(df_set(-1.758), df_mul(df_set(span), wxDf));
      vec2 cy = df_sub(df_set(-0.028), df_mul(df_set(span), wyDf));
      vec2 zx = vec2(0.0);
      vec2 zy = vec2(0.0);
      vec2 z = vec2(0.0);
      vec2 j0 = vec2(0.0);
      vec2 j1 = vec2(0.0);
      vec2 zOld = vec2(1e9);
      int pCheck = 8;
      int pCnt = 0;
      float foldGlow = 0.0;
      float minAxis = 1e6;
      float creaseEdge = 0.0;
      float escaped = 0.0;
      float iter = 0.0;
      for (int i = 0; i < 160; i++) {
        float sxy = (z.x * z.y) >= 0.0 ? 1.0 : -1.0;
        vec2 nj0 = vec2(2.0 * (z.x * j0.x - z.y * j1.x) + span, 2.0 * (z.x * j0.y - z.y * j1.y));
        vec2 nj1 = vec2(2.0 * sxy * (z.y * j0.x + z.x * j1.x), 2.0 * sxy * (z.y * j0.y + z.x * j1.y) - span);
        j0 = nj0;
        j1 = nj1;
        float ma = min(abs(z.x), abs(z.y));
        float dLen = max(safeLen(vec2(j0.x, j1.x)) / span, 1.0);
        if (i >= 2) {
          minAxis = min(minAxis, ma);
          foldGlow += exp(-14.0 * ma);
          float lod = smoothstep(0.08, 0.02, dLen * cPx);
          if (lod > 0.005) {
            float cpx = (ma / dLen) / max(cPx, 1e-28);
            creaseEdge = max(creaseEdge, 0.42 * lod * (1.0 - smoothstep(0.08, 0.78, cpx)));
          }
        }
        vec2 zx2 = df_mul(zx, zx);
        vec2 zy2 = df_mul(zy, zy);
        vec2 prod = df_abs(df_mul(zx, zy));
        zx = df_add(df_sub(zx2, zy2), cx);
        zy = df_add(df_mul(df_set(2.0), prod), cy);
        z = vec2(zx.x + zx.y, zy.x + zy.y);
        if (dot(z, z) > BAIL_R2) { escaped = 1.0; iter = float(i); break; }
        if (i >= 8) {
          vec2 zd = z - zOld;
          if (dot(zd, zd) < 1e-9) break;
          pCnt++;
          if (pCnt >= pCheck) { zOld = z; pCnt = 0; if (pCheck < 64) pCheck = pCheck * 2; }
        }
      }
      float sky = clamp(foldGlow * 0.036, 0.0, 0.62);
      float hull = exp(-minAxis * 20.0);
      if (escaped < 0.5) {
        nextW = tri2((w - vec2(-0.09, -0.21)) / 0.075);
        childScale = 13.333333;
        outEdge = 0.0;
        outOpen = 1.0;
        return vec4(fract(0.08 + hull * 0.25), 0.10 + hull * 0.28, 0.0, 0.0);
      }
      float r2 = dot(z, z);
      float r = sqrt(max(r2, 1.0001));
      float dLen = max(safeLen(vec2(j0.x, j1.x)) / span, 1e-28);
      float de = 0.5 * r * log(max(r, 1.0001)) / dLen;
      float dpx = de / max(cPx, 1e-28);
      float sm = iter + 1.0 - log(max(log(r) / TAU, 1e-6)) / log(2.0);
      float bBlend = smoothstep(157.5, 159.8, sm);
      float hullLine = (1.0 - bBlend) * (1.0 - smoothstep(0.05, 0.90, dpx));
      outEdge = clamp(max(hullLine, creaseEdge * (1.0 - bBlend)), 0.0, 1.0);
      float u = fract(log(max(r, 1.0001)) / PI);
      float v = fract((r2 > 1e-12 ? atan(z.y, z.x) : 0.0) / PI);
      float bandMask = smoothstep(0.0, 0.09, min(u, 1.0 - u));
      outOpen = mix(smoothstep(18.0, 56.0, dpx) * (1.0 - creaseEdge) * bandMask, 1.0, bBlend);
      float extPhase = fract(sm * 0.052 + sky * 0.15);
      float extGlow = clamp(sky + 0.30 * exp(-dpx * 0.18), 0.0, 0.80);
      nextW = mix(fold01_2(vec2(u, v)), tri2((w - vec2(-0.09, -0.21)) / 0.075), bBlend);
      childScale = mix(4.0 * span * (dLen / r) / PI, 13.333333, bBlend);
      return vec4(mix(extPhase, fract(0.08 + hull * 0.25), bBlend), mix(extGlow, 0.10 + hull * 0.28, bBlend), 0.0, 0.0);
    }
  `,
  newton: `
    vec4 stepGenDf(
      float wPx, vec2 dW, out vec2 nextW, out float childScale, out float outEdge, out float outOpen
    ) {
      float span = 1.35;
      float zPx = span * wPx;
      vec2 wxDf = df_tri(df_add(uCenterX, df_set(dW.x)));
      vec2 wyDf = df_tri(df_add(uCenterY, df_set(dW.y)));
      vec2 z0x = df_mul(df_set(span), wxDf);
      vec2 z0y = df_mul(df_set(span), wyDf);
      vec2 z0 = vec2(z0x.x + z0x.y, z0y.x + z0y.y);

      float d0 = length(z0 - vec2(1.0, 0.0));
      float d1 = length(z0 - vec2(0.0, 1.0));
      float d2 = length(z0 - vec2(-1.0, 0.0));
      float d3 = length(z0 - vec2(0.0, -1.0));
      vec2 nearRoot = vec2(1.0, 0.0);
      float nearM = 0.0;
      float minD0 = d0;
      if (d1 < minD0) { minD0 = d1; nearRoot = vec2(0.0, 1.0); nearM = 1.0; }
      if (d2 < minD0) { minD0 = d2; nearRoot = vec2(-1.0, 0.0); nearM = 2.0; }
      if (d3 < minD0) { minD0 = d3; nearRoot = vec2(0.0, -1.0); nearM = 3.0; }

      if (minD0 <= 0.11) {
        vec2 dxDf = df_sub(z0x, df_set(nearRoot.x));
        vec2 dyDf = df_sub(z0y, df_set(nearRoot.y));
        float minD0Df = length(vec2(dxDf.x + dxDf.y, dyDf.x + dyDf.y));
        vec2 nxDf = df_tri(df_div(dxDf, df_set(span * 0.055)));
        vec2 nyDf = df_tri(df_div(dyDf, df_set(span * 0.055)));
        nextW = vec2(nxDf.x + nxDf.y, nyDf.x + nyDf.y);
        childScale = 18.181818;
        outEdge = 0.0;
        outOpen = smoothstep(0.11, 0.075, minD0Df);
        return vec4(fract(nearM * 0.25 + 0.10), 0.16, 0.0, 0.0);
      }

      vec2 zx = z0x;
      vec2 zy = z0y;
      vec2 z = z0;
      vec2 dz = vec2(1.0, 0.0);
      float crossTrap = 1e6;
      float hitRoot = -1.0;
      vec2 hitRootVec = nearRoot;
      float iter = 0.0;
      float convEps = 0.00124497;
      float convEps2 = convEps * convEps;
      for (int i = 0; i < 56; i++) {
        vec2 r0 = z - vec2(1.0, 0.0);
        vec2 r1 = z - vec2(0.0, 1.0);
        vec2 r2v = z - vec2(-1.0, 0.0);
        vec2 r3 = z - vec2(0.0, -1.0);
        if (dot(r0, r0) < convEps2) { hitRoot = 0.0; hitRootVec = vec2(1.0, 0.0); iter = float(i); break; }
        if (dot(r1, r1) < convEps2) { hitRoot = 1.0; hitRootVec = vec2(0.0, 1.0); iter = float(i); break; }
        if (dot(r2v, r2v) < convEps2) { hitRoot = 2.0; hitRootVec = vec2(-1.0, 0.0); iter = float(i); break; }
        if (dot(r3, r3) < convEps2) { hitRoot = 3.0; hitRootVec = vec2(0.0, -1.0); iter = float(i); break; }

        vec2 z2f = cmul(z, z);
        vec2 z4f = cmul(z2f, z2f);
        float invD = max(dot(z4f, z4f), 1e-18);
        vec2 invZ4 = vec2(z4f.x, -z4f.y) / invD;
        vec2 df = vec2(0.75 * (1.0 - invZ4.x), -0.75 * invZ4.y);
        dz = cmul(df, dz);

        vec2 z2x = df_sub(df_mul(zx, zx), df_mul(zy, zy));
        vec2 z2y = df_mul(df_set(2.0), df_mul(zx, zy));
        vec2 z3x = df_sub(df_mul(z2x, zx), df_mul(z2y, zy));
        vec2 z3y = df_add(df_mul(z2x, zy), df_mul(z2y, zx));
        vec2 r2z3 = df_add(df_mul(z3x, z3x), df_mul(z3y, z3y));
        if (r2z3.x + r2z3.y < 1e-18) r2z3 = df_set(1e-18);
        vec2 invZ3x = df_div(z3x, r2z3);
        vec2 invZ3y = df_div(vec2(-z3y.x, -z3y.y), r2z3);
        zx = df_add(df_mul(df_set(0.75), zx), df_mul(df_set(0.25), invZ3x));
        zy = df_add(df_mul(df_set(0.75), zy), df_mul(df_set(0.25), invZ3y));
        z = vec2(zx.x + zx.y, zy.x + zy.y);
        crossTrap = min(crossTrap, min(abs(z.x), abs(z.y)));
      }
      if (hitRoot < 0.0) {
        nextW = vec2(0.0);
        childScale = 1.0;
        outEdge = 0.92;
        outOpen = 0.0;
        return vec4(0.5, 0.48, 0.0, 0.0);
      }
      vec2 dxDf = df_sub(zx, df_set(hitRootVec.x));
      vec2 dyDf = df_sub(zy, df_set(hitRootVec.y));
      vec2 dVec = vec2(dxDf.x + dxDf.y, dyDf.x + dyDf.y);
      float dist2 = max(dot(dVec, dVec), 1e-36);
      float dist = sqrt(dist2);
      float rStar = 2.0 / (3.0 * dist);
      float dLen = max(safeLen(dz), 1e-28);
      float de = iter < 0.5 ? 0.55 : (0.5 * dist * log(max(rStar, 1.0001)) / dLen);
      float dpx = de / max(zPx, 1e-28);
      float collar = smoothstep(0.11, 0.28, minD0);
      float sm = iter + 1.0 - log(max(log(max(rStar, 1.0001)) / TAU, 1e-6)) / log(2.0);
      float u = fract(log(max(rStar, 1.0001)) / TAU);
      float bandMask = smoothstep(0.0, 0.09, min(u, 1.0 - u));
      float petalRib = collar * 0.22 * exp(-pow((fract(sm * 0.5) - 0.5) * 5.5, 2.0)) * smoothstep(2.0, 12.0, dpx);
      outEdge = collar * clamp(max(1.0 - smoothstep(0.05, 0.92, dpx), petalRib), 0.0, 1.0);
      outOpen = smoothstep(8.0, 26.0, dpx) * collar * bandMask;
      float extGlow = clamp(exp(-crossTrap * 10.0) * 0.30 + exp(-dpx * 0.20) * 0.28, 0.0, 0.72);
      float glow = mix(0.16, extGlow, collar);
      float rootAng = hitRoot * 1.57079632679;
      float dAng = dist2 > 1e-18 ? atan(dVec.y, dVec.x) : 0.0;
      float v = fract((rootAng - dAng) / TAU);
      nextW = fold01_2(vec2(u, v));
      childScale = 4.0 * span * (dLen / dist) / TAU;
      float ph = fract(hitRoot * 0.25 + mix(0.10, fract(sm * 0.042) * 0.35 + 0.10, collar));
      return vec4(ph, glow, 0.0, 0.0);
    }
  `,
  apollonian: `
    vec4 stepGenDf(
      float wPx, vec2 dW, out vec2 nextW, out float childScale, out float outEdge, out float outOpen
    ) {
      vec2 wxDf = df_tri(df_add(uCenterX, df_set(dW.x)));
      vec2 wyDf = df_tri(df_add(uCenterY, df_set(dW.y)));
      vec2 px = df_tri(df_add(wxDf, df_set(1.0)));
      vec2 py = df_tri(df_add(wyDf, df_set(1.0)));
      float dr = 1.0;
      float trap = 1e6;
      float edge = 0.0;
      float rimDpx = 1e6;
      float hitStep = 0.0;
      float stopped = 0.0;
      for (int i = 0; i < 24; i++) {
        px = df_boxFold(px);
        py = df_boxFold(py);
        vec2 r2d = df_add(df_mul(px, px), df_mul(py, py));
        if (r2d.x + r2d.y < 1e-12) r2d = df_set(1e-12);
        float r2 = r2d.x + r2d.y;
        float r = sqrt(r2);
        float lod = smoothstep(0.08, 0.015, dr * wPx);
        float stepPx = abs(r - 1.140175425) / max(dr * wPx, 1e-24);
        if (lod > 0.002) {
          edge = max(edge, lod * (1.0 - smoothstep(0.05, 0.90, stepPx)));
        }
        trap = min(trap, r2);
        if (r2 >= 1.30) {
          rimDpx = (r - 1.140175425) / max(dr * wPx, 1e-24);
          hitStep = float(i);
          stopped = 1.0;
          break;
        }
        vec2 kd = df_div(df_set(1.30), r2d);
        px = df_mul(px, kd);
        py = df_mul(py, kd);
        dr *= (1.30 / r2);
      }
      outEdge = edge;
      outOpen = stopped > 0.5 ? (smoothstep(6.0, 20.0, rimDpx) * (1.0 - edge)) : 0.0;
      vec2 qx = df_tri(df_sub(px, df_set(1.0)));
      vec2 qy = df_tri(df_sub(py, df_set(1.0)));
      vec2 nxDf = df_tri(df_div(qx, df_set(0.16)));
      vec2 nyDf = df_tri(df_div(qy, df_set(0.16)));
      nextW = vec2(nxDf.x + nxDf.y, nyDf.x + nyDf.y);
      childScale = dr * 6.25;
      float glow = clamp(exp(-trap * 2.0) * 0.44, 0.0, 0.66);
      return vec4(fract(trap * 0.55 + hitStep * 0.13), glow, 0.0, 0.0);
    }
  `,
  mandelbox: `
    vec4 stepGenDf(
      float wPx, vec2 dW, out vec2 nextW, out float childScale, out float outEdge, out float outOpen
    ) {
      vec2 wxDf = df_tri(df_add(uCenterX, df_set(dW.x)));
      vec2 wyDf = df_tri(df_add(uCenterY, df_set(dW.y)));
      float scaleP0 = 2.45;
      vec2 p0x = df_mul(df_set(scaleP0), wxDf);
      vec2 p0y = df_mul(df_set(scaleP0), wyDf);
      vec2 px = p0x;
      vec2 py = p0y;
      float dr = scaleP0;
      float trap = 1e6;
      float axisTrap = 1e6;
      float edge = 0.0;
      float minWallDpx = 1e6;
      for (int i = 0; i < 8; i++) {
        float lod = smoothstep(0.08, 0.015, dr * wPx);
        vec2 pf = vec2(px.x + px.y, py.x + py.y);
        float wallBox = min(abs(abs(pf.x) - 1.0), abs(abs(pf.y) - 1.0));
        px = df_boxFold(px);
        py = df_boxFold(py);
        vec2 r2d = df_add(df_mul(px, px), df_mul(py, py));
        float r2 = max(r2d.x + r2d.y, 1e-12);
        float r = sqrt(r2);
        float wallBall = min(abs(r - 0.5), abs(r - 1.0));
        float stepDpx = min(wallBox, wallBall) / max(dr * wPx, 1e-24);
        minWallDpx = min(minWallDpx, stepDpx);
        if (lod > 0.002) {
          edge = max(edge, lod * (1.0 - smoothstep(0.05, 0.88, stepDpx)));
        }
        if (r2 < 0.25) {
          px = df_mul(px, df_set(4.0));
          py = df_mul(py, df_set(4.0));
          dr *= 4.0;
        } else if (r2 < 1.0) {
          vec2 invd = df_div(df_set(1.0), r2d);
          px = df_mul(px, invd);
          py = df_mul(py, invd);
          dr /= r2;
        }
        px = df_add(df_mul(px, df_set(-1.82)), p0x);
        py = df_add(df_mul(py, df_set(-1.82)), p0y);
        dr = dr * 1.82 + scaleP0;
        pf = vec2(px.x + px.y, py.x + py.y);
        trap = min(trap, dot(pf, pf));
        axisTrap = min(axisTrap, min(abs(pf.x), abs(pf.y)));
        if (dot(pf, pf) > 256.0) break;
      }
      outEdge = edge;
      outOpen = smoothstep(8.0, 24.0, minWallDpx) * (1.0 - edge);
      vec2 nxDf = df_tri(df_div(df_sub(wxDf, df_set(0.90)), df_set(0.06)));
      vec2 nyDf = df_tri(df_div(df_sub(wyDf, df_set(0.90)), df_set(0.06)));
      nextW = vec2(nxDf.x + nxDf.y, nyDf.x + nyDf.y);
      childScale = 16.666667;
      float glow = clamp(exp(-abs(trap - 0.34) * 9.0) * 0.42 + exp(-axisTrap * 12.0) * 0.28, 0.0, 0.74);
      return vec4(fract(trap * 0.48 + axisTrap * 0.18), glow, 0.0, 0.0);
    }
  `,
}

const BAKE_MAIN = `
  void main() {
    float aspect = uRes.x / max(uRes.y, 1.0);
    vec2 pScreen = vec2((vUv.x - 0.5) * aspect, vUv.y - 0.5);
    vec2 dW = vec2(
      uChartJ.x * pScreen.x + uChartJ.y * pScreen.y,
      uChartJ.z * pScreen.x + uChartJ.w * pScreen.y
    );
    vec2 wx = tri2(uCenter + dW);
    float wPx = length(uChartJ.xz) / max(uCssH, 1.0);

    vec2 phaseVec = vec2(0.0);
    float wSq = 0.0;
    float wSum = 0.0;
    float accGlow = 0.0;
    float edgeU = 0.0;
    float basinGate = 1.0;

    for (int gen = 0; gen < 5; gen++) {
      float genLod = (gen == 0) ? 1.0 : smoothstep(0.068, 0.014, wPx);
      if (genLod <= 0.002 || basinGate <= 0.002) break;
      vec2 nextW = vec2(0.0);
      float childScale = 1.0;
      float gEdge = 0.0;
      float gOpen = 0.0;
      vec4 res = stepGen(wx, wPx, nextW, childScale, gEdge, gOpen);
      float nextWpx = wPx * childScale;
      float nextLod = (gen == 4) ? 0.0 : smoothstep(0.068, 0.014, nextWpx);
      float handoff = 1.0 - nextLod * gOpen;
      float effColorW = genLod * basinGate * max(handoff, gEdge);
      float effEdge = genLod * basinGate * gEdge;

      float a = TAU * fract(res.x + (float(gen) + uGenOffset) * 0.17);
      phaseVec += effColorW * vec2(cos(a), sin(a));
      wSq += effColorW * effColorW;
      wSum += effColorW;
      accGlow += effColorW * res.y;
      edgeU = 1.0 - (1.0 - edgeU) * (1.0 - clamp(effEdge, 0.0, 0.96));

      basinGate *= gOpen;
      wx = nextW;
      wPx = nextWpx;
    }

    float invL2 = 1.0 / max(sqrt(wSq), 1e-4);
    float invL1 = 1.0 / max(wSum, 1e-4);
    vec2 pNorm = clamp(phaseVec * invL2 * 0.78, -1.0, 1.0);
    accGlow = clamp(accGlow * invL1, 0.0, 0.88);

    float dither = (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
    vec2 rg = clamp(pNorm * 0.5 + 0.5 + dither, 0.0, 1.0);
    gl_FragColor = vec4(rg, clamp(edgeU, 0.0, 0.96), accGlow);
  }
`

const BAKE_MAIN_DEEP = `
  void main() {
    float aspect = uRes.x / max(uRes.y, 1.0);
    vec2 pScreen = vec2((vUv.x - 0.5) * aspect, vUv.y - 0.5);
    vec2 dW = vec2(
      uChartJ.x * pScreen.x + uChartJ.y * pScreen.y,
      uChartJ.z * pScreen.x + uChartJ.w * pScreen.y
    );
    vec2 wx = vec2(0.0);
    float wPx = length(uChartJ.xz) / max(uCssH, 1.0);

    vec2 phaseVec = vec2(0.0);
    float wSq = 0.0;
    float wSum = 0.0;
    float accGlow = 0.0;
    float edgeU = 0.0;
    float basinGate = 1.0;

    for (int gen = 0; gen < 5; gen++) {
      float genLod = (gen == 0) ? 1.0 : smoothstep(0.068, 0.014, wPx);
      if (genLod <= 0.002 || basinGate <= 0.002) break;
      vec2 nextW = vec2(0.0);
      float childScale = 1.0;
      float gEdge = 0.0;
      float gOpen = 0.0;
      vec4 res;
      if (gen == 0) {
        res = stepGenDf(wPx, dW, nextW, childScale, gEdge, gOpen);
      } else {
        res = stepGen(wx, wPx, nextW, childScale, gEdge, gOpen);
      }
      float nextWpx = wPx * childScale;
      float nextLod = (gen == 4) ? 0.0 : smoothstep(0.068, 0.014, nextWpx);
      float handoff = 1.0 - nextLod * gOpen;
      float effColorW = genLod * basinGate * max(handoff, gEdge);
      float effEdge = genLod * basinGate * gEdge;

      float a = TAU * fract(res.x + (float(gen) + uGenOffset) * 0.17);
      phaseVec += effColorW * vec2(cos(a), sin(a));
      wSq += effColorW * effColorW;
      wSum += effColorW;
      accGlow += effColorW * res.y;
      edgeU = 1.0 - (1.0 - edgeU) * (1.0 - clamp(effEdge, 0.0, 0.96));

      basinGate *= gOpen;
      wx = nextW;
      wPx = nextWpx;
    }

    float invL2 = 1.0 / max(sqrt(wSq), 1e-4);
    float invL1 = 1.0 / max(wSum, 1e-4);
    vec2 pNorm = clamp(phaseVec * invL2 * 0.78, -1.0, 1.0);
    accGlow = clamp(accGlow * invL1, 0.0, 0.88);

    float dither = (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
    vec2 rg = clamp(pNorm * 0.5 + 0.5 + dither, 0.0, 1.0);
    gl_FragColor = vec4(rg, clamp(edgeU, 0.0, 0.96), accGlow);
  }
`

const SCREEN_FRAG = `
  precision highp float;
  varying vec2 vUv;
  uniform sampler2D uField;
  uniform float uColorShift;
  uniform float uIsLight;
  uniform vec2 uUvScale;
  uniform vec2 uUvMax;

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
    vec3 c = clamp(lin, 0.0, 1.0);
    vec3 sr = sqrt(c);
    vec3 qr = sqrt(sr);
    return (0.0159854 * qr + 1.5737423 * sr + 3.0876415 * (qr * sr)) / (1.0 + 3.4289003 * qr + 0.2485992 * sr);
  }

  void main() {
    vec2 uvMax = min(vUv * uUvScale, uUvMax);
    vec4 f = texture2D(uField, uvMax);
    vec2 pVec = f.rg * 2.0 - 1.0;
    float coherence = clamp(length(pVec), 0.0, 1.0);
    float edge = f.b;
    float glow = f.a;

    float H = 6.28318530718 * uColorShift + 1.55 * pVec.x + 1.30 * pVec.y + 0.62 * edge + 0.75 * glow;
    float L;
    float rawC;
    if (uIsLight > 0.5) {
      float g0 = max(glow, 0.0);
      float gs = sqrt(g0);
      float gq = sqrt(gs);
      float g = (g0 * (0.3834582 * gq + 1.1664578 * gs)) / (1.0 + 0.55 * gq);
      L = 0.968 - 0.055 * g - 0.205 * edge;
      rawC = 0.012 + 0.054 * g + 0.088 * edge;
    } else {
      float g0 = max(glow, 0.0);
      float g = (g0 * sqrt(sqrt(g0))) * (0.45 + 0.55 * coherence);
      L = 0.10 + 0.24 * g + 0.56 * edge;
      rawC = 0.022 + 0.095 * g + 0.092 * edge * (1.0 - 0.32 * edge);
    }
    float redGuard = 1.0 - 0.42 * smoothstep(0.10, 1.0, cos(H - 0.48));
    float C = min(rawC * redGuard, 0.135);
    gl_FragColor = vec4(oklabToSrgb(L, C * cos(H), C * sin(H)), 1.0);
  }
`

interface BakeProgramEntry {
  prog: WebGLProgram
  aPos: number
  uRes: WebGLUniformLocation | null
  uCssH: WebGLUniformLocation | null
  uCenter: WebGLUniformLocation | null
  uCenterX: WebGLUniformLocation | null
  uCenterY: WebGLUniformLocation | null
  uChartJ: WebGLUniformLocation | null
  uGenOffset: WebGLUniformLocation | null
  uZero: WebGLUniformLocation | null
}

interface ScreenProgramEntry {
  prog: WebGLProgram
  aPos: number
  uField: WebGLUniformLocation | null
  uColorShift: WebGLUniformLocation | null
  uIsLight: WebGLUniformLocation | null
  uUvScale: WebGLUniformLocation | null
  uUvMax: WebGLUniformLocation | null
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
  private deepBakeCache: Partial<Record<FractalId, BakeProgramEntry>> = {}
  private screenProg: ScreenProgramEntry | null = null
  private quadBuf: WebGLBuffer | null = null
  private fbo: WebGLFramebuffer | null = null
  private fboTex: WebGLTexture | null = null
  private fboW = 0
  private fboH = 0
  private bakeW = 0
  private bakeH = 0

  private cameras: Record<FractalId, FractalCamera>
  private activeId: FractalId = 'mandelbrot'
  private isLight = false
  private colorShift = 0.56
  private dirty = true
  private isMoving = false
  private paused = false
  private scrollPaused = false
  private software = false
  private reducedMotion = false
  private adaptiveScale = 1.0
  private hasEmittedReady = false
  private usingDf = false

  private velX = 0
  private velY = 0
  private zoomAnim: {
    px: number
    py: number
    remaining: number
  } | null = null

  private rafId = 0
  private lastTs = 0
  private lastScreenTs = 0
  private lastRenderMs = 2
  private wasDirtyLastFrame = false
  private settleTimer: number | undefined
  private idleTimer: number | undefined
  private prewarmTimer: number | undefined
  private destroyed = false
  private motionMedia: MediaQueryList | undefined
  private onMotionChangeBound: () => void
  private onResizeBound: () => void
  private onVisibilityBound: () => void
  private tickBound: (now: number) => void

  constructor(canvas: HTMLCanvasElement, callbacks: FractalEngineCallbacks = {}) {
    this.canvas = canvas
    this.callbacks = callbacks
    this.cameras = Object.fromEntries(
      FRACTAL_DEFS.map(def => [def.id, createCamera(def.initX, def.initY, def.id, def.initScale)]),
    ) as Record<FractalId, FractalCamera>

    this.gl = canvas.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'high-performance' })
    this.software = isSoftwareRenderer(this.gl)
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
      if (this.reducedMotion) this.clearIdleTimer()
      else this.scheduleIdleTick()
    }
    this.motionMedia?.addEventListener?.('change', this.onMotionChangeBound)

    this.onResizeBound = () => {
      this.markDirty(false)
    }
    this.onVisibilityBound = () => {
      if (document.hidden) {
        this.clearIdleTimer()
      } else if (!this.paused && !this.destroyed) {
        this.lastTs = performance.now()
        this.ensureLoop()
      }
    }
    this.tickBound = now => this.tick(now)
    window.addEventListener('resize', this.onResizeBound)
    document.addEventListener('visibilitychange', this.onVisibilityBound)

    this.lastTs = performance.now()
    this.ensureLoop()
  }

  private compileShader(type: number, src: string): WebGLShader | null {
    const gl = this.gl
    if (!gl) return null
    const sh = gl.createShader(type)
    if (!sh) return null
    gl.shaderSource(sh, src)
    gl.compileShader(sh)
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      console.error('[FractalEngine] Shader compile error:', gl.getShaderInfoLog(sh))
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
    if (!vs || !fs) {
      if (vs) gl.deleteShader(vs)
      if (fs) gl.deleteShader(fs)
      return null
    }
    const prog = gl.createProgram()
    if (!prog) return null
    gl.attachShader(prog, vs)
    gl.attachShader(prog, fs)
    gl.linkProgram(prog)
    gl.deleteShader(vs)
    gl.deleteShader(fs)
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      console.error('[FractalEngine] Program link error:', gl.getProgramInfoLog(prog))
      gl.deleteProgram(prog)
      return null
    }
    return prog
  }

  private getBakeProgram(id: FractalId, useDf = false): BakeProgramEntry | null {
    const cache = useDf ? this.deepBakeCache : this.bakeCache
    const cached = cache[id]
    if (cached) return cached
    const gl = this.gl
    const body = BAKE_BODIES[id]
    const deepBody = BAKE_DEEP_BODIES[id]
    if (!gl || !body || (useDf && !deepBody)) return null
    const src = useDf
      ? BAKE_COMMON + body + BAKE_DEEP_COMMON + deepBody + BAKE_MAIN_DEEP
      : BAKE_COMMON + body + BAKE_MAIN
    const prog = this.linkProgram(src)
    if (!prog) return null
    const entry: BakeProgramEntry = {
      prog,
      aPos: gl.getAttribLocation(prog, 'aPos'),
      uRes: gl.getUniformLocation(prog, 'uRes'),
      uCssH: gl.getUniformLocation(prog, 'uCssH'),
      uCenter: gl.getUniformLocation(prog, 'uCenter'),
      uCenterX: gl.getUniformLocation(prog, 'uCenterX'),
      uCenterY: gl.getUniformLocation(prog, 'uCenterY'),
      uChartJ: gl.getUniformLocation(prog, 'uChartJ'),
      uGenOffset: gl.getUniformLocation(prog, 'uGenOffset'),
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
      uUvScale: gl.getUniformLocation(prog, 'uUvScale'),
      uUvMax: gl.getUniformLocation(prog, 'uUvMax'),
    }
    return this.screenProg
  }

  private schedulePrewarm() {
    window.clearTimeout(this.prewarmTimer)
    if (this.destroyed || this.paused || this.software) return
    const nextDef = FRACTAL_DEFS.find(def => !this.bakeCache[def.id])
    if (nextDef) {
      this.prewarmTimer = window.setTimeout(() => {
        if (this.destroyed || this.paused || this.software) return
        if (!this.isMoving && !this.dirty) {
          this.getBakeProgram(nextDef.id, false)
        }
        this.schedulePrewarm()
      }, 110)
      return
    }
    if (!this.deepBakeCache[this.activeId]) {
      this.prewarmTimer = window.setTimeout(() => {
        if (this.destroyed || this.paused || this.software) return
        if (!this.isMoving && !this.dirty) {
          this.getBakeProgram(this.activeId, true)
        }
      }, 110)
    }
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

  private clearIdleTimer() {
    if (this.idleTimer !== undefined) {
      window.clearTimeout(this.idleTimer)
      this.idleTimer = undefined
    }
  }

  private isInteracting(): boolean {
    return this.dirty
      || this.zoomAnim !== null
      || Math.abs(this.velX) > 1e-4
      || Math.abs(this.velY) > 1e-4
      || !this.hasEmittedReady
  }

  private scheduleIdleTick() {
    this.clearIdleTimer()
    if (this.destroyed || this.paused || this.scrollPaused || this.reducedMotion || document.hidden || this.rafId) return
    const delay = this.software
      ? Math.round(clamp(this.lastRenderMs * 10, 180, 500))
      : 80
    this.idleTimer = window.setTimeout(() => {
      this.idleTimer = undefined
      if (this.destroyed || this.paused || this.scrollPaused || this.reducedMotion || document.hidden) return
      if (!this.rafId) {
        this.rafId = requestAnimationFrame(this.tickBound)
      }
    }, delay)
  }

  private ensureLoop() {
    if (this.destroyed || this.paused || document.hidden) return
    this.clearIdleTimer()
    if (!this.rafId) {
      this.rafId = requestAnimationFrame(this.tickBound)
    }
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
        this.ensureLoop()
      }, 95)
    }
    this.ensureLoop()
  }

  public setFractal(id: FractalId) {
    if (id !== this.activeId) {
      this.activeId = id
      this.usingDf = false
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
      this.clearIdleTimer()
      cancelAnimationFrame(this.rafId)
      this.rafId = 0
    } else if (!this.destroyed) {
      this.lastTs = performance.now()
      if (this.dirty) {
        this.bakeField()
        this.renderScreen()
      }
      this.ensureLoop()
    }
  }

  public setScrollPaused(paused: boolean) {
    if (this.scrollPaused === paused) return
    this.scrollPaused = paused
    if (paused) {
      this.clearIdleTimer()
    } else if (!this.destroyed && !this.paused && !document.hidden) {
      this.lastTs = performance.now()
      if (this.isInteracting()) this.ensureLoop()
      else this.scheduleIdleTick()
    }
  }

  public setVelocity(vx: number, vy: number) {
    this.velX = vx
    this.velY = vy
    if (Math.abs(vx) > 1e-4 || Math.abs(vy) > 1e-4) this.ensureLoop()
  }

  public panByPixels(dx: number, dy: number, viewHeight: number) {
    const h = Math.max(viewHeight, 1)
    panCamera(this.cameras[this.activeId], -dx / h, dy / h)
    this.markDirty(true)
    this.emitTelemetry()
  }

  public zoomAtClient(clientX: number, clientY: number, rect: DOMRect, deltaZ: number) {
    if (!deltaZ || !Number.isFinite(deltaZ)) return
    const h = Math.max(rect.height, 1)
    const px = (clientX - rect.left - rect.width * 0.5) / h
    const py = -(clientY - rect.top - rect.height * 0.5) / h
    zoomCameraAt(this.cameras[this.activeId], px, py, deltaZ)
    this.markDirty(true)
    this.emitTelemetry()
  }

  public zoomCenter(deltaZ: number) {
    if (!deltaZ || !Number.isFinite(deltaZ)) return
    if (this.reducedMotion) {
      zoomCameraAt(this.cameras[this.activeId], 0, 0, deltaZ)
      this.markDirty(true)
      this.emitTelemetry()
      return
    }
    const existing = this.zoomAnim ? this.zoomAnim.remaining : 0
    this.zoomAnim = { px: 0, py: 0, remaining: existing + deltaZ }
    this.ensureLoop()
  }

  public animateZoomAt(clientX: number, clientY: number, rect: DOMRect, totalDeltaZ: number) {
    if (!totalDeltaZ || !Number.isFinite(totalDeltaZ)) return
    if (this.reducedMotion) {
      this.zoomAtClient(clientX, clientY, rect, totalDeltaZ)
      return
    }
    const h = Math.max(rect.height, 1)
    const px = (clientX - rect.left - rect.width * 0.5) / h
    const py = -(clientY - rect.top - rect.height * 0.5) / h
    this.zoomAnim = { px, py, remaining: totalDeltaZ }
    this.ensureLoop()
  }

  public resetCurrent(syncRedraw = false) {
    const def = FRACTAL_DEF_MAP[this.activeId]
    this.cameras[this.activeId] = createCamera(def.initX, def.initY, this.activeId, def.initScale)
    this.usingDf = false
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

  private isCoarseOrMobile(): boolean {
    if (typeof window === 'undefined') return false
    return window.innerWidth < 768 || Boolean(window.matchMedia?.('(pointer: coarse)').matches)
  }

  private bakeField() {
    const gl = this.gl
    if (!gl || !this.quadBuf || !this.fbo) return
    const rect = this.canvas.getBoundingClientRect()
    const cssW = Math.max(rect.width, this.canvas.clientWidth, 2)
    const cssH = Math.max(rect.height, this.canvas.clientHeight, 2)
    const isMobile = this.isCoarseOrMobile()
    const devDpr = (typeof window !== 'undefined' ? window.devicePixelRatio : 1) || 1
    const fullDpr = this.software ? 1.0 : Math.min(devDpr, isMobile ? 1.65 : 2.0)

    const fullW = Math.max(2, Math.round(cssW * fullDpr))
    const fullH = Math.max(2, Math.round(cssH * fullDpr))
    if (this.canvas.width !== fullW || this.canvas.height !== fullH) {
      this.canvas.width = fullW
      this.canvas.height = fullH
    }
    this.ensureFboSize(fullW, fullH)

    const moveRatio = this.isMoving ? (this.software ? 0.52 : (isMobile ? 0.58 : 0.72)) * this.adaptiveScale : 1.0
    const bw = Math.max(2, Math.min(fullW, Math.round(fullW * moveRatio)))
    const bh = Math.max(2, Math.min(fullH, Math.round(fullH * moveRatio)))
    this.bakeW = bw
    this.bakeH = bh

    const cam = this.cameras[this.activeId]
    const sc = chartScaleOf(cam.chartJ)
    const useDf = this.usingDf ? sc < 0.0135 : sc < 0.012
    this.usingDf = useDf
    const entry = this.getBakeProgram(this.activeId, useDf)
    if (!entry) return

    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo)
    gl.viewport(0, 0, bw, bh)
    gl.useProgram(entry.prog)
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadBuf)
    gl.enableVertexAttribArray(entry.aPos)
    gl.vertexAttribPointer(entry.aPos, 2, gl.FLOAT, false, 0, 0)

    gl.uniform2f(entry.uRes, bw, bh)
    gl.uniform1f(entry.uCssH, cssH)
    if (entry.uCenter) gl.uniform2f(entry.uCenter, cam.chartX, cam.chartY)
    if (useDf) {
      const [cxHi, cxLo] = splitDf64(cam.chartX)
      const [cyHi, cyLo] = splitDf64(cam.chartY)
      if (entry.uCenterX) gl.uniform2f(entry.uCenterX, cxHi, cxLo)
      if (entry.uCenterY) gl.uniform2f(entry.uCenterY, cyHi, cyLo)
      if (entry.uZero) gl.uniform1f(entry.uZero, 0.0)
    }
    gl.uniform4f(entry.uChartJ, cam.chartJ[0], cam.chartJ[1], cam.chartJ[2], cam.chartJ[3])
    gl.uniform1f(entry.uGenOffset, cam.genOffset)

    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    this.dirty = false
  }

  private renderScreen() {
    const gl = this.gl
    const scr = this.getScreenProgram()
    if (!gl || !scr || !this.quadBuf || !this.fboTex) return
    const t0 = performance.now()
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
    const sx = this.fboW > 0 ? this.bakeW / this.fboW : 1.0
    const sy = this.fboH > 0 ? this.bakeH / this.fboH : 1.0
    const mx = this.bakeW < this.fboW && this.fboW > 0 ? Math.max(0.0, (this.bakeW - 0.6) / this.fboW) : 1.0
    const my = this.bakeH < this.fboH && this.fboH > 0 ? Math.max(0.0, (this.bakeH - 0.6) / this.fboH) : 1.0
    if (scr.uUvScale) gl.uniform2f(scr.uUvScale, sx, sy)
    if (scr.uUvMax) gl.uniform2f(scr.uUvMax, mx, my)
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    const t1 = performance.now()
    this.lastScreenTs = t1
    this.lastRenderMs = 0.7 * this.lastRenderMs + 0.3 * (t1 - t0)
  }

  private tick(now: number) {
    this.rafId = 0
    if (this.destroyed || this.paused) return
    const rawMs = now - this.lastTs
    const dt = Math.min(0.05, rawMs / 1000)
    this.lastTs = now

    if (this.wasDirtyLastFrame && this.isMoving && (this.software || this.isCoarseOrMobile()) && rawMs > 0 && rawMs < 250) {
      const minScale = this.software ? 0.50 : 0.60
      if (rawMs > 22) this.adaptiveScale = Math.max(minScale, this.adaptiveScale * 0.90)
      else if (rawMs < 14.5) this.adaptiveScale = Math.min(1.0, this.adaptiveScale * 1.04)
    }

    if (!this.reducedMotion && !document.hidden) {
      this.colorShift += Math.min(0.5, rawMs / 1000) * 0.030
    }

    if (this.zoomAnim) {
      const cam = this.cameras[this.activeId]
      const step = this.zoomAnim.remaining * Math.min(1, dt * 11)
      if (Math.abs(this.zoomAnim.remaining) < 0.008) {
        zoomCameraAt(cam, this.zoomAnim.px, this.zoomAnim.py, this.zoomAnim.remaining)
        this.zoomAnim = null
      } else {
        zoomCameraAt(cam, this.zoomAnim.px, this.zoomAnim.py, step)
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
      const wasDirty = this.dirty
      if (this.dirty) this.bakeField()
      const shouldDrawScreen = wasDirty || !this.hasEmittedReady || this.zoomAnim !== null || this.velX !== 0 || this.velY !== 0 || !this.scrollPaused
      if (shouldDrawScreen) {
        this.renderScreen()
      }
      this.wasDirtyLastFrame = wasDirty
      if (!this.hasEmittedReady) {
        this.hasEmittedReady = true
        this.emitTelemetry()
        this.callbacks.onReady?.()
        this.schedulePrewarm()
      }
    }

    if (this.isInteracting()) {
      this.clearIdleTimer()
      this.rafId = requestAnimationFrame(this.tickBound)
    } else if (!this.reducedMotion && !document.hidden && !this.paused && !this.scrollPaused) {
      this.scheduleIdleTick()
    }
  }

  public destroy() {
    this.destroyed = true
    this.clearIdleTimer()
    cancelAnimationFrame(this.rafId)
    this.rafId = 0
    window.clearTimeout(this.settleTimer)
    window.clearTimeout(this.prewarmTimer)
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
      for (const entry of Object.values(this.deepBakeCache)) {
        if (entry) gl.deleteProgram(entry.prog)
      }
    }
  }
}
