import { mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import sharp from 'sharp'

const outDir = fileURLToPath(new URL('../docs/public/images/fractal/', import.meta.url))
mkdirSync(outDir, { recursive: true })

const TAU = Math.PI * 2
const BAIL_R = Math.exp(TAU)
const BAIL_R2 = BAIL_R * BAIL_R
const INIT_CHART_SCALE = 1.55

function clamp(x, a, b) {
  return x < a ? a : x > b ? b : x
}
function fract(x) {
  return x - Math.floor(x)
}
function mix(a, b, t) {
  return a * (1 - t) + b * t
}
function smoothstep(e0, e1, x) {
  const t = clamp((x - e0) / (e1 - e0), 0, 1)
  return t * t * (3 - 2 * t)
}
function tri(u) {
  return 1.0 - 4.0 * Math.abs(fract((u + 1.0) * 0.25) - 0.5)
}
function fold01(t) {
  return 1.0 - 2.0 * Math.abs(2.0 * fract(t) - 1.0)
}

function stepGen(id, wx, wy, wPx, out) {
  if (id === 'mandelbrot') {
    const span = 1.35
    const cPx = span * wPx
    const cx = -0.65 + span * wx
    const cy = span * wy
    let zx = 0, zy = 0, dzx = 0, dzy = 0, trap = 1e6, ringTrap = 1e6, escaped = false, iter = 0
    for (let i = 0; i < 220; i++) {
      const ndx = 2 * (zx * dzx - zy * dzy) + 1
      const ndy = 2 * (zx * dzy + zy * dzx)
      dzx = ndx
      dzy = ndy
      const nzx = zx * zx - zy * zy + cx
      const nzy = 2 * zx * zy + cy
      zx = nzx
      zy = nzy
      const t = Math.min(Math.abs(zx), Math.abs(zy))
      if (t < trap) trap = t
      const rt = Math.abs(zx * zx + zy * zy - 0.35)
      if (rt < ringTrap) ringTrap = rt
      if (zx * zx + zy * zy > BAIL_R2) {
        escaped = true
        iter = i
        break
      }
    }
    const inner = Math.exp(-trap * 7.5)
    const relief = clamp(Math.exp(-ringTrap * 6.5) * 0.60 + Math.exp(-trap * 14.0) * 0.45, 0, 1)
    if (!escaped) {
      out.phase = fract(0.68 + inner * 0.20)
      out.glow = 0.10 + 0.24 * inner
      out.edge = 0.0
      out.open = 1.0
      out.nextWx = tri((wx - 0.35) / 0.16)
      out.nextWy = tri(wy / 0.16)
      out.childScale = 6.25
      return
    }
    const r2 = zx * zx + zy * zy
    const r = Math.sqrt(Math.max(r2, 1.0001))
    const dLen = Math.max(Math.hypot(dzx, dzy), 1e-24)
    const de = (0.5 * r * Math.log(Math.max(r, 1.0001))) / dLen
    const dpx = de / Math.max(cPx, 1e-24)
    const sm = iter + 1 - Math.log(Math.max(Math.log(r) / TAU, 1e-6)) / Math.log(2)
    const bBlend = smoothstep(217.5, 219.8, sm)
    out.edge = (1 - bBlend) * (1 - smoothstep(0.05, 0.92, dpx))
    const u = clamp(Math.log(Math.max(r, 1.0001)) / TAU - 1.0, 0.0, 1.0)
    const v = fract((r2 > 1e-12 ? Math.atan2(zy, zx) : 0.0) / TAU)
    const bandMask = smoothstep(0.0, 0.09, Math.min(u, 1.0 - u))
    out.open = mix(smoothstep(18.0, 56.0, dpx) * bandMask, 1.0, bBlend)
    const extPhase = fract(sm * 0.036 + relief * 0.10)
    const extGlow = clamp(0.32 * relief * Math.exp(-dpx * 0.04) + 0.34 * Math.exp(-trap * 9) + 0.36 * Math.exp(-dpx * 0.18), 0, 0.86)
    out.nextWx = mix(fold01(u), tri((wx - 0.35) / 0.16), bBlend)
    out.nextWy = mix(fold01(v), tri(wy / 0.16), bBlend)
    out.childScale = mix((4 * span * (dLen / r)) / TAU, 6.25, bBlend)
    out.phase = mix(extPhase, fract(0.68 + inner * 0.20), bBlend)
    out.glow = mix(extGlow, 0.10 + 0.24 * inner, bBlend)
    return
  }

  if (id === 'julia') {
    const span = 1.45
    const zPx = span * wPx
    const cx = -0.24, cy = 0.655, kx = 0.046, ky = 0.019
    let zx = span * wx, zy = span * wy, dzx = 1, dzy = 0
    let poleTrap = 1e6, eyeTrap = 1e6, escaped = false, iter = 0
    for (let i = 0; i < 140; i++) {
      const r2 = Math.max(zx * zx + zy * zy, 1e-10)
      const invx = zx / r2, invy = -zy / r2
      const inv2x = invx * invx - invy * invy, inv2y = 2 * invx * invy
      const dfx = 2 * zx - (kx * inv2x - ky * inv2y)
      const dfy = 2 * zy - (kx * inv2y + ky * inv2x)
      const ndzx = dfx * dzx - dfy * dzy
      const ndzy = dfx * dzy + dfy * dzx
      dzx = ndzx
      dzy = ndzy
      const nzx = zx * zx - zy * zy + cx + (kx * invx - ky * invy)
      const nzy = 2 * zx * zy + cy + (kx * invy + ky * invx)
      zx = nzx
      zy = nzy
      const lz = Math.hypot(zx, zy)
      if (lz < poleTrap) poleTrap = lz
      const et = Math.abs(lz - 0.52)
      if (et < eyeTrap) eyeTrap = et
      if (zx * zx + zy * zy > BAIL_R2) {
        escaped = true
        iter = i
        break
      }
    }
    const iris = Math.exp(-eyeTrap * 12)
    if (!escaped) {
      out.phase = fract(0.18 + iris * 0.42)
      out.glow = 0.10 + 0.30 * iris
      out.edge = 0.0
      out.open = 1.0
      out.nextWx = tri((wx + 0.19) / 0.16)
      out.nextWy = tri((wy - 0.22) / 0.16)
      out.childScale = 6.25
      return
    }
    const r2 = zx * zx + zy * zy
    const r = Math.sqrt(Math.max(r2, 1.0001))
    const dLen = Math.max(Math.hypot(dzx, dzy), 1e-24)
    const de = (0.5 * r * Math.log(Math.max(r, 1.0001))) / dLen
    const dpx = de / Math.max(zPx, 1e-24)
    const sm = iter + 1 - Math.log(Math.max(Math.log(r) / TAU, 1e-6)) / Math.log(2)
    const bBlend = smoothstep(137.5, 139.8, sm)
    out.edge = (1 - bBlend) * (1 - smoothstep(0.05, 0.90, dpx))
    const u = clamp(Math.log(Math.max(r, 1.0001)) / TAU - 1.0, 0.0, 1.0)
    const v = fract((r2 > 1e-12 ? Math.atan2(zy, zx) : 0.0) / TAU)
    const bandMask = smoothstep(0.0, 0.09, Math.min(u, 1.0 - u))
    out.open = mix(smoothstep(18.0, 56.0, dpx) * bandMask, 1.0, bBlend)
    const extGlow = clamp(Math.exp(-poleTrap * 8) * 0.40 + Math.exp(-eyeTrap * 12) * 0.32 + 0.30 * Math.exp(-dpx * 0.18), 0, 0.82)
    const extPhase = fract(sm * 0.048 + extGlow * 0.22)
    out.nextWx = mix(fold01(u), tri((wx + 0.19) / 0.16), bBlend)
    out.nextWy = mix(fold01(v), tri((wy - 0.22) / 0.16), bBlend)
    out.childScale = mix((4 * span * (dLen / r)) / TAU, 6.25, bBlend)
    out.phase = mix(extPhase, fract(0.18 + iris * 0.42), bBlend)
    out.glow = mix(extGlow, 0.10 + 0.30 * iris, bBlend)
    return
  }

  if (id === 'burning-ship') {
    const span = 0.088
    const cPx = span * wPx
    const cx = -1.758 + span * wx
    const cy = -0.028 - span * wy
    let zx = 0, zy = 0, j00 = 0, j01 = 0, j10 = 0, j11 = 0
    let foldGlow = 0, minAxis = 1e6, creaseEdge = 0, escaped = false, iter = 0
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
      const dLen = Math.max(Math.hypot(j00, j10) / span, 1)
      if (i >= 2) {
        if (ma < minAxis) minAxis = ma
        foldGlow += Math.exp(-14 * ma)
        const lod = smoothstep(0.08, 0.02, dLen * cPx)
        if (lod > 0.005) {
          const cpx = (ma / dLen) / Math.max(cPx, 1e-24)
          const ce = 0.42 * lod * (1 - smoothstep(0.08, 0.78, cpx))
          if (ce > creaseEdge) creaseEdge = ce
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
    }
    const sky = clamp(foldGlow * 0.036, 0, 0.62)
    const hull = Math.exp(-minAxis * 20)
    if (!escaped) {
      out.phase = fract(0.08 + hull * 0.25)
      out.glow = 0.10 + hull * 0.28
      out.edge = 0.0
      out.open = 1.0
      out.nextWx = tri((wx + 0.09) / 0.075)
      out.nextWy = tri((wy + 0.21) / 0.075)
      out.childScale = 13.333333
      return
    }
    const r2 = zx * zx + zy * zy
    const r = Math.sqrt(Math.max(r2, 1.0001))
    const dLen = Math.max(Math.hypot(j00, j10) / span, 1e-24)
    const de = (0.5 * r * Math.log(Math.max(r, 1.0001))) / dLen
    const dpx = de / Math.max(cPx, 1e-24)
    const sm = iter + 1 - Math.log(Math.max(Math.log(r) / TAU, 1e-6)) / Math.log(2)
    const bBlend = smoothstep(157.5, 159.8, sm)
    const hullLine = (1 - bBlend) * (1 - smoothstep(0.05, 0.90, dpx))
    out.edge = clamp(Math.max(hullLine, creaseEdge * (1 - bBlend)), 0, 1)
    const u = fract(Math.log(Math.max(r, 1.0001)) / Math.PI)
    const v = fract((r2 > 1e-12 ? Math.atan2(zy, zx) : 0.0) / Math.PI)
    const bandMask = smoothstep(0.0, 0.09, Math.min(u, 1.0 - u))
    out.open = mix(smoothstep(18.0, 56.0, dpx) * (1 - creaseEdge) * bandMask, 1.0, bBlend)
    const extPhase = fract(sm * 0.052 + sky * 0.15)
    const extGlow = clamp(sky + 0.30 * Math.exp(-dpx * 0.18), 0, 0.80)
    out.nextWx = mix(fold01(u), tri((wx + 0.09) / 0.075), bBlend)
    out.nextWy = mix(fold01(v), tri((wy + 0.21) / 0.075), bBlend)
    out.childScale = mix((4 * span * (dLen / r)) / Math.PI, 13.333333, bBlend)
    out.phase = mix(extPhase, fract(0.08 + hull * 0.25), bBlend)
    out.glow = mix(extGlow, 0.10 + hull * 0.28, bBlend)
    return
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
      out.phase = fract(nearM * 0.25 + 0.10)
      out.glow = 0.16
      out.edge = 0.0
      out.open = smoothstep(0.11, 0.075, minD0)
      out.nextWx = tri((wx - roots[nearM][0] / span) / 0.055)
      out.nextWy = tri((wy - roots[nearM][1] / span) / 0.055)
      out.childScale = 18.181818
      return
    }
    let zx = z0x, zy = z0y, dzx = 1, dzy = 0, crossTrap = 1e6, hitRoot = -1, iter = 0
    const convEps = 0.00124497
    const convEps2 = convEps * convEps
    for (let i = 0; i < 56; i++) {
      for (let m = 0; m < 4; m++) {
        const dx = zx - roots[m][0], dy = zy - roots[m][1]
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
      const ct2 = Math.min(Math.abs(zx), Math.abs(zy))
      if (ct2 < crossTrap) crossTrap = ct2
    }
    if (hitRoot < 0) {
      out.phase = 0.5
      out.glow = 0.48
      out.edge = 0.92
      out.open = 0.0
      out.nextWx = 0
      out.nextWy = 0
      out.childScale = 1
      return
    }
    const dx = zx - roots[hitRoot][0], dy = zy - roots[hitRoot][1]
    const dist2 = Math.max(dx * dx + dy * dy, 1e-36)
    const dist = Math.sqrt(dist2)
    const rStar = 2.0 / (3.0 * dist)
    const dLen = Math.max(Math.hypot(dzx, dzy), 1e-24)
    const de = iter === 0 ? 0.55 : (0.5 * dist * Math.log(Math.max(rStar, 1.0001))) / dLen
    const dpx = de / Math.max(zPx, 1e-24)
    const collar = smoothstep(0.11, 0.28, minD0)
    const sm = iter + 1 - Math.log(Math.max(Math.log(Math.max(rStar, 1.0001)) / TAU, 1e-6)) / Math.log(2)
    const u = fract(Math.log(Math.max(rStar, 1.0001)) / TAU)
    const bandMask = smoothstep(0.0, 0.09, Math.min(u, 1.0 - u))
    const petalRib = collar * 0.22 * Math.exp(-Math.pow((fract(sm * 0.5) - 0.5) * 5.5, 2)) * smoothstep(2.0, 12.0, dpx)
    out.edge = collar * clamp(Math.max(1 - smoothstep(0.05, 0.92, dpx), petalRib), 0, 1)
    out.open = smoothstep(8.0, 26.0, dpx) * collar * bandMask
    const extGlow = clamp(Math.exp(-crossTrap * 10) * 0.30 + Math.exp(-dpx * 0.20) * 0.28, 0, 0.72)
    out.glow = mix(0.16, extGlow, collar)
    out.phase = fract(hitRoot * 0.25 + mix(0.10, fract(sm * 0.042) * 0.35 + 0.10, collar))
    const rootAng = hitRoot * 1.57079632679
    const dAng = dist2 > 1e-18 ? Math.atan2(dy, dx) : 0.0
    const v = fract((rootAng - dAng) / TAU)
    out.nextWx = fold01(u)
    out.nextWy = fold01(v)
    out.childScale = (4 * span * (dLen / dist)) / TAU
    return
  }

  if (id === 'apollonian') {
    let px = tri(wx + 1.0), py = tri(wy + 1.0), dr = 1, trap = 1e6, edge = 0, rimDpx = 1e6, hitStep = 0, stopped = false
    for (let i = 0; i < 24; i++) {
      px = 2 * clamp(px, -1, 1) - px
      py = 2 * clamp(py, -1, 1) - py
      const r2 = Math.max(px * px + py * py, 1e-12)
      const r = Math.sqrt(r2)
      const lod = smoothstep(0.08, 0.015, dr * wPx)
      const stepPx = Math.abs(r - 1.140175425) / Math.max(dr * wPx, 1e-24)
      if (lod > 0.002) {
        const e = lod * (1 - smoothstep(0.05, 0.90, stepPx))
        if (e > edge) edge = e
      }
      if (r2 < trap) trap = r2
      if (r2 >= 1.30) {
        rimDpx = (r - 1.140175425) / Math.max(dr * wPx, 1e-24)
        hitStep = i
        stopped = true
        break
      }
      const k = 1.30 / r2
      px *= k
      py *= k
      dr *= k
    }
    out.edge = edge
    out.open = stopped ? smoothstep(6.0, 20.0, rimDpx) * (1 - edge) : 0
    out.nextWx = tri(tri(px - 1.0) / 0.16)
    out.nextWy = tri(tri(py - 1.0) / 0.16)
    out.childScale = dr * 6.25
    out.phase = fract(trap * 0.55 + hitStep * 0.13)
    out.glow = clamp(Math.exp(-trap * 2.0) * 0.44, 0, 0.66)
    return
  }

  // mandelbox
  const scaleP0 = 2.45
  const p0x = scaleP0 * wx, p0y = scaleP0 * wy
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
      const e = lod * (1 - smoothstep(0.05, 0.88, stepDpx))
      if (e > edge) edge = e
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
    if (r2 < trap) trap = r2
    const at = Math.min(Math.abs(px), Math.abs(py))
    if (at < axisTrap) axisTrap = at
    if (r2 > 256) break
  }
  out.edge = edge
  out.open = smoothstep(8.0, 24.0, minWallDpx) * (1 - edge)
  out.nextWx = tri((wx - 0.90) / 0.06)
  out.nextWy = tri((wy - 0.90) / 0.06)
  out.childScale = 16.666667
  out.phase = fract(trap * 0.48 + axisTrap * 0.18)
  out.glow = clamp(Math.exp(-Math.abs(trap - 0.34) * 9) * 0.42 + Math.exp(-axisTrap * 12) * 0.28, 0, 0.74)
}

function oklabToSrgbBytes(L, a, b, rgba, idx) {
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b
  const s_ = L - 0.0894841775 * a - 1.2914855480 * b
  const l = l_ * l_ * l_, m = m_ * m_ * m_, s = s_ * s_ * s_
  const r = clamp(+4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, 0, 1)
  const g = clamp(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, 0, 1)
  const bl = clamp(-0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s, 0, 1)
  rgba[idx] = Math.round(Math.pow(r, 0.45454545) * 255)
  rgba[idx + 1] = Math.round(Math.pow(g, 0.45454545) * 255)
  rgba[idx + 2] = Math.round(Math.pow(bl, 0.45454545) * 255)
  rgba[idx + 3] = 255
}

async function renderFractalWebp(filename, { id, width, height, isLight, colorShift, initX, initY, scale = INIT_CHART_SCALE }) {
  const buf = Buffer.allocUnsafe(width * height * 4)
  const aspect = width / height
  const wPx0 = scale / height
  const res = { phase: 0, glow: 0, edge: 0, open: 1, nextWx: 0, nextWy: 0, childScale: 1 }

  for (let y = 0; y < height; y++) {
    const py = initY + (0.5 - (y + 0.5) / height) * scale
    for (let x = 0; x < width; x++) {
      const px = initX + ((x + 0.5) / width - 0.5) * aspect * scale
      let wx = tri(px)
      let wy = tri(py)
      let wPx = wPx0
      let vx = 0, vy = 0, wSq = 0, wSum = 0, accGlow = 0, edgeU = 0, basinGate = 1.0

      for (let gen = 0; gen < 3; gen++) {
        const genLod = gen === 0 ? 1.0 : smoothstep(0.068, 0.014, wPx)
        if (genLod <= 0.002 || basinGate <= 0.002) break
        stepGen(id, wx, wy, wPx, res)
        const nextWpx = wPx * res.childScale
        const nextLod = smoothstep(0.068, 0.014, nextWpx)
        const handoff = 1.0 - nextLod * res.open
        const effColorW = genLod * basinGate * Math.max(handoff, res.edge)
        const effEdge = genLod * basinGate * res.edge

        const a = TAU * fract(res.phase + gen * 0.17)
        vx += effColorW * Math.cos(a)
        vy += effColorW * Math.sin(a)
        wSq += effColorW * effColorW
        wSum += effColorW
        accGlow += effColorW * res.glow
        edgeU = 1 - (1 - edgeU) * (1 - clamp(effEdge, 0, 0.96))

        basinGate *= res.open
        wx = res.nextWx
        wy = res.nextWy
        wPx = nextWpx
      }

      const invL2 = 1 / Math.max(Math.sqrt(wSq), 1e-4)
      const invL1 = 1 / Math.max(wSum, 1e-4)
      const pvx = clamp(vx * invL2 * 0.78, -1, 1)
      const pvy = clamp(vy * invL2 * 0.78, -1, 1)
      const glow = clamp(accGlow * invL1, 0, 0.88)
      const edge = clamp(edgeU, 0, 0.96)
      const coh = clamp(Math.hypot(pvx, pvy), 0, 1)
      const H = TAU * colorShift + 1.55 * pvx + 1.30 * pvy + 0.62 * edge + 0.75 * glow
      let L, rawC
      if (isLight) {
        const g = Math.pow(Math.max(glow, 0), 1.35)
        L = 0.968 - 0.055 * g - 0.205 * edge
        rawC = 0.012 + 0.054 * g + 0.088 * edge
      } else {
        const g = Math.pow(Math.max(glow, 0), 1.25) * (0.45 + 0.55 * coh)
        L = 0.10 + 0.24 * g + 0.56 * edge
        rawC = 0.022 + 0.095 * g + 0.092 * edge * (1 - 0.32 * edge)
      }
      const redGuard = 1 - 0.42 * smoothstep(0.10, 1.0, Math.cos(H - 0.48))
      const C = Math.min(rawC * redGuard, 0.135)
      oklabToSrgbBytes(L, C * Math.cos(H), C * Math.sin(H), buf, (y * width + x) * 4)
    }
  }

  await sharp(buf, { raw: { width, height, channels: 4 } })
    .webp({ quality: 86, effort: 4 })
    .toFile(join(outDir, filename))
  console.log('Generated', filename, `${width}x${height}`)
}

const tasks = [
  ['fractal-hero-day.webp', { id: 'mandelbrot', width: 1920, height: 1080, isLight: true, colorShift: 0.06, initX: -0.06935, initY: 0.09765, scale: 0.018 }],
  ['fractal-hero-night.webp', { id: 'mandelbrot', width: 1920, height: 1080, isLight: false, colorShift: 0.56, initX: -0.06935, initY: 0.09765, scale: 0.018 }],
  ['fractal-mobile-day.webp', { id: 'julia', width: 1080, height: 1440, isLight: true, colorShift: 0.24, initX: -0.06, initY: 0.04, scale: 0.92 }],
  ['fractal-mobile-night.webp', { id: 'julia', width: 1080, height: 1440, isLight: false, colorShift: 0.74, initX: -0.06, initY: 0.04, scale: 0.92 }],
  ['fractal-cover-day.webp', { id: 'mandelbrot', width: 520, height: 400, isLight: true, colorShift: 0.06, initX: -0.06935, initY: 0.09765, scale: 0.018 }],
  ['fractal-cover-night.webp', { id: 'mandelbrot', width: 520, height: 400, isLight: false, colorShift: 0.56, initX: -0.06935, initY: 0.09765, scale: 0.018 }],
  ['fractal-orb.webp', { id: 'julia', width: 256, height: 256, isLight: false, colorShift: 0.74, initX: -0.06, initY: 0.04, scale: 0.92 }],
  ['fractal-closing-day.webp', { id: 'apollonian', width: 1680, height: 520, isLight: true, colorShift: 0.62, initX: 0.46, initY: 0.38, scale: 1.15 }],
  ['fractal-closing-night.webp', { id: 'apollonian', width: 1680, height: 520, isLight: false, colorShift: 0.12, initX: 0.46, initY: 0.38, scale: 1.15 }],
  ['fractal-closing-day-small.webp', { id: 'apollonian', width: 720, height: 295, isLight: true, colorShift: 0.62, initX: 0.46, initY: 0.38, scale: 1.15 }],
  ['fractal-closing-night-small.webp', { id: 'apollonian', width: 720, height: 295, isLight: false, colorShift: 0.12, initX: 0.46, initY: 0.38, scale: 1.15 }],
  ['fractal-scene-mandelbrot-day.webp', { id: 'mandelbrot', width: 1280, height: 720, isLight: true, colorShift: 0.06, initX: -0.06935, initY: 0.09765, scale: 0.018 }],
  ['fractal-scene-mandelbrot-night.webp', { id: 'mandelbrot', width: 1280, height: 720, isLight: false, colorShift: 0.56, initX: -0.06935, initY: 0.09765, scale: 0.018 }],
  ['fractal-scene-julia-day.webp', { id: 'julia', width: 1280, height: 720, isLight: true, colorShift: 0.24, initX: -0.06, initY: 0.04, scale: 0.92 }],
  ['fractal-scene-julia-night.webp', { id: 'julia', width: 1280, height: 720, isLight: false, colorShift: 0.74, initX: -0.06, initY: 0.04, scale: 0.92 }],
  ['fractal-scene-burning-ship-day.webp', { id: 'burning-ship', width: 1280, height: 720, isLight: true, colorShift: 0.56, initX: -0.04, initY: -0.06, scale: 0.88 }],
  ['fractal-scene-burning-ship-night.webp', { id: 'burning-ship', width: 1280, height: 720, isLight: false, colorShift: 0.06, initX: -0.04, initY: -0.06, scale: 0.88 }],
  ['fractal-scene-newton-day.webp', { id: 'newton', width: 1280, height: 720, isLight: true, colorShift: 0.98, initX: 0.0, initY: 0.0, scale: 1.25 }],
  ['fractal-scene-newton-night.webp', { id: 'newton', width: 1280, height: 720, isLight: false, colorShift: 0.48, initX: 0.0, initY: 0.0, scale: 1.25 }],
  ['fractal-scene-apollonian-day.webp', { id: 'apollonian', width: 1280, height: 720, isLight: true, colorShift: 0.62, initX: 0.46, initY: 0.38, scale: 1.15 }],
  ['fractal-scene-apollonian-night.webp', { id: 'apollonian', width: 1280, height: 720, isLight: false, colorShift: 0.12, initX: 0.46, initY: 0.38, scale: 1.15 }],
  ['fractal-scene-mandelbox-day.webp', { id: 'mandelbox', width: 1280, height: 720, isLight: true, colorShift: 0.34, initX: 0.22, initY: 0.18, scale: 0.95 }],
  ['fractal-scene-mandelbox-night.webp', { id: 'mandelbox', width: 1280, height: 720, isLight: false, colorShift: 0.84, initX: 0.22, initY: 0.18, scale: 0.95 }],
]

const filters = process.argv.slice(2)
const selectedTasks = filters.length
  ? tasks.filter(([name, opts]) => filters.some(f => name.includes(f) || opts.id === f))
  : tasks

for (const [name, opts] of selectedTasks) {
  await renderFractalWebp(name, opts)
}
console.log(`Generated ${selectedTasks.length} fractal WebP asset(s) in ${outDir}`)
