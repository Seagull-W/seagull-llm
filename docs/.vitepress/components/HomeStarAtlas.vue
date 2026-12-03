<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useData, useRouter, withBase } from 'vitepress'
import { data, type GraphNode } from '../data/knowledge-graph.data'
import type { ContentEntry } from '../content-catalog'
import { useVisualStyle } from '../theme/visual-styles'
import { createAtlasEngine, type AtlasEngine } from './atlas/atlas-engine'

const props = defineProps<{ pages: ContentEntry[] }>()
const emit = defineEmits<{
  tag: [value: string]
  section: [value: string]
  expand: []
}>()

const router = useRouter()
const { isDark } = useData()
const visualStyle = useVisualStyle()
const kinds = { section: '栏目', tag: '主题', article: '文章' }

const canvas = ref<HTMLCanvasElement>()
const hovered = ref('')
const selected = ref('')
let engine: AtlasEngine | undefined
let hoverTimer: ReturnType<typeof setTimeout> | undefined
let cardHeld = false

const graph = computed(() => {
  const urls = new Set(props.pages.map(page => page.url))
  const articles = new Set(data.nodes.filter(node => node.kind === 'article' && urls.has(node.value)).map(node => node.id))
  const links = data.links.filter(link => articles.has(link.source) || articles.has(link.target))
  const neighbors = new Map<string, Set<string>>()
  for (const { source, target } of links) {
    if (!neighbors.has(source)) neighbors.set(source, new Set())
    if (!neighbors.has(target)) neighbors.set(target, new Set())
    neighbors.get(source)!.add(target)
    neighbors.get(target)!.add(source)
  }
  const nodes = data.nodes.filter(node => neighbors.has(node.id) || articles.has(node.id))
  return { nodes, links, neighbors, byId: new Map(nodes.map(node => [node.id, node])) }
})

const active = computed(() => graph.value.byId.get(hovered.value || selected.value))
const degree = computed(() => graph.value.neighbors.get(active.value?.id || '')?.size || 0)

function onHover(id: string) {
  clearTimeout(hoverTimer)
  if (id) hovered.value = id
  else hoverTimer = setTimeout(() => { if (!cardHeld) hovered.value = '' }, 420)
}

function openNode(node: GraphNode) {
  if (node.kind === 'article') void router.go(withBase(node.value))
  else if (node.kind === 'tag') emit('tag', node.value)
  else emit('section', node.value)
}

function onSelect(id: string, repeat: boolean) {
  const node = graph.value.byId.get(id)
  if (!node) {
    selected.value = ''
    hovered.value = ''
    engine?.setActive('')
    return
  }
  if (repeat || node.kind === 'article') {
    openNode(node)
    return
  }
  selected.value = node.id
  hovered.value = ''
  engine?.setActive(node.id)
  engine?.focus(node.id, true)
}

function syncPalette() {
  engine?.setPalette(visualStyle.value.id, false, isDark.value)
}

onMounted(() => {
  if (!canvas.value) return
  engine = createAtlasEngine({
    canvas: canvas.value,
    transparent: true,
    captureWheel: false,
    nodes: graph.value.nodes,
    links: graph.value.links,
    onHover,
    onSelect,
  })
  syncPalette()
  engine.setLabels('auto')
})

onBeforeUnmount(() => {
  clearTimeout(hoverTimer)
  engine?.dispose()
  engine = undefined
})

watch([() => visualStyle.value.id, isDark], syncPalette)
watch(active, node => engine?.setActive(node?.id || ''))
watch(graph, value => engine?.setGraph(value.nodes, value.links))
</script>

<template>
  <div class="home-star-atlas" :data-style="visualStyle.id" :data-dark="isDark ? '1' : '0'">
    <div class="atlas-atmosphere" aria-hidden="true" />
    <canvas ref="canvas" class="atlas-canvas" aria-label="交互式知识星图，悬停查看关联，点击打开内容" />

    <!-- Subtle floating zoom controls at bottom-right -->
    <div class="atlas-float-tools" role="group" aria-label="星图缩放控制">
      <button type="button" aria-label="缩小星图" title="缩小" @click="engine?.zoom(1 / 1.38)">−</button>
      <button type="button" aria-label="放大星图" title="放大" @click="engine?.zoom(1.38)">+</button>
      <button type="button" aria-label="复位星图" title="复位" @click="selected = ''; hovered = ''; engine?.fit()">复位</button>
    </div>

    <!-- Appears ONLY when a star is hovered or tapped -->
    <transition name="atlas-card-fade">
      <div
        v-if="active"
        class="atlas-float-card"
        @mouseenter="cardHeld = true; clearTimeout(hoverTimer)"
        @mouseleave="cardHeld = false; onHover('')"
      >
        <div class="atlas-card-copy">
          <small>{{ kinds[active.kind] }} · {{ degree }} 个关联</small>
          <strong>{{ active.label }}</strong>
        </div>
        <button type="button" class="atlas-card-go" @click="openNode(active)">
          {{ active.kind === 'article' ? '前往阅读 →' : active.kind === 'tag' ? '按主题看 →' : '进入栏目 →' }}
        </button>
      </div>
    </transition>
  </div>
