<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useData, useRouter, withBase } from 'vitepress'
import { data, type GraphNode } from '../data/knowledge-graph.data'
import type { ContentEntry } from '../content-catalog'
import { useVisualStyle } from '../theme/visual-styles'
import { useHomeModeControls } from '../theme/immersive-home'
import { createGalaxyAtlasEngine, type GalaxyAtlasEngine } from './atlas/galaxy-engine'

const props = defineProps<{ pages: ContentEntry[] }>()
const emit = defineEmits<{
  tag: [value: string]
  section: [value: string]
  expand: []
}>()

const router = useRouter()
const { isDark } = useData()
const visualStyle = useVisualStyle()
const homeMode = useHomeModeControls()
const atlasPaused = computed(() => homeMode?.mode.value === 'immersive')
const kinds = { section: '知识星团', tag: '主题', article: '文章星辰' }

const canvas = ref<HTMLCanvasElement>()
const hovered = ref('')
const selected = ref('')
let engine: GalaxyAtlasEngine | undefined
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

const activeArticles = computed(() => {
  const node = active.value
  if (!node || node.kind !== 'section') return []
  const linked = graph.value.neighbors.get(node.id)
  if (!linked) return []
  const list: GraphNode[] = []
  for (const id of linked) {
    const target = graph.value.byId.get(id)
    if (target?.kind === 'article') list.push(target)
  }
  return list.slice(0, 5)
})

const activeParentSection = computed(() => {
  const node = active.value
  if (!node || node.kind !== 'article') return ''
  const linked = graph.value.neighbors.get(node.id)
  if (!linked) return ''
  for (const id of linked) {
    const target = graph.value.byId.get(id)
    if (target?.kind === 'section') return target.label
  }
  return ''
})

function onHover(id: string) {
  clearTimeout(hoverTimer)
  if (id) hovered.value = id
  else hoverTimer = setTimeout(() => { if (!cardHeld) hovered.value = '' }, 380)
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
}

function syncPalette() {
  engine?.setPalette(visualStyle.value.id, isDark.value)
}

onMounted(() => {
  if (!canvas.value) return
  engine = createGalaxyAtlasEngine({
    canvas: canvas.value,
    nodes: graph.value.nodes,
    links: graph.value.links,
    onHover,
    onSelect,
  })
  syncPalette()
  engine.setQuietLabels(true)
  engine.setPaused(atlasPaused.value)
})

onBeforeUnmount(() => {
  clearTimeout(hoverTimer)
  engine?.dispose()
  engine = undefined
})

watch(atlasPaused, value => engine?.setPaused(value))
watch([() => visualStyle.value.id, isDark], syncPalette)
watch(active, node => engine?.setActive(node?.id || ''))
watch(graph, value => engine?.setGraph(value.nodes, value.links))
</script>

<template>
  <div class="home-star-atlas" :data-style="visualStyle.id" :data-dark="isDark ? '1' : '0'">
    <div class="galaxy-aero-frame">
      <canvas ref="canvas" class="atlas-canvas" aria-label="交互式 3D 旋臂知识星图，拖拽旋转视角，悬停查看星团关联，点击打开内容" />

      <div class="atlas-whisper" :class="{ 'is-hidden': !!active }" aria-hidden="true">
        移入探索星团 · 拖拽旋转星穹
      </div>

      <!-- Subtle floating zoom & reset controls at bottom-right -->
      <div class="atlas-float-tools" role="group" aria-label="星图缩放与视角控制">
        <button type="button" aria-label="缩小星图" title="缩小" @click="engine?.zoom(1 / 1.28)">−</button>
        <button type="button" aria-label="放大星图" title="放大" @click="engine?.zoom(1.28)">+</button>
        <button type="button" aria-label="复位星图视角" title="复位视角" @click="selected = ''; hovered = ''; engine?.fit()">复位</button>
      </div>

      <!-- Appears ONLY when a star cluster or article is hovered or tapped -->
      <transition name="atlas-card-fade">
        <div
          v-if="active"
          class="atlas-float-card"
          @mouseenter="cardHeld = true; clearTimeout(hoverTimer)"
          @mouseleave="cardHeld = false; onHover('')"
        >
          <div class="atlas-card-head">
            <div class="atlas-card-copy">
              <small v-if="active.kind === 'article' && activeParentSection">
                {{ kinds[active.kind] }} · 所属「{{ activeParentSection }}」
              </small>
              <small v-else>{{ kinds[active.kind] }} · {{ degree }} 个关联</small>
              <strong>{{ active.label }}</strong>
            </div>
            <button type="button" class="atlas-card-go" @click="openNode(active)">
              {{ active.kind === 'article' ? '前往阅读 →' : active.kind === 'tag' ? '按主题看 →' : '进入栏目 →' }}
            </button>
          </div>
          <div v-if="activeArticles.length" class="atlas-card-articles">
            <a
              v-for="art in activeArticles"
              :key="art.id"
              :href="withBase(art.value)"
              class="atlas-article-chip"
            >{{ art.label }}</a>
          </div>
        </div>
      </transition>
    </div>
  </div>
