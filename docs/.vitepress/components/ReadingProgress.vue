<script setup lang="ts">
import { ref, onMounted, onUnmounted } from 'vue'

const progress = ref(0)
let raf = 0
let maxScroll = 0
let resizeObserver: ResizeObserver | undefined

function compute() {
  raf = 0
  const next = maxScroll > 0 ? Math.min(1, Math.max(0, window.scrollY / maxScroll)) : 0
  if (Math.abs(next - progress.value) > 0.0004 || next === 0 || next === 1) {
    progress.value = next
  }
}

function schedule() {
  if (!raf) raf = requestAnimationFrame(compute)
}

function measure() {
  const el = document.documentElement
  maxScroll = Math.max(0, el.scrollHeight - el.clientHeight)
  schedule()
}

onMounted(() => {
  if (typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(measure)
    resizeObserver.observe(document.documentElement)
  }
  window.addEventListener('scroll', schedule, { passive: true })
  window.addEventListener('resize', measure)
  measure()
})

onUnmounted(() => {
  resizeObserver?.disconnect()
  window.removeEventListener('scroll', schedule)
  window.removeEventListener('resize', measure)
  cancelAnimationFrame(raf)
})
</script>

<template>
  <div class="reading-progress" aria-hidden="true" :style="{ transform: `scaleX(${progress})`, '--reading-progress': progress }"></div>
</template>
