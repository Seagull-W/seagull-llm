<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
import { onContentUpdated } from 'vitepress'

const groups = shallowRef<{ heading: HTMLElement; title: string; count: number }[]>([])
const active = ref('')
const strip = ref<HTMLElement>()
const moreOnRight = ref(false)
let frame = 0
let resize: ResizeObserver | undefined
let headingInset = 0

function updatePosition() {
  frame = 0
  const readingLine = Math.max(headingInset + 2, innerHeight * .2)
  let current = groups.value[0]
  for (const group of groups.value) {
    if (group.heading.getBoundingClientRect().top > readingLine) break
    current = group
  }
  if (scrollY > 0 && Math.ceil(scrollY + innerHeight) >= document.documentElement.scrollHeight) {
    current = groups.value[groups.value.length - 1]
  }
  active.value = current?.heading.id ?? ''
}

function schedulePosition() {
  if (!frame) frame = requestAnimationFrame(updatePosition)
}

function measureStrip() {
  const el = strip.value
  moreOnRight.value = !!el && el.scrollWidth - el.scrollLeft - el.clientWidth > 2
}

function measureLayout() {
  const heading = groups.value[0]?.heading
  headingInset = heading ? parseFloat(getComputedStyle(heading).scrollMarginTop) || 0 : 0
  measureStrip()
  schedulePosition()
}

async function refresh() {
  groups.value = Array.from(document.querySelectorAll<HTMLElement>('.format-directory .note-panel > h2[id]'), heading => ({
    heading,
    title: (heading.textContent || '').replace(/\u200b/g, '').trim(),
    count: heading.parentElement!.querySelectorAll('.chapter-card').length
  }))
  await nextTick()
  resize?.disconnect()
  if (strip.value) resize?.observe(strip.value)
  measureLayout()
}

function jump(heading: HTMLElement) {
  const hash = '#' + encodeURIComponent(heading.id)
  if (location.hash !== hash) history.pushState(history.state, '', hash)
  heading.focus({ preventScroll: true })
  heading.scrollIntoView({
    behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    block: 'start'
  })
}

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
    <span class="directory-label">浏览分组</span>
    <div class="directory-track" :class="{ 'has-more': moreOnRight }">
      <div ref="strip" class="directory-groups" @scroll.passive="measureStrip">
        <button v-for="group in groups" :key="group.heading.id" type="button"
          :aria-current="active === group.heading.id ? 'location' : undefined" @click="jump(group.heading)">
          {{ group.title }} <span class="group-count">{{ group.count }}<span class="sr-only">篇</span></span>
        </button>
      </div>
    </div>
  </nav>
</template>

<style scoped>
.directory-jump { margin: 0 0 24px; }
.directory-label { display: block; margin-bottom: 6px; font-size: 12px; color: var(--vp-c-text-2); }
.directory-track { position: relative; min-width: 0; }
.directory-groups { display: flex; flex-wrap: wrap; gap: 6px; padding: 4px; margin: -4px; }
.directory-groups button {
  display: inline-flex; flex: none; gap: 7px; align-items: center; min-height: 36px; padding: 4px 12px;
  border: 1px solid var(--ui-edge); border-radius: var(--ui-radius-pill); background: var(--ui-control-bg);
  color: var(--vp-c-text-2); font: 500 13px/1.4 var(--vp-font-family-base);
}
.group-count { position: relative; font-size: 11px; font-variant-numeric: tabular-nums; }
.directory-groups button:hover { background: var(--ui-control-hover); }
.directory-groups button[aria-current] { background: var(--ui-control-active); border-color: var(--vp-c-brand-1); color: var(--vp-c-brand-1); }
@media (prefers-reduced-motion: no-preference) {
  .directory-groups button { transition: background-color 140ms, transform 140ms var(--ui-ease); }
  .directory-groups button:active { transform: translateY(1px); }
}
@media (max-width: 767px) {
  .directory-groups { flex-wrap: nowrap; overflow-x: auto; overscroll-behavior-x: contain; scrollbar-width: none; }
  .directory-groups::-webkit-scrollbar { display: none; }
  .directory-groups button { min-height: 40px; }
  .directory-track.has-more::after {
    content: ''; position: absolute; inset: 0 -4px 0 auto; width: 20px; pointer-events: none;
    background: linear-gradient(to right, transparent, var(--vp-c-bg));
  }
}
</style>