</template>

<style scoped>
.home-star-atlas {
  position: relative;
  width: 100%;
  height: clamp(410px, 58vh, 560px);
  user-select: none;
}

/* Theme-tinted translucent Aero rounded glass container (backdrop-filter isolated on ::before so canvas repaints never invalidate it) */
.galaxy-aero-frame {
  --galaxy-frame-bg: linear-gradient(148deg, rgba(14, 40, 49, 0.78) 0%, rgba(10, 28, 36, 0.84) 52%, rgba(20, 48, 56, 0.76) 100%);
  position: relative;
  width: 100%;
  height: 100%;
  border-radius: var(--ui-radius-panel, 20px);
  overflow: hidden;
  border: 1px solid rgba(164, 220, 224, 0.28);
  background: transparent;
  box-shadow: inset 0 1px 0 rgba(218, 248, 250, 0.22), 0 22px 54px rgba(4, 16, 22, 0.34);
  transition: border-color 380ms ease, box-shadow 380ms ease;
}

.galaxy-aero-frame::before {
  content: '';
  position: absolute;
  inset: 0;
  z-index: 0;
  pointer-events: none;
  border-radius: inherit;
  background: var(--galaxy-frame-bg);
  backdrop-filter: var(--ui-aero-blur, blur(22px) saturate(140%));
  -webkit-backdrop-filter: var(--ui-aero-blur, blur(22px) saturate(140%));
  transition: background 380ms ease;
}

/* Specular glass sheen + subtle cosmic edge vignette */
.galaxy-aero-frame::after {
  content: '';
  position: absolute;
  inset: 0;
  z-index: 2;
  pointer-events: none;
  border-radius: inherit;
  background:
    linear-gradient(135deg, rgba(255, 255, 255, 0.14) 0%, rgba(255, 255, 255, 0.03) 26%, transparent 52%, rgba(255, 255, 255, 0.04) 100%),
    radial-gradient(ellipse 88% 82% at 50% 50%, transparent 58%, rgba(0, 0, 0, 0.32) 100%);
}

/* Fractal · Bismuth Abyss (Day & Night) */
.home-star-atlas[data-style='paper-coast'][data-dark='0'] .galaxy-aero-frame {
  --galaxy-frame-bg: linear-gradient(148deg, rgba(16, 20, 40, 0.80) 0%, rgba(12, 16, 32, 0.85) 52%, rgba(28, 22, 46, 0.78) 100%);
  border-color: rgba(88, 124, 168, 0.38);
  box-shadow: inset 0 1px 0 rgba(226, 242, 255, 0.28), 0 20px 48px rgba(18, 22, 48, 0.22);
}
.home-star-atlas[data-style='paper-coast'][data-dark='1'] .galaxy-aero-frame {
  --galaxy-frame-bg: linear-gradient(148deg, rgba(10, 9, 22, 0.82) 0%, rgba(7, 6, 16, 0.88) 52%, rgba(18, 14, 32, 0.80) 100%);
  border-color: rgba(114, 230, 236, 0.28);
  box-shadow: inset 0 1px 0 rgba(196, 246, 252, 0.22), 0 24px 60px rgba(3, 2, 12, 0.58);
}

/* Grace Archive · Elden Ring (Day & Night) */
.home-star-atlas[data-style='grace-archive'][data-dark='0'] .galaxy-aero-frame {
  --galaxy-frame-bg: linear-gradient(148deg, rgba(22, 27, 42, 0.78) 0%, rgba(16, 20, 32, 0.82) 52%, rgba(36, 30, 22, 0.76) 100%);
  border-color: rgba(224, 196, 132, 0.40);
  box-shadow: inset 0 1px 0 rgba(255, 244, 212, 0.28), 0 22px 52px rgba(34, 28, 16, 0.28);
}
.home-star-atlas[data-style='grace-archive'][data-dark='1'] .galaxy-aero-frame {
  --galaxy-frame-bg: linear-gradient(148deg, rgba(10, 15, 28, 0.78) 0%, rgba(7, 10, 19, 0.84) 50%, rgba(22, 18, 16, 0.76) 100%);
  border-color: rgba(230, 204, 146, 0.28);
  box-shadow: inset 0 1px 0 rgba(250, 232, 184, 0.22), 0 26px 64px rgba(2, 4, 10, 0.62);
}

/* Pixel Voyage · Monster Hunter (Day & Night) */
.home-star-atlas[data-style='pixel-voyage'][data-dark='0'] .galaxy-aero-frame {
  --galaxy-frame-bg: linear-gradient(148deg, rgba(16, 28, 46, 0.80) 0%, rgba(12, 20, 34, 0.84) 52%, rgba(28, 24, 30, 0.78) 100%);
  border-color: rgba(170, 214, 248, 0.36);
  box-shadow: inset 0 1px 0 rgba(230, 246, 255, 0.26), 0 22px 52px rgba(14, 30, 52, 0.30);
}
.home-star-atlas[data-style='pixel-voyage'][data-dark='1'] .galaxy-aero-frame {
  --galaxy-frame-bg: linear-gradient(148deg, rgba(22, 13, 18, 0.80) 0%, rgba(12, 10, 16, 0.86) 52%, rgba(30, 16, 15, 0.78) 100%);
  border-color: rgba(238, 184, 122, 0.26);
  box-shadow: inset 0 1px 0 rgba(255, 218, 174, 0.18), 0 26px 64px rgba(6, 3, 5, 0.64);
}

