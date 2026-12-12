import { mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import sharp from 'sharp'

const outDir = fileURLToPath(new URL('../docs/public/images/fractal/', import.meta.url))
mkdirSync(outDir, { recursive: true })

const TAU = 6.28318530718
const HALF_PI = 1.57079632679

function clamp(x, a, b) {
  return x < a ? a : x > b ? b : x
}
function fract(x) {
  return x - Math.floor(x)
}
function smoothstep(e0, e1, x) {
  const t = clamp((x - e0) / (e1 - e0), 0, 1)
  return t * t * (3 - 2 * t)
}

// Fast zero-allocation evaluation returning packed [phase, edge, glow] into out[0..2]
function evalLayer(id, qx, qy, pxSize, out) {
  const tileLod = smoothstep(0.022, 0.005, pxSize)

  if (id === 'mandelbrot' || id === 'julia' || id === 'burning-ship' || id === 'newton') {
    const th = TAU * qx
    const ps = TAU * qy
    const ct = Math.cos(th), st = Math.sin(th)
    const cp = Math.cos(ps), sp = Math.sin(ps)
    const D = ct + cp + 2.35
    const wx = st / D, wy = sp / D
    const jxx = 1 + ct * cp + 2.35 * ct
    const jyy = 1 + ct * cp + 2.35 * cp
    const jxy = st * sp
    const jScale = TAU * Math.sqrt(Math.max(0.5 * (jxx * jxx + jyy * jyy + 2 * jxy * jxy), 0.02)) / (D * D)

    if (id === 'mandelbrot') {
      const cx = -0.745 + 0.03 * wx, cy = 0.118 + 0.03 * wy
      let zx = 0, zy = 0, dzx = 0, dzy = 0, trap = 1e6, escaped = false, iter = 0
      for (let i = 0; i < 36; i++) {
        const ndx = 2 * (zx * dzx - zy * dzy) + 1
        const ndy = 2 * (zx * dzy + zy * dzx)
        dzx = ndx; dzy = ndy
        const nzx = zx * zx - zy * zy + cx
        const nzy = 2 * zx * zy + cy
        zx = nzx; zy = nzy
        const t = Math.min(Math.abs(zx), Math.abs(zy))
        if (t < trap) trap = t
        if (zx * zx + zy * zy > 256) { escaped = true; iter = i; break }
      }
      if (!escaped) {
        const inner = Math.exp(-trap * 9)
        out[0] = 0.72 + inner * 0.18
        out[1] = tileLod * inner * 0.32
        out[2] = 0.16 + 0.52 * inner
        return
      }
      const r = Math.sqrt(Math.max(zx * zx + zy * zy, 1.0001))
      const dr = Math.max(Math.hypot(dzx, dzy), 1e-10)
      const de = 0.5 * r * Math.log(Math.max(r, 1.0001)) / dr
      const dpx = de / Math.max(0.03 * jScale * pxSize, 1e-10)
      const sm = iter + 1 - Math.log(Math.max(Math.log(r) / Math.log(16), 1e-6)) / Math.log(2)
      let gx = zx * dzx + zy * dzy
      let gy = zy * dzx - zx * dzy
      const gLen = Math.max(Math.hypot(gx, gy), 1e-10)
      gx /= gLen; gy /= gLen
      const relief = clamp((gx * 0.6815 + gy * 0.7318 + 1.2) / 2.2, 0, 1)
      out[0] = fract(sm * 0.045)
      out[1] = tileLod * (1 - smoothstep(0.30, 1.55, dpx))
      out[2] = clamp(0.36 * relief + 0.42 * Math.exp(-trap * 12) + 0.24 * Math.exp(-dpx * 0.35), 0, 0.85)
      return
    }

    if (id === 'julia') {
      const cx = -0.24, cy = 0.66, kx = 0.058, ky = 0.024
      let zx = 1.45 * wx, zy = 1.45 * wy, dzx = 1, dzy = 0
      let poleTrap = 1e6, eyeTrap = 1e6, escaped = false, iter = 0
      for (let i = 0; i < 30; i++) {
        const r2 = Math.max(zx * zx + zy * zy, 1e-9)
        const invx = zx / r2, invy = -zy / r2
        const inv2x = invx * invx - invy * invy
        const inv2y = 2 * invx * invy
        const dfx = 2 * zx - (kx * inv2x - ky * inv2y)
        const dfy = 2 * zy - (kx * inv2y + ky * inv2x)
        const ndzx = dfx * dzx - dfy * dzy
        const ndzy = dfx * dzy + dfy * dzx
        dzx = ndzx; dzy = ndzy
        const nzx = zx * zx - zy * zy + cx + (kx * invx - ky * invy)
        const nzy = 2 * zx * zy + cy + (kx * invy + ky * invx)
        zx = nzx; zy = nzy
        const lz = Math.hypot(zx, zy)
        if (lz < poleTrap) poleTrap = lz
        const et = Math.abs(lz - 0.52)
        if (et < eyeTrap) eyeTrap = et
        if (zx * zx + zy * zy > 256) { escaped = true; iter = i; break }
      }
      if (!escaped) {
        const iris = Math.exp(-eyeTrap * 13)
        out[0] = 0.18 + iris * 0.45
        out[1] = tileLod * iris * 0.36
        out[2] = 0.16 + 0.58 * iris
        return
      }
      const r = Math.sqrt(Math.max(zx * zx + zy * zy, 1.0001))
      const de = 0.5 * r * Math.log(Math.max(r, 1.0001)) / Math.max(Math.hypot(dzx, dzy), 1e-10)
      const dpx = de / Math.max(1.45 * jScale * pxSize, 1e-10)
      const sm = iter + 1 - Math.log(Math.max(Math.log(r) / Math.log(16), 1e-6)) / Math.log(2)
      const glow = clamp(Math.exp(-poleTrap * 10) * 0.52 + Math.exp(-eyeTrap * 14) * 0.42 + 0.22 * Math.exp(-dpx * 0.35), 0, 0.85)
      out[0] = fract(sm * 0.068 + glow * 0.2)
      out[1] = tileLod * (1 - smoothstep(0.28, 1.42, dpx))
      out[2] = glow
      return
    }

    if (id === 'burning-ship') {
      const rad = 0.085
      const cx = -1.762 + rad * wx, cy = -0.036 - rad * wy
      let zx = 0, zy = 0, dzx = 0, dzy = 0, foldGlow = 0, minAxis = 1e6, creaseEdge = 0, escaped = false, iter = 0
      for (let i = 0; i < 36; i++) {
        const sgn = zx * zy >= 0 ? 1 : -1
        const ndzx = 2 * (zx * dzx - zy * dzy) + 1
        const ndzy = 2 * sgn * (zy * dzx + zx * dzy)
        dzx = ndzx; dzy = ndzy
        const ma = Math.min(Math.abs(zx), Math.abs(zy))
        const dLen = Math.max(Math.hypot(dzx, dzy), 1)
        if (i >= 2) {
          if (ma < minAxis) minAxis = ma
          foldGlow += Math.exp(-12 * ma)
          const lod = smoothstep(0.09, 0.025, dLen * rad * jScale * pxSize)
          if (lod > 0.005) {
            const cpx = (ma / dLen) / Math.max(rad * jScale * pxSize, 1e-10)
            const ce = 0.45 * lod * (1 - smoothstep(0.15, 0.90, cpx))
            if (ce > creaseEdge) creaseEdge = ce
          }
        }
        const nzx = zx * zx - zy * zy + cx
        const nzy = 2 * Math.abs(zx * zy) + cy
        zx = nzx; zy = nzy
        if (zx * zx + zy * zy > 256) { escaped = true; iter = i; break }
      }
      const sky = clamp(foldGlow * 0.045, 0, 0.72)
      if (!escaped) {
        const hull = Math.exp(-minAxis * 22)
        out[0] = 0.08 + hull * 0.25
        out[1] = tileLod * hull * 0.25
        out[2] = 0.12 + hull * 0.45
        return
      }
      const r = Math.sqrt(Math.max(zx * zx + zy * zy, 1.0001))
      const de = 0.5 * r * Math.log(Math.max(r, 1.0001)) / Math.max(Math.hypot(dzx, dzy), 1e-10)
      const dpx = de / Math.max(rad * jScale * pxSize, 1e-10)
      const hullLine = 1 - smoothstep(0.18, 0.95, dpx)
      const sm = iter + 1 - Math.log(Math.max(Math.log(r) / Math.log(16), 1e-6)) / Math.log(2)
      out[0] = fract(sm * 0.055 + sky * 0.16)
      out[1] = tileLod * clamp(Math.max(hullLine, creaseEdge), 0, 1)
      out[2] = clamp(sky + 0.20 * Math.exp(-dpx * 0.35), 0, 0.78)
      return
    }

    // newton
    let zx = 1.55 * wx, zy = 1.55 * wy, dzx = 1, dzy = 0
    const Rx = 1.02, Ry = 0.20, cx = -0.09, cy = 0.05
    let prevD2 = 1, d2 = 1, smoothIter = 26, minOrb = 1e6, crossTrap = 1e6, converged = 0
    for (let i = 0; i < 26; i++) {
      const z2x = zx * zx - zy * zy, z2y = 2 * zx * zy
      const z3x = z2x * zx - z2y * zy, z3y = z2x * zy + z2y * zx
      const z4x = z2x * z2x - z2y * z2y, z4y = 2 * z2x * z2y
      const invD = Math.max(z4x * z4x + z4y * z4y, 1e-10)
      const invZ4x = z4x / invD, invZ4y = -z4y / invD
      const rxTerm = Rx * (1 + 3 * invZ4x) - Ry * (3 * invZ4y)
      const ryTerm = Rx * (3 * invZ4y) + Ry * (1 + 3 * invZ4x)
      const dfx = 1 - 0.25 * rxTerm, dfy = -0.25 * ryTerm
      const ndzx = dfx * dzx - dfy * dzy, ndzy = dfx * dzy + dfy * dzx
      dzx = ndzx; dzy = ndzy

      const numx = z4x - 1, numy = z4y
      const denx = 4 * z3x, deny = 4 * z3y
      const dd = Math.max(denx * denx + deny * deny, 1e-10)
      const qx2 = (numx * denx + numy * deny) / dd
      const qy2 = (numy * denx - numx * deny) / dd
      const stx = Rx * qx2 - Ry * qy2, sty = Rx * qy2 + Ry * qx2
      const nzx = zx - stx + cx, nzy = zy - sty + cy
      d2 = (nzx - zx) * (nzx - zx) + (nzy - zy) * (nzy - zy)
      zx = nzx; zy = nzy
      const l = Math.hypot(zx, zy)
      if (l < minOrb) minOrb = l
      const ct2 = Math.min(Math.abs(zx), Math.abs(zy))
      if (ct2 < crossTrap) crossTrap = ct2
      if (d2 < 1e-7) {
        const frac = clamp(Math.log(1e-7 / Math.max(prevD2, 1e-12)) / Math.min(Math.log(Math.max(d2 / Math.max(prevD2, 1e-12), 1e-8)), -1e-4), 0, 1)
        smoothIter = i + frac; converged = 1; break
      }
      prevD2 = d2
      if (zx * zx + zy * zy > 1e6) break
    }
    const angle = Math.atan2(zy, zx) / TAU + 0.5
    const rootBand = Math.floor((angle * 4 + 0.5) % 4) * 0.25
    const zPx = 1.55 * jScale * pxSize
    const gradSm = clamp(Math.hypot(dzx, dzy) / Math.max(Math.sqrt(Math.max(d2, 1e-12)) * 1.4, 1e-6), 0.05, 180)
    const freq = 0.35 * gradSm * zPx
    const contourPx = Math.abs(fract(smoothIter * 0.35) - 0.5) / Math.max(freq, 1e-5)
    const petalLine = (1 - smoothstep(0.20, 0.45, freq)) * 0.65 * (1 - smoothstep(0.28, 1.35, contourPx))
    const wadaRidge = smoothstep(0.22, 0.65, freq) * (1 - smoothstep(1.8, 6.0, freq)) * 0.90
    out[0] = fract(rootBand + smoothIter * 0.032)
    out[1] = tileLod * clamp(Math.max(petalLine, wadaRidge), 0, 1)
    out[2] = clamp(Math.exp(-crossTrap * 10) * 0.48 + Math.exp(-Math.abs(minOrb - 0.65) * 12) * 0.38 + (1 - converged) * 0.25, 0, 0.80)
    return
  }

  const fx = Math.abs(qx * 2 - 1) * 2 - 1
  const fy = Math.abs(qy * 2 - 1) * 2 - 1

  if (id === 'apollonian') {
    let px = fx, py = fy, dr = 1, trap = 1e6, edge = 0
    for (let i = 0; i < 11; i++) {
      px = 2 * clamp(px, -0.924, 0.924) - px
      py = 2 * clamp(py, -0.908, 0.908) - py
      const r2 = Math.max(px * px + py * py, 1e-5)
      const lod = smoothstep(0.14, 0.045, dr * 4 * pxSize)
      if (lod > 0.005) {
        const stepPx = (Math.abs(Math.sqrt(r2) - 1.0247) / Math.max(dr, 1)) / Math.max(4 * pxSize, 1e-10)
        const e = lod * (1 - smoothstep(0.18, 1.05, stepPx))
        if (e > edge) edge = e
      }
      const k = Math.max(1.05 / r2, 1)
      px *= k; py *= k; dr *= k
      if (r2 < trap) trap = r2
    }
    out[0] = fract(trap * 0.62 + Math.hypot(px, py) * 0.14)
    out[1] = edge * tileLod
    out[2] = clamp(Math.exp(-trap * 2.8) * 0.5, 0, 0.70)
    return
  }

  // mandelbox
  const p0x = fx * 2.15, p0y = fy * 2.15
  let px = p0x, py = p0y, dr = 1, trap = 1e6, axisTrap = 1e6, edge = 0
  for (let i = 0; i < 10; i++) {
    const lod = smoothstep(0.14, 0.045, dr * 8.6 * pxSize)
    const wallBox = Math.min(Math.abs(Math.abs(px) - 1), Math.abs(Math.abs(py) - 1))
    px = 2 * clamp(px, -1, 1) - px
    py = 2 * clamp(py, -1, 1) - py
    const r2 = px * px + py * py
    const r = Math.sqrt(Math.max(r2, 1e-8))
    const wallBall = Math.min(Math.abs(r - 0.5), Math.abs(r - 1))
    if (lod > 0.005) {
      const stepPx = (Math.min(wallBox, wallBall) / Math.max(dr, 1)) / Math.max(8.6 * pxSize, 1e-10)
      const e = lod * (1 - smoothstep(0.18, 1.02, stepPx))
      if (e > edge) edge = e
    }
    if (r2 < 0.25) { px *= 4; py *= 4; dr *= 4 }
    else if (r2 < 1) { const inv = 1 / Math.max(r2, 1e-6); px *= inv; py *= inv; dr *= inv }
    px = px * -1.82 + p0x
    py = py * -1.82 + p0y
    dr = dr * 1.82 + 1
    if (r2 < trap) trap = r2
    const at = Math.min(Math.abs(px), Math.abs(py))
    if (at < axisTrap) axisTrap = at
  }
  out[0] = fract(trap * 0.48 + axisTrap * 0.18)
  out[1] = edge * tileLod
  out[2] = clamp(Math.exp(-Math.abs(trap - 0.34) * 9) * 0.45 + Math.exp(-axisTrap * 12) * 0.25, 0, 0.72)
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

async function renderFractalWebp(filename, { id, width, height, isLight, colorShift, initX, initY, frac = 0.0 }) {
  const buf = Buffer.allocUnsafe(width * height * 4)
  const aspect = width / height
  const weights = [0, 0, 0, 0]
  const scales = [1, 1, 1, 1]
  const layerShift = [0, 0, 0, 0]
  for (let j = 0; j < 4; j++) {
    const sigma = j - 1 - frac
    weights[j] = Math.abs(sigma) < 2 ? 0.5 * (1 + Math.cos(HALF_PI * sigma)) : 0
    scales[j] = Math.pow(3, sigma)
    layerShift[j] = (((j - 1) % 6 + 6) % 6) / 6
  }
  const pxSizes = scales.map(sc => sc / height)
  const phasesX = scales.map((_, j) => fract(initX * Math.pow(3, j - 1)))
  const phasesY = scales.map((_, j) => fract(initY * Math.pow(3, j - 1)))
  const tmp = [0, 0, 0]

  for (let y = 0; y < height; y++) {
    const py = 0.5 - (y + 0.5) / height
    for (let x = 0; x < width; x++) {
      const px = ((x + 0.5) / width - 0.5) * aspect
      let wSum = 0, vx = 0, vy = 0, edgeU = 0, glowA = 0
      for (let j = 0; j < 4; j++) {
        const w = weights[j]
        if (w <= 0.0005) continue
        const sc = scales[j]
        const qx = fract(phasesX[j] + px * sc)
        const qy = fract(phasesY[j] + py * sc)
        evalLayer(id, qx, qy, pxSizes[j], tmp)
        const a = TAU * fract(tmp[0] + layerShift[j])
        vx += w * Math.cos(a)
        vy += w * Math.sin(a)
        const wEdge = w * w * 0.85
        const ePart = clamp(tmp[1] * wEdge, 0, 0.94)
        edgeU = 1 - (1 - edgeU) * (1 - ePart)
        glowA += w * tmp[2]
        wSum += w
      }
      const invW = 1 / Math.max(wSum, 1e-5)
      vx *= invW; vy *= invW; glowA *= invW
      const coh = clamp(Math.hypot(vx, vy), 0, 1)
      const H = TAU * colorShift + 1.65 * vx + 1.35 * vy + 1.75 * edgeU + 0.55 * glowA
      let L, rawC
      if (isLight) {
        const g = Math.pow(Math.max(glowA, 0), 1.55) * (0.45 + 0.55 * coh)
        L = 0.958 - 0.08 * g - 0.40 * edgeU
        rawC = 0.008 + 0.050 * g + 0.095 * edgeU
      } else {
        const g = Math.pow(Math.max(glowA, 0), 1.45) * (0.45 + 0.55 * coh)
        L = 0.12 + 0.17 * g + 0.52 * edgeU
        rawC = 0.018 + 0.075 * g + 0.092 * edgeU * (1 - 0.30 * edgeU)
      }
      const redGuard = 1 - 0.45 * smoothstep(0.10, 1.0, Math.cos(H - 0.48))
      const C = Math.min(rawC * redGuard, 0.13)
      oklabToSrgbBytes(L, C * Math.cos(H), C * Math.sin(H), buf, (y * width + x) * 4)
    }
  }

  await sharp(buf, { raw: { width, height, channels: 4 } })
    .webp({ quality: 86, effort: 4 })
    .toFile(join(outDir, filename))
  console.log('Generated', filename, `${width}x${height}`)
}

const tasks = [
  ['fractal-hero-day.webp', { id: 'mandelbrot', width: 1920, height: 1080, isLight: true, colorShift: 0.14, initX: 0.14, initY: 0.22 }],
  ['fractal-hero-night.webp', { id: 'mandelbrot', width: 1920, height: 1080, isLight: false, colorShift: 0.64, initX: 0.14, initY: 0.22 }],
  ['fractal-mobile-day.webp', { id: 'julia', width: 1080, height: 1440, isLight: true, colorShift: 0.31, initX: 0.31, initY: 0.17 }],
  ['fractal-mobile-night.webp', { id: 'julia', width: 1080, height: 1440, isLight: false, colorShift: 0.81, initX: 0.31, initY: 0.17 }],
  ['fractal-cover-day.webp', { id: 'mandelbrot', width: 520, height: 400, isLight: true, colorShift: 0.18, initX: 0.14, initY: 0.22 }],
  ['fractal-cover-night.webp', { id: 'mandelbrot', width: 520, height: 400, isLight: false, colorShift: 0.68, initX: 0.14, initY: 0.22 }],
  ['fractal-orb.webp', { id: 'julia', width: 256, height: 256, isLight: false, colorShift: 0.72, initX: 0.31, initY: 0.17, frac: 0.2 }],
  ['fractal-closing-day.webp', { id: 'apollonian', width: 1680, height: 520, isLight: true, colorShift: 0.25, initX: 0.25, initY: 0.25 }],
  ['fractal-closing-night.webp', { id: 'apollonian', width: 1680, height: 520, isLight: false, colorShift: 0.75, initX: 0.25, initY: 0.25 }],
  ['fractal-closing-day-small.webp', { id: 'apollonian', width: 720, height: 295, isLight: true, colorShift: 0.25, initX: 0.25, initY: 0.25 }],
  ['fractal-closing-night-small.webp', { id: 'apollonian', width: 720, height: 295, isLight: false, colorShift: 0.75, initX: 0.25, initY: 0.25 }],
  ['fractal-scene-mandelbrot-day.webp', { id: 'mandelbrot', width: 1280, height: 720, isLight: true, colorShift: 0.14, initX: 0.14, initY: 0.22 }],
  ['fractal-scene-mandelbrot-night.webp', { id: 'mandelbrot', width: 1280, height: 720, isLight: false, colorShift: 0.64, initX: 0.14, initY: 0.22 }],
  ['fractal-scene-julia-day.webp', { id: 'julia', width: 1280, height: 720, isLight: true, colorShift: 0.31, initX: 0.31, initY: 0.17 }],
  ['fractal-scene-julia-night.webp', { id: 'julia', width: 1280, height: 720, isLight: false, colorShift: 0.81, initX: 0.31, initY: 0.17 }],
  ['fractal-scene-burning-ship-day.webp', { id: 'burning-ship', width: 1280, height: 720, isLight: true, colorShift: 0.47, initX: 0.42, initY: 0.28 }],
  ['fractal-scene-burning-ship-night.webp', { id: 'burning-ship', width: 1280, height: 720, isLight: false, colorShift: 0.97, initX: 0.42, initY: 0.28 }],
  ['fractal-scene-newton-day.webp', { id: 'newton', width: 1280, height: 720, isLight: true, colorShift: 0.63, initX: 0.08, initY: 0.36 }],
  ['fractal-scene-newton-night.webp', { id: 'newton', width: 1280, height: 720, isLight: false, colorShift: 0.13, initX: 0.08, initY: 0.36 }],
  ['fractal-scene-apollonian-day.webp', { id: 'apollonian', width: 1280, height: 720, isLight: true, colorShift: 0.79, initX: 0.25, initY: 0.25 }],
  ['fractal-scene-apollonian-night.webp', { id: 'apollonian', width: 1280, height: 720, isLight: false, colorShift: 0.29, initX: 0.25, initY: 0.25 }],
  ['fractal-scene-mandelbox-day.webp', { id: 'mandelbox', width: 1280, height: 720, isLight: true, colorShift: 0.95, initX: 0.19, initY: 0.19 }],
  ['fractal-scene-mandelbox-night.webp', { id: 'mandelbox', width: 1280, height: 720, isLight: false, colorShift: 0.45, initX: 0.19, initY: 0.19 }],
]

for (const [name, opts] of tasks) {
  await renderFractalWebp(name, opts)
}
console.log(`All ${tasks.length} fractal WebP assets generated in ${outDir}`)
