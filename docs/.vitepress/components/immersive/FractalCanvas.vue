<script setup lang="ts">
import { onMounted, onUnmounted, ref, watch } from 'vue'
import { FractalStageEngine, type FractalId } from './fractal-engine'
import { onScrollActivity } from '../../theme/render-capability'

const props = withDefaults(defineProps<{
  fractalId: FractalId
  isDark: boolean
  wheelZoom?: boolean
  paused?: boolean
  pauseOnScroll?: boolean
}>(), {
  wheelZoom: true,
  paused: false,
  pauseOnScroll: false,
})

const emit = defineEmits<{
  ready: []
  telemetry: [payload: { magnification: string; moved: boolean }]
}>()

const canvas = ref<HTMLCanvasElement>()
let engine: FractalStageEngine | undefined

const pointers = new Map<number, { x: number; y: number }>()
let prevCentroid: { x: number; y: number } | null = null
let prevPinchDist: number | null = null
let wasPinch = false
let touchGesture: { x: number; y: number; time: number; moved: boolean } | null = null
let lastTouchTap: { x: number; y: number; time: number } | null = null
let lastMoveTs = 0
let smoothVx = 0
let smoothVy = 0
let lastHandledEvent: Event | null = null
let activeRect: DOMRect | null = null
let stopScrollWatch: (() => void) | undefined

function invalidateRect() {
  activeRect = null
}

function markEventHandled(event: Event): boolean {
  if (lastHandledEvent === event) return false
  lastHandledEvent = event
  return true
}

function onPointerDown(event: PointerEvent) {
  if (!markEventHandled(event) || !engine || !canvas.value) return
  if (event.pointerType === 'mouse' && event.button !== 0) return
  if (props.wheelZoom || event.pointerType === 'mouse') {
    const captureEl = (event.currentTarget as HTMLElement | null) || canvas.value
    try {
      captureEl.setPointerCapture(event.pointerId)
    } catch { /* Pointer capture may be unavailable when delegated. */ }
  }
  activeRect = canvas.value.getBoundingClientRect()

  pointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
  engine.setVelocity(0, 0)
  smoothVx = 0
  smoothVy = 0
  lastMoveTs = performance.now()

  if (pointers.size === 1) {
    wasPinch = false
    touchGesture = event.pointerType === 'touch'
      ? { x: event.clientX, y: event.clientY, time: lastMoveTs, moved: false }
      : null
    prevCentroid = { x: event.clientX, y: event.clientY }
    prevPinchDist = null
  } else if (pointers.size >= 2) {
    wasPinch = true
    touchGesture = null
    const pts = [...pointers.values()]
    prevCentroid = { x: (pts[0].x + pts[1].x) * 0.5, y: (pts[0].y + pts[1].y) * 0.5 }
    prevPinchDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y)
  }
}

function onPointerMove(event: PointerEvent) {
  if (!markEventHandled(event) || !engine || !canvas.value || !pointers.has(event.pointerId)) return
  pointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
  const rect = activeRect || (activeRect = canvas.value.getBoundingClientRect())
  const h = Math.max(rect.height, 1)

  if (touchGesture && Math.hypot(event.clientX - touchGesture.x, event.clientY - touchGesture.y) > 8) {
    touchGesture.moved = true
  }

  if (pointers.size === 1 && prevCentroid) {
    const dx = event.clientX - prevCentroid.x
    const dy = event.clientY - prevCentroid.y
    prevCentroid = { x: event.clientX, y: event.clientY }
    lastMoveTs = performance.now()
    smoothVx = 0.5 * smoothVx + 0.5 * (-dx / h)
    smoothVy = 0.5 * smoothVy + 0.5 * (dy / h)
    engine.panByPixels(dx, dy, h)
  } else if (pointers.size >= 2) {
    const pts = [...pointers.values()]
    const cx = (pts[0].x + pts[1].x) * 0.5
    const cy = (pts[0].y + pts[1].y) * 0.5
    const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y)
    if (prevCentroid) {
      engine.panByPixels(cx - prevCentroid.x, cy - prevCentroid.y, h)
    }
    if (prevPinchDist && prevPinchDist > 6 && dist > 6) {
      const deltaZ = Math.log(dist / prevPinchDist) / (0.5 * Math.log(13))
      engine.zoomAtClient(cx, cy, rect, deltaZ)
    }
    prevCentroid = { x: cx, y: cy }
    prevPinchDist = dist
    lastMoveTs = performance.now()
  }
}

