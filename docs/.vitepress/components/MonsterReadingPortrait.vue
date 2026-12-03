<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useData, withBase } from 'vitepress'
import { monsterReadingPortraitFor } from './monster-characters'
import { themeImagePath } from '../theme/visual-styles'

const host = ref<HTMLElement>()
const marginWidth = ref(0)
const { page, isDark } = useData()
const switches = ref(0)
watch(isDark, () => { switches.value++ }, { flush: 'sync' })
const portrait = computed(() => monsterReadingPortraitFor(page.value.relativePath, isDark.value, Math.floor(switches.value / 2)))
const isWideMonster = computed(() => portrait.value.includes('fatalis-cutout') || portrait.value.includes('zinogre-cutout'))
let observer: ResizeObserver | undefined

onMounted(() => {
  const doc = host.value?.closest('.Layout')?.querySelector('.VPDoc')
  const paper = doc?.querySelector('.content-container')
  if (!doc || !paper) return

  const viewport = window.matchMedia('screen and (min-width: 1440px)')
  const measure = () => {
    if (!viewport.matches) {
      marginWidth.value = 0
      return
    }
    const outline = doc.querySelector('.reader-toc')
    const leftmost = outline?.getClientRects().length ? outline : paper
    marginWidth.value = Math.max(0, Math.floor(leftmost.getBoundingClientRect().left) - 14)
  }
  observer = new ResizeObserver(measure)
  observer.observe(doc)
  observer.observe(paper)
  const tools = doc.querySelector('.reader-tools')
  if (tools) observer.observe(tools)
  measure()
})

onUnmounted(() => observer?.disconnect())
</script>

<template>
  <div
    ref="host"
    class="mh-reading-portrait"
    :class="{ 'is-wide': isWideMonster, 'is-night': isDark }"
    :style="{ '--portrait-margin': marginWidth + 'px' }"
    aria-hidden="true"
    inert
  >
    <img
      v-if="marginWidth > 72"
      :src="withBase(themeImagePath(portrait))"
      alt=""
      decoding="async"
      fetchpriority="low"
      draggable="false"
    />
  </div>
</template>

<style scoped>
.mh-reading-portrait {
  position: fixed;
  left: 0;
  bottom: 0;
  z-index: 0;
  width: min(calc(var(--portrait-margin) + 40px), 38vh, 320px);
  max-height: 54vh;
  opacity: 0.48;
  pointer-events: none;
  user-select: none;
  filter: drop-shadow(0 12px 24px rgba(0, 0, 0, 0.42));
}
.mh-reading-portrait.is-wide {
  width: min(calc(var(--portrait-margin) + 56px), 46vh, 380px);
  bottom: 6px;
  opacity: 0.46;
}
.mh-reading-portrait.is-night {
  opacity: 0.56;
  filter: drop-shadow(0 0 22px rgba(238, 156, 104, 0.24)) drop-shadow(0 12px 28px rgba(0, 0, 0, 0.62));
}
.mh-reading-portrait img {
  display: block;
  width: 100%;
  height: auto;
  max-height: 54vh;
  object-fit: contain;
  object-position: left bottom;
}
@media print {
  .mh-reading-portrait { display: none; }
}
</style>