</template>

<style scoped>
.home-star-atlas {
  position: relative;
  width: 100%;
  height: clamp(400px, 58vh, 560px);
  overflow: visible;
  user-select: none;
}

/* Feather-soft radial atmospheric halo behind the constellation center — zero boxy edge! */
.atlas-atmosphere {
  position: absolute;
  inset: -12px -18px;
  pointer-events: none;
  border-radius: 50%;
  background: radial-gradient(ellipse 68% 64% at 50% 50%, rgba(246, 244, 236, 0.34) 0%, rgba(246, 244, 236, 0.12) 48%, transparent 76%);
}
.home-star-atlas[data-dark='1'] .atlas-atmosphere,
.home-star-atlas[data-style='grace-archive'] .atlas-atmosphere,
.home-star-atlas[data-style='pixel-voyage'] .atlas-atmosphere {
  background: radial-gradient(ellipse 68% 64% at 50% 50%, rgba(6, 10, 16, 0.44) 0%, rgba(6, 10, 16, 0.18) 50%, transparent 78%);
}

.atlas-canvas {
  position: relative;
  z-index: 1;
  display: block;
  width: 100%;
  height: 100%;
  background: transparent;
}

.atlas-float-tools {
  position: absolute;
  right: 8px;
  bottom: 8px;
  z-index: 3;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px;
  border-radius: 999px;
  border: 1px solid color-mix(in srgb, var(--vp-c-divider) 65%, transparent);
  background: color-mix(in srgb, var(--vp-c-bg) 62%, transparent);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
}
.atlas-float-tools button {
  min-width: 28px;
  height: 26px;
  padding: 0 8px;
  border: 0;
  border-radius: 999px;
  background: transparent;
  color: var(--vp-c-text-1);
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  transition: color 140ms ease, background-color 140ms ease;
}
.atlas-float-tools button:hover {
  color: var(--vp-c-brand-1);
  background: color-mix(in srgb, var(--vp-c-brand-1) 14%, transparent);
}

.atlas-float-card {
  position: absolute;
  left: 8px;
  bottom: 8px;
  z-index: 4;
  display: flex;
  align-items: center;
  gap: 12px;
  max-width: min(420px, calc(100% - 140px));
  padding: 8px 10px 8px 14px;
  border-radius: 14px;
  border: 1px solid color-mix(in srgb, var(--vp-c-brand-1) 36%, var(--vp-c-divider));
  background: color-mix(in srgb, var(--vp-c-bg) 82%, transparent);
  backdrop-filter: blur(14px);
  -webkit-backdrop-filter: blur(14px);
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.18);
}
.atlas-card-copy { min-width: 0; }
.atlas-card-copy small {
  display: block;
  font-size: 11px;
  color: var(--vp-c-brand-1);
  line-height: 1.3;
}
.atlas-card-copy strong {
  display: block;
  font-size: 13.5px;
  font-weight: 600;
  color: var(--vp-c-text-1);
  line-height: 1.35;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.atlas-card-go {
  flex: none;
  padding: 6px 11px;
  border-radius: 999px;
  border: 1px solid color-mix(in srgb, var(--vp-c-brand-1) 46%, transparent);
  background: color-mix(in srgb, var(--vp-c-brand-1) 14%, transparent);
  color: var(--vp-c-brand-1);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
  transition: background-color 140ms ease;
}
.atlas-card-go:hover {
  background: color-mix(in srgb, var(--vp-c-brand-1) 24%, transparent);
}

.atlas-card-fade-enter-active,
.atlas-card-fade-leave-active {
  transition: opacity 160ms ease, transform 180ms ease;
}
.atlas-card-fade-enter-from,
.atlas-card-fade-leave-to {
  opacity: 0;
  transform: translateY(6px);
}

@media (max-width: 720px) {
  .home-star-atlas { height: clamp(300px, 44vh, 400px); }
  .atlas-float-card { max-width: calc(100% - 16px); bottom: 44px; }
}
</style>
