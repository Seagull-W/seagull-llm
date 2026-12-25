export type SculpturePreset = 'grace-sculpture' | 'mh-sculpture' | 'paper-mist-sculpture'

export interface SculptureAssets {
  marikaUrl: string
  ranniUrl: string
  fatalisUrl: string
  zinogreUrl: string
  paperDayUrl?: string
  paperNightUrl?: string
}

const PARTICLE_COUNT = 42000

const SCULPT_VERT = `
  attribute vec3 aPos;
  attribute vec3 aColor;
  attribute float aSize;
  attribute float aAlpha;
  attribute float aPhase;
  attribute float aMotion;

  uniform vec2 uRes;
  uniform float uDpr;
  uniform float uTime;
  uniform vec2 uCamRot;
  uniform float uLightBg;
  uniform vec3 uPortraitFrame;
  uniform float uIsPaper;
  uniform float uMenuZoom;
  uniform float uReduced;

  varying vec3 vColor;
  varying float vAlpha;
  varying float vBlur;

  void main() {
    float cy = cos(uCamRot.x), sy = sin(uCamRot.x);
    float cx = cos(uCamRot.y), sx = sin(uCamRot.y);
    float t = uReduced > 0.5 ? 0.0 : uTime;

    vec3 p = aPos;
    float wakeAlpha = 1.0;
    float wakeSize = 1.0;
    float glint = 0.0;

    if (uIsPaper > 0.5) {
      if (aMotion > 0.5 && aMotion < 1.5) {
        // Layered Gerstner Waves: sharp rolling crests + broad calm troughs
        float ph1 = p.x * 2.85 - t * 1.08 + p.z * 2.1;
        float ph2 = p.x * 5.40 - t * 0.72 - p.z * 1.6 + aPhase * 0.35;
        float wy = sin(ph1) * 0.022 + sin(ph2) * 0.008;
        p.x -= cos(ph1) * 0.014 + cos(ph2) * 0.005;
        p.y += wy;
        p.z += cos(ph1) * 0.016;

        // Sea-glass crest spray when wave peaks
        float crest = smoothstep(0.014, 0.028, wy);
        float isSpray = step(0.76, fract(aPhase * 13.37));
        if (isSpray > 0.5 && crest > 0.01) {
          float sprayArc = 0.45 + 0.55 * sin(t * 2.8 + aPhase * 4.0);
          p.y += crest * 0.036 * sprayArc;
          p.x -= crest * 0.016 * sprayArc;
          wakeSize += crest * 0.16;
        }
        // Subtle sunlit sea-surface glints on wave crests
        float spec = pow(max(0.0, sin(p.x * 4.6 + p.z * 3.2 - t * 1.15 + aPhase * 1.7)), 18.0);
        glint = spec * (0.25 + 0.75 * crest);
      } else if (aMotion > 1.5 && aMotion < 2.5) {
        // Asymmetric flight rhythm: 2-3 powerful wingbeats -> wind-riding glide + feather micro-flutter
        float span = clamp(abs(p.x - 0.85), 0.0, 0.95);
        float cycle = fract(t / 7.4);
        float flapWindow = 1.0 - smoothstep(0.42, 0.48, cycle);
        float flapEnv = sin(clamp(cycle / 0.45, 0.0, 1.0) * 3.1415926) * flapWindow;
        float beat = sin((cycle / 0.45) * 2.5 * 6.2831853);
        float wingArc = beat * flapEnv * (0.005 + span * span * 0.034);
        float bodyLift = -beat * flapEnv * 0.007 * (1.0 - span);
        float glideBank = (1.0 - flapEnv) * sin(t * 0.48) * 0.022 * (p.x - 0.85);
        float featherFlutter = sin(t * 6.4 + aPhase * 3.1) * 0.0026 * span;
        p.y += wingArc + bodyLift + glideBank + featherFlutter;
        p.z += beat * flapEnv * 0.012 * span;

        // Warm backlit sun glint along sunlit gull underwing & belly
        float sunFace = smoothstep(0.46, 0.02, p.y);
        glint = pow(max(0.0, sin(p.x * 5.2 - t * 0.95 + aPhase * 2.3)), 16.0) * sunFace * 0.75;
      } else if (aMotion > 2.5) {
        // Wingtip & tail-feather Curl-Noise vortex wake (detaches, spirals, dissipates, resets)
        float life = fract(t * 0.38 + aPhase * 0.1591549);
        float curlX = -life * 0.36 + sin(life * 7.2 + aPhase) * 0.024 * life;
        float curlY = -life * 0.055 + cos(life * 8.4 + aPhase * 1.3) * 0.022 * life;
        float curlZ = sin(life * 5.4 + aPhase) * 0.028 * life;
        p.x += curlX;
        p.y += curlY;
        p.z += curlZ;
        wakeAlpha = smoothstep(0.0, 0.12, life) * (1.0 - smoothstep(0.44, 1.0, life)) * 0.82;
        wakeSize = mix(1.02, 0.42, life);
      } else {
        // Subtle coastal air film-grain breath
        p.x += cos(t * 0.65 + aPhase * 1.7) * 0.0022;
        p.y += sin(t * 0.90 + aPhase) * 0.0045;
      }
    } else {
      if (aMotion > 0.5 && aMotion < 1.5) {
        float wave = sin(p.x * 3.1 - t * 1.15 + p.z * 2.2) * 0.020
                   + cos(p.x * 5.8 - t * 0.75 + aPhase * 0.4) * 0.009;
        p.y += wave;
        p.z += cos(p.x * 2.8 - t * 1.15) * 0.014;
      } else if (aMotion > 1.5 && aMotion < 2.5) {
        float span = abs(p.x - 0.85);
        p.y += sin(t * 1.55 + span * 2.4) * (0.007 + span * 0.015);
      } else {
        p.y += sin(t * 0.95 + aPhase) * 0.004;
      }
    }

    vec3 r1 = vec3(p.x * cy + p.z * sy, p.y, -p.x * sy + p.z * cy);
    vec3 r2 = vec3(r1.x, r1.y * cx - r1.z * sx, r1.y * sx + r1.z * cx);

    float fov = 2.32 * uPortraitFrame.z * uMenuZoom;
    float camZ = 2.65;
    float depth = max(0.42, camZ - r2.z);
    float aspect = uRes.x / max(uRes.y, 1.0);

    vec2 proj = vec2(((r2.x - uPortraitFrame.x) * fov) / (depth * aspect), ((r2.y + uPortraitFrame.y) * fov) / depth);
    gl_Position = vec4(proj, clamp(r2.z * 0.25, -0.98, 0.98), 1.0);

    // Optical Depth-of-Field (focal plane locked on the soaring gull around depth 2.40)
    float coc = uIsPaper > 0.5 ? clamp(abs(depth - 2.40) * 1.15, 0.0, 1.0) : 0.0;
    vBlur = coc;

    float perspScale = clamp(2.45 / depth, 0.58, 2.2);
    float shimmer = uLightBg > 0.5
      ? (0.93 + 0.07 * sin(t * 1.5 + aPhase * 2.2))
      : (0.84 + 0.16 * sin(t * 2.2 + aPhase * 3.0));
    float sizeScale = mix(0.80, 1.0, clamp((uPortraitFrame.z - 0.52) / 0.48, 0.0, 1.0));
    float dofScale = 1.0 + coc * 0.34;
    float glintScale = 1.0 + glint * 0.30;
    gl_PointSize = clamp(aSize * sizeScale * perspScale * dofScale * glintScale * wakeSize * uDpr, 1.1, 11.5);

    vec3 glintCol = uLightBg > 0.5 ? vec3(0.95, 0.78, 0.48) : vec3(1.0, 0.94, 0.78);
    vColor = mix(aColor, glintCol, clamp(glint * 0.42, 0.0, 0.42));
    float dofAlpha = 1.0 - coc * 0.22;
    vAlpha = clamp(aAlpha * shimmer * dofAlpha * wakeAlpha * smoothstep(4.4, 1.35, depth) + glint * 0.14, 0.0, 1.0);
  }
`