function onPointerUp(event: PointerEvent) {
  if (!markEventHandled(event)) return
  const wasSingleTouchTap =
    pointers.size === 1
    && event.pointerType === 'touch'
    && !wasPinch
    && touchGesture !== null
    && !touchGesture.moved
    && (performance.now() - touchGesture.time) < 240

  pointers.delete(event.pointerId)

  if (pointers.size === 1) {
    const pt = [...pointers.values()][0]
    prevCentroid = { x: pt.x, y: pt.y }
    prevPinchDist = null
  } else if (pointers.size === 0) {
    prevCentroid = null
    prevPinchDist = null
    touchGesture = null
    activeRect = null

    if (wasSingleTouchTap && engine && canvas.value) {
      const now = performance.now()
      if (
        lastTouchTap
        && (now - lastTouchTap.time) < 280
        && Math.hypot(event.clientX - lastTouchTap.x, event.clientY - lastTouchTap.y) < 32
      ) {
        engine.animateZoomAt(event.clientX, event.clientY, canvas.value.getBoundingClientRect(), 1.0)
        lastTouchTap = null
      } else {
        lastTouchTap = { x: event.clientX, y: event.clientY, time: now }
      }
      engine.setVelocity(0, 0)
    } else if (engine) {
      const stale = (performance.now() - lastMoveTs) > 65
      if (stale || wasPinch) {
        engine.setVelocity(0, 0)
      } else {
        engine.setVelocity(smoothVx, smoothVy)
      }
    }
    wasPinch = false
    smoothVx = 0
    smoothVy = 0
  }
}

function onWheel(event: WheelEvent) {
  if (!markEventHandled(event) || !props.wheelZoom || !engine || !canvas.value) return
  event.preventDefault()
  engine.zoomAtClient(event.clientX, event.clientY, canvas.value.getBoundingClientRect(), -event.deltaY * 0.0014)
}

function zoomStep(deltaZ: number) {
  engine?.zoomCenter(deltaZ)
}

function resetView() {
  engine?.resetCurrent(true)
}

defineExpose({
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onWheel,
  zoomStep,
  resetView,
})

watch(() => props.fractalId, id => {
  engine?.setFractal(id)
})

watch(() => props.isDark, dark => {
  engine?.setLightMode(!dark, true)
})

watch(() => props.paused, paused => {
  engine?.setPaused(paused)
})

onMounted(() => {
  if (!canvas.value) return
  window.addEventListener('resize', invalidateRect)
  engine = new FractalStageEngine(canvas.value, {
    onReady: () => emit('ready'),
    onTelemetry: payload => emit('telemetry', payload),
  })
  engine.setFractal(props.fractalId)
  engine.setLightMode(!props.isDark, true)
  engine.setPaused(props.paused)
  if (props.pauseOnScroll) {
    stopScrollWatch = onScrollActivity(scrolling => engine?.setScrollPaused(scrolling))
  }
})

onUnmounted(() => {
  stopScrollWatch?.()
  stopScrollWatch = undefined
  window.removeEventListener('resize', invalidateRect)
  engine?.destroy()
  engine = undefined
})
</script>

<template>
  <canvas
    ref="canvas"
    class="fractal-canvas"
    :style="{ touchAction: wheelZoom ? 'none' : 'pan-y' }"
    aria-hidden="true"
    @pointerdown="onPointerDown"
    @pointermove="onPointerMove"
    @pointerup="onPointerUp"
    @pointercancel="onPointerUp"
    @wheel="onWheel"
  />
</template>

<style scoped>
.fractal-canvas {
  display: block;
  width: 100%;
  height: 100%;
}
</style>