/* Along the Way · Cinema (Day & Night) */
.home-star-atlas[data-style='along-the-way'][data-dark='0'] .galaxy-aero-frame {
  --galaxy-frame-bg: linear-gradient(148deg, rgba(24, 32, 30, 0.78) 0%, rgba(18, 23, 22, 0.83) 52%, rgba(36, 29, 24, 0.76) 100%);
  border-color: rgba(218, 206, 182, 0.36);
  box-shadow: inset 0 1px 0 rgba(248, 244, 232, 0.24), 0 20px 46px rgba(32, 38, 32, 0.24);
}
.home-star-atlas[data-style='along-the-way'][data-dark='1'] .galaxy-aero-frame {
  --galaxy-frame-bg: linear-gradient(148deg, rgba(20, 24, 22, 0.80) 0%, rgba(14, 17, 16, 0.85) 52%, rgba(28, 22, 18, 0.78) 100%);
  border-color: rgba(216, 202, 174, 0.24);
  box-shadow: inset 0 1px 0 rgba(244, 236, 216, 0.18), 0 24px 60px rgba(6, 8, 6, 0.60);
}

.atlas-canvas {
  position: relative;
  z-index: 1;
  display: block;
  width: 100%;
  height: 100%;
  background: transparent;
  contain: layout paint;
}

.atlas-whisper {
  position: absolute;
  left: 16px;
  bottom: 14px;
  z-index: 3;
  pointer-events: none;
  font-size: 11.5px;
  letter-spacing: 0.06em;
  color: rgba(238, 242, 246, 0.56);
  transition: opacity 280ms ease;
}
.atlas-whisper.is-hidden {
  opacity: 0;
}

.atlas-float-tools {
  position: absolute;
  right: 12px;
  bottom: 12px;
  z-index: 3;
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 3px;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.16);
  background: rgba(8, 13, 22, 0.56);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
}
.atlas-float-tools button {
  min-width: 28px;
  height: 26px;
  padding: 0 9px;
  border: 0;
  border-radius: 999px;
  background: transparent;
  color: rgba(240, 244, 248, 0.84);
  font-size: 12.5px;
  font-weight: 500;
  cursor: pointer;
  transition: color 140ms ease, background-color 140ms ease;
}
.atlas-float-tools button:hover {
  color: #fff;
  background: rgba(255, 255, 255, 0.14);
}

.atlas-float-card {
  position: absolute;
  left: 14px;
  bottom: 14px;
  z-index: 4;
  display: flex;
  flex-direction: column;
  gap: 9px;
  max-width: min(410px, calc(100% - 148px));
  padding: 11px 14px;
  border-radius: 16px;
  border: 1px solid rgba(255, 255, 255, 0.18);
  background: rgba(10, 15, 25, 0.78);
  backdrop-filter: blur(18px);
  -webkit-backdrop-filter: blur(18px);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.14), 0 14px 36px rgba(0, 0, 0, 0.36);
}
.atlas-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.atlas-card-copy {
  min-width: 0;
}
.atlas-card-copy small {
  display: block;
  font-size: 11px;
  color: rgba(226, 214, 184, 0.82);
  line-height: 1.35;
}
.atlas-card-copy strong {
  display: block;
  font-family: 'Seagull Academic Serif', 'Noto Serif SC', Georgia, serif;
  font-size: 14.5px;
  font-weight: 600;
  color: #f6f3eb;
  line-height: 1.35;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.atlas-card-go {
  flex: none;
  padding: 5px 11px;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.24);
  background: rgba(255, 255, 255, 0.10);
  color: #f7f4ec;
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  white-space: nowrap;
  transition: background-color 140ms ease, border-color 140ms ease;
}
.atlas-card-go:hover {
  background: rgba(255, 255, 255, 0.20);
  border-color: rgba(255, 255, 255, 0.42);
}

.atlas-card-articles {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  padding-top: 8px;
  border-top: 1px solid rgba(255, 255, 255, 0.10);
}
.atlas-article-chip {
  display: inline-block;
  max-width: 175px;
  padding: 2px 9px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.09);
  color: rgba(242, 244, 248, 0.88);
  font-size: 11.5px;
  line-height: 1.5;
  text-decoration: none;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  transition: background-color 140ms ease, color 140ms ease;
}
.atlas-article-chip:hover {
  background: rgba(255, 255, 255, 0.20);
  color: #fff;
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
  .home-star-atlas { height: clamp(320px, 46vh, 420px); }
  .atlas-float-card { max-width: calc(100% - 24px); bottom: 48px; left: 12px; }
  .atlas-whisper { display: none; }
}
</style>
