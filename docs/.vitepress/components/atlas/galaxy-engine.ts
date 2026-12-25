import type { GraphNode } from '../../data/knowledge-graph.data.mts'
import { isSoftwareRenderer, onScrollActivity } from '../../theme/render-capability'

type Link = { source: string; target: string }
type RGB = [number, number, number]

export interface GalaxyAtlasEngine {
  setGraph(nodes: GraphNode[], links: Link[]): void
  setPalette(style: string, dark: boolean): void
  setActive(id: string): void
  setQuietLabels(quiet: boolean): void
  setPaused(paused: boolean): void
  zoom(factor: number): void
  fit(): void
  dispose(): void
}

interface GalaxyOptions {
  canvas: HTMLCanvasElement
  nodes: GraphNode[]
  links: Link[]
  onHover: (id: string) => void
  onSelect: (id: string, repeat: boolean) => void
}

interface CosmicPalette {
  core: RGB
  inner: RGB
  armA: RGB
  armB: RGB
  knot: RGB
  dust: RGB
  stream: RGB
  streamAlt: RGB
}

interface SectionStar {
  node: GraphNode
  r: number
  angle: number
  y: number
  speed: number
  articleCount: number
}

interface ArticleStar {
  node: GraphNode
  parentId: string
  subAng: number
  subDist: number
  subY: number
}

interface CrossStream {
  a: string
  b: string
  weight: number
}

const TAU = Math.PI * 2
const SPIRAL_TWIST = 3.85
const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n))
const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const rgba = (c: RGB, a: number) => `rgba(${c[0]},${c[1]},${c[2]},${a})`

function hash(value: string): number {
  let h = 2166136261
  for (let i = 0; i < value.length; i++) h = Math.imul(h ^ value.charCodeAt(i), 16777619)
  return h >>> 0
}

function mulberry32(seed: number) {
  return () => {
    seed |= 0
    seed = (seed + 0x6D2B79F5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const COSMIC_PALETTES: Record<string, CosmicPalette> = {
  'grace-archive': {
    core: [255, 228, 162],
    inner: [242, 186, 102],
    armA: [108, 168, 255],
    armB: [164, 128, 238],
    knot: [255, 194, 138],
    dust: [8, 10, 20],
    stream: [238, 208, 142],
    streamAlt: [148, 198, 255],
  },
  'paper-coast': {
    core: [244, 232, 198],
    inner: [172, 146, 242],
    armA: [86, 224, 236],
    armB: [132, 108, 226],
    knot: [238, 188, 126],
    dust: [7, 5, 16],
    stream: [132, 234, 242],
    streamAlt: [228, 194, 138],
  },
  'pixel-voyage': {
    core: [255, 224, 154],
    inner: [248, 138, 86],
    armA: [86, 198, 255],
    armB: [216, 98, 128],
    knot: [255, 198, 118],
    dust: [12, 6, 10],
    stream: [246, 190, 120],
    streamAlt: [118, 212, 255],
  },
  'along-the-way': {
    core: [255, 228, 174],
    inner: [232, 166, 114],
    armA: [128, 188, 182],
    armB: [188, 142, 168],
    knot: [246, 196, 146],
    dust: [10, 12, 10],
    stream: [236, 198, 144],
    streamAlt: [158, 206, 194],
  },
}

type SpectralKey = 'core' | 'inner' | 'armA' | 'armB' | 'knot'

function makeCloudSprite(rgb: RGB, isDarkDust = false): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = 128
  c.height = 128
  const g = c.getContext('2d')!
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  if (isDarkDust) {
    grad.addColorStop(0, rgba(rgb, 0.85))
    grad.addColorStop(0.45, rgba(rgb, 0.42))
    grad.addColorStop(1, rgba(rgb, 0))
  } else {
    grad.addColorStop(0, rgba(rgb, 0.65))
    grad.addColorStop(0.28, rgba(rgb, 0.34))
    grad.addColorStop(0.62, rgba(rgb, 0.10))
    grad.addColorStop(1, rgba(rgb, 0))
  }
  g.fillStyle = grad
  g.fillRect(0, 0, 128, 128)
  return c
}

function makeStarSprite(rgb: RGB, spiked = false): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = 96
  c.height = 96
  const g = c.getContext('2d')!
  const cx = 48
  const cy = 48
  const halo = g.createRadialGradient(cx, cy, 0, cx, cy, spiked ? 42 : 24)
  halo.addColorStop(0, 'rgba(255,255,255,1)')
  halo.addColorStop(0.10, rgba(rgb, 0.92))
  halo.addColorStop(0.28, rgba(rgb, 0.32))
  halo.addColorStop(0.62, rgba(rgb, 0.06))
  halo.addColorStop(1, rgba(rgb, 0))
  g.fillStyle = halo
  g.fillRect(0, 0, 96, 96)

  if (spiked) {
    for (let axis = 0; axis < 2; axis++) {
      g.save()
      g.translate(cx, cy)
      g.rotate((axis * Math.PI) / 2)
      const len = 42
      const ray = g.createLinearGradient(-len, 0, len, 0)
      ray.addColorStop(0, rgba(rgb, 0))
      ray.addColorStop(0.44, rgba(rgb, 0.42))
      ray.addColorStop(0.5, 'rgba(255,255,255,0.98)')
      ray.addColorStop(0.56, rgba(rgb, 0.42))
      ray.addColorStop(1, rgba(rgb, 0))
      g.fillStyle = ray
      g.fillRect(-len, -0.75, len * 2, 1.5)
      g.restore()
    }
  }
  return c
}

function makeHaloSprite(p: CosmicPalette): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 256
  const g = c.getContext('2d')!
  const grad = g.createRadialGradient(128, 128, 1, 128, 128, 128)
  grad.addColorStop(0, rgba(p.core, 0.36))
  grad.addColorStop(0.18, rgba(p.inner, 0.22))
  grad.addColorStop(0.45, rgba(p.armA, 0.11))
  grad.addColorStop(0.75, rgba(p.armB, 0.05))
  grad.addColorStop(1, 'transparent')
  g.fillStyle = grad
  g.fillRect(0, 0, 256, 256)
  return c
}

