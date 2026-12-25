<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, shallowRef, useId, watch } from 'vue'
import { onContentUpdated, useData, useRoute, withBase } from 'vitepress'
import { data as pages } from '../data/tagged-pages.data'
import { isChapterIndex, normalizeContentPath } from '../public-content'
import { sectionFor } from '../content-catalog'
import { sidebar } from '../sidebar'
import ContentsList, { type Heading } from './ContentsList.vue'
import InterfaceIcon from './InterfaceIcon.vue'
import ReadingPosition from './ReadingPosition.vue'
import { usesAcademicReading } from '../theme/reading-design'
const { frontmatter, page } = useData()
const props = defineProps<{ outlineInDrawer?: boolean }>()
const route = useRoute()
const enabled = computed(() => frontmatter.value.layout !== 'page' && !isChapterIndex(frontmatter.value))
const section = computed(() => sectionFor('/' + page.value.relativePath))
function pageHeadings(items: any[]): Heading[] {
  return items.flatMap(h => [{ id: h.slug, text: h.title, level: h.level }, ...pageHeadings(h.children || [])])
}
// Reserve the desktop outline in SSR, avoiding a lateral jump after hydration.
const headings = shallowRef<(Heading & { element?: HTMLElement })[]>(pageHeadings(page.value.headers || []))
const groups = computed(() => {
  const result: { heading: Heading; children: Heading[] }[] = []
  for (const h of headings.value) {
    if (h.level === 2 || !result.length) result.push({ heading: h, children: [] })
    else result.at(-1)!.children.push(h)
  }
  return result
})
const active = ref(''), expanded = ref(headings.value[0]?.id || ''), mode = ref<'toc' | 'collection'>('toc')
const stops = computed(() => groups.value.map(group => group.heading))
const positionIndex = computed(() => Math.max(0, groups.value.findIndex(group =>
  group.heading.id === active.value || group.children.some(h => h.id === active.value))))