const SCULPT_FRAG = `
  precision highp float;
  varying vec3 vColor;
  varying float vAlpha;
  varying float vBlur;
  uniform float uLightBg;

  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float d = length(c);
    if (d > 0.5) discard;

    if (uLightBg > 0.5) {
      // Focused particles stay crisp mineral-pigment dots; out-of-focus mist softens into bokeh
      float innerEdge = mix(0.12, 0.02, vBlur);
      float core = smoothstep(0.50, innerEdge, d);
      float bokeh = mix(core, core * core * 1.15, vBlur * 0.55);
      float a = clamp(bokeh * vAlpha, 0.0, 0.98);
      gl_FragColor = vec4(vColor, a);
      return;
    }

    // Crisp luminous optical pinpoint + sculpted bokeh halo on dark worlds
    float sharpness = mix(20.0, 7.5, vBlur);
    float core = exp(-d * d * sharpness);
    float halo = smoothstep(0.50, mix(0.06, 0.02, vBlur), d) * mix(0.68, 0.82, vBlur);
    float a = clamp((core + halo) * vAlpha, 0.0, 1.0);
    vec3 col = min(vec3(1.0), vColor * 1.12 + vec3(0.26) * core * vAlpha * (1.0 - vBlur * 0.45));
    gl_FragColor = vec4(col, a);
  }
`

interface SampledPoint {
  x: number // normalized -0.5..0.5
  y: number // normalized -0.5..0.5 (up is +)
  edge: number // 0..1 structural edge/detail score
  luma: number // 0..1 brightness
  sat: number // 0..1 color saturation
  bgDist: number // 0..1 color distance from background (for full-scene sampling)
  r: number
  g: number
  b: number
  tier: 0 | 1 | 2 // 0=contour/detail, 1=rich interior shading, 2=volumetric shadow fill
  region: 0 | 1 | 2 // 0=default, 1=wave, 2=wing/gull
}

const sampleCache = new Map<string, SampledPoint[]>()

function shuffle<T>(arr: T[]) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    const tmp = arr[i]
    arr[i] = arr[j]
    arr[j] = tmp
  }
}

function smoothstep(a: number, b: number, v: number): number {
  const t = Math.max(0, Math.min(1, (v - a) / Math.max(b - a, 0.0001)))
  return t * t * (3 - 2 * t)
}

/**
 * High-detail 3-tier volumetric cutout sampler (contours + interior shading + volumetric body fill).
 * Automatically feathers any artificially hard-cropped borders on reading portraits.
 */
function loadCutoutSamples(url: string): Promise<SampledPoint[]> {
  const key = `cutout:${url}`
  const cached = sampleCache.get(key)
  if (cached) return Promise.resolve(cached)

  return new Promise(resolve => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => {
      const sw = img.naturalWidth
      const sh = img.naturalHeight
      const maxDim = 360
      const scale = Math.min(1, maxDim / Math.max(sw, sh))
      const cw = Math.max(12, Math.round(sw * scale))
      const ch = Math.max(12, Math.round(sh * scale))

      const canvas = document.createElement('canvas')
      canvas.width = cw
      canvas.height = ch
      const ctx = canvas.getContext('2d')
      if (!ctx) { resolve([]); return }
      ctx.drawImage(img, 0, 0, sw, sh, 0, 0, cw, ch)
      const data = ctx.getImageData(0, 0, cw, ch).data

      const alphaAt = (x: number, y: number) => {
        if (x < 0 || y < 0 || x >= cw || y >= ch) return 0
        return data[(y * cw + x) * 4 + 3] / 255
      }
      const lumaAt = (x: number, y: number) => {
        if (x < 0 || y < 0 || x >= cw || y >= ch) return 0
        const o = (y * cw + x) * 4
        return (data[o] * 0.299 + data[o + 1] * 0.587 + data[o + 2] * 0.114) / 255
      }

      let leftHits = 0, rightHits = 0, bottomHits = 0
      for (let y = 0; y < ch; y++) {
        if (alphaAt(1, y) > 0.3) leftHits++
        if (alphaAt(cw - 2, y) > 0.3) rightHits++
      }
      for (let x = 0; x < cw; x++) {
        if (alphaAt(x, ch - 2) > 0.3) bottomHits++
      }
      const cropLeft = leftHits > ch * 0.12
      const cropRight = rightHits > ch * 0.12
      const cropBottom = bottomHits > cw * 0.12

      const contours: SampledPoint[] = []
      const details: SampledPoint[] = []
      const volume: SampledPoint[] = []

      for (let y = 1; y < ch - 1; y++) {
        for (let x = 1; x < cw - 1; x++) {
          const o = (y * cw + x) * 4
          const a = data[o + 3] / 255
          if (a < 0.25) continue

          const u = x / cw
          const v = y / ch
          let borderFade = 1.0
          if (cropLeft) {
            const wave = 0.045 * Math.sin(v * 13.0) + 0.025 * Math.cos(v * 29.0)
            borderFade *= smoothstep(0.015, 0.24 + wave, u)
          }
          if (cropRight) {
            const wave = 0.045 * Math.sin(v * 11.0 + 1.4)
            borderFade *= smoothstep(0.015, 0.24 + wave, 1.0 - u)
          }
          if (cropBottom) {
            const wave = 0.035 * Math.sin(u * 15.0 + 0.8)
            borderFade *= smoothstep(0.01, 0.16 + wave, 1.0 - v)
          }
          if (borderFade < 0.99 && Math.random() > borderFade * borderFade) continue

          const r = data[o] / 255
          const g = data[o + 1] / 255
          const b = data[o + 2] / 255
          const luma = r * 0.299 + g * 0.587 + b * 0.114
          const maxC = Math.max(r, g, b)
          const minC = Math.min(r, g, b)
          const sat = maxC > 0.01 ? (maxC - minC) / maxC : 0

          const gxA = alphaAt(x + 1, y) - alphaAt(x - 1, y)
          const gyA = alphaAt(x, y + 1) - alphaAt(x, y - 1)
          const gxL = lumaAt(x + 1, y) - lumaAt(x - 1, y)
          const gyL = lumaAt(x, y + 1) - lumaAt(x, y - 1)
          const edgeScore = Math.min(1, (Math.hypot(gxA, gyA) * 1.45 + Math.hypot(gxL, gyL) * 1.65) * borderFade)

          const drift = (1 - borderFade) * 0.09
          const jx = (Math.random() - 0.5) / cw
          const jy = (Math.random() - 0.5) / ch

          let tier: 0 | 1 | 2 = 2
          if (edgeScore > 0.20) tier = 0
          else if (luma > 0.26 || sat > 0.25 || edgeScore > 0.08) tier = 1

          const pt: SampledPoint = {
            x: u - 0.5 + jx - (cropLeft ? Math.random() * drift : 0) + (cropRight ? Math.random() * drift : 0),
            y: 0.5 - v + jy - (cropBottom ? Math.random() * drift * 0.6 : 0),
            edge: edgeScore,
            luma: luma * (0.45 + 0.55 * borderFade),
            sat,
            bgDist: 1,
            r,
            g,
            b,
            tier,
            region: 0,
          }
          if (tier === 0) contours.push(pt)
          else if (tier === 1) details.push(pt)
          else volume.push(pt)
        }
      }

      shuffle(contours)
      shuffle(details)
      shuffle(volume)

      // 38% crisp structural contours/creases + 44% rich interior shading/feathers/scales + 18% deep body fill
      const result: SampledPoint[] = []
      const targetCap = 28000
      let ci = 0, di = 0, vi = 0
      const totalAvail = contours.length + details.length + volume.length
      const limit = Math.min(Math.max(totalAvail, 1), targetCap)
      while (result.length < limit) {
        const slot = result.length % 100
        if (slot < 38 && ci < contours.length) {
          result.push(contours[ci++])
        } else if (slot < 82 && di < details.length) {
          result.push(details[di++])
        } else if (vi < volume.length) {
          result.push(volume[vi++])
        } else if (di < details.length) {
          result.push(details[di++])
        } else if (ci < contours.length) {
          result.push(contours[ci++])
        } else {
          break
        }
      }
      sampleCache.set(key, result)
      resolve(result)
    }
    img.onerror = () => resolve([])
    img.src = url
  })
}