function makeDotSprite(rgb: RGB): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = 16
  c.height = 16
  const g = c.getContext('2d')!
  g.fillStyle = rgba(rgb, 1)
  g.beginPath()
  g.arc(8, 8, 6, 0, TAU)
  g.fill()
  return c
}

function drawRoundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.min(r, w * 0.5, h * 0.5)
  ctx.beginPath()
  ctx.moveTo(x + rr, y)
  ctx.arcTo(x + w, y, x + w, y + h, rr)
  ctx.arcTo(x + w, y + h, x, y + h, rr)
  ctx.arcTo(x, y + h, x, y, rr)
  ctx.arcTo(x, y, x + w, y, rr)
  ctx.closePath()
}

export function createGalaxyAtlasEngine(options: GalaxyOptions): GalaxyAtlasEngine {
  const { canvas } = options
  const context = canvas.getContext('2d', { alpha: true })
  if (!context) throw new Error('Canvas 2D is unavailable')
  const ctx: CanvasRenderingContext2D = context

  const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
  const software = isSoftwareRenderer()
  let reduced = motion.matches
  let disposed = false
  let visible = true
  let paused = false
  let scrolling = false
  let frame = 0
  let idleTimer: number | undefined
  let width = 1
  let height = 1
  let dpr = 1
  let time = 0
  let lastTs = 0

  let styleId = 'paper-coast'
  let palette: CosmicPalette = COSMIC_PALETTES['paper-coast']
  let quietLabels = true

  // Camera state
  const defaultRotX = 0.96
  const defaultRotY = -0.22
  let rotX = defaultRotX
  let rotY = defaultRotY
  let targetRotX = defaultRotX
  let targetRotY = defaultRotY
  let zoomScale = 1
  let targetZoom = 1
  let focusBlend = 0

  // Pointer & selection state
  let activeId = ''
  let hoveredId = ''
  let selectedId = ''
  let pointerInside = false
  let pointerX = -999
  let pointerY = -999
  let dragging = false
  let dragMoved = false
  let dragStartX = 0
  let dragStartY = 0
  let lastPX = 0
  let lastPY = 0

  // Procedural galaxy backdrop (deterministic)
  const rand = mulberry32(20261209)
  const nebulaClouds = Array.from({ length: 148 }, (_, i) => {
    const isSpur = i > 106
    const arm = i % 2
    const t = Math.pow(rand(), 0.78)
    const r = 0.08 + t * 0.94
    const baseAngle = arm * Math.PI + t * SPIRAL_TWIST + (isSpur ? 0.65 : 0)
    const spread = (rand() - 0.5) * (0.28 + t * 0.42)
    let kind: SpectralKey = 'armA'
    if (t < 0.22) kind = 'inner'
    else if (rand() < 0.24) kind = 'knot'
    else if (rand() < 0.44) kind = 'armB'
    return {
      r,
      angle: baseAngle + spread,
      y: (rand() - 0.5) * 0.07 * (1 - t * 0.5),
      size: (0.14 + rand() * 0.24) * (1 - t * 0.25),
      alpha: (0.12 + rand() * 0.16) * (isSpur ? 0.65 : 1),
      kind,
      speed: 0.00018 / (0.35 + r * 0.95),
    }
  })

  const dustLanes = Array.from({ length: 60 }, (_, i) => {
    const arm = i % 2
    const t = 0.10 + Math.pow(rand(), 0.85) * 0.78
    const r = 0.10 + t * 0.84
    return {
      r,
      angle: arm * Math.PI + t * SPIRAL_TWIST - 0.14 + (rand() - 0.5) * 0.12,
      y: (rand() - 0.5) * 0.025,
      size: 0.10 + rand() * 0.14,
      alpha: 0.28 + rand() * 0.22,
      speed: 0.00018 / (0.35 + r * 0.95),
    }
  })

  const bgStars = Array.from({ length: 2400 }, (_, i) => {
    const isBulge = i < 460
    const isHalo = i >= 2100
    let r: number, angle: number, y: number, kind: SpectralKey, size: number, alpha: number
    if (isBulge) {
      r = Math.pow(rand(), 1.8) * 0.34
      angle = rand() * TAU
      y = (rand() - 0.5) * 0.18 * (1 - r * 2.2)
      kind = rand() < 0.6 ? 'core' : 'inner'
      size = 0.55 + Math.pow(rand(), 2.2) * 1.9
      alpha = 0.35 + rand() * 0.65
    } else if (isHalo) {
      r = 0.25 + rand() * 1.15
      angle = rand() * TAU
      y = (rand() - 0.5) * 0.52
      kind = rand() < 0.5 ? 'armA' : 'core'
      size = 0.4 + rand() * 0.95
      alpha = 0.14 + rand() * 0.36
    } else {
      const arm = i % 2
      const t = Math.pow(rand(), 0.76)
      r = 0.10 + t * 0.98
      const scatter = (rand() + rand() - 1) * (0.32 + t * 0.58)
      angle = arm * Math.PI + t * SPIRAL_TWIST + scatter
      y = (rand() - 0.5) * 0.09 * (1 - t * 0.45)
      const p = rand()
      kind = t < 0.24 ? 'inner' : p < 0.48 ? 'armA' : p < 0.74 ? 'armB' : p < 0.88 ? 'core' : 'knot'
      size = 0.45 + Math.pow(rand(), 2.6) * 2.4
      alpha = 0.26 + rand() * 0.74
    }
    return {
      r,
      angle,
      y,
      kind,
      size,
      alpha,
      twinklePhase: rand() * TAU,
      twinkleSpeed: 0.0012 + rand() * 0.0024,
      flare: size > 2.2 && rand() < 0.45,
      speed: 0.00018 / (0.35 + r * 0.95),
    }
  })

  const wisps = Array.from({ length: 12 }, (_, i) => ({
    arm: i % 2,
    t: rand(),
    speed: 0.000045 + rand() * 0.000035,
    offset: (rand() - 0.5) * 0.12,
  }))

  // Knowledge graph structures
  let sectionStars: SectionStar[] = []
  let articleStars: ArticleStar[] = []
  let crossStreams: CrossStream[] = []
  let sectionNeighbors = new Map<string, Set<string>>()
  let articleParent = new Map<string, string>()
  let screenPts: { node: GraphNode; x: number; y: number; r: number; z: number }[] = []

  // Sprite caches
  let haloSprite: HTMLCanvasElement
  let cloudSprites: Record<SpectralKey | 'dust', HTMLCanvasElement>
  let starSprites: Record<SpectralKey, HTMLCanvasElement>
  let flareSprites: Record<SpectralKey, HTMLCanvasElement>
  let dotSprites: Record<SpectralKey, HTMLCanvasElement>

  function rebuildSprites() {
    const keys: SpectralKey[] = ['core', 'inner', 'armA', 'armB', 'knot']
    haloSprite = makeHaloSprite(palette)
    cloudSprites = {
      core: makeCloudSprite(palette.core),
      inner: makeCloudSprite(palette.inner),
      armA: makeCloudSprite(palette.armA),
      armB: makeCloudSprite(palette.armB),
      knot: makeCloudSprite(palette.knot),
      dust: makeCloudSprite(palette.dust, true),
    }
    starSprites = Object.fromEntries(keys.map(k => [k, makeStarSprite(palette[k], false)])) as Record<SpectralKey, HTMLCanvasElement>
    flareSprites = Object.fromEntries(keys.map(k => [k, makeStarSprite(palette[k], true)])) as Record<SpectralKey, HTMLCanvasElement>
    dotSprites = Object.fromEntries(keys.map(k => [k, makeDotSprite(palette[k])])) as Record<SpectralKey, HTMLCanvasElement>
  }

  function setGraph(nodes: GraphNode[], links: Link[]) {
    const byId = new Map(nodes.map(n => [n.id, n]))
    const adj = new Map<string, Set<string>>(nodes.map(n => [n.id, new Set()]))
    for (const { source, target } of links) {
      if (!adj.has(source) || !adj.has(target)) continue
      adj.get(source)!.add(target)
      adj.get(target)!.add(source)
    }

    // Identify sections & count their articles
    const sections = nodes.filter(n => n.kind === 'section')
    const sectionArticles = new Map<string, GraphNode[]>(sections.map(s => [s.id, []]))
    articleParent = new Map()

    for (const node of nodes) {
      if (node.kind !== 'article') continue
      const linked = adj.get(node.id)
      let parentSec = ''
      if (linked) {
        for (const id of linked) {
          if (byId.get(id)?.kind === 'section') {
            parentSec = id
            break
          }
        }
      }
      if (parentSec && sectionArticles.has(parentSec)) {
        sectionArticles.get(parentSec)!.push(node)
        articleParent.set(node.id, parentSec)
      }
    }

    // Sort sections deterministically (by article count desc, then id) and distribute along 2 spiral arms
    const orderedSections = [...sections].sort((a, b) => {
      const diff = (sectionArticles.get(b.id)?.length || 0) - (sectionArticles.get(a.id)?.length || 0)
      return diff !== 0 ? diff : a.id.localeCompare(b.id)
    })

    const perArm = Math.max(1, Math.ceil(orderedSections.length / 2))
    sectionStars = orderedSections.map((node, i) => {
      const arm = i % 2
      const slot = Math.floor(i / 2)
      const t = perArm === 1 ? 0.45 : 0.20 + (slot / Math.max(1, perArm - 1)) * 0.74
      const r = 0.20 + t * 0.74
      const angle = arm * Math.PI + t * SPIRAL_TWIST
      return {
        node,
        r,
        angle,
        y: (i % 2 === 0 ? 0.025 : -0.025) * (1 - t * 0.4),
        speed: 0.00018 / (0.35 + r * 0.95),
        articleCount: sectionArticles.get(node.id)?.length || 0,
      }
    })

    // Place articles in gentle orbital rings around their parent section
    articleStars = []
    for (const sec of sectionStars) {
      const list = sectionArticles.get(sec.node.id) || []
      const seedOff = (hash(sec.node.id) % 360) * (Math.PI / 180)
      list.forEach((art, idx) => {
        const ring = idx % 3
        const subAng = (idx / Math.max(1, list.length)) * TAU + seedOff
        const subDist = 0.048 + ring * 0.024
        const subY = (((hash(art.id) % 100) / 100) - 0.5) * 0.036
        articleStars.push({ node: art, parentId: sec.node.id, subAng, subDist, subY })
      })
    }

    // Derive real cross-section streams via shared tags
    const pairWeight = new Map<string, number>()
    for (const node of nodes) {
      if (node.kind !== 'tag') continue
      const touched = new Set<string>()
      for (const artId of adj.get(node.id) || []) {
        const secId = articleParent.get(artId)
        if (secId) touched.add(secId)
      }
      const list = [...touched].sort()
      for (let i = 0; i < list.length; i++) {
        for (let j = i + 1; j < list.length; j++) {
          const key = `${list[i]}||${list[j]}`
          pairWeight.set(key, (pairWeight.get(key) || 0) + 1)
        }
      }
    }

    // Keep top cross-section streams so the galaxy stays luminous & uncluttered
    crossStreams = [...pairWeight.entries()]
      .map(([key, weight]) => {
        const [a, b] = key.split('||')
        return { a, b, weight }
      })
      .sort((x, y) => y.weight - x.weight)
      .slice(0, Math.max(14, sectionStars.length * 2))

    sectionNeighbors = new Map(sectionStars.map(s => [s.node.id, new Set()]))
    for (const st of crossStreams) {
      sectionNeighbors.get(st.a)?.add(st.b)
      sectionNeighbors.get(st.b)?.add(st.a)
    }

    invalidate()
  }

  function rotate3D(x: number, y: number, z: number, rx: number, ry: number) {
    const cy = Math.cos(ry), sy = Math.sin(ry)
    const x1 = x * cy - z * sy
    const z1 = x * sy + z * cy
    const cx = Math.cos(rx), sx = Math.sin(rx)
    const y2 = y * cx - z1 * sx
    const z2 = y * sx + z1 * cx
    return { x: x1, y: y2, z: z2 }
  }

  function project(p: { x: number; y: number; z: number }, scale: number) {
    const fov = 3.1
    const k = fov / (fov - p.z)
    return { x: width * 0.5 + p.x * scale * k, y: height * 0.51 - p.y * scale * k, k, z: p.z }
  }

  function clearIdleTimer() {
    if (idleTimer !== undefined) {
      window.clearTimeout(idleTimer)
      idleTimer = undefined
    }
  }

  function invalidate() {
    if (disposed || !visible || paused || document.hidden) return
    if (scrolling && !dragging) return
    clearIdleTimer()
    if (!frame) {
      frame = requestAnimationFrame(render)
    }
  }

  function render(ts: number) {
    frame = 0
    if (disposed || !visible || paused || document.hidden) return
    if (scrolling && !dragging) return
    const dt = Math.min(40, lastTs ? ts - lastTs : 16.67)
    lastTs = ts
    if (!reduced) time += dt

    const pxOff = pointerInside && !dragging && !reduced ? (pointerX / Math.max(1, width) - 0.5) * 0.16 : 0
    const pyOff = pointerInside && !dragging && !reduced ? (pointerY / Math.max(1, height) - 0.5) * 0.12 : 0
    const damp = reduced ? 1 : 1 - Math.exp(-dt / 120)
    rotY = lerp(rotY, targetRotY + pxOff, damp)
    rotX = lerp(rotX, targetRotX + pyOff, damp)
    zoomScale = lerp(zoomScale, targetZoom, damp)

    const currentActive = hoveredId || activeId
    focusBlend = lerp(focusBlend, currentActive ? 1 : 0, reduced ? 1 : 0.10)

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, width, height)

    const scale = Math.min(width * 0.45, height * 0.67) * zoomScale
    const tiltRoll = -0.14
    const cr = Math.cos(tiltRoll), sr = Math.sin(tiltRoll)
    const dimBg = 1 - focusBlend * 0.42

    const xform = (x: number, y: number, z: number) =>
      rotate3D(x * cr - y * sr, x * sr + y * cr, z, rotX, rotY)

    // 1. Deep Atmospheric Galactic Core Halo (pre-baked radial sprite)
    ctx.save()
    ctx.globalCompositeOperation = 'screen'
    const coreP = project(xform(0, 0, 0), scale)
    const haloR = scale * 1.15
    ctx.globalAlpha = dimBg
    ctx.drawImage(haloSprite, coreP.x - haloR, coreP.y - haloR, haloR * 2, haloR * 2)
    ctx.restore()

    // 2. Volumetric Nebula Clouds
    ctx.save()
    ctx.globalCompositeOperation = 'lighter'
    for (const c of nebulaClouds) {
      const ang = c.angle + time * c.speed
      const r3 = xform(Math.cos(ang) * c.r, c.y, Math.sin(ang) * c.r)
      const p = project(r3, scale)
      const depth = Math.max(0.25, (r3.z + 1.3) / 2.5)
      const sz = c.size * scale * p.k * 1.15
      ctx.globalAlpha = c.alpha * depth * dimBg
      ctx.drawImage(cloudSprites[c.kind], p.x - sz * 0.5, p.y - sz * 0.5, sz, sz)
    }
    ctx.restore()

    // 3. Dark Absorbing Dust Lanes
    ctx.save()
    ctx.globalCompositeOperation = 'source-over'
    for (const d of dustLanes) {
      const ang = d.angle + time * d.speed
      const r3 = xform(Math.cos(ang) * d.r, d.y, Math.sin(ang) * d.r)
      const p = project(r3, scale)
      const depth = Math.max(0.15, (r3.z + 1.1) / 2.2)
      const sz = d.size * scale * p.k * 1.05
      ctx.globalAlpha = d.alpha * depth * 0.72
      ctx.drawImage(cloudSprites.dust, p.x - sz * 0.5, p.y - sz * 0.5, sz, sz)
    }
    ctx.restore()

    // 4. Spectral Background Stars + Bulge + Wisps
    ctx.save()
    ctx.globalCompositeOperation = 'lighter'
    for (const s of bgStars) {
      const ang = s.angle + time * s.speed
      const r3 = xform(Math.cos(ang) * s.r, s.y, Math.sin(ang) * s.r)
      const p = project(r3, scale)
      if (p.x < -30 || p.x > width + 30 || p.y < -30 || p.y > height + 30) continue
      const depth = Math.max(0.18, (r3.z + 1.3) / 2.5)
      const tw = reduced ? 1 : 0.72 + 0.28 * Math.sin(time * s.twinkleSpeed + s.twinklePhase)
      const a = Math.min(1, s.alpha * depth * tw * dimBg)
      if (s.flare) {
        const sz = s.size * 7.2 * p.k
        ctx.globalAlpha = a * 0.90
        ctx.drawImage(flareSprites[s.kind], p.x - sz * 0.5, p.y - sz * 0.5, sz, sz)
      } else if (s.size > 1.35) {
        const sz = s.size * 4.2 * p.k
        ctx.globalAlpha = a * 0.84
        ctx.drawImage(starSprites[s.kind], p.x - sz * 0.5, p.y - sz * 0.5, sz, sz)
      } else {
        const r = s.size * p.k * 0.65
        const d = r * (16 / 6)
        ctx.globalAlpha = a * 0.80
        ctx.drawImage(dotSprites[s.kind], p.x - d * 0.5, p.y - d * 0.5, d, d)
      }
    }

    const bulgeSz = scale * 0.42
    ctx.globalAlpha = 0.85 * dimBg
    ctx.drawImage(cloudSprites.core, coreP.x - bulgeSz * 0.5, coreP.y - bulgeSz * 0.5, bulgeSz, bulgeSz)

    if (!reduced) {
      for (const wp of wisps) {
        const tNow = (wp.t + time * wp.speed) % 1
        const rNow = 0.14 + tNow * 0.84
        const aNow = wp.arm * Math.PI + tNow * SPIRAL_TWIST + wp.offset + time * 0.00014
        const p = project(xform(Math.cos(aNow) * rNow, 0, Math.sin(aNow) * rNow), scale)
        ctx.globalAlpha = Math.sin(Math.PI * tNow) * 0.62 * dimBg
        ctx.drawImage(flareSprites.core, p.x - 14, p.y - 14, 28, 28)
      }
    }
    ctx.restore()

    // 5. Compute Knowledge Cluster Positions
    const kPos = new Map<string, { wx: number; wy: number; wz: number; r3: { x: number; y: number; z: number }; p: { x: number; y: number; k: number; z: number } }>()
    for (const sec of sectionStars) {
      const ang = sec.angle + time * sec.speed
      const wx = Math.cos(ang) * sec.r
      const wz = Math.sin(ang) * sec.r
      const r3 = xform(wx, sec.y, wz)
      kPos.set(sec.node.id, { wx, wy: sec.y, wz, r3, p: project(r3, scale) })
    }
    for (const art of articleStars) {
      const parent = kPos.get(art.parentId)
      if (!parent) continue
      const orbit = art.subAng + time * 0.00020
      const wx = parent.wx + Math.cos(orbit) * art.subDist
      const wz = parent.wz + Math.sin(orbit) * art.subDist
      const wy = parent.wy + art.subY
      const r3 = xform(wx, wy, wz)
      kPos.set(art.node.id, { wx, wy, wz, r3, p: project(r3, scale) })
    }

    const activeNode = sectionStars.find(s => s.node.id === currentActive)?.node
      || articleStars.find(a => a.node.id === currentActive)?.node
    const activeParentId = activeNode?.kind === 'article' ? articleParent.get(activeNode.id) || '' : ''
    const activeSecNeighbors = activeNode?.kind === 'section' ? sectionNeighbors.get(activeNode.id) : undefined

    // 6. Gravitational Silk Light-Streams
    ctx.save()
    ctx.globalCompositeOperation = 'lighter'
    crossStreams.forEach((st, idx) => {
      const A = kPos.get(st.a)?.p
      const B = kPos.get(st.b)?.p
      if (!A || !B) return
      const isLit = !!activeNode && (activeNode.id === st.a || activeNode.id === st.b)
      const baseAlpha = activeNode ? (isLit ? 0.62 : 0.015) : 0.042
      if (baseAlpha <= 0.01) return

      const strands = isLit ? 4 : 1
      const mx = (A.x + B.x) * 0.5
      const my = (A.y + B.y) * 0.5 - 26
      const dx = B.x - A.x
      const dy = B.y - A.y
      const len = Math.hypot(dx, dy) || 1
      const nx = -dy / len
      const ny = dx / len

      for (let s = 0; s < strands; s++) {
        const off = (s - (strands - 1) / 2) * 5.2
        const wave = reduced ? 0 : Math.sin(time * 0.0014 + idx + s) * 3.2
        ctx.strokeStyle = rgba(
          s % 2 === 0 ? palette.stream : palette.streamAlt,
          baseAlpha * (isLit ? 1 - Math.abs(s - 1.5) * 0.22 : 1),
        )
        ctx.lineWidth = isLit ? (s === 1 ? 1.5 : 0.8) : 0.7
        ctx.beginPath()
        ctx.moveTo(A.x, A.y)
        ctx.quadraticCurveTo(mx + nx * (off + wave), my + ny * (off + wave), B.x, B.y)
        ctx.stroke()
      }
    })
    if (activeNode?.kind === 'article' && activeParentId) {
      const A = kPos.get(activeNode.id)?.p
      const B = kPos.get(activeParentId)?.p
      if (A && B) {
        ctx.strokeStyle = rgba(palette.stream, 0.75)
        ctx.lineWidth = 1.15
        ctx.beginPath()
        ctx.moveTo(A.x, A.y)
        ctx.lineTo(B.x, B.y)
        ctx.stroke()
      }
    }
    ctx.restore()

    // 7. Render Knowledge Anchor Stars
    const allDrawable: { node: GraphNode; r3: { x: number; y: number; z: number }; p: { x: number; y: number; k: number; z: number } }[] = []
    for (const sec of sectionStars) {
      const pos = kPos.get(sec.node.id)
      if (pos) allDrawable.push({ node: sec.node, r3: pos.r3, p: pos.p })
    }
    for (const art of articleStars) {
      const pos = kPos.get(art.node.id)
      if (pos) allDrawable.push({ node: art.node, r3: pos.r3, p: pos.p })
    }
    allDrawable.sort((a, b) => a.r3.z - b.r3.z)

    screenPts = []
    for (const item of allDrawable) {
      const { node, r3, p } = item
      const isSelf = activeNode?.id === node.id
      const isRel = isSelf
        || (activeNode?.kind === 'section' && (activeSecNeighbors?.has(node.id) || articleParent.get(node.id) === activeNode.id))
        || (activeNode?.kind === 'article' && node.id === activeParentId)
      const depth = Math.max(0.28, (r3.z + 1.3) / 2.4)

      screenPts.push({ node, x: p.x, y: p.y, r: node.kind === 'section' ? 20 : 10, z: r3.z })

      ctx.save()
      if (node.kind === 'section') {
        ctx.globalCompositeOperation = 'lighter'
        const pulse = reduced ? 1 : 0.92 + 0.08 * Math.sin(time * 0.002 + hash(node.id) % 10)
        const sz = (isSelf ? 56 : isRel ? 45 : 35) * p.k * pulse
        ctx.globalAlpha = activeNode ? (isRel ? 1 : 0.24) : 0.72 + depth * 0.28
        ctx.drawImage(flareSprites.core, p.x - sz * 0.5, p.y - sz * 0.5, sz, sz)

        if (isSelf || (activeNode && isRel)) {
          ctx.globalCompositeOperation = 'source-over'
          ctx.strokeStyle = rgba(palette.stream, isSelf ? 0.74 : 0.36)
          ctx.lineWidth = isSelf ? 1.15 : 0.75
          ctx.beginPath()
          ctx.arc(p.x, p.y, isSelf ? 14 : 9, 0, TAU)
          ctx.stroke()
        }
      } else {
        const showStrong = isSelf || (activeNode?.kind === 'section' && articleParent.get(node.id) === activeNode.id)
        ctx.globalCompositeOperation = 'lighter'
        ctx.globalAlpha = showStrong ? 0.94 : activeNode ? 0.12 : 0.44 * depth
        const sz = (showStrong ? 21 : 11) * p.k
        ctx.drawImage(starSprites.armA, p.x - sz * 0.5, p.y - sz * 0.5, sz, sz)
      }
      ctx.restore()
    }

    // 8. Collision-Free Editorial Labels (Zero text at rest when quietLabels is ON)
    const labelCandidates = allDrawable
      .filter(({ node }) => {
        const isSelf = activeNode?.id === node.id
        if (quietLabels) {
          if (!activeNode) return false
          if (activeNode.kind === 'section') return node.kind === 'section' && (isSelf || !!activeSecNeighbors?.has(node.id))
          return isSelf || node.id === activeParentId
        }
        return node.kind === 'section' || isSelf
      })
      .sort((a, b) => {
        const prio = (x: typeof a) =>
          activeNode?.id === x.node.id ? 1000 : x.node.kind === 'section' ? 500 + x.r3.z * 10 : 100
        return prio(b) - prio(a)
      })

    if (labelCandidates.length) {
      ctx.save()
      ctx.globalCompositeOperation = 'source-over'
      ctx.textBaseline = 'middle'
      const placed: { x: number; y: number; w: number; h: number }[] = []
      const margin = 14
      const intersects = (a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }) =>
        !(a.x + a.w + 10 < b.x || b.x + b.w + 10 < a.x || a.y + a.h + 6 < b.y || b.y + b.h + 6 < a.y)

      for (const { node, p } of labelCandidates) {
        const isSelf = activeNode?.id === node.id
        const isSec = node.kind === 'section'
        const fontSize = isSec ? (isSelf ? 13.5 : 12) : 12
        ctx.font = isSec
          ? `${isSelf ? 600 : 500} ${fontSize}px "Seagull Academic Serif", "Noto Serif SC", Georgia, serif`
          : `500 ${fontSize}px system-ui, -apple-system, sans-serif`

        const chars = Array.from(node.label)
        const maxChars = isSelf ? 24 : 16
        const text = chars.length > maxChars ? chars.slice(0, maxChars - 1).join('') + '…' : node.label
        const textW = ctx.measureText(text).width
        const boxW = textW + 16
        const boxH = fontSize + 10

        const outX = p.x >= coreP.x ? 1 : -1
        const outY = p.y >= coreP.y ? 1 : -1
        const gap = isSec ? 16 : 11
        const offsets = [
          { dx: outX > 0 ? gap : -(gap + boxW), dy: -boxH * 0.5 },
          { dx: -boxW * 0.5, dy: outY > 0 ? gap : -(gap + boxH) },
          { dx: outX > 0 ? -(gap + boxW) : gap, dy: -boxH * 0.5 },
          { dx: -boxW * 0.5, dy: outY > 0 ? -(gap + boxH) : gap },
          { dx: outX > 0 ? gap + 8 : -(gap + 8 + boxW), dy: outY > 0 ? gap * 0.6 : -(gap * 0.6 + boxH) },
          { dx: outX > 0 ? gap + 8 : -(gap + 8 + boxW), dy: outY > 0 ? -(gap * 0.6 + boxH) : gap * 0.6 },
        ]

        let chosen: { x: number; y: number; w: number; h: number } | null = null
        for (const off of offsets) {
          const rx = clamp(p.x + off.dx, margin, width - margin - boxW)
          const ry = clamp(p.y + off.dy, margin, height - margin - boxH)
          const rect = { x: rx, y: ry, w: boxW, h: boxH }
          if (!placed.some(o => intersects(rect, o))) {
            chosen = rect
            break
          }
        }
        if (!chosen) continue
        placed.push(chosen)

        drawRoundedRect(ctx, chosen.x, chosen.y, chosen.w, chosen.h, chosen.h * 0.5)
        ctx.fillStyle = isSelf ? 'rgba(6, 10, 18, 0.74)' : 'rgba(6, 10, 18, 0.48)'
        ctx.fill()
        if (isSelf) {
          ctx.strokeStyle = rgba(palette.stream, 0.45)
          ctx.lineWidth = 0.85
          ctx.stroke()
        }
        ctx.fillStyle = rgba(isSelf ? [255, 250, 238] : [238, 236, 230], isSelf ? 0.98 : 0.88)
        ctx.fillText(text, chosen.x + 8, chosen.y + chosen.h * 0.5 + 0.5)
      }
      ctx.restore()
    }

    if (!reduced) {
      const idleSoftware = software
        && !dragging
        && !pointerInside
        && !hoveredId
        && !activeId
        && Math.abs(rotY - targetRotY) < 1e-3
        && Math.abs(rotX - targetRotX) < 1e-3
        && Math.abs(zoomScale - targetZoom) < 1e-3
      if (idleSoftware) {
        clearIdleTimer()
        idleTimer = window.setTimeout(() => {
          idleTimer = undefined
          invalidate()
        }, 33)
      } else {
        invalidate()
      }
    }
  }

  // ---------- Sizing, Visibility & Input ----------
  function resize() {
    const rect = canvas.getBoundingClientRect()
    if (!rect.width || !rect.height) return
    const nextDpr = software ? 1 : Math.min(2, window.devicePixelRatio || 1)
    if (width === rect.width && height === rect.height && dpr === nextDpr) return
    width = rect.width
    height = rect.height
    dpr = nextDpr
    canvas.width = Math.round(width * dpr)
    canvas.height = Math.round(height * dpr)
    invalidate()
  }

  function hitTest(x: number, y: number, touch = false): GraphNode | null {
    let best: GraphNode | null = null
    let bestScore = Infinity
    const pad = touch ? 12 : 5
    for (const pt of screenPts) {
      const d = Math.hypot(pt.x - x, pt.y - y)
      if (d <= pt.r + pad) {
        const score = d - (pt.node.kind === 'section' ? 7 : 0)
        if (score < bestScore) {
          bestScore = score
          best = pt.node
        }
      }
    }
    return best
  }

  function setHover(id: string) {
    if (hoveredId === id) return
    hoveredId = id
    options.onHover(id)
    canvas.style.cursor = id ? 'pointer' : dragging ? 'grabbing' : 'grab'
    invalidate()
  }

  function localPoint(e: PointerEvent) {
    const rect = canvas.getBoundingClientRect()
    return { x: e.clientX - rect.left, y: e.clientY - rect.top }
  }

  function onPointerEnter() {
    pointerInside = true
    invalidate()
  }

  function onPointerDown(e: PointerEvent) {
    if (e.button !== 0) return
    const p = localPoint(e)
    dragging = true
    dragMoved = false
    dragStartX = lastPX = p.x
    dragStartY = lastPY = p.y
    canvas.setPointerCapture(e.pointerId)
    canvas.style.cursor = 'grabbing'
    invalidate()
  }

  function onPointerMove(e: PointerEvent) {
    const p = localPoint(e)
    pointerX = p.x
    pointerY = p.y
    pointerInside = true

    if (dragging) {
      const dx = p.x - lastPX
      const dy = p.y - lastPY
      lastPX = p.x
      lastPY = p.y
      if (Math.hypot(p.x - dragStartX, p.y - dragStartY) > 5) dragMoved = true
      if (dragMoved) {
        targetRotY += dx * 0.0065
        targetRotX = clamp(targetRotX + dy * 0.0055, 0.35, 1.38)
      }
      invalidate()
      return
    }

    if (e.pointerType === 'mouse') {
      const hit = hitTest(p.x, p.y, false)
      setHover(hit?.id || '')
    }
    invalidate()
  }

  function onPointerUp(e: PointerEvent) {
    if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId)
    const wasTap = dragging && !dragMoved && e.type === 'pointerup'
    dragging = false
    canvas.style.cursor = hoveredId ? 'pointer' : 'grab'

    if (wasTap) {
      const p = localPoint(e)
      const hit = hitTest(p.x, p.y, e.pointerType !== 'mouse')
      const id = hit?.id || ''
      const repeat = !!id && selectedId === id
      selectedId = id
      options.onSelect(id, repeat)
    }
    invalidate()
  }

  function onPointerLeave() {
    pointerInside = false
    dragging = false
    setHover('')
  }

  function onMotionChange() {
    reduced = motion.matches
    if (frame) {
      cancelAnimationFrame(frame)
      frame = 0
    }
    invalidate()
  }

  function onVisibility() {
    if (document.hidden) {
      clearIdleTimer()
      if (frame) cancelAnimationFrame(frame)
      frame = 0
      lastTs = 0
    } else {
      invalidate()
    }
  }

  const stopScrollWatch = onScrollActivity(active => {
    scrolling = active
    if (active) {
      if (!dragging) {
        clearIdleTimer()
        if (frame) {
          cancelAnimationFrame(frame)
          frame = 0
          lastTs = 0
        }
      }
    } else {
      invalidate()
    }
  })

  const resizeObserver = new ResizeObserver(resize)
  const intersectionObserver = typeof IntersectionObserver !== 'undefined'
    ? new IntersectionObserver(entries => {
        visible = entries.some(entry => entry.isIntersecting)
        if (visible) invalidate()
        else {
          clearIdleTimer()
          if (frame) {
            cancelAnimationFrame(frame)
            frame = 0
            lastTs = 0
          }
        }
      }, { rootMargin: '120px' })
    : null

  rebuildSprites()
  setGraph(options.nodes, options.links)
  resize()
  resizeObserver.observe(canvas)
  intersectionObserver?.observe(canvas)
  canvas.addEventListener('pointerenter', onPointerEnter)
  canvas.addEventListener('pointerdown', onPointerDown)
  canvas.addEventListener('pointermove', onPointerMove)
  canvas.addEventListener('pointerup', onPointerUp)
  canvas.addEventListener('pointercancel', onPointerUp)
  canvas.addEventListener('pointerleave', onPointerLeave)
  document.addEventListener('visibilitychange', onVisibility)
  motion.addEventListener('change', onMotionChange)
  canvas.style.touchAction = 'pan-y'
  canvas.style.cursor = 'grab'
  invalidate()

  return {
    setGraph,
    setPalette(style) {
      styleId = style
      palette = COSMIC_PALETTES[styleId] || COSMIC_PALETTES['paper-coast']
      rebuildSprites()
      invalidate()
    },
    setActive(id) {
      if (activeId !== id) {
        activeId = id
        invalidate()
      }
    },
    setQuietLabels(quiet) {
      if (quietLabels !== quiet) {
        quietLabels = quiet
        invalidate()
      }
    },
    setPaused(nextPaused) {
      if (paused === nextPaused) return
      paused = nextPaused
      if (paused) {
        clearIdleTimer()
        if (frame) {
          cancelAnimationFrame(frame)
          frame = 0
          lastTs = 0
        }
      } else {
        invalidate()
      }
    },
    zoom(factor) {
      targetZoom = clamp(targetZoom * factor, 0.65, 2.2)
      invalidate()
    },
    fit() {
      targetRotX = defaultRotX
      targetRotY = defaultRotY
      targetZoom = 1
      activeId = ''
      selectedId = ''
      hoveredId = ''
      invalidate()
    },
    dispose() {
      disposed = true
      clearIdleTimer()
      stopScrollWatch()
      if (frame) cancelAnimationFrame(frame)
      resizeObserver.disconnect()
      intersectionObserver?.disconnect()
      canvas.removeEventListener('pointerenter', onPointerEnter)
      canvas.removeEventListener('pointerdown', onPointerDown)
      canvas.removeEventListener('pointermove', onPointerMove)
      canvas.removeEventListener('pointerup', onPointerUp)
      canvas.removeEventListener('pointercancel', onPointerUp)
      canvas.removeEventListener('pointerleave', onPointerLeave)
      document.removeEventListener('visibilitychange', onVisibility)
      motion.removeEventListener('change', onMotionChange)
    },
  }
}
