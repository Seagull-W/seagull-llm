type GlContext = WebGLRenderingContext | WebGL2RenderingContext

const SOFTWARE_RENDERER_RE = /swiftshader|llvmpipe|softpipe|swrast|software|microsoft basic render|mesa offscreen/i

let cachedSoftware: boolean | undefined

function readRendererStrings(gl: GlContext): { renderer: string; unmasked: string } {
  let renderer = ''
  let unmasked = ''
  try {
    if (typeof gl.getParameter === 'function') {
      const raw = gl.getParameter(gl.RENDERER)
      if (typeof raw === 'string') renderer = raw.trim()
      if (typeof gl.getExtension === 'function') {
        const ext = gl.getExtension('WEBGL_debug_renderer_info')
        if (ext && typeof ext.UNMASKED_RENDERER_WEBGL === 'number') {
          const rawUnmasked = gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)
          if (typeof rawUnmasked === 'string') unmasked = rawUnmasked.trim()
        }
      }
    }
  } catch {
    return { renderer: '', unmasked: '' }
  }
  return { renderer, unmasked }
}

function releaseProbeContext(gl: GlContext | null, canvas: HTMLCanvasElement) {
  try {
    gl?.getExtension?.('WEBGL_lose_context')?.loseContext()
  } catch {
    /* Ignore cleanup errors on synthetic or already-lost contexts. */
  }
  canvas.width = 0
  canvas.height = 0
}

function isSoftwareString(value: string): boolean {
  return value.length > 0 && SOFTWARE_RENDERER_RE.test(value)
}

function isValidNonSoftwareRenderer(gl: GlContext): boolean | undefined {
  const { renderer, unmasked } = readRendererStrings(gl)
  if (isSoftwareString(unmasked) || isSoftwareString(renderer)) return true
  if (!renderer && !unmasked) return undefined
  return false
}

export function resetRenderCapabilityCacheForTests() {
  cachedSoftware = undefined
}

/**
 * Detect whether WebGL is backed by a software rasterizer (SwiftShader, llvmpipe, etc.).
 * Safe under SSR and Node VM mock canvases where `gl.getParameter(gl.RENDERER)` is not a string.
 */
export function isSoftwareRenderer(existingGl?: GlContext | null): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false

  if (existingGl) {
    const inspected = isValidNonSoftwareRenderer(existingGl)
    if (inspected === true) {
      cachedSoftware = true
      return true
    }
    if (inspected === undefined && cachedSoftware === undefined) {
      return false
    }
  }

  if (cachedSoftware !== undefined) return cachedSoftware

  let probe: HTMLCanvasElement | undefined
  let probeGl: GlContext | null = null
  try {
    probe = document.createElement('canvas')
    probe.width = 1
    probe.height = 1
    if (typeof probe.getContext !== 'function') return false

    const caveatGl = (
      probe.getContext('webgl2', { failIfMajorPerformanceCaveat: true })
      || probe.getContext('webgl', { failIfMajorPerformanceCaveat: true })
    ) as GlContext | null

    if (caveatGl) {
      probeGl = caveatGl
      const inspected = isValidNonSoftwareRenderer(caveatGl)
      if (inspected === undefined) return false
      cachedSoftware = inspected
      return cachedSoftware
    }

    const fallbackGl = (probe.getContext('webgl2') || probe.getContext('webgl')) as GlContext | null
    if (fallbackGl) {
      probeGl = fallbackGl
      const inspected = isValidNonSoftwareRenderer(fallbackGl)
      if (inspected === undefined) return false
      // Caveat context was refused while plain WebGL succeeded: treat as software/major caveat.
      cachedSoftware = true
      return true
    }

    // Real browsers expose WebGLRenderingContext; if both caveat and plain creation fail, assume software fallback.
    if ('WebGLRenderingContext' in window) {
      cachedSoftware = true
      return true
    }
    return false
  } catch {
    return false
  } finally {
    if (probe) releaseProbeContext(probeGl, probe)
  }
}

export function applyRenderCapabilityAttribute(
  doc: Document | undefined = typeof document !== 'undefined' ? document : undefined,
): boolean {
  const software = isSoftwareRenderer()
  if (doc?.documentElement?.dataset) {
    doc.documentElement.dataset.renderTier = software ? 'software' : 'hardware'
  }
  return software
}

const scrollListeners = new Set<(scrolling: boolean) => void>()
let scrollActive = false
let scrollIdleTimer: number | undefined
let scrollBound = false

function broadcastScroll(active: boolean) {
  scrollActive = active
  for (const listener of [...scrollListeners]) listener(active)
}

function handleScrollActivity() {
  if (!scrollActive) broadcastScroll(true)
  if (scrollIdleTimer !== undefined) window.clearTimeout(scrollIdleTimer)
  scrollIdleTimer = window.setTimeout(() => {
    scrollIdleTimer = undefined
    broadcastScroll(false)
  }, 160)
}

/**
 * Subscribe to debounced page scroll activity using a single shared passive listener.
 */
export function onScrollActivity(listener: (scrolling: boolean) => void): () => void {
  if (typeof window === 'undefined') return () => {}
  scrollListeners.add(listener)
  if (!scrollBound) {
    scrollBound = true
    window.addEventListener('scroll', handleScrollActivity, { passive: true })
  }
  return () => {
    scrollListeners.delete(listener)
    if (scrollListeners.size === 0 && scrollBound) {
      scrollBound = false
      window.removeEventListener('scroll', handleScrollActivity)
      if (scrollIdleTimer !== undefined) {
        window.clearTimeout(scrollIdleTimer)
        scrollIdleTimer = undefined
      }
      scrollActive = false
    }
  }
}