/**
 * Full-scene organic volumetric sampler for Paper Coast (soaring gull + topological ocean waves + knowledge arcs).
 * Strictly signal-driven (ZERO rectangular bounding-box density jumps so zero box seams can ever appear).
 */
function loadPaperSceneSamples(url: string, dark: boolean): Promise<SampledPoint[]> {
  const key = `paperScene2:${dark ? 'dark' : 'light'}:${url}`
  const cached = sampleCache.get(key)
  if (cached) return Promise.resolve(cached)

  return new Promise(resolve => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => {
      const sw = img.naturalWidth
      const sh = img.naturalHeight
      const maxDim = 440
      const scale = Math.min(1, maxDim / Math.max(sw, sh))
      const cw = Math.max(16, Math.round(sw * scale))
      const ch = Math.max(16, Math.round(sh * scale))

      const canvas = document.createElement('canvas')
      canvas.width = cw
      canvas.height = ch
      const ctx = canvas.getContext('2d')
      if (!ctx) { resolve([]); return }
      ctx.drawImage(img, 0, 0, sw, sh, 0, 0, cw, ch)
      const data = ctx.getImageData(0, 0, cw, ch).data

      // Measure upper-left calm sky background RGB
      let bgR = 0, bgG = 0, bgB = 0, bgN = 0
      const bxMax = Math.max(8, Math.floor(cw * 0.15))
      const byMax = Math.max(8, Math.floor(ch * 0.15))
      for (let y = 2; y < byMax; y++) {
        for (let x = 2; x < bxMax; x++) {
          const o = (y * cw + x) * 4
          bgR += data[o] / 255
          bgG += data[o + 1] / 255
          bgB += data[o + 2] / 255
          bgN++
        }
      }
      bgR /= Math.max(bgN, 1)
      bgG /= Math.max(bgN, 1)
      bgB /= Math.max(bgN, 1)

      const lumaAt = (x: number, y: number) => {
        if (x < 0 || y < 0 || x >= cw || y >= ch) return 0
        const o = (y * cw + x) * 4
        return (data[o] * 0.299 + data[o + 1] * 0.587 + data[o + 2] * 0.114) / 255
      }

      const heroPts: SampledPoint[] = [] // gull feathers, glowing crests, knowledge arcs & pearls
      const detailPts: SampledPoint[] = [] // wave grid lines, shaded feathers, foam, contour ripples
      const bodyPts: SampledPoint[] = [] // misty wave swells & cloud tint

      for (let y = 1; y < ch - 1; y++) {
        for (let x = 1; x < cw - 1; x++) {
          const o = (y * cw + x) * 4
          const r = data[o] / 255
          const g = data[o + 1] / 255
          const b = data[o + 2] / 255
          const luma = r * 0.299 + g * 0.587 + b * 0.114
          const maxC = Math.max(r, g, b)
          const minC = Math.min(r, g, b)
          const sat = maxC > 0.01 ? (maxC - minC) / maxC : 0

          const u = x / cw
          const v = y / ch

          const dr = r - bgR
          const dg = g - bgG
          const db = b - bgB
          const bgDist = Math.sqrt(dr * dr + dg * dg + db * db)

          const gxL = lumaAt(x + 1, y) - lumaAt(x - 1, y)
          const gyL = lumaAt(x, y + 1) - lumaAt(x, y - 1)
          const edgeScore = Math.min(1, Math.hypot(gxL, gyL) * 3.2)

          // Smooth organic left-side fade so SEAGULL title area stays whisper-calm (NO hard rectangles!)
          const leftFade = smoothstep(0.14, 0.36, u)
          // Pure signal threshold — completely uniform across space except smooth left fade
          const signal = Math.max(bgDist, edgeScore * 0.52)
          const minThresh = dark
            ? (0.055 + (1 - leftFade) * 0.075)
            : (0.036 + (1 - leftFade) * 0.060)
          if (signal < minThresh) continue

          // Organic motion tag ONLY applied to already-selected high-signal points (never alters density!)
          const isHighGull = dark
            ? (v < 0.48 && u > 0.68 && luma > 0.24)
            : (v < 0.49 && u > 0.48 && bgDist > 0.04)
          const isWave = v > 0.45 && !isHighGull
          const region: 0 | 1 | 2 = isHighGull ? 2 : (isWave ? 1 : 0)

          // Smooth importance weight driven purely by visual contrast (zero hard spatial steps!)
          const prob = Math.min(1, 0.22 + signal * 2.4 + edgeScore * 1.6)
          if (Math.random() > prob) continue

          let tier: 0 | 1 | 2 = 2
          if (edgeScore > 0.15 || (dark && luma > 0.52) || (!dark && bgDist > 0.22)) tier = 0
          else if (bgDist > 0.11 || edgeScore > 0.065) tier = 1

          const jx = (Math.random() - 0.5) / cw
          const jy = (Math.random() - 0.5) / ch
          const pt: SampledPoint = {
            x: u - 0.5 + jx,
            y: 0.5 - v + jy,
            edge: edgeScore,
            luma,
            sat,
            bgDist,
            r,
            g,
            b,
            tier,
            region,
          }

          if (isHighGull || tier === 0) heroPts.push(pt)
          else if (tier === 1) detailPts.push(pt)
          else bodyPts.push(pt)
        }
      }

      shuffle(heroPts)
      shuffle(detailPts)
      shuffle(bodyPts)

      const result: SampledPoint[] = []
      const cap = 36500
      let hi = 0, di = 0, bi = 0
      while (result.length < cap && (hi < heroPts.length || di < detailPts.length || bi < bodyPts.length)) {
        const slot = result.length % 100
        if (slot < 44 && hi < heroPts.length) result.push(heroPts[hi++])
        else if (slot < 84 && di < detailPts.length) result.push(detailPts[di++])
        else if (bi < bodyPts.length) result.push(bodyPts[bi++])
        else if (di < detailPts.length) result.push(detailPts[di++])
        else if (hi < heroPts.length) result.push(heroPts[hi++])
      }

      sampleCache.set(key, result)
      resolve(result)
    }
    img.onerror = () => resolve([])
    img.src = url
  })
}

export class ParticleSculptureRenderer {
  private gl: WebGLRenderingContext | WebGL2RenderingContext
  private program: WebGLProgram | null = null
  private locs: Record<string, WebGLUniformLocation | null> = {}

  private pos = new Float32Array(PARTICLE_COUNT * 3)
  private vel = new Float32Array(PARTICLE_COUNT * 3)
  private target = new Float32Array(PARTICLE_COUNT * 3)
  private colCur = new Float32Array(PARTICLE_COUNT * 3)
  private colTgt = new Float32Array(PARTICLE_COUNT * 3)
  private sizeCur = new Float32Array(PARTICLE_COUNT)
  private sizeTgt = new Float32Array(PARTICLE_COUNT)
  private alphaCur = new Float32Array(PARTICLE_COUNT)
  private alphaTgt = new Float32Array(PARTICLE_COUNT)
  private phase = new Float32Array(PARTICLE_COUNT)
  private motion = new Float32Array(PARTICLE_COUNT)
  private role = new Uint8Array(PARTICLE_COUNT) // 0=sculpted, 1=ambient drifting mote

  private posBuf: WebGLBuffer | null = null
  private colBuf: WebGLBuffer | null = null
  private sizeBuf: WebGLBuffer | null = null
  private alphaBuf: WebGLBuffer | null = null
  private phaseBuf: WebGLBuffer | null = null
  private motionBuf: WebGLBuffer | null = null

  private activePreset: SculpturePreset = 'grace-sculpture'
  private isDark = true
  private lightBg = false
  private buildRevision = 0
  private camYaw = 0
  private camPitch = 0
  private menuZoom = 1.0
  private lastPtrX = 0
  private lastPtrY = 0
  private breezeVx = 0
  private breezeVy = 0
  private ptrActivity = 0
  private pulseX = 0
  private pulseY = 0
  private pulsePower = 0
  private dirtyFrames = 140
  private buffersUploaded = false
  private assets: SculptureAssets

  constructor(gl: WebGLRenderingContext | WebGL2RenderingContext, assets: SculptureAssets) {
    this.gl = gl
    this.assets = assets
    this.initBuffers()
    this.initProgram()
  }

