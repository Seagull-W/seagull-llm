import { mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import sharp from 'sharp'

const outDir = fileURLToPath(new URL('../docs/public/images/fractal/', import.meta.url))
mkdirSync(outDir, { recursive: true })

const TAU = 6.28318530718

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
function cmulRes(ax, ay, bx, by) {
  return [ax * bx - ay * by, ax * by + ay * bx]
}

const FOCALS = {
  mandelbrot: { x: -0.7477764280711366, y: 0.21008987894317868, span: 0.085, budget: 48 },
  julia: { x: -0.1480460591266669, y: 0.004986708606102394, span: 3.10, budget: 40 },
  'burning-ship': { x: -1.756, y: -0.0238, span: 0.18, budget: 48 },
  newton: { x: 0.432313557656285, y: 0.4526178596893024, span: 3.40, budget: 28 },
  apollonian: { x: 0, y: 0, span: 1.15, budget: 56 },
  mandelbox: { x: 0, y: 0, span: 2.05, budget: 22 },
}

// Single-world evaluation returning packed [phase, edge, glow] into out[0..2]
function evalWorld(id, qx, qy, pxSize, out) {
  const f = FOCALS[id]
  const uIterBudget = f.budget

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
      const cx = f.x + f.span * wx, cy = f.y + f.span * wy
      let zx = 0, zy = 0, dzx = 0, dzy = 0, trap = 1e6, escaped = false, iter = 0
      for (let i = 0; i < 48; i++) {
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
        out[1] = inner * 0.28
        out[2] = 0.14 + 0.52 * inner
        return
      }
      const r = Math.sqrt(Math.max(zx * zx + zy * zy, 1.0001))
      const dLen = Math.max(Math.hypot(dzx, dzy), 1e-22)
      const de = 0.5 * r * Math.log(Math.max(r, 1.0001)) / dLen
      const dpx = de / Math.max(f.span * jScale * pxSize, 1e-22)
      const sm = iter + 1 - Math.log(Math.max(Math.log(r) / Math.log(16), 1e-6)) / Math.log(2)
      const tail = clamp(uIterBudget - sm + 1, 0, 1)
      const dzNx = dzx / dLen, dzNy = dzy / dLen
      let gx = zx * dzNx + zy * dzNy
      let gy = zy * dzNx - zx * dzNy
      const gLen = Math.max(Math.hypot(gx, gy), 1e-10)
      gx /= gLen; gy /= gLen
      const relief = clamp((gx * 0.6815 + gy * 0.7318 + 1.2) / 2.2, 0, 1)
      out[0] = fract(sm * 0.045)
      out[1] = tail * (1 - smoothstep(0.28, 1.48, dpx))
      out[2] = clamp(0.36 * relief + 0.42 * Math.exp(-trap * 12) + 0.24 * Math.exp(-dpx * 0.35), 0, 0.85)
      return
    }

    if (id === 'julia') {
      const cx = -0.24, cy = 0.66, kx = 0.058, ky = 0.024
      let zx = f.x + f.span * wx, zy = f.y + f.span * wy, dzx = 1, dzy = 0
      let poleTrap = 1e6, eyeTrap = 1e6, escaped = false, iter = 0
      for (let i = 0; i < 40; i++) {
        const r2 = Math.max(zx * zx + zy * zy, 1e-12)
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
        out[1] = iris * 0.32
        out[2] = 0.14 + 0.56 * iris
        return
      }
      const r = Math.sqrt(Math.max(zx * zx + zy * zy, 1.0001))
      const de = 0.5 * r * Math.log(Math.max(r, 1.0001)) / Math.max(Math.hypot(dzx, dzy), 1e-22)
      const dpx = de / Math.max(f.span * jScale * pxSize, 1e-22)
      const sm = iter + 1 - Math.log(Math.max(Math.log(r) / Math.log(16), 1e-6)) / Math.log(2)
      const tail = clamp(uIterBudget - sm + 1, 0, 1)
      const glow = clamp(Math.exp(-poleTrap * 10) * 0.52 + Math.exp(-eyeTrap * 14) * 0.42 + 0.22 * Math.exp(-dpx * 0.35), 0, 0.85)
      out[0] = fract(sm * 0.068 + glow * 0.2)
      out[1] = tail * (1 - smoothstep(0.28, 1.42, dpx))
      out[2] = glow
      return
    }

    if (id === 'burning-ship') {
      const cx = f.x + f.span * wx, cy = f.y - f.span * wy
      let zx = 0, zy = 0, dzx = 0, dzy = 0, foldGlow = 0, minAxis = 1e6, creaseEdge = 0, escaped = false, iter = 0
      for (let i = 0; i < 48; i++) {
        const sgn = zx * zy >= 0 ? 1 : -1
        const ndzx = 2 * (zx * dzx - zy * dzy) + 1
        const ndzy = 2 * sgn * (zy * dzx + zx * dzy)
        dzx = ndzx; dzy = ndzy
        const ma = Math.min(Math.abs(zx), Math.abs(zy))
        const dLen = Math.max(Math.hypot(dzx, dzy), 1)
        if (i >= 2) {
          if (ma < minAxis) minAxis = ma
          foldGlow += Math.exp(-12 * ma)
          const lod = smoothstep(0.11, 0.028, dLen * f.span * jScale * pxSize)
          if (lod > 0.005) {
            const cpx = (ma / dLen) / Math.max(f.span * jScale * pxSize, 1e-22)
            const ce = 0.45 * lod * (1 - smoothstep(0.16, 0.92, cpx))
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
        out[1] = hull * 0.25
        out[2] = 0.12 + hull * 0.45
        return
      }
      const r = Math.sqrt(Math.max(zx * zx + zy * zy, 1.0001))
      const de = 0.5 * r * Math.log(Math.max(r, 1.0001)) / Math.max(Math.hypot(dzx, dzy), 1e-22)
      const dpx = de / Math.max(f.span * jScale * pxSize, 1e-22)
      const sm = iter + 1 - Math.log(Math.max(Math.log(r) / Math.log(16), 1e-6)) / Math.log(2)
      const tail = clamp(uIterBudget - sm + 1, 0, 1)
      const hullLine = tail * (1 - smoothstep(0.18, 0.96, dpx))
      out[0] = fract(sm * 0.055 + sky * 0.16)
      out[1] = clamp(Math.max(hullLine, creaseEdge), 0, 1)
      out[2] = clamp(sky + 0.20 * Math.exp(-dpx * 0.35), 0, 0.78)
      return
    }

    // newton
    let zx = f.x + f.span * wx, zy = f.y + f.span * wy, dzx = 1, dzy = 0
    const Rx = 1.02, Ry = 0.20, cx = -0.09, cy = 0.05
    let prevD2 = 1, d2 = 1, smoothIter = 28, minOrb = 1e6, crossTrap = 1e6, converged = 0
    for (let i = 0; i < 28; i++) {
      const z2x = zx * zx - zy * zy, z2y = 2 * zx * zy
      const z3x = z2x * zx - z2y * zy, z3y = z2x * zy + z2y * zx
      const z4x = z2x * z2x - z2y * z2y, z4y = 2 * z2x * z2y
      const invD = Math.max(z4x * z4x + z4y * z4y, 1e-18)
      const invZ4x = z4x / invD, invZ4y = -z4y / invD
      const [rxTerm, ryTerm] = cmulRes(Rx, Ry, 1 + 3 * invZ4x, 3 * invZ4y)
      const dfx = 1 - 0.25 * rxTerm, dfy = -0.25 * ryTerm
      const ndzx = dfx * dzx - dfy * dzy, ndzy = dfx * dzy + dfy * dzx
      dzx = ndzx; dzy = ndzy

      const numx = z4x - 1, numy = z4y
      const denx = 4 * z3x, deny = 4 * z3y
      const dd = Math.max(denx * denx + deny * deny, 1e-18)
      const qx2 = (numx * denx + numy * deny) / dd
      const qy2 = (numy * denx - numx * deny) / dd
      const [stx, sty] = cmulRes(Rx, Ry, qx2, qy2)
      const nzx = zx - stx + cx, nzy = zy - sty + cy
      d2 = (nzx - zx) * (nzx - zx) + (nzy - zy) * (nzy - zy)
      zx = nzx; zy = nzy
      const l = Math.hypot(zx, zy)
      if (l < minOrb) minOrb = l
      const ct2 = Math.min(Math.abs(zx), Math.abs(zy))
      if (ct2 < crossTrap) crossTrap = ct2
      if (d2 < 1e-8) {
        const frac = clamp(Math.log(1e-8 / Math.max(prevD2, 1e-14)) / minLog(d2 / Math.max(prevD2, 1e-14)), 0, 1)
        smoothIter = i + frac; converged = 1; break
      }
      prevD2 = d2
      if (zx * zx + zy * zy > 1e6) break
    }
    const angle = Math.atan2(zy, zx) / TAU + 0.5
    const rootBand = Math.floor((angle * 4 + 0.5) % 4) * 0.25
    const zPx = f.span * jScale * pxSize
    const gradSm = clamp(Math.hypot(dzx, dzy) / Math.max(Math.sqrt(Math.max(d2, 1e-14)) * 1.4, 1e-7), 0.05, 1e8)
    const freq = 0.35 * gradSm * zPx
    const contourPx = Math.abs(fract(smoothIter * 0.35) - 0.5) / Math.max(freq, 1e-5)
    const petalLine = (1 - smoothstep(0.20, 0.45, freq)) * 0.62 * (1 - smoothstep(0.28, 1.35, contourPx))
    const wadaRidge = smoothstep(0.22, 0.65, freq) * (1 - smoothstep(1.8, 6.0, freq)) * 0.90
    out[0] = fract(rootBand + smoothIter * 0.032)
    out[1] = clamp(Math.max(petalLine, wadaRidge), 0, 1)
    out[2] = clamp(Math.exp(-crossTrap * 10) * 0.48 + Math.exp(-Math.abs(minOrb - 0.65) * 12) * 0.38 + (1 - converged) * 0.25, 0, 0.80)
    return
  }

  const triX = 1 - 2 * Math.abs(fract(qx) - 0.5)
  const triY = 1 - 2 * Math.abs(fract(qy) - 0.5)
  const fx = (triX * 2 - 1) * f.span
  const fy = (triY * 2 - 1) * f.span

  if (id === 'apollonian') {
    let px = fx, py = fy, dr = 1, trap = 1e6, edge = 0
    for (let i = 0; i < 56; i++) {
      px = 2 * clamp(px, -0.924, 0.924) - px
      py = 2 * clamp(py, -0.908, 0.908) - py
      const r2 = Math.max(px * px + py * py, 1e-10)
      const lod = smoothstep(1.35, 0.28, dr * 4.6 * pxSize)
      if (lod > 0.005) {
        const stepPx = (Math.abs(Math.sqrt(r2) - 1.0246950766) / Math.max(dr, 1)) / Math.max(4.6 * pxSize, 1e-22)
        const e = lod * (1 - smoothstep(0.18, 1.05, stepPx))
        if (e > edge) edge = e
      }
      if (r2 < trap) trap = r2
      if (r2 >= 1.05) break
      const k = 1.05 / r2
      px *= k; py *= k; dr *= k
    }
    out[0] = fract(trap * 0.62 + Math.hypot(px, py) * 0.14)
    out[1] = edge
    out[2] = clamp(Math.exp(-trap * 2.8) * 0.5, 0, 0.70)
    return
  }

  // mandelbox
  const p0x = fx, p0y = fy
  let px = p0x, py = p0y, dr = 1, trap = 1e6, axisTrap = 1e6, wallEdge = 0, escaped = false, iter = 0
  for (let i = 0; i < 22; i++) {
    const wallBox = Math.min(Math.abs(Math.abs(px) - 1), Math.abs(Math.abs(py) - 1))
    px = 2 * clamp(px, -1, 1) - px
    py = 2 * clamp(py, -1, 1) - py
    const r2 = px * px + py * py
    const r = Math.sqrt(Math.max(r2, 1e-10))
    const wallBall = Math.min(Math.abs(r - 0.5), Math.abs(r - 1))
    const lod = smoothstep(1.35, 0.28, dr * 8.2 * pxSize)
    if (lod > 0.005) {
      const stepPx = (Math.min(wallBox, wallBall) / Math.max(dr, 1)) / Math.max(8.2 * pxSize, 1e-22)
      const e = lod * (1 - smoothstep(0.18, 1.02, stepPx))
      if (e > wallEdge) wallEdge = e
    }
    if (r2 < 0.25) { px *= 4; py *= 4; dr *= 4 }
    else if (r2 < 1) { const inv = 1 / Math.max(r2, 1e-10); px *= inv; py *= inv; dr *= inv }
    px = px * -1.82 + p0x
    py = py * -1.82 + p0y
    dr = dr * 1.82 + 1
    if (r2 < trap) trap = r2
    const at = Math.min(Math.abs(px), Math.abs(py))
    if (at < axisTrap) axisTrap = at
    if (px * px + py * py > 64) { escaped = true; iter = i; break }
  }
  if (escaped) {
    const r = Math.hypot(px, py)
    const de = r / Math.max(dr, 1)
    const dpx = de / Math.max(8.2 * pxSize, 1e-22)
    const sm = iter + 1 - Math.log(Math.max(Math.log(r) / Math.log(8), 1e-6)) / Math.log(1.82)
    const tail = clamp(uIterBudget - sm + 1, 0, 1)
    out[0] = fract(sm * 0.075 + axisTrap * 0.14)
    out[1] = clamp(Math.max(wallEdge * 0.72, tail * (1 - smoothstep(0.20, 1.15, dpx))), 0, 1)
    out[2] = clamp(Math.exp(-Math.abs(trap - 0.34) * 9) * 0.42 + Math.exp(-axisTrap * 12) * 0.25 + 0.20 * Math.exp(-dpx * 0.35), 0, 0.78)
    return
  }
  out[0] = fract(trap * 0.48 + axisTrap * 0.18)
  out[1] = wallEdge
  out[2] = clamp(Math.exp(-Math.abs(trap - 0.34) * 9) * 0.46 + Math.exp(-axisTrap * 12) * 0.26, 0, 0.74)
}

function minLog(ratio) {
  return Math.min(Math.log(Math.max(ratio, 1e-9)), -1e-4)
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

async function renderFractalWebp(filename, { id, width, height, isLight, colorShift, initX, initY, scale = 1.0 }) {
  const buf = Buffer.allocUnsafe(width * height * 4)
  const aspect = width / height
  const pxSize = scale / height
  const tmp = [0, 0, 0]

  for (let y = 0; y < height; y++) {
    const py = 0.5 - (y + 0.5) / height
    for (let x = 0; x < width; x++) {
      const px = ((x + 0.5) / width - 0.5) * aspect
      const qx = fract(initX + px * scale)
      const qy = fract(initY + py * scale)
      evalWorld(id, qx, qy, pxSize, tmp)
      const a = TAU * tmp[0]
      const vx = Math.cos(a)
      const vy = Math.sin(a)
      const edgeU = clamp(tmp[1], 0, 0.96)
      const glowA = clamp(tmp[2], 0, 0.88)
      const H = TAU * colorShift + 1.65 * vx + 1.35 * vy + 1.75 * edgeU + 0.55 * glowA
      let L, rawC
      if (isLight) {
        const g = Math.pow(Math.max(glowA, 0), 1.50)
        L = 0.968 - 0.052 * g - 0.220 * edgeU
        rawC = 0.010 + 0.048 * g + 0.088 * edgeU
      } else {
        const g = Math.pow(Math.max(glowA, 0), 1.45)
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

const AP_X = 0.3279701269918465
const AP_Y = 0.32661999492272365
const MBX_X = 0.30513984497008346
const MBX_Y = 0.2975609756097561

const tasks = [
  ['fractal-hero-day.webp', { id: 'mandelbrot', width: 1920, height: 1080, isLight: true, colorShift: 0.14, initX: 0, initY: 0 }],
  ['fractal-hero-night.webp', { id: 'mandelbrot', width: 1920, height: 1080, isLight: false, colorShift: 0.64, initX: 0, initY: 0 }],
  ['fractal-mobile-day.webp', { id: 'julia', width: 1080, height: 1440, isLight: true, colorShift: 0.31, initX: 0, initY: 0 }],
  ['fractal-mobile-night.webp', { id: 'julia', width: 1080, height: 1440, isLight: false, colorShift: 0.81, initX: 0, initY: 0 }],
  ['fractal-cover-day.webp', { id: 'mandelbrot', width: 520, height: 400, isLight: true, colorShift: 0.18, initX: 0, initY: 0 }],
  ['fractal-cover-night.webp', { id: 'mandelbrot', width: 520, height: 400, isLight: false, colorShift: 0.68, initX: 0, initY: 0 }],
  ['fractal-orb.webp', { id: 'julia', width: 256, height: 256, isLight: false, colorShift: 0.72, initX: 0, initY: 0, scale: 0.8 }],
  ['fractal-closing-day.webp', { id: 'apollonian', width: 1680, height: 520, isLight: true, colorShift: 0.25, initX: AP_X, initY: AP_Y }],
  ['fractal-closing-night.webp', { id: 'apollonian', width: 1680, height: 520, isLight: false, colorShift: 0.75, initX: AP_X, initY: AP_Y }],
  ['fractal-closing-day-small.webp', { id: 'apollonian', width: 720, height: 295, isLight: true, colorShift: 0.25, initX: AP_X, initY: AP_Y }],
  ['fractal-closing-night-small.webp', { id: 'apollonian', width: 720, height: 295, isLight: false, colorShift: 0.75, initX: AP_X, initY: AP_Y }],
  ['fractal-scene-mandelbrot-day.webp', { id: 'mandelbrot', width: 1280, height: 720, isLight: true, colorShift: 0.14, initX: 0, initY: 0 }],
  ['fractal-scene-mandelbrot-night.webp', { id: 'mandelbrot', width: 1280, height: 720, isLight: false, colorShift: 0.64, initX: 0, initY: 0 }],
  ['fractal-scene-julia-day.webp', { id: 'julia', width: 1280, height: 720, isLight: true, colorShift: 0.31, initX: 0, initY: 0 }],
  ['fractal-scene-julia-night.webp', { id: 'julia', width: 1280, height: 720, isLight: false, colorShift: 0.81, initX: 0, initY: 0 }],
  ['fractal-scene-burning-ship-day.webp', { id: 'burning-ship', width: 1280, height: 720, isLight: true, colorShift: 0.47, initX: 0, initY: 0 }],
  ['fractal-scene-burning-ship-night.webp', { id: 'burning-ship', width: 1280, height: 720, isLight: false, colorShift: 0.97, initX: 0, initY: 0 }],
  ['fractal-scene-newton-day.webp', { id: 'newton', width: 1280, height: 720, isLight: true, colorShift: 0.63, initX: 0, initY: 0 }],
  ['fractal-scene-newton-night.webp', { id: 'newton', width: 1280, height: 720, isLight: false, colorShift: 0.13, initX: 0, initY: 0 }],
  ['fractal-scene-apollonian-day.webp', { id: 'apollonian', width: 1280, height: 720, isLight: true, colorShift: 0.79, initX: AP_X, initY: AP_Y }],
  ['fractal-scene-apollonian-night.webp', { id: 'apollonian', width: 1280, height: 720, isLight: false, colorShift: 0.29, initX: AP_X, initY: AP_Y }],
  ['fractal-scene-mandelbox-day.webp', { id: 'mandelbox', width: 1280, height: 720, isLight: true, colorShift: 0.95, initX: MBX_X, initY: MBX_Y }],
  ['fractal-scene-mandelbox-night.webp', { id: 'mandelbox', width: 1280, height: 720, isLight: false, colorShift: 0.45, initX: MBX_X, initY: MBX_Y }],
]

for (const [name, opts] of tasks) {
  await renderFractalWebp(name, opts)
}
console.log(`All ${tasks.length} fractal WebP assets generated in ${outDir}`)
