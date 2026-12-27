<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { onContentUpdated } from 'vitepress'

const groups = shallowRef<{ heading: HTMLElement; title: string; count: number }[]>([])
const active = ref('')
const strip = ref<HTMLElement>()
const moreOnLeft = ref(false)
const moreOnRight = ref(false)
const slider = ref({ x: 0, y: 0, w: 0, h: 0, ready: false })
let frame = 0
let resize: ResizeObserver | undefined
let headingInset = 0
let cachedGroupTops: { id: string; top: number }[] = []
let cachedMaxScroll = 0
let dirContainer: HTMLElement | null = null

function syncSlider(centerInStrip = false) {
  const el = strip.value
  if (!el || !active.value) { slider.value.ready = false; return }
  const btn = el.querySelector<HTMLButtonElement>(`button[data-group-id="${CSS.escape(active.value)}"]`)
  if (!btn) { slider.value.ready = false; return }
  slider.value = { x: btn.offsetLeft, y: btn.offsetTop, w: btn.offsetWidth, h: btn.offsetHeight, ready: true }
  if (centerInStrip && el.scrollWidth > el.clientWidth + 2) {
    const targetLeft = Math.max(0, btn.offsetLeft - (el.clientWidth - btn.offsetWidth) / 2)
    el.scrollTo({ left: targetLeft, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' })
  }
}

function updatePosition() {
  frame = 0
  if (!cachedGroupTops.length) return
  const readingLine = Math.max(headingInset + 2, innerHeight * .2)
  const threshold = window.scrollY + readingLine
  let nextId = cachedGroupTops[0].id
  for (const stop of cachedGroupTops) {
    if (stop.top > threshold) break
    nextId = stop.id
  }
  if (window.scrollY > 0 && cachedMaxScroll > 0 && Math.ceil(window.scrollY) >= cachedMaxScroll) {
    nextId = cachedGroupTops[cachedGroupTops.length - 1].id
  }
  if (nextId !== active.value) active.value = nextId
}

function schedulePosition() {
  if (groups.value.length <= 3) return
  if (!frame) frame = requestAnimationFrame(updatePosition)
}

function measureStrip() {
  const el = strip.value
  moreOnLeft.value = !!el && el.scrollLeft > 4
  moreOnRight.value = !!el && el.scrollWidth - el.scrollLeft - el.clientWidth > 4
}

function measureLayout() {
  const heading = groups.value[0]?.heading
  headingInset = heading ? parseFloat(getComputedStyle(heading).scrollMarginTop) || 0 : 0
  const scrollTop = window.scrollY
  cachedGroupTops = groups.value.map(group => ({
    id: group.heading.id,
    top: group.heading.getBoundingClientRect().top + scrollTop
  }))
  cachedMaxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight)
  measureStrip()
  schedulePosition()
  nextTick(() => syncSlider(false))
}

async function refresh() {
  dirContainer = document.querySelector<HTMLElement>('.format-directory')
  groups.value = Array.from(document.querySelectorAll<HTMLElement>('.format-directory .note-panel > h2[id]'), heading => ({
    heading,
    title: (heading.textContent || '').replace(/\u200b/g, '').trim(),
    count: heading.parentElement!.querySelectorAll('.chapter-card').length
  }))
  await nextTick()
  resize?.disconnect()
  if (strip.value) resize?.observe(strip.value)
  if (dirContainer) resize?.observe(dirContainer)
  measureLayout()
}

function jump(heading: HTMLElement) {
  active.value = heading.id
  const hash = '#' + encodeURIComponent(heading.id)
  if (location.hash !== hash) history.pushState(history.state, '', hash)
  heading.focus({ preventScroll: true })
  heading.scrollIntoView({
    behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    block: 'start'
  })
}

watch(active, () => nextTick(() => syncSlider(true)))

onMounted(() => {
  resize = new ResizeObserver(measureLayout)
  refresh()
  window.addEventListener('scroll', schedulePosition, { passive: true })
  window.addEventListener('resize', measureLayout)
})
onContentUpdated(refresh)
onBeforeUnmount(() => {
  resize?.disconnect()
  cancelAnimationFrame(frame)
  window.removeEventListener('scroll', schedulePosition)
  window.removeEventListener('resize', measureLayout)
})
</script>

<template>
  <nav v-if="groups.length > 3" class="directory-jump" aria-label="浏览分组">
    <span class="directory-label">目录分组</span>
    <div class="directory-track" :class="{ 'has-more-left': moreOnLeft, 'has-more-right': moreOnRight }">
      <div ref="strip" class="directory-groups" @scroll.passive="measureStrip">
        <span v-if="slider.ready" class="directory-slider" aria-hidden="true"
          :style="{ width: slider.w + 'px', height: slider.h + 'px', transform: `translate3d(${slider.x}px, ${slider.y}px, 0)` }" />
        <button v-for="group in groups" :key="group.heading.id" :data-group-id="group.heading.id" type="button"
          :aria-current="active === group.heading.id ? 'location' : undefined" @click="jump(group.heading)">
          <span class="group-title">{{ group.title }}</span>
          <sup class="group-count">{{ group.count }}<span class="sr-only">篇</span></sup>
        </button>
      </div>
    </div>
  </nav>
</template>

<style scoped>
.directory-jump { margin: 0 0 26px; }
.directory-label {
  display: inline-flex; align-items: center; margin-bottom: 8px; padding: 2px 10px;
  border-radius: var(--ui-radius-pill); border: 1px solid var(--ui-edge);
  background: var(--ui-surface-glass); -webkit-backdrop-filter: var(--ui-aero-blur); backdrop-filter: var(--ui-aero-blur);
  font-size: 11px; letter-spacing: .08em; text-transform: uppercase; color: var(--vp-c-text-2);
}
.directory-track {
  position: relative; min-width: 0; border-radius: var(--ui-radius);
  background: var(--ui-surface-glass); background-image: var(--ui-aero-sheen);
  border: 1px solid var(--ui-edge);
  -webkit-backdrop-filter: var(--ui-aero-blur); backdrop-filter: var(--ui-aero-blur);
  box-shadow: var(--ui-sheen), var(--ui-shadow-sm);
  padding: 4px;
}
.directory-groups { position: relative; display: flex; flex-wrap: wrap; gap: 3px; }
.directory-slider {
  position: absolute; top: 0; left: 0; z-index: 0; pointer-events: none;
  border-radius: calc(var(--ui-radius) - 3px);
  background: var(--vp-c-bg-alt);
  border: 1px solid color-mix(in srgb, var(--vp-c-brand-1) 34%, var(--ui-edge));
  box-shadow: var(--ui-sheen), var(--ui-shadow-sm);
}
.directory-groups button {
  position: relative; z-index: 1; display: inline-flex; flex: none; gap: 4px; align-items: baseline;
  min-height: 34px; padding: 5px 12px; border: 0; border-radius: calc(var(--ui-radius) - 3px);
  background: transparent; color: var(--vp-c-text-2); font: 500 13px/1.4 var(--vp-font-family-base);
}
.group-count {
  font: 500 10px/1 var(--vp-font-family-mono); font-variant-numeric: tabular-nums;
  opacity: .68; transform: translateY(-2px);
}
.directory-groups button:hover { color: var(--vp-c-text-1); }
.directory-groups button[aria-current] { color: var(--vp-c-brand-1); font-weight: 600; }
.directory-groups button[aria-current] .group-count { opacity: 1; }
@media (prefers-reduced-motion: no-preference) {
  .directory-slider {
    transition: transform 280ms var(--ui-ease-spring), width 260ms var(--ui-ease-out), height 260ms var(--ui-ease-out);
  }
  .directory-groups button { transition: color 160ms var(--ui-ease-out), transform 140ms var(--ui-ease-out); }
  .directory-groups button:active { transform: scale(.97); }
}
@media (max-width: 767px) {
  .directory-groups { flex-wrap: nowrap; overflow-x: auto; overscroll-behavior-x: contain; scrollbar-width: none; }
  .directory-groups::-webkit-scrollbar { display: none; }
  .directory-groups button { min-height: 38px; padding: 6px 12px; }
  .directory-track::before, .directory-track::after {
    content: ''; position: absolute; top: 4px; bottom: 4px; width: 24px; z-index: 2;
    pointer-events: none; opacity: 0; transition: opacity 180ms ease;
  }
  .directory-track::before { left: 4px; background: linear-gradient(to left, transparent, var(--vp-c-bg-soft)); }
  .directory-track::after { right: 4px; background: linear-gradient(to right, transparent, var(--vp-c-bg-soft)); }
  .directory-track.has-more-left::before, .directory-track.has-more-right::after { opacity: 1; }
}
</style>