  private compile(type: number, src: string): WebGLShader | null {
    const sh = this.gl.createShader(type)
    if (!sh) return null
    this.gl.shaderSource(sh, src)
    this.gl.compileShader(sh)
    if (!this.gl.getShaderParameter(sh, this.gl.COMPILE_STATUS)) {
      console.error('Sculpture shader error:', this.gl.getShaderInfoLog(sh))
      this.gl.deleteShader(sh)
      return null
    }
    return sh
  }

  private initProgram() {
    const vs = this.compile(this.gl.VERTEX_SHADER, SCULPT_VERT)
    const fs = this.compile(this.gl.FRAGMENT_SHADER, SCULPT_FRAG)
    if (!vs || !fs) return
    const prog = this.gl.createProgram()
    if (!prog) return
    this.gl.attachShader(prog, vs)
    this.gl.attachShader(prog, fs)
    this.gl.linkProgram(prog)
    if (!this.gl.getProgramParameter(prog, this.gl.LINK_STATUS)) {
      console.error('Sculpture link error:', this.gl.getProgramInfoLog(prog))
      return
    }
    this.program = prog
    for (const name of [
      'aPos', 'aColor', 'aSize', 'aAlpha', 'aPhase', 'aMotion',
      'uRes', 'uDpr', 'uTime', 'uCamRot', 'uLightBg', 'uPortraitFrame',
      'uIsPaper', 'uMenuZoom', 'uReduced',
    ]) {
      this.locs[name] = name.startsWith('a')
        ? (this.gl.getAttribLocation(prog, name) as unknown as WebGLUniformLocation)
        : this.gl.getUniformLocation(prog, name)
    }
  }

  private initBuffers() {
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      this.pos[i * 3] = (Math.random() - 0.5) * 3.0
      this.pos[i * 3 + 1] = (Math.random() - 0.5) * 1.9
      this.pos[i * 3 + 2] = (Math.random() - 0.5) * 1.0
      this.target[i * 3] = this.pos[i * 3]
      this.target[i * 3 + 1] = this.pos[i * 3 + 1]
      this.target[i * 3 + 2] = this.pos[i * 3 + 2]
      this.colCur[i * 3] = 0.85
      this.colCur[i * 3 + 1] = 0.85
      this.colCur[i * 3 + 2] = 0.85
      this.colTgt[i * 3] = 0.85
      this.colTgt[i * 3 + 1] = 0.85
      this.colTgt[i * 3 + 2] = 0.85
      this.sizeCur[i] = 1.8
      this.sizeTgt[i] = 1.8
      this.alphaCur[i] = 0.5
      this.alphaTgt[i] = 0.5
      this.phase[i] = Math.random() * Math.PI * 2
      this.motion[i] = 0
    }
    const gl = this.gl
    this.posBuf = gl.createBuffer()
    this.colBuf = gl.createBuffer()
    this.sizeBuf = gl.createBuffer()
    this.alphaBuf = gl.createBuffer()
    this.phaseBuf = gl.createBuffer()
    this.motionBuf = gl.createBuffer()

