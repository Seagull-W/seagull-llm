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
    initX: 0.0,
    initY: 0.0,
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

const HOME_POCKETS: Record<FractalId, { wx: number; wy: number; r: number }> = {
  mandelbrot: { wx: 0.35, wy: 0.0, r: 0.16 },
  julia: { wx: -0.19, wy: 0.22, r: 0.16 },
  'burning-ship': { wx: -0.09, wy: -0.21, r: 0.075 },
  newton: { wx: 1.0 / 1.35, wy: 0.0, r: 0.055 },
  apollonian: { wx: 0.0, wy: 0.0, r: 0.16 },
  mandelbox: { wx: 0.90, wy: 0.90, r: 0.06 },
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
  dpx: number
  nextWx: number
  nextWy: number
  J: [number, number, number, number]
  childScale: number
}

function stepOneGenCpu(id: FractalId, wx: number, wy: number, wPx: number): CpuStepResult {
  const hp = HOME_POCKETS[id]

  if (id === 'mandelbrot') {
    const span = 1.35
    const cx = -0.65 + span * wx
    const cy = span * wy
    const cPx = span * wPx
    let zx = 0, zy = 0, dzx = 0, dzy = 0, escaped = false
    for (let i = 0; i < 220; i++) {
      const ndx = 2 * (zx * dzx - zy * dzy) + 1
      const ndy = 2 * (zx * dzy + zy * dzx)
      dzx = ndx
      dzy = ndy
      const nzx = zx * zx - zy * zy + cx
      const nzy = 2 * zx * zy + cy
      zx = nzx
      zy = nzy
      if (zx * zx + zy * zy > BAIL_R2) {
        escaped = true
        break
      }
    }
    if (!escaped) {
      const u = (wx - hp.wx) / hp.r
      const v = (wy - hp.wy) / hp.r
      return {
        dpx: 1e6,
        nextWx: tri(u),
        nextWy: tri(v),
        J: [triDeriv(u) / hp.r, 0, 0, triDeriv(v) / hp.r],
        childScale: 1 / hp.r,
      }
    }
    const r2 = zx * zx + zy * zy
    const r = Math.sqrt(r2)
    const dLen = Math.max(Math.hypot(dzx, dzy), 1e-30)
    const de = (0.5 * r * Math.log(r)) / dLen
    const dpx = de / Math.max(cPx, 1e-30)
    const kFactor = span / (TAU * r2)
    const ax = (dzx * zx + dzy * zy) * kFactor
    const ay = (dzy * zx - dzx * zy) * kFactor
    const u = clamp(Math.log(r) / TAU - 1.0, 0.0, 1.0)
    const v = fract(Math.atan2(zy, zx) / TAU)
    const fu = fold01Deriv(u)
    const fv = fold01Deriv(v)
    const nearFold = Math.min(Math.abs(u - 0.5), u, 1 - u, Math.abs(v - 0.5), v, 1 - v)
    return {
      dpx: nearFold < 0.05 || Math.min(u, 1 - u) < 0.09 ? 0 : dpx,
      nextWx: fold01(u),
      nextWy: fold01(v),
      J: [fu * ax, -fu * ay, fv * ay, fv * ax],
      childScale: (4 * span * (dLen / r)) / TAU,
    }
  }

  if (id === 'julia') {
    const span = 1.45
    const zPx = span * wPx
    const cJx = -0.24, cJy = 0.655, kx = 0.046, ky = 0.019
    let zx = span * wx, zy = span * wy, dzx = 1, dzy = 0, escaped = false
    for (let i = 0; i < 150; i++) {
      const r2 = Math.max(zx * zx + zy * zy, 1e-12)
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
      if (zx * zx + zy * zy > BAIL_R2) {
        escaped = true
        break
      }
    }
    if (!escaped) {
      const u = (wx - hp.wx) / hp.r
      const v = (wy - hp.wy) / hp.r
      return {
        dpx: 1e6,
        nextWx: tri(u),
        nextWy: tri(v),
        J: [triDeriv(u) / hp.r, 0, 0, triDeriv(v) / hp.r],
        childScale: 1 / hp.r,
      }
    }
    const r2 = zx * zx + zy * zy
    const r = Math.sqrt(r2)
    const dLen = Math.max(Math.hypot(dzx, dzy), 1e-30)
    const de = (0.5 * r * Math.log(r)) / dLen
    const dpx = de / Math.max(zPx, 1e-30)
    const kFactor = span / (TAU * r2)
    const ax = (dzx * zx + dzy * zy) * kFactor
    const ay = (dzy * zx - dzx * zy) * kFactor
    const u = clamp(Math.log(r) / TAU - 1.0, 0.0, 1.0)
    const v = fract(Math.atan2(zy, zx) / TAU)
    const fu = fold01Deriv(u)
    const fv = fold01Deriv(v)
    const nearFold = Math.min(Math.abs(u - 0.5), u, 1 - u, Math.abs(v - 0.5), v, 1 - v)
    return {
      dpx: nearFold < 0.05 || Math.min(u, 1 - u) < 0.09 ? 0 : dpx,
      nextWx: fold01(u),
      nextWy: fold01(v),
      J: [fu * ax, -fu * ay, fv * ay, fv * ax],
      childScale: (4 * span * (dLen / r)) / TAU,
    }
  }

  if (id === 'burning-ship') {
    const span = 0.088
    const cPx = span * wPx
    const cx = -1.758 + span * wx
    const cy = -0.028 - span * wy
    let zx = 0, zy = 0, j00 = 0, j01 = 0, j10 = 0, j11 = 0, escaped = false, creaseHit = false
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
      const dLen = Math.max(Math.hypot(j00, j10) / span, 1)
      if (i >= 2) {
        const ma = Math.min(Math.abs(zx), Math.abs(zy))
        if (ma / (dLen * cPx) < 12.0) creaseHit = true
      }
      const nzx = zx * zx - zy * zy + cx
      const nzy = 2 * Math.abs(zx * zy) + cy
      zx = nzx
      zy = nzy
      if (zx * zx + zy * zy > BAIL_R2) {
        escaped = true
        break
      }
    }
    if (!escaped) {
      const u = (wx - hp.wx) / hp.r
      const v = (wy - hp.wy) / hp.r
      return {
        dpx: 1e6,
        nextWx: tri(u),
        nextWy: tri(v),
        J: [triDeriv(u) / hp.r, 0, 0, triDeriv(v) / hp.r],
        childScale: 1 / hp.r,
      }
    }
    const r2 = zx * zx + zy * zy
    const r = Math.sqrt(r2)
    const dLen = Math.max(Math.hypot(j00, j10) / span, 1e-30)
    const de = (0.5 * r * Math.log(r)) / dLen
    const dpx = de / Math.max(cPx, 1e-30)
    const invPiR2 = 1 / (Math.PI * r2)
    const ux = (zx * j00 + zy * j10) * invPiR2
    const uy = (zx * j01 + zy * j11) * invPiR2
    const vx = (-zy * j00 + zx * j10) * invPiR2
    const vy = (-zy * j01 + zx * j11) * invPiR2
    const u = fract(Math.log(r) / Math.PI)
    const v = fract(Math.atan2(zy, zx) / Math.PI)
    const fu = fold01Deriv(u)
    const fv = fold01Deriv(v)
    const nearFold = Math.min(Math.abs(u - 0.5), u, 1 - u, Math.abs(v - 0.5), v, 1 - v)
    return {
      dpx: nearFold < 0.05 || Math.min(u, 1 - u) < 0.09 || creaseHit ? 0 : dpx,
      nextWx: fold01(u),
      nextWy: fold01(v),
      J: [fu * ux, fu * uy, fv * vx, fv * vy],
      childScale: (4 * span * (dLen / r)) / Math.PI,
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
      return {
        dpx: (0.11 - minD0) / Math.max(zPx, 1e-30),
        nextWx: tri(u),
        nextWy: tri(v),
        J: [triDeriv(u) / hp.r, 0, 0, triDeriv(v) / hp.r],
        childScale: 1 / hp.r,
      }
    }
    let zx = z0x, zy = z0y, dzx = 1, dzy = 0, hitRoot = -1, iter = 0
    const convEps = 2 / (3 * BAIL_R)
    const convEps2 = convEps * convEps
    for (let i = 0; i < 64; i++) {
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
      const z2x = zx * zx - zy * zy, z2y = 2 * zx * zy
      const z3x = z2x * zx - z2y * zy, z3y = z2x * zy + z2y * zx
      const z4x = z2x * z2x - z2y * z2y, z4y = 2 * z2x * z2y
      const invD = Math.max(z4x * z4x + z4y * z4y, 1e-18)
      const invZ4x = z4x / invD, invZ4y = -z4y / invD
      const dfx = 0.75 * (1 - invZ4x), dfy = -0.75 * invZ4y
      const ndzx = dfx * dzx - dfy * dzy, ndzy = dfx * dzy + dfy * dzx
      dzx = ndzx
      dzy = ndzy
      const numx = 3 * z4x + 1, numy = 3 * z4y, denx = 4 * z3x, deny = 4 * z3y
      const dd = Math.max(denx * denx + deny * deny, 1e-18)
      zx = (numx * denx + numy * deny) / dd
      zy = (numy * denx - numx * deny) / dd
    }
    if (hitRoot < 0 || minD0 < 0.28) {
      return { dpx: 0, nextWx: 0, nextWy: 0, J: [1, 0, 0, 1], childScale: 1 }
    }
    const rx = roots[hitRoot][0], ry = roots[hitRoot][1]
    const dx = zx - rx, dy = zy - ry
    const dist2 = Math.max(dx * dx + dy * dy, 1e-36)
    const dist = Math.sqrt(dist2)
    const rStar = 2.0 / (3.0 * dist)
    const dLen = Math.max(Math.hypot(dzx, dzy), 1e-30)
    const de = iter === 0 ? 0.55 : (0.5 * dist * Math.log(rStar)) / dLen
    const dpx = Math.min(de / Math.max(zPx, 1e-30), (minD0 - 0.11) / Math.max(zPx, 1e-30))
    const u = fract(Math.log(rStar) / TAU)
    const v = fract((Math.atan2(ry, rx) - Math.atan2(dy, dx)) / TAU)
    const kFactor = -span / (TAU * dist2)
    const ax = (dzx * dx + dzy * dy) * kFactor
    const ay = (dzy * dx - dzx * dy) * kFactor
    const fu = fold01Deriv(u)
    const fv = fold01Deriv(v)
    const nearFold = Math.min(Math.abs(u - 0.5), u, 1 - u, Math.abs(v - 0.5), v, 1 - v)
    return {
      dpx: nearFold < 0.05 || Math.min(u, 1 - u) < 0.09 ? 0 : dpx,
      nextWx: fold01(u),
      nextWy: fold01(v),
      J: [fu * ax, -fu * ay, fv * ay, fv * ax],
      childScale: (4 * span * (dLen / dist)) / TAU,
    }
  }

  if (id === 'apollonian') {
    let px = tri(wx + 1.0)
    let py = tri(wy + 1.0)
    let m00 = triDeriv(wx + 1.0), m01 = 0, m10 = 0, m11 = triDeriv(wy + 1.0)
    let dr = 1.0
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
      const rimDpx = (r - Math.sqrt(1.30)) / Math.max(dr * wPx, 1e-30)
      if (r2 >= 1.30) {
        const qx = tri(px - 1.0)
        const qy = tri(py - 1.0)
        const sqx = triDeriv(px - 1.0)
        const sqy = triDeriv(py - 1.0)
        const u = qx / hp.r
        const v = qy / hp.r
        const du = (triDeriv(u) / hp.r) * sqx
        const dv = (triDeriv(v) / hp.r) * sqy
        return {
          dpx: hitCrease ? 0 : rimDpx,
          nextWx: tri(u),
          nextWy: tri(v),
          J: [du * m00, du * m01, dv * m10, dv * m11],
          childScale: dr / hp.r,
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
    return { dpx: 0, nextWx: 0, nextWy: 0, J: [1, 0, 0, 1], childScale: 1 }
  }

  // mandelbox
  const scaleP0 = 2.45
  const p0x = scaleP0 * wx
  const p0y = scaleP0 * wy
  let px = p0x, py = p0y, dr = scaleP0, minWallDpx = 1e6
  for (let i = 0; i < 14; i++) {
    const wallBox = Math.min(Math.abs(Math.abs(px) - 1), Math.abs(Math.abs(py) - 1))
    px = 2 * clamp(px, -1, 1) - px
    py = 2 * clamp(py, -1, 1) - py
    const r2 = px * px + py * py
    const r = Math.sqrt(Math.max(r2, 1e-10))
    const wallBall = Math.min(Math.abs(r - 0.5), Math.abs(r - 1.0))
    const stepDpx = Math.min(wallBox, wallBall) / Math.max(dr * wPx, 1e-30)
    if (stepDpx < minWallDpx) minWallDpx = stepDpx
    if (r2 < 0.25) {
      px *= 4
      py *= 4
      dr *= 4
    } else if (r2 < 1.0) {
      px /= r2
      py /= r2
      dr /= r2
    }
    px = px * -1.82 + p0x
    py = py * -1.82 + p0y
    dr = dr * 1.82 + scaleP0
    if (r2 > 256) break
  }
  const u = (wx - hp.wx) / hp.r
  const v = (wy - hp.wy) / hp.r
  return {
    dpx: minWallDpx,
    nextWx: tri(u),
    nextWy: tri(v),
    J: [triDeriv(u) / hp.r, 0, 0, triDeriv(v) / hp.r],
    childScale: 1 / hp.r,
  }
}

function rebalanceCameraChart(cam: FractalCamera, id: FractalId = cam.fractalId): void {
  const hp = HOME_POCKETS[id]
  // Un-peel when zooming OUT (`chartScale > 1.35`): seamlessly embed inside parent home pocket
  for (let guard = 0; guard < 12; guard++) {
    const sc = chartScaleOf(cam.chartJ)
    if (sc <= 1.35) break
    const sx = triDeriv(cam.chartX)
    const sy = triDeriv(cam.chartY)
    cam.chartX = wrapMod4(hp.wx + hp.r * tri(cam.chartX))
    cam.chartY = wrapMod4(hp.wy + hp.r * tri(cam.chartY))
    cam.chartJ = [
      hp.r * sx * cam.chartJ[0],
      hp.r * sx * cam.chartJ[1],
      hp.r * sy * cam.chartJ[2],
      hp.r * sy * cam.chartJ[3],
    ]
    cam.genOffset -= 1
  }

  // Peel when zooming IN deep inside any smooth basin/bulb/circle (`dpx > 3200`)
  for (let guard = 0; guard < 12; guard++) {
    const sc = chartScaleOf(cam.chartJ)
    if (sc >= 0.04) break
    const sx = triDeriv(cam.chartX)
    const sy = triDeriv(cam.chartY)
    const wx = tri(cam.chartX)
    const wy = tri(cam.chartY)
    const step = stepOneGenCpu(id, wx, wy, sc / 900)
    const nextSc = sc * step.childScale
    if (step.dpx > 3200 && nextSc <= 1.25 && nextSc > 1e-10) {
      const peelM = mulMat2(step.J, [sx, 0, 0, sy])
      cam.chartX = wrapMod4(step.nextWx)
      cam.chartY = wrapMod4(step.nextWy)
      cam.chartJ = mulMat2(peelM, cam.chartJ)
      cam.genOffset += 1
      continue
    }
    // If right on a boundary filament past double precision (< 4e-13), sidestep by 2px into adjacent Böttcher cell so deep zoom never stalls
    if (sc < 4e-13) {
      cam.chartX = wrapMod4(cam.chartX + 2.2 * sc)
      const nudge = stepOneGenCpu(id, tri(cam.chartX), tri(cam.chartY), sc / 900)
      if (nudge.dpx > 20 && sc * nudge.childScale <= 1.25) {
        const peelM = mulMat2(nudge.J, [triDeriv(cam.chartX), 0, 0, triDeriv(cam.chartY)])
        cam.chartX = wrapMod4(nudge.nextWx)
        cam.chartY = wrapMod4(nudge.nextWy)
        cam.chartJ = mulMat2(peelM, cam.chartJ)
        cam.genOffset += 1
        continue
      }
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
  rebalanceCameraChart(cam)
}

export function zoomCameraAt(cam: FractalCamera, px: number, py: number, deltaZ: number): void {
  if (!deltaZ || !Number.isFinite(deltaZ)) return
  const s = Math.pow(SQRT13, -deltaZ)
  const factor = 1 - s
  const scaleAtLevel = Math.pow(SQRT13, -cam.frac)
  addScaledBalanced(cam.digitsX, cam.level, px * factor * scaleAtLevel)
  addScaledBalanced(cam.digitsY, cam.level, py * factor * scaleAtLevel)

  const dx = (cam.chartJ[0] * px + cam.chartJ[1] * py) * factor
  const dy = (cam.chartJ[2] * px + cam.chartJ[3] * py) * factor
  cam.chartX = wrapMod4(cam.chartX + dx)
  cam.chartY = wrapMod4(cam.chartY + dy)
  cam.chartJ = [cam.chartJ[0] * s, cam.chartJ[1] * s, cam.chartJ[2] * s, cam.chartJ[3] * s]

  const f = cam.frac + deltaZ
  const step = Math.floor(f)
  cam.level += step
  cam.frac = f - step
  rebalanceCameraChart(cam)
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
  uniform vec2 uCenterX;
  uniform vec2 uCenterY;
  uniform vec4 uChartJ;
  uniform float uGenOffset;
  uniform float uUseDf64;
  uniform float uZero;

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
`

const BAKE_BODIES: Record<FractalId, string> = {
  mandelbrot: `
    vec4 stepGen(
      vec2 w, float wPx, vec2 dW, bool useDf, out vec2 nextW, out float childScale, out float outEdge, out float outOpen
    ) {
      float span = 1.35;
      float cPx = span * wPx;
      vec2 z = vec2(0.0);
      vec2 dz = vec2(0.0);
      float trap = 1e6;
      float ringTrap = 1e6;
      float escaped = 0.0;
      float iter = 0.0;
      if (useDf) {
        vec2 cx = df_add(df_set(-0.65), df_mul(df_set(span), df_add(uCenterX, df_set(dW.x))));
        vec2 cy = df_mul(df_set(span), df_add(uCenterY, df_set(dW.y)));
        vec2 zx = vec2(0.0), zy = vec2(0.0);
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
        }
      } else {
        vec2 c = vec2(-0.65, 0.0) + span * w;
        for (int i = 0; i < 220; i++) {
          dz = 2.0 * cmul(z, dz) + vec2(1.0, 0.0);
          z = cmul(z, z) + c;
          trap = min(trap, min(abs(z.x), abs(z.y)));
          ringTrap = min(ringTrap, abs(dot(z, z) - 0.35));
          if (dot(z, z) > BAIL_R2) { escaped = 1.0; iter = float(i); break; }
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
      vec2 w, float wPx, vec2 dW, bool useDf, out vec2 nextW, out float childScale, out float outEdge, out float outOpen
    ) {
      float span = 1.45;
      float zPx = span * wPx;
      vec2 c = vec2(-0.24, 0.655);
      vec2 k = vec2(0.046, 0.019);
      vec2 z = span * w;
      if (useDf) {
        vec2 wx = df_mul(df_set(span), df_add(uCenterX, df_set(dW.x)));
        vec2 wy = df_mul(df_set(span), df_add(uCenterY, df_set(dW.y)));
        vec2 zx = wx, zy = wy;
        vec2 dz = vec2(1.0, 0.0);
        float poleTrap = 1e6;
        float eyeTrap = 1e6;
        float escaped = 0.0;
        float iter = 0.0;
        for (int i = 0; i < 140; i++) {
          float r2 = max(dot(z, z), 1e-10);
          vec2 invZ = vec2(z.x, -z.y) / r2;
          vec2 invZ2 = cmul(invZ, invZ);
          dz = cmul(2.0 * z - cmul(k, invZ2), dz);
          vec2 kInv = cmul(k, invZ);
          vec2 zx2 = df_mul(zx, zx);
          vec2 zy2 = df_mul(zy, zy);
          vec2 nzx = df_add(df_sub(zx2, zy2), df_set(c.x + kInv.x));
          vec2 nzy = df_add(df_mul(df_set(2.0), df_mul(zx, zy)), df_set(c.y + kInv.y));
          zx = nzx;
          zy = nzy;
          z = vec2(zx.x + zx.y, zy.x + zy.y);
          float lz = length(z);
          poleTrap = min(poleTrap, lz);
          eyeTrap = min(eyeTrap, abs(lz - 0.52));
          if (dot(z, z) > BAIL_R2) { escaped = 1.0; iter = float(i); break; }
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
      vec2 dz = vec2(1.0, 0.0);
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
      float u = clamp(log(max(r, 1.0001)) / TAU - 1.0, 0.0, 1.0);
      float v = fract((r2 > 1e-12 ? atan(z.y, z.x) : 0.0) / TAU);
      nextW = mix(fold01_2(vec2(u, v)), tri2((w - vec2(-0.19, 0.22)) / 0.16), bBlend);
      childScale = mix(4.0 * span * (dLen / r) / TAU, 6.25, bBlend);
      return vec4(mix(extPhase, fract(0.18 + iris * 0.42), bBlend), mix(extGlow, 0.10 + 0.30 * iris, bBlend), 0.0, 0.0);
    }
  `,
  'burning-ship': `
    vec4 stepGen(
      vec2 w, float wPx, vec2 dW, bool useDf, out vec2 nextW, out float childScale, out float outEdge, out float outOpen
    ) {
      float span = 0.088;
      float cPx = span * wPx;
      vec2 z = vec2(0.0);
      vec2 j0 = vec2(0.0);
      vec2 j1 = vec2(0.0);
      float foldGlow = 0.0;
      float minAxis = 1e6;
      float creaseEdge = 0.0;
      float escaped = 0.0;
      float iter = 0.0;
      if (useDf) {
        vec2 cx = df_add(df_set(-1.758), df_mul(df_set(span), df_add(uCenterX, df_set(dW.x))));
        vec2 cy = df_sub(df_set(-0.028), df_mul(df_set(span), df_add(uCenterY, df_set(dW.y))));
        vec2 zx = vec2(0.0), zy = vec2(0.0);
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
          vec2 prod = df_mul(zx, zy);
          if (prod.x + prod.y < 0.0) prod = vec2(-prod.x, -prod.y);
          zx = df_add(df_sub(zx2, zy2), cx);
          zy = df_add(df_mul(df_set(2.0), prod), cy);
          z = vec2(zx.x + zx.y, zy.x + zy.y);
          if (dot(z, z) > BAIL_R2) { escaped = 1.0; iter = float(i); break; }
        }
      } else {
        vec2 c = vec2(-1.758, -0.028) + span * vec2(w.x, -w.y);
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
      vec2 w, float wPx, vec2 dW, bool useDf, out vec2 nextW, out float childScale, out float outEdge, out float outOpen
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
      if (useDf) {
        vec2 zx0 = df_mul(df_set(span), df_add(uCenterX, df_set(dW.x)));
        vec2 zy0 = df_mul(df_set(span), df_add(uCenterY, df_set(dW.y)));
        z = vec2(zx0.x + zx0.y, zy0.x + zy0.y);
      }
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
      vec2 w, float wPx, vec2 dW, bool useDf, out vec2 nextW, out float childScale, out float outEdge, out float outOpen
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
      vec2 w, float wPx, vec2 dW, bool useDf, out vec2 nextW, out float childScale, out float outEdge, out float outOpen
    ) {
      float scaleP0 = 2.45;
      vec2 p0 = scaleP0 * w;
      vec2 p = p0;
      float dr = scaleP0;
      float trap = 1e6;
      float axisTrap = 1e6;
      float edge = 0.0;
      float minWallDpx = 1e6;
      for (int i = 0; i < 14; i++) {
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
    bool dfActive = uUseDf64 > 0.5;

    vec2 phaseVec = vec2(0.0);
    float wSq = 0.0;
    float wSum = 0.0;
    float accGlow = 0.0;
    float edgeU = 0.0;
    float basinGate = 1.0;

    for (int gen = 0; gen < 4; gen++) {
      float genLod = (gen == 0) ? 1.0 : smoothstep(0.068, 0.014, wPx);
      if (genLod <= 0.002 || basinGate <= 0.002) break;
      vec2 nextW = vec2(0.0);
      float childScale = 1.0;
      float gEdge = 0.0;
      float gOpen = 0.0;
      vec4 res = stepGen(wx, wPx, dW, (gen == 0) && dfActive, nextW, childScale, gEdge, gOpen);
      float nextWpx = wPx * childScale;
      float nextLod = smoothstep(0.068, 0.014, nextWpx);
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

    float H = 6.28318530718 * uColorShift + 1.55 * pVec.x + 1.30 * pVec.y + 0.62 * edge + 0.75 * glow;
    float L;
    float rawC;
    if (uIsLight > 0.5) {
      float g = pow(max(glow, 0.0), 1.35);
      L = 0.968 - 0.055 * g - 0.205 * edge;
      rawC = 0.012 + 0.054 * g + 0.088 * edge;
    } else {
      float g = pow(max(glow, 0.0), 1.25) * (0.45 + 0.55 * coherence);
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
  uUseDf64: WebGLUniformLocation | null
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
  private colorShift = 0.56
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
      FRACTAL_DEFS.map(def => [def.id, createCamera(def.initX, def.initY, def.id, def.initScale)]),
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
      uCssH: gl.getUniformLocation(prog, 'uCssH'),
      uCenter: gl.getUniformLocation(prog, 'uCenter'),
      uCenterX: gl.getUniformLocation(prog, 'uCenterX'),
      uCenterY: gl.getUniformLocation(prog, 'uCenterY'),
      uChartJ: gl.getUniformLocation(prog, 'uChartJ'),
      uGenOffset: gl.getUniformLocation(prog, 'uGenOffset'),
      uUseDf64: gl.getUniformLocation(prog, 'uUseDf64'),
      uZero: gl.getUniformLocation(prog, 'uZero'),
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
  }

  public resetCurrent(syncRedraw = false) {
    const def = FRACTAL_DEF_MAP[this.activeId]
    this.cameras[this.activeId] = createCamera(def.initX, def.initY, this.activeId, def.initScale)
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
    const fullDpr = Math.min(devDpr, isMobile ? 1.75 : 2.0)
    const targetDpr = this.isMoving && isMobile
      ? Math.min(devDpr, 1.0) * this.adaptiveScale
      : fullDpr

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
    const sc = chartScaleOf(cam.chartJ)
    const useDf = sc < 1.5e-4
    const wxCenter = tri(cam.chartX)
    const wyCenter = tri(cam.chartY)
    const sx = useDf ? triDeriv(cam.chartX) : 1.0
    const sy = useDf ? triDeriv(cam.chartY) : 1.0
    const [cxHi, cxLo] = splitDf64(wxCenter)
    const [cyHi, cyLo] = splitDf64(wyCenter)

    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo)
    gl.viewport(0, 0, w, h)
    gl.useProgram(entry.prog)
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadBuf)
    gl.enableVertexAttribArray(entry.aPos)
    gl.vertexAttribPointer(entry.aPos, 2, gl.FLOAT, false, 0, 0)

    gl.uniform2f(entry.uRes, w, h)
    gl.uniform1f(entry.uCssH, cssH)
    gl.uniform2f(entry.uCenter, cam.chartX, cam.chartY)
    gl.uniform2f(entry.uCenterX, cxHi, cxLo)
    gl.uniform2f(entry.uCenterY, cyHi, cyLo)
    gl.uniform4f(
      entry.uChartJ,
      sx * cam.chartJ[0],
      sx * cam.chartJ[1],
      sy * cam.chartJ[2],
      sy * cam.chartJ[3],
    )
    gl.uniform1f(entry.uGenOffset, cam.genOffset)
    gl.uniform1f(entry.uUseDf64, useDf ? 1.0 : 0.0)
    gl.uniform1f(entry.uZero, 0.0)

    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)

    const dtMs = performance.now() - t0
    if (this.isMoving && isMobile) {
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
