<script setup lang="ts">
import { onMounted, onUnmounted, ref, watch } from 'vue'
import { FractalStageEngine, type FractalId } from './fractal-engine'

const props = withDefaults(defineProps<{
  fractalId: FractalId
  isDark: boolean
  wheelZoom?: boolean
  paused?: boolean
}>(), {
  wheelZoom: true,
  paused: false,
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
let lastTapTime = 0
let lastTapPos: { x: number; y: number } | null = null

function onPointerDown(event: PointerEvent) {
  if (!engine || !canvas.value) return
  if (event.pointerType === 'mouse' && event.button !== 0) return
  try {
    canvas.value.setPointerCapture(event.pointerId)
  } catch { /* Pointer capture may be unavailable when delegated from stage. */ }
  pointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
  engine.setVelocity(0, 0)

  if (pointers.size === 1) {
    const now = performance.now()
    if (
      now - lastTapTime < 280
      && lastTapPos
      && Math.hypot(event.clientX - lastTapPos.x, event.clientY - lastTapPos.y) < 32
    ) {
      engine.animateZoomAt(event.clientX, event.clientY, canvas.value.getBoundingClientRect(), 1.0)
      lastTapTime = 0
      lastTapPos = null
    } else {
      lastTapTime = now
      lastTapPos = { x: event.clientX, y: event.clientY }
    }
    prevCentroid = { x: event.clientX, y: event.clientY }
    prevPinchDist = null
  } else if (pointers.size === 2) {
    const pts = [...pointers.values()]
    prevCentroid = { x: (pts[0].x + pts[1].x) * 0.5, y: (pts[0].y + pts[1].y) * 0.5 }
    prevPinchDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y)
  }
}

function onPointerMove(event: PointerEvent) {
  if (!engine || !canvas.value || !pointers.has(event.pointerId)) return
  pointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
  const rect = canvas.value.getBoundingClientRect()
  const h = Math.max(rect.height, 1)

  if (pointers.size === 1 && prevCentroid) {
    const dx = event.clientX - prevCentroid.x
    const dy = event.clientY - prevCentroid.y
    prevCentroid = { x: event.clientX, y: event.clientY }
    engine.panByPixels(dx, dy, h)
    engine.setVelocity(-dx / h, dy / h)
  } else if (pointers.size >= 2) {
    const pts = [...pointers.values()]
    const cx = (pts[0].x + pts[1].x) * 0.5
    const cy = (pts[0].y + pts[1].y) * 0.5
    const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y)
    if (prevCentroid) {
      engine.panByPixels(cx - prevCentroid.x, cy - prevCentroid.y, h)
    }
    if (prevPinchDist && prevPinchDist > 6 && dist > 6) {
      const deltaZ = Math.log(dist / prevPinchDist) / Math.log(3)
      engine.zoomAtClient(cx, cy, rect, deltaZ)
    }
    prevCentroid = { x: cx, y: cy }
    prevPinchDist = dist
  }
}

function onPointerUp(event: PointerEvent) {
  pointers.delete(event.pointerId)
  if (pointers.size === 1) {
    const pt = [...pointers.values()][0]
    prevCentroid = { x: pt.x, y: pt.y }
    prevPinchDist = null
  } else if (pointers.size === 0) {
    prevCentroid = null
    prevPinchDist = null
  }
}

function onWheel(event: WheelEvent) {
  if (!props.wheelZoom || !engine || !canvas.value) return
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
  engine = new FractalStageEngine(canvas.value, {
    onReady: () => emit('ready'),
    onTelemetry: payload => emit('telemetry', payload),
  })
  engine.setFractal(props.fractalId)
  engine.setLightMode(!props.isDark, true)
  engine.setPaused(props.paused)
})

onUnmounted(() => {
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