    gl.bindBuffer(gl.ARRAY_BUFFER, this.phaseBuf)
    gl.bufferData(gl.ARRAY_BUFFER, this.phase, gl.STATIC_DRAW)
  }

  private setParticle(
    idx: number,
    x: number,
    y: number,
    z: number,
    r: number,
    g: number,
    b: number,
    size: number,
    alpha = 0.82,
    role = 0,
    motion = 0,
  ) {
    if (idx < 0 || idx >= PARTICLE_COUNT) return
    const o = idx * 3
    this.target[o] = x
    this.target[o + 1] = y
    this.target[o + 2] = z
    this.colTgt[o] = Math.max(0, Math.min(1, r))
    this.colTgt[o + 1] = Math.max(0, Math.min(1, g))
    this.colTgt[o + 2] = Math.max(0, Math.min(1, b))
    this.sizeTgt[idx] = size
    this.alphaTgt[idx] = Math.max(0.05, Math.min(1, alpha))
    this.role[idx] = role
    this.motion[idx] = motion
  }

  private uploadMotionBuffer() {
    const gl = this.gl
    if (!this.motionBuf) return
    gl.bindBuffer(gl.ARRAY_BUFFER, this.motionBuf)
    gl.bufferData(gl.ARRAY_BUFFER, this.motion, gl.STATIC_DRAW)
  }

  public async configure(preset: SculpturePreset, dark: boolean) {
    this.activePreset = preset
    this.isDark = dark
    this.lightBg = preset === 'paper-mist-sculpture' && !dark
    const rev = ++this.buildRevision

    if (preset === 'paper-mist-sculpture') {
      await this.buildPaperMistSculpture(dark, rev)
    } else if (preset === 'grace-sculpture') {
      await this.buildGraceSculpture(dark, rev)
    } else {
      await this.buildMonsterHunterSculpture(dark, rev)
    }
    if (rev === this.buildRevision) {
      this.uploadMotionBuffer()
      this.dirtyFrames = 140
    }
  }

  private async buildPaperMistSculpture(dark: boolean, rev: number) {
    const url = dark ? this.assets.paperNightUrl : this.assets.paperDayUrl
    if (!url) return
    const pts = await loadPaperSceneSamples(url, dark)
    if (rev !== this.buildRevision) return

    let i = 0
    const spanX = 3.68
    const spanY = 2.08
    const sceneBudget = 37500

    for (let k = 0; k < sceneBudget && i < PARTICLE_COUNT && pts.length; k++, i++) {
      const pt = pts[k % pts.length]
      // Smoothly dissolve only the outer 8% right/bottom wave edge so zero straight canvas cut ever shows
      const rightFade = pt.region === 2 ? 1.0 : (1.0 - smoothstep(0.41, 0.495, pt.x))
      const bottomFade = pt.region === 2 ? 1.0 : smoothstep(-0.495, -0.42, pt.y)
      const edgeFade = rightFade * bottomFade
      const edgeSpread = (1 - edgeFade) * 0.14
      const x = pt.x * spanX + Math.random() * edgeSpread
      const y = pt.y * spanY - Math.random() * edgeSpread * 0.5

      let z = -0.26
      if (pt.region === 2) {
        // Soaring seagull feathers floating forward in 3D space
        z = 0.24 + (pt.luma - 0.5) * 0.20 + (Math.random() - 0.5) * 0.022
      } else if (pt.region === 1) {
        // Sweeping 3D topological ocean waves rolling forward toward bottom-right
        const fgT = 1.0 - smoothstep(-0.50, -0.04, pt.y)
        z = -0.26 + fgT * 0.54 + pt.luma * 0.22 + (Math.random() - 0.5) * 0.028
      } else {
        // Delicate knowledge-orbit trajectories & glowing pearls
        z = -0.16 + pt.luma * 0.16 + (Math.random() - 0.5) * 0.02
      }

      const isWake = pt.region === 2 && (Math.abs(pt.x - 0.24) > 0.11 || pt.tier === 0) && (k % 15 === 0)
      const motionKind = isWake ? 3 : pt.region

      if (dark) {
        // Additive luminous Night Sea: crisp white gull + glowing cyan-emerald mesh waves + golden pearls!
        const isPearl = pt.region === 0 && pt.luma > 0.50
        const isGull = pt.region === 2
        const boost = isGull ? 1.24 : (pt.tier === 0 ? 1.32 : 1.15)
        const r = pt.r * boost + (isPearl ? 0.18 : 0)
        const g = pt.g * boost + (pt.region === 1 ? 0.10 : 0)
        const b = pt.b * boost + (pt.region === 1 ? 0.08 : 0)
        const sz = isPearl ? (2.8 + pt.luma * 1.4)
          : isGull ? (pt.tier === 0 ? 2.15 : 2.35)
          : (pt.tier === 0 ? 2.10 : (pt.tier === 1 ? 2.15 : 2.35))
        // Calibrated additive alphas so wave crests & gull feathers glow vividly while troughs stay rich teal!
        const alpha = (isPearl ? 0.96
          : isGull ? (pt.tier === 0 ? 0.82 : 0.44 + pt.luma * 0.34)
          : (pt.tier === 0 ? 0.68 : (pt.tier === 1 ? 0.34 + pt.luma * 0.28 : 0.16 + pt.luma * 0.18))) * (0.25 + 0.75 * edgeFade)
        this.setParticle(i, x, y, z, r, g, b, sz, alpha, 0, motionKind)
      } else {
        // Day Mode: Deepened mineral-pigment sea-glass & graphite-slate gull shading on warm ivory mist!
        // Amplify color departure from pale sky [0.931, 0.957, 0.965] so discrete dots stay richly legible!
        const bgR = 0.931, bgG = 0.957, bgB = 0.965
        const isGull = pt.region === 2
        const contrast = isGull ? 2.35 : 2.65
        let r = bgR + (pt.r - bgR) * contrast
        let g = bgG + (pt.g - bgG) * contrast
        let b = bgB + (pt.b - bgB) * contrast
        // Ensure white gull feathers on light mist retain delicate sculptural silver-teal shading
        if (isGull && pt.luma > 0.86) {
          r = 0.72 + (pt.r - 0.86) * 1.4
          g = 0.80 + (pt.g - 0.86) * 1.3
          b = 0.83 + (pt.b - 0.86) * 1.2
        } else if (!isGull) {
          // Deepen sea-glass ocean contour lines slightly for printmaking clarity
          r *= 0.88
          g *= 0.92
          b *= 0.93
        }
        const sz = isGull
          ? (pt.tier === 0 ? 2.65 : 3.05)
          : (pt.tier === 0 ? 2.55 : (pt.tier === 1 ? 3.15 : 3.75))
        const alpha = (isGull
          ? (pt.tier === 0 ? 0.96 : 0.84)
          : (pt.tier === 0 ? 0.92 : (pt.tier === 1 ? 0.76 : 0.56))) * (0.18 + 0.82 * edgeFade)
        this.setParticle(i, x, y, z, r, g, b, sz, alpha, 0, motionKind)
      }
    }

    // Ambient sea-mist & starlight pearl motes (remaining 4,500 particles)
    while (i < PARTICLE_COUNT) {
      const isPearl = Math.random() < 0.18
      const x = (Math.random() - 0.35) * 3.5
      const y = (Math.random() - 0.5) * 2.05
      const z = -0.65 + Math.random() * 1.3
      if (dark) {
        this.setParticle(
          i, x, y, z,
          isPearl ? 1.0 : 0.48,
          isPearl ? 0.95 : 0.86,
          isPearl ? 0.80 : 0.90,
          isPearl ? (1.9 + Math.random() * 1.6) : (1.1 + Math.random() * 1.3),
          isPearl ? 0.72 : 0.24,
          1,
          0,
        )
      } else {
        this.setParticle(
          i, x, y, z,
          isPearl ? 0.78 : 0.28,
          isPearl ? 0.62 : 0.58,
          isPearl ? 0.44 : 0.64,
          isPearl ? 2.4 : (1.6 + Math.random() * 1.4),
          isPearl ? 0.54 : 0.32,
          1,
          0,
        )
      }
      i++
    }
  }

  private async buildGraceSculpture(dark: boolean, rev: number) {
    const cutout = await loadCutoutSamples(dark ? this.assets.ranniUrl : this.assets.marikaUrl)
    if (rev !== this.buildRevision) return

    let i = 0
    if (!dark) {
      // === DAY: GOLDEN ORDER — RICH VOLUMETRIC MARIKA + ELDEN RING + ERDTREE ===
      const charCount = 22500
      for (let k = 0; k < charCount && i < PARTICLE_COUNT; k++, i++) {
        const pt = cutout.length ? cutout[k % cutout.length] : null
        if (pt) {
          const x = 0.34 + pt.x * 0.70
          const y = -0.05 + pt.y * 1.50
          const cyl = Math.sqrt(Math.max(0, 0.25 - pt.x * pt.x)) * 0.30
          const z = 0.14 + cyl + (pt.luma - 0.45) * 0.18 + (Math.random() - 0.5) * 0.022
          const lumBoost = 0.52 + pt.luma * 0.68 + pt.edge * 0.28
          const r = pt.r * 0.42 + 0.68 * lumBoost
          const g = pt.g * 0.40 + 0.54 * lumBoost
          const b = pt.b * 0.34 + 0.24 * lumBoost
          const sz = pt.tier === 0 ? 2.15 : (pt.tier === 1 ? 1.95 : 2.15)
          // Calibrated additive alpha: crisp golden filigree + glowing sculpted silk drapery + soft shadow core
          const alpha = pt.tier === 0 ? 0.78 : (pt.tier === 1 ? (0.30 + pt.luma * 0.34) : (0.16 + pt.luma * 0.18))
          this.setParticle(i, x, y, z, r, g, b, sz, alpha)
        }
      }

      // 2. Monumental Interlocking Elden Ring Great Runes (9,500 particles)
      const rings: [number, number, number, number][] = [
        [0.36, 0.24, -0.22, 0.52],
        [0.14, -0.04, -0.24, 0.44],
        [0.58, -0.04, -0.24, 0.44],
        [0.36, -0.20, -0.20, 0.46],
      ]
      for (let k = 0; k < 7600 && i < PARTICLE_COUNT; k++, i++) {
        const [cx, cy, cz, rad] = rings[k % rings.length]
        const ang = Math.random() * Math.PI * 2
        const coreBand = Math.random() < 0.65
        const jitter = (Math.random() - 0.5) * (coreBand ? 0.012 : 0.036)
        const x = cx + Math.cos(ang) * (rad + jitter)
        const y = cy + Math.sin(ang) * (rad + jitter)
        const z = cz + (Math.random() - 0.5) * 0.03
        this.setParticle(i, x, y, z, 1.0, 0.88, 0.50, coreBand ? 1.85 : 2.1, coreBand ? 0.74 : 0.28)
      }
      for (let k = 0; k < 1900 && i < PARTICLE_COUNT; k++, i++) {
        if (k < 1050) {
          const t = (k / 1050) * 2 - 1
          this.setParticle(i, 0.36 + (Math.random() - 0.5) * 0.014, 0.04 + t * 0.84, -0.22, 1.0, 0.92, 0.60, 1.9, 0.78)
        } else {
          const u = ((k - 1050) / 850) * 2 - 1
          const x = 0.36 + u * 0.74
          const y = -0.34 + u * u * 0.26
          this.setParticle(i, x, y, -0.18, 0.98, 0.84, 0.44, 1.85, 0.72)
        }
      }

      // 3. Towering Erdtree luminous canopy backdrop (6,500 particles)
      for (let k = 0; k < 6500 && i < PARTICLE_COUNT; k++, i++) {
        const u = Math.random()
        const spread = 0.14 + Math.pow(u, 1.45) * 1.18
        const ang = Math.random() * Math.PI * 2
        const x = 0.62 + Math.cos(ang) * spread * (0.65 + Math.random() * 0.35)
        const y = -0.82 + u * 1.76 + Math.sin(ang * 3.0) * 0.06
        const z = -0.68 + Math.sin(ang) * spread * 0.35
        this.setParticle(i, x, y, z, 0.90, 0.68, 0.26, 1.5 + u * 1.25, 0.22 + u * 0.24)
      }

      // 4. Floating Grace embers
      while (i < PARTICLE_COUNT) {
        this.setParticle(
          i,
          (Math.random() - 0.5) * 3.3,
          (Math.random() - 0.5) * 2.1,
          (Math.random() - 0.5) * 1.2,
          1.0, 0.88, 0.54,
          1.3 + Math.random() * 2.0,
          0.54,
          1,
        )
        i++
      }
    } else {
      // === NIGHT: AGE OF STARS — RICH VOLUMETRIC RANNI + 3D DARK MOON + LUNAR WATER ===
      const charCount = 23500
      for (let k = 0; k < charCount && i < PARTICLE_COUNT; k++, i++) {
        const pt = cutout.length ? cutout[k % cutout.length] : null
        if (pt) {
          const x = 0.30 + pt.x * 0.70
          const y = -0.06 + pt.y * 1.48
          const cyl = Math.sqrt(Math.max(0, 0.25 - pt.x * pt.x)) * 0.30
          const z = 0.16 + cyl + (pt.luma - 0.45) * 0.18 + (Math.random() - 0.5) * 0.022
          const lumBoost = 0.50 + pt.luma * 0.66 + pt.edge * 0.30
          const r = pt.r * 0.55 + 0.42 * lumBoost
          const g = pt.g * 0.58 + 0.54 * lumBoost
          const b = pt.b * 0.58 + 0.68 * lumBoost
          const sz = pt.tier === 0 ? 2.15 : (pt.tier === 1 ? 1.95 : 2.15)
          const alpha = pt.tier === 0 ? 0.80 : (pt.tier === 1 ? (0.30 + pt.luma * 0.36) : (0.16 + pt.luma * 0.18))
          this.setParticle(i, x, y, z, r, g, b, sz, alpha)
        }
      }

      // 2. Colossal 3D Fibonacci-sphere Dark Moon (10,500 particles)
      const moonN = 10500
      const phiGold = Math.PI * (3 - Math.sqrt(5))
      const moonR = 0.72
      for (let k = 0; k < moonN && i < PARTICLE_COUNT; k++, i++) {
        const yUnit = 1 - (k / (moonN - 1)) * 2
        const radAtY = Math.sqrt(Math.max(0, 1 - yUnit * yUnit))
        const theta = phiGold * k
        const nx = Math.cos(theta) * radAtY
        const ny = yUnit
        const nz = Math.sin(theta) * radAtY
        const facing = Math.max(0, nz * 0.58 + nx * 0.52 + ny * 0.45)
        const rim = Math.pow(1 - Math.abs(nz), 2.1)
        const crater = 0.5 + 0.5 * Math.sin(nx * 10 + ny * 7) * Math.cos(nz * 9 + nx * 4)
        const bright = Math.min(1, 0.22 + facing * 0.64 + rim * 0.66 + crater * 0.16)
        this.setParticle(
          i,
          0.42 + nx * moonR,
          0.22 + ny * moonR,
          -0.58 + nz * moonR * 0.65,
          0.46 * bright + 0.40 * rim,
          0.74 * bright + 0.34 * rim,
          1.0 * bright + 0.16 * rim,
          1.45 + rim * 1.55,
          0.18 + bright * 0.38 + rim * 0.30,
        )
      }

      // 3. Ethereal Lunar Mist & Shimmering Mirror Water Plane (4,500 particles)
      for (let k = 0; k < 4500 && i < PARTICLE_COUNT; k++, i++) {
        const x = (Math.random() - 0.5) * 3.2
        const z = -0.8 + Math.random() * 1.6
        const y = -0.76 + Math.sin(x * 4.5 + z * 5.0) * 0.025 + (Math.random() - 0.5) * 0.03
        const shimmer = Math.exp(-Math.pow(x - 0.36, 2) * 1.4)
        this.setParticle(i, x, y, z, 0.46 + shimmer * 0.46, 0.74 + shimmer * 0.24, 1.0, 1.35 + shimmer * 1.2, 0.26 + shimmer * 0.44, 0, 1)
      }

      // 4. Cosmic Starfield & Spirit Motes
      while (i < PARTICLE_COUNT) {
        this.setParticle(
          i,
          (Math.random() - 0.5) * 3.5,
          (Math.random() - 0.5) * 2.2,
          -0.9 + Math.random() * 1.6,
          0.78, 0.90, 1.0,
          1.2 + Math.random() * 2.0,
          0.56,
          1,
        )
        i++
      }
    }
  }

  private async buildMonsterHunterSculpture(dark: boolean, rev: number) {
    const cutout = await loadCutoutSamples(dark ? this.assets.fatalisUrl : this.assets.zinogreUrl)
    if (rev !== this.buildRevision) return

    let i = 0
    if (dark) {
      // === DARK: FATALIS (黑龙) — 25,500-PARTICLE VOLUMETRIC BEAST + SCHRADE ECLIPSE ===
      const charCount = 25500
      for (let k = 0; k < charCount && i < PARTICLE_COUNT; k++, i++) {
        const pt = cutout.length ? cutout[k % cutout.length] : null
        if (pt) {
          const x = 0.34 + pt.x * 1.74
          const y = -0.02 + pt.y * 1.04
          const bodyBulge = Math.exp(-(pt.x * pt.x * 5.5 + pt.y * pt.y * 4.0)) * 0.24
          const z = 0.14 + bodyBulge + (pt.luma - 0.42) * 0.22 + (Math.random() - 0.5) * 0.024
          const rimFire = pt.tier === 0 ? 0.26 : 0.0
          const scaleLit = 0.44 + pt.luma * 0.86 + pt.edge * 0.32
          const r = pt.r * 0.72 + 0.46 * scaleLit + rimFire
          const g = pt.g * 0.62 + 0.22 * scaleLit + rimFire * 0.46
          const b = pt.b * 0.54 + 0.10 * scaleLit + rimFire * 0.18
          const sz = pt.tier === 0 ? 2.15 : (pt.tier === 1 ? 1.95 : 2.2)
          const alpha = pt.tier === 0 ? 0.82 : (pt.tier === 1 ? (0.32 + pt.luma * 0.38) : (0.18 + pt.luma * 0.20))
          this.setParticle(i, x, y, z, r, g, b, sz, alpha)
        }
      }

      // 2. Apocalyptic Schrade Eclipse Halo (7,500 particles)
      for (let k = 0; k < 7500 && i < PARTICLE_COUNT; k++, i++) {
        const ring = k % 3
        const ang = Math.random() * Math.PI * 2
        const rad = ring === 0 ? 0.86 : (ring === 1 ? 0.80 : 0.94)
        const jitter = (Math.random() - 0.5) * (ring === 0 ? 0.020 : 0.055)
        const tilt = ring === 1 ? 0.28 : (ring === 2 ? -0.22 : 0.0)
        const x = 0.34 + Math.cos(ang) * (rad + jitter)
        const y = 0.04 + Math.sin(ang) * (rad + jitter) * (1 - Math.abs(tilt) * 0.25)
        const z = -0.44 + Math.sin(ang + tilt) * 0.16 + (Math.random() - 0.5) * 0.03
        const hot = Math.pow(0.5 + 0.5 * Math.sin(ang * 2.0 + 0.8), 1.6)
        this.setParticle(
          i, x, y, z,
          0.96 + hot * 0.04,
          0.34 + hot * 0.46,
          0.14 + hot * 0.20,
          ring === 0 ? 1.9 : 1.5,
          ring === 0 ? (0.42 + hot * 0.34) : (0.18 + hot * 0.22),
        )
      }

      // 3. Scorched Schrade Castle Floor & Drifting Ash Plane (4,500 particles)
      for (let k = 0; k < 4500 && i < PARTICLE_COUNT; k++, i++) {
        const x = (Math.random() - 0.5) * 3.3
        const z = -0.75 + Math.random() * 1.5
        const y = -0.68 + Math.sin(x * 3.2 + z * 4.0) * 0.024 + (Math.random() - 0.5) * 0.035
        const emberGlow = Math.exp(-Math.pow(x - 0.34, 2) * 1.2)
        this.setParticle(i, x, y, z, 0.78 + emberGlow * 0.22, 0.32 + emberGlow * 0.34, 0.16, 1.35 + emberGlow * 1.15, 0.22 + emberGlow * 0.38)
      }

      // 4. Rising Hellfire Embers
      while (i < PARTICLE_COUNT) {
        this.setParticle(
          i,
          (Math.random() - 0.5) * 3.5,
          (Math.random() - 0.5) * 2.2,
          -0.8 + Math.random() * 1.5,
          1.0,
          0.46 + Math.random() * 0.36,
          0.16 + Math.random() * 0.16,
          1.3 + Math.random() * 2.1,
          0.62,
          1,
        )
        i++
      }
    } else {
      // === LIGHT / ALT: SUPERCHARGED ZINOGRE (超带电雷狼龙) — 25,500-PARTICLE VOLUMETRIC BEAST ===
      const charCount = 25500
      for (let k = 0; k < charCount && i < PARTICLE_COUNT; k++, i++) {
        const pt = cutout.length ? cutout[k % cutout.length] : null
        if (pt) {
          const x = 0.36 + pt.x * 1.68
          const y = -0.04 + pt.y * 1.04
          const bodyBulge = Math.exp(-(pt.x * pt.x * 4.5 + pt.y * pt.y * 4.5)) * 0.22
          const z = 0.14 + bodyBulge + (pt.luma - 0.42) * 0.22 + (Math.random() - 0.5) * 0.024
          const isCyanCharge = pt.b > pt.r * 1.12 && pt.g > 0.34
          const isGoldHorn = pt.r > 0.42 && pt.g > 0.34 && pt.b < pt.r * 0.78
          const lift = 0.92 + pt.luma * 0.34 + pt.edge * 0.28
          const r = isCyanCharge ? 0.52 : (isGoldHorn ? pt.r * 1.24 + 0.12 : pt.r * 0.86 * lift + 0.16)
          const g = isCyanCharge ? 0.96 : (isGoldHorn ? pt.g * 1.18 + 0.08 : pt.g * 0.92 * lift + 0.22)
          const b = isCyanCharge ? 1.0 : (isGoldHorn ? pt.b * 0.96 + 0.04 : pt.b * 0.94 * lift + 0.28)
          const sz = isCyanCharge ? 2.5 : (pt.tier === 0 ? 2.15 : (pt.tier === 1 ? 1.95 : 2.2))
          const alpha = isCyanCharge ? 0.92
            : (pt.tier === 0 ? 0.80 : (pt.tier === 1 ? (0.34 + pt.luma * 0.38) : (0.18 + pt.luma * 0.22)))
          this.setParticle(i, x, y, z, r, g, b, sz, alpha)
        }
      }

      // 2. Clean 3D Fibonacci Storm Moon behind Zinogre (8,000 particles)
      const moonN = 8000
      const phiGold = Math.PI * (3 - Math.sqrt(5))
      const moonR = 0.72
      for (let k = 0; k < moonN && i < PARTICLE_COUNT; k++, i++) {
        const yUnit = 1 - (k / (moonN - 1)) * 2
        const radAtY = Math.sqrt(Math.max(0, 1 - yUnit * yUnit))
        const theta = phiGold * k
        const nx = Math.cos(theta) * radAtY
        const ny = yUnit
        const nz = Math.sin(theta) * radAtY
        const rim = Math.pow(1 - Math.abs(nz), 2.1)
        const bright = Math.min(1, 0.20 + Math.max(0, nz * 0.5 + ny * 0.4) * 0.52 + rim * 0.68)
        this.setParticle(
          i,
          0.42 + nx * moonR,
          0.16 + ny * moonR,
          -0.58 + nz * moonR * 0.55,
          0.42 * bright + 0.36 * rim,
          0.86 * bright + 0.28 * rim,
          1.0 * bright + 0.14 * rim,
          1.45 + rim * 1.5,
          0.16 + bright * 0.36 + rim * 0.28,
        )
      }

      // 3. Misty Ridge Floor below Zinogre (4,000 particles)
      for (let k = 0; k < 4000 && i < PARTICLE_COUNT; k++, i++) {
        const x = (Math.random() - 0.5) * 3.3
        const z = -0.8 + Math.random() * 1.6
        const y = -0.68 + Math.sin(x * 3.8 + z * 4.5) * 0.028 + (Math.random() - 0.5) * 0.03
        const shimmer = Math.exp(-Math.pow(x - 0.38, 2) * 1.3)
        this.setParticle(i, x, y, z, 0.40 + shimmer * 0.36, 0.78 + shimmer * 0.22, 1.0, 1.35 + shimmer * 1.2, 0.22 + shimmer * 0.40)
      }

      // 4. Swarming Glowing Fulgurbugs (雷光虫)
      while (i < PARTICLE_COUNT) {
        const isGoldBug = Math.random() < 0.26
        this.setParticle(
          i,
          0.25 + (Math.random() - 0.5) * 3.0,
          (Math.random() - 0.5) * 2.1,
          -0.75 + Math.random() * 1.5,
          isGoldBug ? 1.0 : 0.48,
          isGoldBug ? 0.88 : 0.94,
          isGoldBug ? 0.52 : 1.0,
          1.5 + Math.random() * 2.1,
          0.66,
          1,
        )
        i++
      }
    }
  }

  public triggerPulse(normX: number, normY: number, aspect: number) {
    this.pulseX = (normX - 0.5) * 2.1 * aspect
    this.pulseY = (0.5 - normY) * 2.1
    this.pulsePower = 1.0
  }

  public render(
    dt: number,
    time: number,
    width: number,
    height: number,
    dpr: number,
    smoothX: number,
    smoothY: number,
    reducedMotion: boolean,
    menuFocus: 'none' | 'default' | 'atlas' | 'search' = 'none',
    software = false,
  ) {
    const gl = this.gl
    if (!this.program) return
    const activeCount = software ? 20000 : PARTICLE_COUNT

    if (this.activePreset === 'paper-mist-sculpture') {
      if (this.lightBg) {
        gl.clearColor(0.955, 0.960, 0.948, 1.0) // warm cotton sea-mist paper
      } else {
        gl.clearColor(0.038, 0.132, 0.162, 1.0) // deep Prussian night sea ink
      }
    } else if (this.activePreset === 'mh-sculpture') {
      if (this.isDark) {
        gl.clearColor(0.044, 0.018, 0.020, 1.0) // Schrade volcanic obsidian
      } else {
        gl.clearColor(0.022, 0.046, 0.086, 1.0) // Zinogre storm-indigo twilight
      }
    } else {
      gl.clearColor(this.isDark ? 0.028 : 0.045, this.isDark ? 0.042 : 0.048, this.isDark ? 0.075 : 0.038, 1.0)
    }
    gl.clear(gl.COLOR_BUFFER_BIT)

    const isPaper = this.activePreset === 'paper-mist-sculpture'
    const orbitScale = isPaper ? 0.24 : 0.40
    const swayYaw = (!reducedMotion && isPaper) ? Math.sin(time * 0.34) * 0.012 : 0
    const swayPitch = (!reducedMotion && isPaper) ? Math.cos(time * 0.27) * 0.009 : 0
    const focusPitch = menuFocus === 'atlas' ? 0.045 : (menuFocus === 'search' ? -0.015 : 0)
    const targetYaw = (reducedMotion ? 0 : (smoothX - 0.5) * orbitScale) + swayYaw
    const targetPitch = (reducedMotion ? 0 : (smoothY - 0.5) * (orbitScale * 0.52)) + swayPitch + focusPitch
    this.camYaw += (targetYaw - this.camYaw) * Math.min(1, dt * 4.2)
    this.camPitch += (targetPitch - this.camPitch) * Math.min(1, dt * 4.2)

    const targetMenuZoom = reducedMotion ? 1.0
      : menuFocus === 'atlas' ? 0.91
      : menuFocus === 'search' ? 1.05
      : menuFocus === 'default' ? 0.97
      : 1.0
    this.menuZoom += (targetMenuZoom - this.menuZoom) * Math.min(1, dt * 3.8)

    const aspect = width / Math.max(height, 1)
    const ptrX = (smoothX - 0.5) * 2.0 * aspect
    const ptrY = (0.5 - smoothY) * 2.0
    const rawVx = ptrX - this.lastPtrX
    const rawVy = ptrY - this.lastPtrY
    const ptrMove = Math.hypot(rawVx, rawVy)
    this.lastPtrX = ptrX
    this.lastPtrY = ptrY
    // Fast rise, slow calm decay ("快起慢收") for directional sea-breeze flow
    const windEase = Math.min(1, dt * 10.0)
    this.breezeVx += (rawVx * 4.8 - this.breezeVx) * windEase
    this.breezeVy += (rawVy * 4.8 - this.breezeVy) * windEase
    this.breezeVx *= Math.pow(0.92, dt * 60)
    this.breezeVy *= Math.pow(0.92, dt * 60)
    this.ptrActivity = Math.min(1.0, Math.max(this.ptrActivity * Math.pow(0.90, dt * 60), Math.min(1.0, ptrMove * 26.0)))

    // Snappy damped spring so 42,000 particles lock into crisp detail within ~1.4 seconds
    const spring = reducedMotion ? 1.0 : Math.min(0.65, dt * 7.8)
    const colorEase = Math.min(1, dt * 6.5)
    const damp = Math.pow(0.76, dt * 60)
    const activeWind = this.ptrActivity > 0.025
    const activePulse = this.pulsePower > 0.01
    if (activeWind || activePulse) {
      this.dirtyFrames = Math.max(this.dirtyFrames, 75)
    }

    const needsCpuUpdate = !this.buffersUploaded || this.dirtyFrames > 0
    if (needsCpuUpdate) {
      for (let i = 0; i < activeCount; i++) {
        const o = i * 3
        const tx = this.target[o]
        const ty = this.target[o + 1]
        const tz = this.target[o + 2]

        if (reducedMotion) {
          this.pos[o] = tx
          this.pos[o + 1] = ty
          this.pos[o + 2] = tz
        } else {
          this.vel[o] += (tx - this.pos[o]) * spring * 0.84
          this.vel[o + 1] += (ty - this.pos[o + 1]) * spring * 0.84
          this.vel[o + 2] += (tz - this.pos[o + 2]) * spring * 0.84

          if (activeWind) {
            const dx = this.pos[o] - ptrX
            const dy = this.pos[o + 1] - ptrY
            const d2 = dx * dx + dy * dy
            const radius2 = isPaper ? 0.16 : 0.115
            if (d2 < radius2 && d2 > 0.0001) {
              const d = Math.sqrt(d2)
              const radius = isPaper ? 0.40 : 0.34
              const falloff = (1 - d / radius)
              if (isPaper) {
                // Soft directional sea-breeze along pointer velocity + delicate curl eddy
                const breeze = falloff * falloff * 0.036
                this.vel[o] += this.breezeVx * breeze + (-dy / d) * falloff * 0.009 * this.ptrActivity
                this.vel[o + 1] += this.breezeVy * breeze + (dx / d) * falloff * 0.009 * this.ptrActivity + falloff * 0.004 * this.ptrActivity
                this.vel[o + 2] += falloff * 0.016 * this.ptrActivity
              } else {
                const f = falloff * 0.030 * this.ptrActivity
                this.vel[o] += (dx / d) * f - (dy / d) * f * 0.45
                this.vel[o + 1] += (dy / d) * f + (dx / d) * f * 0.45
                this.vel[o + 2] += f * 0.75
              }
            }
          }

          if (activePulse) {
            const pdx = this.pos[o] - this.pulseX
            const pdy = this.pos[o + 1] - this.pulseY
            const pd = Math.sqrt(pdx * pdx + pdy * pdy) + 0.001
            const ring = Math.exp(-Math.pow((pd - (1.0 - this.pulsePower) * 1.9) * 6.0, 2))
            const push = ring * this.pulsePower * 0.072
            this.vel[o] += (pdx / pd) * push
            this.vel[o + 1] += (pdy / pd) * push
            this.vel[o + 2] += push * 0.9
          }

          this.vel[o] *= damp
          this.vel[o + 1] *= damp
          this.vel[o + 2] *= damp
          this.pos[o] += this.vel[o]
          this.pos[o + 1] += this.vel[o + 1]
          this.pos[o + 2] += this.vel[o + 2]
        }

        this.colCur[o] += (this.colTgt[o] - this.colCur[o]) * colorEase
        this.colCur[o + 1] += (this.colTgt[o + 1] - this.colCur[o + 1]) * colorEase
        this.colCur[o + 2] += (this.colTgt[o + 2] - this.colCur[o + 2]) * colorEase
        this.sizeCur[i] += (this.sizeTgt[i] - this.sizeCur[i]) * colorEase
        this.alphaCur[i] += (this.alphaTgt[i] - this.alphaCur[i]) * colorEase
      }
      if (this.dirtyFrames > 0) this.dirtyFrames--
    }
    this.pulsePower = Math.max(0, this.pulsePower - dt * 1.25)

    gl.useProgram(this.program)
    gl.enable(gl.BLEND)
    if (this.lightBg) {
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)
    } else {
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE)
    }

    const aPos = this.locs.aPos as unknown as number
    gl.bindBuffer(gl.ARRAY_BUFFER, this.posBuf)
    if (needsCpuUpdate) gl.bufferData(gl.ARRAY_BUFFER, this.pos, gl.DYNAMIC_DRAW)
    gl.enableVertexAttribArray(aPos)
    gl.vertexAttribPointer(aPos, 3, gl.FLOAT, false, 0, 0)

    const aCol = this.locs.aColor as unknown as number
    gl.bindBuffer(gl.ARRAY_BUFFER, this.colBuf)
    if (needsCpuUpdate) gl.bufferData(gl.ARRAY_BUFFER, this.colCur, gl.DYNAMIC_DRAW)
    gl.enableVertexAttribArray(aCol)
    gl.vertexAttribPointer(aCol, 3, gl.FLOAT, false, 0, 0)

    const aSize = this.locs.aSize as unknown as number
    gl.bindBuffer(gl.ARRAY_BUFFER, this.sizeBuf)
    if (needsCpuUpdate) gl.bufferData(gl.ARRAY_BUFFER, this.sizeCur, gl.DYNAMIC_DRAW)
    gl.enableVertexAttribArray(aSize)
    gl.vertexAttribPointer(aSize, 1, gl.FLOAT, false, 0, 0)

    const aAlpha = this.locs.aAlpha as unknown as number
    gl.bindBuffer(gl.ARRAY_BUFFER, this.alphaBuf)
    if (needsCpuUpdate) gl.bufferData(gl.ARRAY_BUFFER, this.alphaCur, gl.DYNAMIC_DRAW)
    gl.enableVertexAttribArray(aAlpha)
    gl.vertexAttribPointer(aAlpha, 1, gl.FLOAT, false, 0, 0)
    this.buffersUploaded = true

    const aPhase = this.locs.aPhase as unknown as number
    gl.bindBuffer(gl.ARRAY_BUFFER, this.phaseBuf)
    gl.enableVertexAttribArray(aPhase)
    gl.vertexAttribPointer(aPhase, 1, gl.FLOAT, false, 0, 0)

    const aMotion = this.locs.aMotion as unknown as number
    gl.bindBuffer(gl.ARRAY_BUFFER, this.motionBuf)
    gl.enableVertexAttribArray(aMotion)
    gl.vertexAttribPointer(aMotion, 1, gl.FLOAT, false, 0, 0)

    gl.uniform2f(this.locs.uRes, width * dpr, height * dpr)
    gl.uniform1f(this.locs.uDpr, dpr)
    gl.uniform1f(this.locs.uTime, time)
    gl.uniform2f(this.locs.uCamRot, this.camYaw, this.camPitch)
    gl.uniform1f(this.locs.uLightBg, this.lightBg ? 1.0 : 0.0)

    const portrait = 1.0 - smoothstep(0.62, 1.05, aspect)
    const anchorX = this.activePreset === 'paper-mist-sculpture'
      ? 0.72
      : (this.activePreset === 'mh-sculpture' ? 0.35 : 0.36)
    const liftY = this.activePreset === 'paper-mist-sculpture' ? 0.08 : 0.34
    const targetZoom = Math.max(0.50, Math.min(1.0, aspect * 1.16))
    gl.uniform3f(
      this.locs.uPortraitFrame,
      anchorX * portrait,
      liftY * portrait,
      1.0 + (targetZoom - 1.0) * portrait,
    )
    gl.uniform1f(this.locs.uIsPaper, isPaper ? 1.0 : 0.0)
    gl.uniform1f(this.locs.uMenuZoom, this.menuZoom)
    gl.uniform1f(this.locs.uReduced, reducedMotion ? 1.0 : 0.0)

    gl.drawArrays(gl.POINTS, 0, activeCount)
    gl.disable(gl.BLEND)
  }

  public destroy() {
    const gl = this.gl
    if (this.posBuf) gl.deleteBuffer(this.posBuf)
    if (this.colBuf) gl.deleteBuffer(this.colBuf)
    if (this.sizeBuf) gl.deleteBuffer(this.sizeBuf)
    if (this.alphaBuf) gl.deleteBuffer(this.alphaBuf)
    if (this.phaseBuf) gl.deleteBuffer(this.phaseBuf)
    if (this.motionBuf) gl.deleteBuffer(this.motionBuf)
    if (this.program) gl.deleteProgram(this.program)
  }
}