const hasPosition = computed(() => stops.value.length > 1 && usesAcademicReading('/' + page.value.relativePath, frontmatter.value))
const drawer = ref<HTMLDialogElement>(), rail = ref<HTMLElement>()
const tocEnabled = computed(() => frontmatter.value.aside !== false && frontmatter.value.outline !== false && headings.value.length > 0)
const tocRail = computed(() => tocEnabled.value && !props.outlineInDrawer)
const outlineOpen = ref(true)
const outlineId = useId()
const outlineLabel = computed(() => outlineOpen.value ? '收起本页目录' : '展开本页目录')
const outlinePreference = 'seagull-reader-outline'
function toggleOutline() {
  outlineOpen.value = !outlineOpen.value
  try { localStorage.setItem(outlinePreference, outlineOpen.value ? 'open' : 'closed') } catch { /* Keep the current choice in memory. */ }
}
const collection = computed(() => {
  const ordered: string[] = []
  function collect(items: any[]) { for (const item of items) { if (item.link) ordered.push(normalizeContentPath(item.link)); if (item.items) collect(item.items) } }
  collect(sidebar['/' + section.value?.id + '/'] || [])
  return pages.filter(p => p.section === section.value?.id).sort((a, b) => ordered.indexOf(normalizeContentPath(a.url)) - ordered.indexOf(normalizeContentPath(b.url)))
})
let frame = 0, trigger: HTMLElement | null = null, oldOverflow = '', locked = false
let cachedStops: { id: string; top: number }[] = []
let cachedMaxScroll = 0
let docResizeObserver: ResizeObserver | undefined
function measureHeadings() {
  const scrollTop = window.scrollY
  cachedStops = headings.value.flatMap(h => {
    if (!h.element?.getClientRects().length) return []
    return [{ id: h.id, top: h.element.getBoundingClientRect().top + scrollTop }]
  })
  cachedMaxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight)
  schedule()
}
function update() {
  frame = 0
  const fallback = headings.value[0]?.id || ''
  if (!cachedStops.length) {
    if (active.value !== fallback) active.value = fallback
    return
  }
  const threshold = window.scrollY + 140
  let current = cachedStops[0].id
  for (const stop of cachedStops) {
    if (stop.top <= threshold) current = stop.id
    else break
  }
  if (cachedMaxScroll > 0 && window.scrollY >= cachedMaxScroll - 4) {
    current = cachedStops[cachedStops.length - 1].id
  }
  if (current !== active.value) active.value = current
}
function schedule() { if (!frame) frame = requestAnimationFrame(update) }
function refresh() {
  close()
  headings.value = Array.from(document.querySelectorAll<HTMLElement>('.vp-doc h2[id], .vp-doc h3[id], .vp-doc h4[id], .vp-doc h5[id], .vp-doc h6[id]')).map(element => {
    const label = element.cloneNode(true) as HTMLElement
    label.querySelectorAll('.header-anchor').forEach(a => a.remove())
    return { id: element.id, text: (label.textContent || '').trim(), level: Number(element.tagName[1]), element }
  })
  expanded.value = headings.value[0]?.id || ''
  docResizeObserver?.disconnect()
  const docEl = document.querySelector<HTMLElement>('.vp-doc')
  if (docEl && docResizeObserver) docResizeObserver.observe(docEl)
  measureHeadings()
}
onContentUpdated(refresh)
watch(active, id => {
  const group = groups.value.find(g => g.heading.id === id || g.children.some(h => h.id === id))
  expanded.value = group?.heading.id || ''
})
watch([active, outlineOpen], () => {
  for (const root of [rail.value, drawer.value?.open && mode.value === 'toc' ? drawer.value : null]) {
    const link = root?.querySelector<HTMLElement>('[aria-current="location"]'), list = root?.querySelector<HTMLElement>('.reader-toc-list')
    if (link && list?.clientHeight) {
      const y = link.getBoundingClientRect().top - list.getBoundingClientRect().top + list.scrollTop
      if (y < list.scrollTop || y + link.offsetHeight > list.scrollTop + list.clientHeight) list.scrollTop = y - list.clientHeight / 2
    }
  }
}, { flush: 'post' })
function toggle(id: string) { expanded.value = expanded.value === id ? '' : id }
function open(event: MouseEvent, nextMode: 'toc' | 'collection') {
  mode.value = nextMode; trigger = event.currentTarget as HTMLElement
  oldOverflow = document.documentElement.style.overflow; locked = true
  drawer.value?.showModal(); document.documentElement.style.overflow = 'hidden'
}
function restore() { if (locked) { document.documentElement.style.overflow = oldOverflow; locked = false; trigger?.focus({ preventScroll: true }) } }
function close() { drawer.value?.close(); restore() }
function jump(id: string) {
  close()
  const target = document.getElementById(id)
  if (!target) return
  for (let parent = target.parentElement; parent; parent = parent.parentElement) if (parent instanceof HTMLDetailsElement) parent.open = true
  history.pushState(history.state, '', '#' + encodeURIComponent(id))
  const offset = parseFloat(getComputedStyle(target).scrollMarginTop) || 120
  window.scrollTo({ top: target.getBoundingClientRect().top + window.scrollY - offset, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' })
  target.setAttribute('tabindex', '-1'); target.focus({ preventScroll: true }); active.value = id
}
watch(() => route.path, close)
onMounted(() => {
  try { outlineOpen.value = localStorage.getItem(outlinePreference) !== 'closed' } catch { /* Use the default when storage is unavailable. */ }
  if (typeof ResizeObserver !== 'undefined') docResizeObserver = new ResizeObserver(measureHeadings)
  window.addEventListener('scroll', schedule, { passive: true })
  window.addEventListener('resize', measureHeadings)
  document.addEventListener('toggle', measureHeadings, true)
  refresh()
})
onUnmounted(() => {
  close()
  docResizeObserver?.disconnect()
  cancelAnimationFrame(frame)
  window.removeEventListener('scroll', schedule)
  window.removeEventListener('resize', measureHeadings)
  document.removeEventListener('toggle', measureHeadings, true)
})
</script>
<template>
  <div v-if="enabled" class="reader-navigation" :class="{ 'has-toc': tocRail, 'toc-collapsed': tocRail && !outlineOpen }">
    <nav class="reader-tools" aria-label="阅读导航">
      <button v-if="section" aria-haspopup="dialog" @click="open($event, 'collection')"><InterfaceIcon name="collection" />栏目目录<InterfaceIcon class="reader-tool-chevron" name="chevron" /></button>
      <span v-if="tocEnabled && hasPosition" class="reader-pocket-position" aria-hidden="true" :title="stops[positionIndex]?.text">{{ positionIndex + 1 }} / {{ stops.length }}</span>
      <div class="reader-tools-actions">
        <button v-if="tocEnabled" class="toc-mobile" aria-haspopup="dialog" @click="open($event, 'toc')"><InterfaceIcon name="contents" />本页目录</button>
        <slot name="actions" />
      </div>
    </nav>
    <aside v-if="tocRail" ref="rail" class="reader-toc" aria-label="本页目录">
      <div class="reader-toc-header">
        <h2 v-show="outlineOpen">本页目录</h2>
        <button class="reader-toc-toggle" type="button" :aria-label="outlineLabel" :title="outlineLabel"
          :aria-expanded="outlineOpen" :aria-controls="outlineId" @click="toggleOutline">
          <InterfaceIcon :name="outlineOpen ? 'chevron' : 'contents'" />
        </button>
      </div>
      <div v-show="outlineOpen" :id="outlineId" class="reader-toc-content">
        <ReadingPosition v-if="hasPosition" :stops="stops" :index="positionIndex" @jump="jump" />
        <ContentsList :groups="groups" :active="active" :expanded="expanded" @jump="jump" @toggle="toggle" />
      </div>
    </aside>
    <dialog ref="drawer" class="reader-drawer" aria-labelledby="reader-drawer-title" @close="restore" @click="($event.target === drawer) && close()">
      <header><h2 id="reader-drawer-title">{{ mode === 'toc' ? '本页目录' : section?.title }}</h2><button autofocus aria-label="关闭目录" @click="close">关闭</button></header>
      <ReadingPosition v-if="mode === 'toc' && hasPosition" :stops="stops" :index="positionIndex" @jump="jump" />
      <ContentsList v-if="mode === 'toc'" :groups="groups" :active="active" :expanded="expanded" @jump="jump" @toggle="toggle" />
      <nav v-else class="reader-collection-list" aria-label="栏目文章"><a class="collection-home" :href="withBase('/' + section?.id + '/')" @click="close">查看栏目首页 →</a><a v-for="entry in collection" :key="entry.url" :href="withBase(entry.url)" :aria-current="normalizeContentPath('/' + page.relativePath) === normalizeContentPath(entry.url) ? 'page' : undefined" @click="close"><small>{{ entry.kind }}</small>{{ entry.title }}</a></nav>
    </dialog>
  </div>
</template>
