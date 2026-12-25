<script setup lang="ts">
import { computed, inject, onMounted, onUnmounted, ref, watch } from 'vue'
import { useData, withBase } from 'vitepress'
import sections from '../sections.json'
import {
  immersiveScenes,
  resolvedSceneFocal,
  resolvedSceneImage,
  resolvedSceneVideo,
  useHomeModeControls,
  type ImmersiveScene,
} from '../theme/immersive-home'
import {
  themeImagePath,
  useVisualStyle,
  visualStyleControlsKey,
  visualStyles,
  type VisualStyleId,
} from '../theme/visual-styles'
import { changeAppearance, setStainOrigin, warmAppearancePicture } from '../theme/appearance-motion'
import { pigmentFor } from '../theme/pigment'
import { isSoftwareRenderer } from '../theme/render-capability'
import { graceCharacterFor, portraitPath } from './grace-characters'
import { ImmersiveStageEngine } from './immersive/immersive-engine'
import FractalCanvas from './immersive/FractalCanvas.vue'
import SectionArtwork from './SectionArtwork.vue'

const { isDark, frontmatter } = useData()
const style = useVisualStyle()
const styleControls = inject(visualStyleControlsKey)
const homeMode = useHomeModeControls()

const glCanvas = ref<HTMLCanvasElement>()
const fxCanvas = ref<HTMLCanvasElement>()
const fractalStage = ref<InstanceType<typeof FractalCanvas>>()
const drawerOpen = ref(false)
const styleMenuOpen = ref(false)
const hoveredScene = ref<ImmersiveScene | null>(null)
const hoveredTool = ref('')
const hoveredOrb = ref<VisualStyleId | null>(null)
const fractalReady = ref(false)
const fractalMag = ref('× 1.00')
const fractalMoved = ref(false)

let engine: ImmersiveStageEngine | undefined
let mounted = false

const styleId = computed(() => style.value.id as VisualStyleId)
const isFractalStyle = computed(() => styleId.value === 'paper-coast')
// Pigment scenes are flat CSS colour fields: no canvas, image or engine frame.
const isPigmentStyle = computed(() => styleId.value === 'pigment')
const activePigment = computed(() => pigmentFor(activeScene.value.id))
const usesEngine = computed(() => !isFractalStyle.value && !isPigmentStyle.value)
const scenes = computed(() => immersiveScenes[styleId.value] || immersiveScenes['paper-coast'])
const activeScene = computed<ImmersiveScene>(() => {
  if (homeMode) return homeMode.activeSceneFor(styleId.value)
  return scenes.value[0]
})

const effectiveTone = computed<'light' | 'dark'>(() => {
  if (activeScene.value.tone === 'auto') return isDark.value ? 'dark' : 'light'
  return activeScene.value.tone
})

const activeImageUrl = computed(() => {
  const path = resolvedSceneImage(activeScene.value, isDark.value)
  return path ? withBase(path) : undefined
})

const activeVideo = computed(() => {
  const v = resolvedSceneVideo(activeScene.value, isDark.value)
  return {
    webm: v.webm ? withBase(v.webm) : undefined,
    mp4: v.mp4 ? withBase(v.mp4) : undefined,
  }
})

const shownCaptionScene = computed(() => hoveredScene.value || activeScene.value)
const sceneTitle = computed(() => (isDark.value && shownCaptionScene.value.titleDark) || shownCaptionScene.value.title)
const sceneSubtitle = computed(() => (isDark.value && shownCaptionScene.value.subtitleDark) || shownCaptionScene.value.subtitle)
const directoryLabel = computed(() => style.value.collectionTitle || '栏目索引')

// Vivid, unmistakable medallion artwork for each circular style orb (never dark empty boxes!)
const styleOrbList = computed(() => {
  const ids: VisualStyleId[] = ['paper-coast', 'pixel-voyage', 'along-the-way', 'grace-archive', 'pigment']
  // Quarter-circle orbital fan fanning cleanly down-left from the top-right trigger orb
  const angles = [180, 157.5, 135, 112.5, 90]
  return ids.map((id, idx) => {
    const info = visualStyles[id]
    const rad = (angles[idx] * Math.PI) / 180
    let thumb = ''
    let fit: 'cover' | 'contain' = 'cover'
    let bg = '#15181c'
    if (id === 'paper-coast') {
      thumb = withBase(themeImagePath('/images/fractal/fractal-orb.webp'))
      bg = '#100e1c'
    } else if (id === 'pixel-voyage') {
      thumb = withBase(themeImagePath('/images/monster-hunter/immersive/fatalis-schrade.webp'))
      bg = '#1b0d0e'
    } else if (id === 'along-the-way') {
      thumb = withBase(themeImagePath('/images/along-way/train-rest.webp'))
      bg = '#242219'
    } else if (id === 'pigment') {
      thumb = withBase(themeImagePath('/images/pigment/orb.svg'))
      bg = '#14110d'
    } else {
      thumb = withBase(themeImagePath('/images/grace-archive/immersive/scadutree-2k.webp'))
      bg = '#1c1810'
    }
    return {
      id,
      name: info.name,
      description: info.description,
      thumb,
      fit,
      bg,
      pixelated: false,
      dx: Math.cos(rad),
      dy: Math.sin(rad),
      delay: `${idx * 42}ms`,
    }
  })
})

const activeOrbThumb = computed(() => styleOrbList.value.find(o => o.id === styleId.value) || styleOrbList.value[0])

function ensureEngine() {
  if (!mounted || !usesEngine.value || engine || !glCanvas.value || !fxCanvas.value) return
  engine = new ImmersiveStageEngine(glCanvas.value, fxCanvas.value, {
    marikaUrl: withBase(themeImagePath('/images/grace-archive/reading-figures/marika-gold.webp')),
    ranniUrl: withBase(themeImagePath('/images/grace-archive/reading-figures/ranni-moon.webp')),
    fatalisUrl: withBase(themeImagePath('/images/monster-hunter/immersive/fatalis-cutout.webp')),
    zinogreUrl: withBase(themeImagePath('/images/monster-hunter/immersive/zinogre-cutout.webp')),
  })
}

function syncEngine() {
  if (usesEngine.value) ensureEngine()
  if (!engine) return
  if (!usesEngine.value) {
    engine.setPaused(true)
    return
  }
  fractalReady.value = false
  engine.setPaused(false)
  engine.setScene(activeScene.value, activeImageUrl.value, isDark.value, activeVideo.value)
}

function onFractalTelemetry(payload: { magnification: string; moved: boolean }) {
  fractalMag.value = payload.magnification
  fractalMoved.value = payload.moved
}

function enterStandardHome() {
  if (!homeMode) return
  drawerOpen.value = false
  styleMenuOpen.value = false
  changeAppearance(
    style.value.iconSet,
    () => homeMode.setMode('standard'),
    isDark.value ? 'moonlight' : 'blessing',
  )
}

function toggleDaylight() {
  warmAppearancePicture(style.value, !isDark.value)
  changeAppearance(
    style.value.iconSet,
    () => { isDark.value = !isDark.value },
    isDark.value ? 'blessing' : 'moonlight',
  )
}

function chooseStyle(id: VisualStyleId) {
  styleMenuOpen.value = false
  hoveredOrb.value = null
  if (!styleControls || id === styleControls.selected.value) return
  warmAppearancePicture(visualStyles[id], isDark.value)
  changeAppearance(visualStyles[id].iconSet, () => styleControls.select(id))
}

function chooseScene(id: string, origin?: { x: number; y: number } | Event) {
  if (!homeMode) return
  if (!isPigmentStyle.value) {
    homeMode.selectScene(styleId.value, id)
    return
  }
  if (id === activeScene.value.id) return
  // A new pigment stains outward from the swatch (or the point) that chose it.
  let point: { x: number; y: number } | undefined
  if (origin instanceof Event) {
    const box = (origin.currentTarget as HTMLElement | null)?.getBoundingClientRect()
    if (box) point = { x: box.left + box.width / 2, y: box.top + box.height / 2 }
  } else {
    point = origin
  }
  setStainOrigin(point?.x, point?.y)
  changeAppearance('pigment', () => homeMode.selectScene(styleId.value, id))
}

function nextScene(origin?: { x: number; y: number }) {
  if (isPigmentStyle.value) {
    stepScene(1, origin)
    return
  }
  homeMode?.cycleScene(styleId.value)
}

function stepScene(delta: number, origin?: { x: number; y: number }) {
  const list = scenes.value
  if (list.length <= 1) return
  const idx = list.findIndex(item => item.id === activeScene.value.id)
  const next = list[(idx + delta + list.length) % list.length]
  if (next) chooseScene(next.id, origin)
}

let touchSwipeStart: { x: number; y: number } | null = null

function openSearch(event: MouseEvent) {
  closePopovers()
  window.dispatchEvent(new CustomEvent('seagull-search', { detail: event.currentTarget }))
}

function openGraph() {
  closePopovers()
  window.dispatchEvent(new Event('seagull-graph'))
}

function toggleDrawer() {
  styleMenuOpen.value = false
  drawerOpen.value = !drawerOpen.value
}

function closePopovers() {
  styleMenuOpen.value = false
  hoveredOrb.value = null
}

function onStagePointerMove(event: PointerEvent) {
  if (isFractalStyle.value) {
    fractalStage.value?.onPointerMove(event)
    return
  }
  engine?.setPointer(event.clientX, event.clientY)
}

function onStagePointerDown(event: PointerEvent) {
  const target = event.target as HTMLElement | null
  if (target?.closest('button, a, .im-compass, .im-gallery, .im-caption')) {
    touchSwipeStart = null
    return
  }
  closePopovers()
  if (isPigmentStyle.value) {
    // Click or tap on the bare field: next pigment. A horizontal swipe steps.
    touchSwipeStart = { x: event.clientX, y: event.clientY }
    return
  }
  if (isFractalStyle.value) {
    touchSwipeStart = null
    try {
      ;(event.currentTarget as HTMLElement | null)?.setPointerCapture(event.pointerId)
    } catch { /* Ignore capture failures on synthetic events. */ }
    fractalStage.value?.onPointerDown(event)
    return
  }
  if (event.pointerType === 'touch') {
    touchSwipeStart = { x: event.clientX, y: event.clientY }
  } else {
    touchSwipeStart = null
    engine?.triggerPulse(event.clientX, event.clientY)
  }
}

function onStagePointerUp(event: PointerEvent) {
  if (isFractalStyle.value) {
    fractalStage.value?.onPointerUp(event)
    return
  }
  if (isPigmentStyle.value) {
    if (!touchSwipeStart) return
    const dx = event.clientX - touchSwipeStart.x
    const dy = event.clientY - touchSwipeStart.y
    touchSwipeStart = null
    if (event.type === 'pointercancel') return
    const point = { x: event.clientX, y: event.clientY }
    if (Math.abs(dx) >= 44 && Math.abs(dx) > Math.abs(dy) * 1.35) stepScene(dx < 0 ? 1 : -1, point)
    else if (Math.hypot(dx, dy) < 14) nextScene(point)
    return
  }
  if (!touchSwipeStart || event.pointerType !== 'touch') return
  const dx = event.clientX - touchSwipeStart.x
  const dy = event.clientY - touchSwipeStart.y
  touchSwipeStart = null
  if (Math.abs(dx) >= 44 && Math.abs(dx) > Math.abs(dy) * 1.35) {
    stepScene(dx < 0 ? 1 : -1)
  } else if (Math.hypot(dx, dy) < 14) {
    engine?.triggerPulse(event.clientX, event.clientY)
  }
}

function onStageWheel(event: WheelEvent) {
  if (!isFractalStyle.value) return
  const target = event.target as HTMLElement | null
  if (target?.closest('.im-gallery, .im-compass')) return
  fractalStage.value?.onWheel(event)
}

function onKeydown(event: KeyboardEvent) {
  if ((event.target as HTMLElement | null)?.matches('input, textarea')) return
  if (event.key === 'Escape') {
    if (drawerOpen.value) drawerOpen.value = false
    else closePopovers()
  } else if (event.key === ']' && !drawerOpen.value) {
    nextScene()
  } else if (isFractalStyle.value && (event.key === 'r' || event.key === 'R') && !drawerOpen.value) {
    fractalStage.value?.resetView()
  }
}

function sectionPreviewSrc(sectionId: string): string | undefined {
  if (style.value.iconSet === 'grace') {
    const ch = graceCharacterFor(sectionId)
    return ch ? withBase(portraitPath(ch)) : undefined
  }
  if (style.value.iconSet === 'pixel') {
    const icon = style.value.icons?.[sectionId]
    return icon ? withBase(icon) : undefined
  }
  if (style.value.iconSet === 'cinema') {
    const photo = style.value.sectionPhotos?.[sectionId]
    if (!photo) return undefined
    return withBase(isDark.value && photo.night ? photo.night : photo.src)
  }
  return undefined
}

function warmSiblingScenes() {
  if (!usesEngine.value || isSoftwareRenderer()) return
  ensureEngine()
  if (!engine) return
  const urls = scenes.value
    .map(item => resolvedSceneImage(item, isDark.value))
    .filter((u): u is string => Boolean(u))
    .map(u => withBase(u))
  engine.preloadImages(urls)
}

watch([activeScene, activeImageUrl, isDark], syncEngine)
watch([styleId, isDark], warmSiblingScenes)

onMounted(() => {
  mounted = true
  syncEngine()
  warmSiblingScenes()
  window.addEventListener('keydown', onKeydown)
})

onUnmounted(() => {
  window.removeEventListener('keydown', onKeydown)
  engine?.destroy()
  engine = undefined
})
</script>

<template>
  <section
    class="immersive-stage"
    :data-style="style.id"
    :data-tone="effectiveTone"
    :data-accent="(isDark && activeScene.accentDark) || activeScene.accent"
    :data-scene-kind="activeScene.kind"
    :style="{ touchAction: isFractalStyle ? 'none' : 'auto' }"
    :aria-label="`${style.name} 全画幅动态首页`"
    @pointermove="onStagePointerMove"
    @pointerdown="onStagePointerDown"
    @pointerup="onStagePointerUp"
    @pointercancel="onStagePointerUp"
    @wheel="onStageWheel"
  >
    <!-- Instant HD CSS backdrop so first frame never flashes black -->
    <div
      v-if="activeImageUrl"
      class="im-poster"
      :class="{ 'is-pixel': activeScene.pixelated, 'is-hidden': isFractalStyle && fractalReady }"
      :style="{
        backgroundImage: `url(${JSON.stringify(activeImageUrl)})`,
        backgroundPosition: `${resolvedSceneFocal(activeScene, isDark)[0] * 100}% ${resolvedSceneFocal(activeScene, isDark)[1] * 100}%`,
      }"
      aria-hidden="true"
    />

    <!-- Live Fractal FBO Engine or WebGL2/Canvas2D physical layers -->
    <FractalCanvas
      v-if="isFractalStyle"
      ref="fractalStage"
      class="im-fractal"
      :fractal-id="activeScene.fractalId || 'mandelbrot'"
      :is-dark="isDark"
      :wheel-zoom="true"
      @ready="fractalReady = true"
      @telemetry="onFractalTelemetry"
    />
    <!-- Pigment: the scene is the pure historical colour, painted by CSS -->
    <div v-if="isPigmentStyle" class="im-pigment-field pigment-field" aria-hidden="true" />
    <canvas v-show="usesEngine" ref="glCanvas" class="im-gl" aria-hidden="true" />
    <canvas v-show="usesEngine" ref="fxCanvas" class="im-fx" aria-hidden="true" />
    <div class="im-scrim" aria-hidden="true" />

    <!-- Top-Left Whisper Brand (bare logo mark, name floats on hover) -->
    <div class="im-brand" :title="style.name">
      <img :src="withBase(style.assets.logo)" alt="" width="28" height="28" />
      <span>{{ style.name }}</span>
    </div>

    <!-- Top-Right Free-Floating Sculptural Orbs + Radial Style Compass (ZERO boxy frames!) -->
    <div class="im-orb-dock" role="toolbar" aria-label="沉浸首页快捷控制" @mouseleave="hoveredTool = ''" @pointerleave="hoveredTool = ''">
      <!-- Radial Style Compass -->
      <div class="im-compass" :class="{ 'is-open': styleMenuOpen }">
        <!-- Faint orbital constellation arc when bloomed -->
        <svg class="im-orbit-arc" viewBox="0 0 220 220" aria-hidden="true">
          <circle cx="196" cy="24" r="138" fill="none" stroke="currentColor" stroke-width="0.9" stroke-dasharray="3 6" />
        </svg>

        <!-- 4 Circular Art Orbs fanning along a quarter-circle arc -->
        <button
          v-for="(orb, idx) in styleOrbList"
          :key="orb.id"
          type="button"
          class="im-style-orb"
          :class="{ 'is-active': orb.id === styleId, 'is-bottom': idx === styleOrbList.length - 1 }"
          :style="{
            '--dx': orb.dx,
            '--dy': orb.dy,
            '--delay': orb.delay,
            '--orb-bg': orb.bg,
          }"
          :tabindex="styleMenuOpen ? 0 : -1"
          :aria-hidden="!styleMenuOpen"
          :aria-label="`切换到${orb.name}风格：${orb.description}`"
          :aria-current="orb.id === styleId ? 'true' : undefined"
          @pointerenter="(e) => { if (e.pointerType === 'mouse') hoveredOrb = orb.id }"
          @pointerleave="hoveredOrb = null"
          @focus="hoveredOrb = orb.id"
          @blur="hoveredOrb = null"
          @click="chooseStyle(orb.id)"
        >
          <span class="im-orb-lens">
            <img :src="orb.thumb" alt="" :class="{ 'is-contain': orb.fit === 'contain', 'is-pixel': orb.pixelated }" />
          </span>
          <span class="im-orb-tag" :class="{ 'is-shown': hoveredOrb === orb.id || (styleMenuOpen && orb.id === styleId && !hoveredOrb) }">
            <strong>{{ orb.name }}</strong>
          </span>
        </button>

        <!-- Trigger Medallion showing current style art inside a luminous ring -->
        <button
          type="button"
          class="im-orb-btn im-compass-trigger"
          :class="{ 'is-open': styleMenuOpen }"
          :aria-expanded="styleMenuOpen"
          aria-haspopup="menu"
          :aria-label="`展开风格星环（当前：${style.name}）`"
          @mouseenter="hoveredTool = styleMenuOpen ? '' : style.name"
          @pointerenter="hoveredTool = styleMenuOpen ? '' : style.name"
          @focus="hoveredTool = style.name"
          @blur="hoveredTool = ''"
          @click="styleMenuOpen = !styleMenuOpen; hoveredTool = ''"
        >
          <span class="im-trigger-preview" :style="{ background: activeOrbThumb.bg }">
            <img :src="activeOrbThumb.thumb" alt="" :class="{ 'is-contain': activeOrbThumb.fit === 'contain', 'is-pixel': activeOrbThumb.pixelated }" />
          </span>
          <span class="im-trigger-orbit" aria-hidden="true" />
        </button>
      </div>

      <!-- Day / Night Celestial Orb -->
      <button
        type="button"
        class="im-orb-btn im-celestial-btn"
        :class="{ 'is-night': isDark }"
        :aria-label="isDark ? '切换到浅色模式' : '切换到深色模式'"
        @mouseenter="hoveredTool = isDark ? '日间' : '夜间'"
        @pointerenter="hoveredTool = isDark ? '日间' : '夜间'"
        @focus="hoveredTool = isDark ? '日间' : '夜间'"
        @blur="hoveredTool = ''"
        @click="toggleDaylight"
      >
        <svg v-if="isDark" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/></svg>
        <svg v-else viewBox="0 0 24 24" aria-hidden="true"><path d="M20.8 13A9 9 0 0 1 11 3.2 9 9 0 1 0 20.8 13Z"/></svg>
      </button>

      <!-- Standard Homepage Orb -->
      <button
        type="button"
        class="im-orb-btn"
        aria-label="切换为标准内容首页"
        @mouseenter="hoveredTool = '标准首页'"
        @pointerenter="hoveredTool = '标准首页'"
        @focus="hoveredTool = '标准首页'"
        @blur="hoveredTool = ''"
        @click="enterStandardHome"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6.5C3 5.7 3.7 5 4.5 5H10c1.1 0 2 .9 2 2v12c0-.8-.7-1.5-1.5-1.5H4.5C3.7 17.5 3 16.8 3 16V6.5Z"/><path d="M21 6.5c0-.8-.7-1.5-1.5-1.5H14c-1.1 0-2 .9-2 2v12c0-.8.7-1.5 1.5-1.5h6c.8 0 1.5-.7 1.5-1.5V6.5Z"/></svg>
      </button>

      <!-- Frameless Whisper Tooltip beneath floating orbs -->
      <span v-if="hoveredTool && !styleMenuOpen" class="im-orb-whisper" aria-hidden="true">{{ hoveredTool }}</span>
    </div>

    <!-- Minimal Editorial Core Entry Overlay -->
    <div class="im-foreground">
      <div class="im-entry-cluster">
        <div class="im-wordmark-group">
          <h1 v-if="style.iconSet === 'cinema'" class="im-wordmark is-cinema">Seagull</h1>
          <h1 v-else class="im-wordmark" aria-label="SEAGULL">
            <span aria-hidden="true">S<span class="wordmark-e">E</span><span class="wordmark-a">A</span>GULL</span>
          </h1>
          <p class="im-motto">{{ frontmatter.hero?.text || '自由探索、坚韧前行、始终热爱' }}</p>
          <p v-if="style.iconSet === 'cinema'" class="im-tagline" lang="en">{{ frontmatter.hero?.tagline || 'Explore Freely. Persevere. Stay Passionate.' }}</p>
        </div>

        <div class="im-rule" aria-hidden="true" />

        <nav class="im-actions" aria-label="首页快捷入口">
          <button
            type="button"
            class="im-action is-primary"
            title="进入完整主页"
            aria-label="进入完整主页"
            @pointerenter="engine?.setMenuHover(true)"
            @pointerleave="engine?.setMenuHover(false)"
            @click="enterStandardHome"
          >
            <span class="im-sigil" aria-hidden="true" />
            <span class="im-action-code">HOME</span>
            <span class="im-action-hint" aria-hidden="true">↗</span>
          </button>

          <button
            type="button"
            class="im-action"
            :title="`${directoryLabel}（${sections.length} 个栏目）`"
            :aria-label="directoryLabel"
            :aria-expanded="drawerOpen"
            @pointerenter="engine?.setMenuHover(true)"
            @pointerleave="engine?.setMenuHover(false)"
            @click="toggleDrawer"
          >
            <span class="im-sigil" aria-hidden="true" />
            <span class="im-action-code">INDEX</span>
            <span class="im-action-hint" aria-hidden="true">{{ sections.length }}</span>
          </button>

          <button
            type="button"
            class="im-action"
            title="打开全屏知识星图"
            aria-label="打开全屏知识星图"
            aria-haspopup="dialog"
            @pointerenter="engine?.setMenuHover(true, 'atlas')"
            @pointerleave="engine?.setMenuHover(false)"
            @click="openGraph"
          >
            <span class="im-sigil" aria-hidden="true" />
            <span class="im-action-code">ATLAS</span>
          </button>

          <button
            type="button"
            class="im-action"
            title="站内检索 (快捷键 /)"
            aria-label="站内检索"
            aria-haspopup="dialog"
            @pointerenter="engine?.setMenuHover(true, 'search')"
            @pointerleave="engine?.setMenuHover(false)"
            @click="openSearch"
          >
            <span class="im-sigil" aria-hidden="true" />
            <span class="im-action-code">SEARCH</span>
            <span class="im-action-hint" aria-hidden="true">/</span>
          </button>
        </nav>
      </div>
    </div>

    <!-- Pigment specimen label: what the field is, printed like a colour card -->
    <p v-if="isPigmentStyle" class="im-pigment-specimen" aria-live="polite">
      <span>No.0{{ scenes.findIndex(item => item.id === activeScene.id) + 1 }} · Pigment</span>
      <span>{{ activePigment.en }}</span><span>{{ activePigment.hex }}</span><span>{{ activePigment.year }}</span>
    </p>

    <!-- Minimal Scene Indicator Bar (Bars only at rest; frameless subtitle floats cleanly on hover) -->
    <div v-if="scenes.length > 1" class="im-caption">
      <div class="im-caption-text" :class="{ 'is-visible': Boolean(hoveredScene) || isPigmentStyle }">
        <strong>{{ sceneTitle }}</strong>
        <span>{{ sceneSubtitle }}</span>
      </div>
      <div v-if="isFractalStyle" class="im-fractal-hud">
        <span class="im-fractal-readout">{{ sceneTitle }} · {{ fractalMag }}</span>
        <button v-if="fractalMoved" type="button" class="im-fractal-reset" title="重置当前分形视角 (R)" @click="fractalStage?.resetView()">
          重置
        </button>
      </div>
      <div class="im-scene-dots" role="tablist" aria-label="切换本风格剧目" @mouseleave="hoveredScene = null" @pointerleave="hoveredScene = null">
        <button
          v-for="item in scenes"
          :key="item.id"
          type="button"
          class="im-dot"
          :class="{ 'is-active': item.id === activeScene.id }"
          :aria-label="`切换到剧目：${isDark && item.titleDark ? item.titleDark : item.title}`"
          :aria-selected="item.id === activeScene.id"
          :style="isPigmentStyle ? { '--dot': pigmentFor(item.id).hex } : undefined"
          role="tab"
          @pointerenter="(e) => { if (e.pointerType === 'mouse') hoveredScene = item }"
          @focus="hoveredScene = item"
          @blur="hoveredScene = null"
          @click="chooseScene(item.id, $event)"
        />
      </div>
    </div>

    <!-- Frameless Frosted Floating Index Gallery (Replaces boxy sidebar drawer) -->
    <div class="im-gallery" :class="{ 'is-open': drawerOpen }" :aria-hidden="!drawerOpen" @click.self="drawerOpen = false">
      <div class="im-gallery-inner" role="dialog" aria-modal="true" :aria-label="directoryLabel">
        <header class="im-gallery-head">
          <div>
            <h2>{{ directoryLabel }}</h2>
            <p>{{ sections.length }} 个专栏 · 悬停探索，点击直达</p>
          </div>
          <button type="button" class="im-orb-btn im-gallery-close" aria-label="关闭目录" @click="drawerOpen = false">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>
          </button>
        </header>

        <div class="im-gallery-grid">
          <a
            v-for="(sec, idx) in sections"
            :key="sec.id"
            class="im-gal-item"
            :style="{ '--stagger': `${idx * 24}ms` }"
            :href="withBase(`/${sec.id}/`)"
            @click="drawerOpen = false"
          >
            <span class="im-gal-orb" :class="{ 'is-pixel': style.iconSet === 'pixel' }">
              <img v-if="sectionPreviewSrc(sec.id)" :src="sectionPreviewSrc(sec.id)" alt="" loading="lazy" />
              <SectionArtwork v-else-if="style.iconSet === 'paper'" :section="sec.id" class="im-gal-fractal" />
              <span v-else>{{ String(idx + 1).padStart(2, '0') }}</span>
            </span>
            <span class="im-gal-copy">
              <strong>{{ sec.title }}</strong>
              <small>{{ sec.description }}</small>
            </span>
            <span class="im-gal-arrow" aria-hidden="true">↗</span>
          </a>

          <a
            class="im-gal-item im-gal-all"
            :style="{ '--stagger': `${sections.length * 24}ms` }"
            :href="withBase('/tags')"
            @click="drawerOpen = false"
          >
            <span class="im-gal-orb"><span>ALL</span></span>
            <span class="im-gal-copy">
              <strong>全部内容与标签筛选</strong>
              <small>按主题标签跨栏目浏览全部笔记、论文与调研</small>
            </span>
            <span class="im-gal-arrow" aria-hidden="true">↗</span>
          </a>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.immersive-stage {
  --im-serif: Georgia, 'Seagull Academic Serif', 'Songti SC', SimSun, serif;
  --im-sans: var(--vp-font-family-base, 'Segoe UI', 'PingFang SC', sans-serif);
  --im-mono: var(--vp-font-family-mono, 'Cascadia Code', Consolas, monospace);
  --im-ink: #fff8e6;
  --im-muted: rgba(238, 232, 214, 0.80);
  --im-accent: #ecd49a;
  --im-accent-soft: rgba(236, 212, 154, 0.24);
  --im-accent-line: rgba(236, 212, 154, 0.42);
  --im-panel: rgba(16, 18, 15, 0.78);
  --im-panel-edge: rgba(212, 184, 118, 0.36);
  --im-shadow: 0 2px 18px rgba(0, 0, 0, 0.72);
  --im-ease: cubic-bezier(0.16, 1, 0.3, 1);
  --im-spring: cubic-bezier(0.34, 1.46, 0.64, 1);

  position: fixed;
  inset: 0;
  z-index: 80;
  width: 100vw;
  height: 100dvh;
  overflow: hidden;
  background: #0c0e0c;
  color: var(--im-ink);
  font-family: var(--im-sans);
  user-select: none;
}

/* ===== SCENE ACCENT VARIATIONS ===== */
.immersive-stage[data-accent='ember'] {
  --im-accent: #ffb673;
  --im-accent-soft: rgba(255, 148, 66, 0.28);
  --im-accent-line: rgba(255, 174, 96, 0.50);
  --im-panel: rgba(24, 15, 11, 0.80);
  --im-panel-edge: rgba(236, 146, 78, 0.42);
}
.immersive-stage[data-accent='crimson'] {
  --im-ink: #fff4ee;
  --im-muted: rgba(246, 224, 214, 0.84);
  --im-accent: #ff9a80;
  --im-accent-soft: rgba(255, 92, 72, 0.28);
  --im-accent-line: rgba(255, 140, 116, 0.52);
  --im-panel: rgba(24, 12, 14, 0.82);
  --im-panel-edge: rgba(242, 118, 96, 0.42);
}
.immersive-stage[data-accent='astral'],
html.dark .immersive-stage[data-style='grace-archive'][data-accent='gold'] {
  --im-accent: #c5daf4;
  --im-accent-soft: rgba(146, 190, 245, 0.24);
  --im-accent-line: rgba(176, 210, 250, 0.45);
  --im-panel: rgba(11, 16, 25, 0.82);
  --im-panel-edge: rgba(148, 182, 224, 0.38);
}
.immersive-stage[data-accent='cobalt'] {
  --im-ink: #f4f8ff;
  --im-muted: rgba(222, 236, 255, 0.84);
  --im-accent: #f2c98a;
  --im-accent-soft: rgba(148, 194, 255, 0.24);
  --im-accent-line: rgba(242, 201, 138, 0.56);
  --im-panel: rgba(12, 24, 44, 0.82);
  --im-panel-edge: rgba(152, 192, 242, 0.38);
}
.immersive-stage[data-accent='warm'] {
  --im-ink: #f7f4ea;
  --im-muted: rgba(234, 230, 214, 0.82);
  --im-accent: #dfc192;
  --im-accent-soft: rgba(212, 178, 128, 0.22);
  --im-accent-line: rgba(223, 193, 146, 0.42);
  --im-panel: rgba(20, 23, 18, 0.82);
  --im-panel-edge: rgba(202, 174, 132, 0.36);
}
.immersive-stage[data-accent='teal'] {
  --im-ink: #edf6f6;
  --im-muted: rgba(206, 226, 228, 0.82);
  --im-accent: #95d3d8;
  --im-accent-soft: rgba(132, 202, 208, 0.22);
  --im-accent-line: rgba(149, 211, 216, 0.44);
  --im-panel: rgba(14, 30, 36, 0.82);
  --im-panel-edge: rgba(132, 190, 198, 0.36);
}
.immersive-stage[data-accent='fractal'] {
  --im-ink: #f4f2fc;
  --im-muted: rgba(224, 220, 240, 0.80);
  --im-accent: #72e6ec;
  --im-accent-soft: rgba(114, 230, 236, 0.22);
  --im-accent-line: rgba(114, 230, 236, 0.44);
  --im-panel: rgba(12, 11, 22, 0.80);
  --im-panel-edge: rgba(126, 212, 226, 0.34);
  --im-shadow: 0 1px 8px rgba(4, 3, 10, 0.65);
}
.immersive-stage[data-tone='light'] {
  --im-ink: #17333c;
  --im-muted: #49646d;
  --im-accent: #126b78;
  --im-accent-soft: rgba(18, 107, 120, 0.14);
  --im-accent-line: rgba(18, 107, 120, 0.44);
  --im-panel: rgba(246, 244, 236, 0.86);
  --im-panel-edge: rgba(23, 51, 60, 0.22);
  --im-shadow: 0 1px 12px rgba(249, 246, 238, 0.90);
  background: #f5f2e8;
}
.immersive-stage[data-style='paper-coast'][data-tone='light'] {
  --im-ink: #0c1020;
  --im-muted: #1b2238;
  --im-accent: #0b5868;
  --im-accent-soft: rgba(11, 88, 104, 0.16);
  --im-accent-line: rgba(11, 88, 104, 0.54);
  --im-panel: rgba(247, 246, 241, 0.90);
  --im-panel-edge: rgba(12, 16, 32, 0.22);
  --im-shadow: 0 1px 2px rgba(248, 247, 243, 0.96);
  background: #f6f5f0;
}
.immersive-stage[data-style='paper-coast'][data-tone='light'] .im-wordmark {
  -webkit-text-stroke: 4.5px rgba(247, 246, 241, 0.94);
  paint-order: stroke fill;
}
.immersive-stage[data-style='paper-coast'][data-tone='light'] .im-motto {
  font-weight: 500;
  -webkit-text-stroke: 3.2px rgba(247, 246, 241, 0.94);
  paint-order: stroke fill;
}
.immersive-stage[data-style='paper-coast'][data-tone='light'] .im-rule {
  height: 1.5px;
  opacity: 0.92;
}
.immersive-stage[data-style='paper-coast'][data-tone='light'] .im-action-code {
  font-weight: 600;
  opacity: 1;
  -webkit-text-stroke: 2.8px rgba(247, 246, 241, 0.94);
  paint-order: stroke fill;
}
.immersive-stage[data-style='paper-coast'][data-tone='light'] .im-action-hint {
  font-weight: 600;
  opacity: 0.92;
  -webkit-text-stroke: 2.4px rgba(247, 246, 241, 0.92);
  paint-order: stroke fill;
}
.immersive-stage[data-style='paper-coast'][data-tone='light'] .im-sigil {
  border-width: 1.75px;
  background: rgba(247, 246, 241, 0.72);
}
.immersive-stage[data-style='paper-coast'][data-tone='light'] :is(.im-fractal-readout, .im-brand span, .im-orb-whisper, .im-caption-text strong, .im-caption-text span) {
  -webkit-text-stroke: 2.4px rgba(247, 246, 241, 0.92);
  paint-order: stroke fill;
}

/* ===== RENDER LAYERS ===== */
.im-poster, .im-gl, .im-fx, .im-scrim, .im-fractal {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  display: block;
}
.im-poster { z-index: 0; background-position: center; background-size: cover; background-repeat: no-repeat; transition: opacity 0.28s ease; }
.im-poster.is-hidden { opacity: 0; pointer-events: none; }
.im-poster.is-pixel { image-rendering: pixelated; }
.im-fractal { z-index: 1; pointer-events: none; }
.im-gl { z-index: 1; transition: opacity 0.24s ease; }
.im-fx { z-index: 2; pointer-events: none; }
.im-scrim {
  z-index: 3;
  pointer-events: none;
  background:
    radial-gradient(ellipse 56% 80% at 14% 56%, rgba(10, 12, 10, 0.60) 0%, rgba(10, 12, 10, 0.24) 54%, transparent 100%),
    linear-gradient(180deg, rgba(10, 12, 10, 0.20) 0%, transparent 18%, transparent 78%, rgba(10, 12, 10, 0.42) 100%);
}
.immersive-stage[data-style='paper-coast'] .im-scrim {
  display: none;
}
.immersive-stage[data-tone='light'] .im-scrim {
  background: radial-gradient(ellipse 56% 78% at 15% 54%, rgba(248, 245, 236, 0.72) 0%, rgba(248, 245, 236, 0.24) 55%, transparent 100%);
}
.immersive-stage[data-style='pixel-voyage'] .im-scrim {
  background:
    radial-gradient(ellipse 56% 80% at 14% 56%, rgba(12, 10, 14, 0.64) 0%, rgba(12, 10, 14, 0.28) 54%, transparent 100%),
    linear-gradient(180deg, rgba(10, 10, 14, 0.22) 0%, transparent 18%, transparent 78%, rgba(10, 10, 14, 0.44) 100%);
}

/* ===== TOP-LEFT BARE LOGO MARK ===== */
.im-brand {
  position: fixed;
  top: 22px;
  left: clamp(20px, 3vw, 34px);
  z-index: 15;
  display: flex;
  align-items: center;
  gap: 10px;
  opacity: 0.78;
  transition: opacity 0.25s ease;
}
.im-brand:hover { opacity: 1; }
.im-brand img { width: 28px; height: 28px; filter: drop-shadow(0 2px 8px rgba(0, 0, 0, 0.35)); }
.im-brand span {
  font: 500 12px/1 var(--im-serif);
  letter-spacing: 0.16em;
  color: var(--im-accent);
  text-shadow: var(--im-shadow);
  opacity: 0;
  transform: translateX(-6px);
  pointer-events: none;
  transition: opacity 0.24s ease, transform 0.28s var(--im-ease);
}
.im-brand:hover span { opacity: 1; transform: translateX(0); }

/* ===== TOP-RIGHT FREE-FLOATING ORBS + RADIAL STYLE COMPASS ===== */
.im-orb-dock {
  position: fixed;
  top: 20px;
  right: clamp(18px, 2.8vw, 32px);
  z-index: 26;
  display: flex;
  align-items: center;
  gap: 12px;
}

.im-orb-btn {
  position: relative;
  display: grid;
  place-items: center;
  width: 38px;
  height: 38px;
  padding: 0;
  border-radius: 50%;
  border: 1px solid color-mix(in srgb, var(--im-accent-line) 75%, transparent);
  background: color-mix(in srgb, var(--im-panel) 48%, transparent);
  color: var(--im-ink);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  cursor: pointer;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.26);
  transition: transform 0.34s var(--im-spring), border-color 0.22s ease, background-color 0.22s ease, color 0.22s ease, box-shadow 0.28s ease;
}
.im-orb-btn svg {
  width: 16px;
  height: 16px;
  stroke: currentColor;
  fill: none;
  stroke-width: 1.6;
  stroke-linecap: round;
  stroke-linejoin: round;
  transition: transform 0.45s var(--im-spring);
}
.im-orb-btn:hover, .im-orb-btn:focus-visible {
  transform: scale(1.12);
  border-color: var(--im-accent);
  background: color-mix(in srgb, var(--im-panel) 84%, transparent);
  color: var(--im-accent);
  box-shadow: 0 0 22px var(--im-accent-soft), 0 10px 26px rgba(0, 0, 0, 0.34);
  outline: none;
}
.im-celestial-btn:hover svg { transform: rotate(35deg) scale(1.06); }

/* Frameless floating whisper tooltip beneath orbs */
.im-orb-whisper {
  position: absolute;
  top: calc(100% + 10px);
  right: 2px;
  font: 400 12px/1.2 var(--im-serif);
  letter-spacing: 0.14em;
  color: var(--im-accent);
  text-shadow: var(--im-shadow);
  white-space: nowrap;
  pointer-events: none;
  animation: imWhisperIn 0.2s var(--im-ease) both;
}
@keyframes imWhisperIn {
  from { opacity: 0; transform: translateY(-4px); }
  to { opacity: 1; transform: translateY(0); }
}

/* ===== RADIAL STYLE COMPASS (ARC BLOOM ORBS) ===== */
.im-compass {
  position: relative;
  width: 38px;
  height: 38px;
  --orbit-r: 138px;
}

.im-compass-trigger {
  position: relative;
  z-index: 4;
  padding: 3px;
}
.im-trigger-preview {
  display: block;
  width: 100%;
  height: 100%;
  border-radius: 50%;
  overflow: hidden;
}
.im-trigger-preview img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.im-trigger-preview img.is-contain { object-fit: contain; padding: 3px; }
.im-trigger-preview img.is-pixel { image-rendering: pixelated; }

.im-trigger-orbit {
  position: absolute;
  inset: -4px;
  border-radius: 50%;
  border: 1px dashed color-mix(in srgb, var(--im-accent) 55%, transparent);
  opacity: 0;
  transform: scale(0.82) rotate(0deg);
  pointer-events: none;
  transition: opacity 0.3s ease, transform 0.55s var(--im-ease);
}
.im-compass-trigger:hover .im-trigger-orbit,
.im-compass-trigger.is-open .im-trigger-orbit {
  opacity: 1;
  transform: scale(1) rotate(90deg);
}

.im-orbit-arc {
  position: absolute;
  top: -5px;
  right: -5px;
  width: 220px;
  height: 220px;
  color: color-mix(in srgb, var(--im-accent) 42%, transparent);
  pointer-events: none;
  opacity: 0;
  transform: scale(0.55) rotate(-18deg);
  transform-origin: 196px 24px;
  transition: opacity 0.35s ease, transform 0.55s var(--im-ease);
}
.im-compass.is-open .im-orbit-arc {
  opacity: 1;
  transform: scale(1) rotate(0deg);
}

.im-style-orb {
  position: absolute;
  top: 50%;
  left: 50%;
  z-index: 3;
  width: 54px;
  height: 54px;
  margin: -27px 0 0 -27px;
  padding: 3px;
  border-radius: 50%;
  border: 1.5px solid color-mix(in srgb, var(--im-accent-line) 85%, transparent);
  background: var(--orb-bg);
  box-shadow: 0 12px 30px rgba(0, 0, 0, 0.42);
  cursor: pointer;
  opacity: 0;
  visibility: hidden;
  pointer-events: none;
  transform: translate(0, 0) scale(0.32);
  transition:
    transform 0.48s var(--im-spring) var(--delay),
    opacity 0.28s ease var(--delay),
    border-color 0.22s ease,
    box-shadow 0.26s ease,
    visibility 0s linear 0.5s;
}

.im-compass.is-open .im-style-orb {
  opacity: 1;
  visibility: visible;
  pointer-events: auto;
  transform: translate(calc(var(--dx) * var(--orbit-r)), calc(var(--dy) * var(--orbit-r))) scale(1);
  transition:
    transform 0.48s var(--im-spring) var(--delay),
    opacity 0.28s ease var(--delay),
    border-color 0.22s ease,
    box-shadow 0.26s ease,
    visibility 0s linear 0s;
}

.im-compass.is-open .im-style-orb:hover,
.im-compass.is-open .im-style-orb:focus-visible {
  z-index: 6;
  border-color: var(--im-accent);
  box-shadow: 0 0 28px var(--im-accent-soft), 0 14px 34px rgba(0, 0, 0, 0.52);
  transform: translate(calc(var(--dx) * var(--orbit-r)), calc(var(--dy) * var(--orbit-r))) scale(1.18);
  outline: none;
}

.im-style-orb.is-active {
  border-color: var(--im-accent);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--im-accent) 26%, transparent), 0 12px 30px rgba(0, 0, 0, 0.48);
}

.im-orb-lens {
  display: block;
  width: 100%;
  height: 100%;
  border-radius: 50%;
  overflow: hidden;
}
.im-orb-lens img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
  transition: transform 0.35s var(--im-ease);
}
.im-style-orb:hover .im-orb-lens img { transform: scale(1.08); }
.im-orb-lens img.is-contain { object-fit: contain; padding: 5px; }
.im-orb-lens img.is-pixel { image-rendering: pixelated; }

/* Frameless serif tag floating cleanly outside each orb (zero overlap with neighbors) */
.im-orb-tag {
  position: absolute;
  top: 50%;
  right: calc(100% + 12px);
  transform: translateY(-50%) translateX(6px);
  white-space: nowrap;
  pointer-events: none;
  opacity: 0;
  transition: opacity 0.2s ease, transform 0.26s var(--im-ease);
}
.im-style-orb.is-bottom .im-orb-tag {
  top: calc(100% + 10px);
  right: auto;
  left: 50%;
  transform: translateX(-50%) translateY(-4px);
}
.im-orb-tag strong {
  font: 400 13px/1 var(--im-serif);
  letter-spacing: 0.14em;
  color: var(--im-ivory, var(--im-ink));
  text-shadow: var(--im-shadow), 0 0 14px rgba(0, 0, 0, 0.72);
}
.im-style-orb:hover .im-orb-tag,
.im-style-orb:focus-visible .im-orb-tag,
.im-orb-tag.is-shown {
  opacity: 1;
  transform: translateY(-50%) translateX(0);
}
.im-style-orb.is-bottom:hover .im-orb-tag,
.im-style-orb.is-bottom:focus-visible .im-orb-tag,
.im-style-orb.is-bottom .im-orb-tag.is-shown {
  transform: translateX(-50%) translateY(0);
}

/* ===== EDITORIAL FOREGROUND ENTRY ===== */
.im-foreground {
  position: absolute;
  inset: 0;
  z-index: 10;
  display: flex;
  align-items: center;
  padding: clamp(24px, 6vw, 88px);
  pointer-events: none;
}

.im-entry-cluster {
  pointer-events: auto;
  max-width: 440px;
  display: flex;
  flex-direction: column;
  gap: 20px;
  animation: imArrive 0.85s var(--im-ease) both;
}
@keyframes imArrive {
  from { opacity: 0; transform: translateY(14px); }
  to { opacity: 1; transform: translateY(0); }
}

.im-wordmark-group { display: flex; flex-direction: column; gap: 10px; }
.im-wordmark {
  margin: 0;
  font: 400 clamp(50px, 6.2vw, 86px)/1.02 'Seagull TeX', 'Times New Roman', serif;
  letter-spacing: -0.055em;
  color: var(--im-ink);
  text-shadow: var(--im-shadow);
}
.im-wordmark.is-cinema {
  font: italic 400 clamp(50px, 6vw, 82px)/1.05 'Times New Roman', Georgia, serif;
  letter-spacing: -0.025em;
}
.wordmark-e { display: inline-block; transform: translateY(0.13em); margin-inline: -0.025em -0.055em; }
.wordmark-a { display: inline-block; font-size: 0.72em; vertical-align: 0.3em; margin-right: -0.045em; }

.im-motto {
  margin: 0;
  font: 400 clamp(15px, 1.35vw, 18px)/1.65 var(--im-serif);
  letter-spacing: 0.14em;
  color: var(--im-muted);
  text-shadow: var(--im-shadow);
}
.im-tagline {
  margin: -4px 0 0;
  font: italic 400 13px/1.5 'Times New Roman', Georgia, serif;
  letter-spacing: 0.04em;
  color: var(--im-muted);
  opacity: 0.85;
  text-shadow: var(--im-shadow);
}

.im-rule {
  width: 110px;
  height: 1px;
  background: linear-gradient(90deg, var(--im-accent), transparent);
  opacity: 0.78;
}

/* ===== 4 STYLE-SPECIFIC MINIMAL ENTRY ACTIONS ===== */
.im-actions { display: flex; flex-direction: column; gap: 5px; }

.im-action {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 12px;
  width: 176px;
  max-width: 100%;
  padding: 10px 14px 10px 10px;
  border: 0;
  background: transparent;
  color: var(--im-ink);
  text-align: left;
  cursor: pointer;
  isolation: isolate;
  transition: color 0.22s ease, transform 0.3s var(--im-ease);
}

.im-action::before {
  content: '';
  position: absolute;
  inset: 0;
  z-index: -1;
  background: linear-gradient(90deg, var(--im-accent-soft) 0%, transparent 100%);
  border-top: 1px solid var(--im-accent-line);
  border-bottom: 1px solid var(--im-accent-line);
  mask-image: linear-gradient(90deg, black 0%, black 60%, transparent 100%);
  -webkit-mask-image: linear-gradient(90deg, black 0%, black 60%, transparent 100%);
  opacity: 0;
  transform: scaleX(0.45);
  transform-origin: left center;
  transition: opacity 0.25s ease, transform 0.36s var(--im-ease);
}

.im-sigil {
  width: 7px;
  height: 7px;
  flex: none;
  transform: rotate(45deg) scale(0.76);
  border: 1px solid var(--im-accent-line);
  transition: transform 0.26s var(--im-ease), background-color 0.22s ease, border-color 0.22s ease, box-shadow 0.26s ease;
}
.im-action.is-primary .im-sigil {
  border-color: var(--im-accent);
  box-shadow: 0 0 8px var(--im-accent-soft);
}

.im-action-code {
  font: 400 13px/1.2 var(--im-mono);
  letter-spacing: 0.2em;
  color: var(--im-ink);
  opacity: 0.9;
  text-shadow: var(--im-shadow);
  transition: color 0.22s ease, opacity 0.22s ease;
}
.im-action-hint {
  margin-left: auto;
  font: 400 11.5px/1 var(--im-mono);
  letter-spacing: 0.06em;
  color: var(--im-accent);
  opacity: 0.68;
  transition: opacity 0.22s ease, transform 0.26s var(--im-ease);
}

.im-action:hover, .im-action:focus-visible { color: var(--im-accent); transform: translateX(6px); outline: none; }
.im-action:hover .im-action-code, .im-action:focus-visible .im-action-code { color: var(--im-accent); opacity: 1; }
.im-action:hover::before, .im-action:focus-visible::before { opacity: 1; transform: scaleX(1); }
.im-action:hover .im-sigil, .im-action:focus-visible .im-sigil {
  transform: rotate(45deg) scale(1.1);
  border-color: var(--im-accent);
  background: var(--im-accent);
  box-shadow: 0 0 12px var(--im-accent-soft);
}
.im-action:hover .im-action-hint, .im-action:focus-visible .im-action-hint { opacity: 1; transform: translateX(2px); }

.immersive-stage[data-style='paper-coast'] .im-action::before {
  border-top: 0; border-bottom: 0; border-left: 2px solid var(--im-accent); border-radius: 0 6px 6px 0;
  mask-image: none; -webkit-mask-image: none;
  background: linear-gradient(90deg, var(--im-accent-soft), transparent 95%);
}
.immersive-stage[data-style='paper-coast'] .im-sigil {
  width: 7px; height: 7px; transform: rotate(45deg) scale(0.84); border: 1.5px solid var(--im-accent-line); background: transparent;
}
.immersive-stage[data-style='paper-coast'] .im-action:hover .im-sigil,
.immersive-stage[data-style='paper-coast'] .im-action:focus-visible .im-sigil {
  transform: rotate(45deg) scale(1.2); background: var(--im-accent); border-color: var(--im-accent);
}
.im-fractal-hud {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  pointer-events: auto;
  font: 400 11.5px/1.2 var(--im-mono);
  letter-spacing: 0.06em;
  color: var(--im-muted);
  text-shadow: var(--im-shadow);
}
.im-fractal-reset {
  padding: 3px 9px;
  border-radius: 999px;
  border: 1px solid var(--im-accent-line);
  background: color-mix(in srgb, var(--im-panel) 72%, transparent);
  color: var(--im-accent);
  font: inherit;
  cursor: pointer;
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
}
.im-fractal-reset:hover { border-color: var(--im-accent); }
.im-gal-orb :deep(.im-gal-fractal) {
  width: 28px;
  height: 22px;
}
.immersive-stage[data-style='pixel-voyage'] .im-sigil {
  width: 7px; height: 7px; transform: rotate(45deg); border: 1.5px solid var(--im-accent-line);
}
.immersive-stage[data-style='pixel-voyage'] .im-action:hover .im-sigil,
.immersive-stage[data-style='pixel-voyage'] .im-action:focus-visible .im-sigil {
  transform: rotate(45deg) scale(1.22); background: var(--im-accent); border-color: var(--im-accent);
}
.immersive-stage[data-style='along-the-way'] .im-action::before {
  border-top: 0; border-bottom: 1px solid var(--im-accent-line);
  background: linear-gradient(90deg, var(--im-accent-soft), transparent 80%);
}
.immersive-stage[data-style='along-the-way'] .im-sigil { width: 14px; height: 1px; transform: none; border: 0; background: var(--im-accent-line); }
.immersive-stage[data-style='along-the-way'] .im-action:hover .im-sigil,
.immersive-stage[data-style='along-the-way'] .im-action:focus-visible .im-sigil { transform: scaleX(1.5); background: var(--im-accent); }

/* ===== BOTTOM-RIGHT MINIMAL SCENE BAR + FRAMELESS SUBTITLE ON HOVER ===== */
.im-caption {
  position: fixed;
  right: clamp(18px, 3vw, 32px);
  bottom: clamp(14px, 2.4vh, 22px);
  z-index: 22;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 6px;
  pointer-events: none;
}
.im-caption-text {
  text-align: right;
  pointer-events: none;
  padding: 2px 4px;
  opacity: 0;
  transform: translateY(6px);
  transition: opacity 0.22s ease, transform 0.26s var(--im-ease);
}
.im-caption:has(.im-scene-dots:hover) .im-caption-text,
.im-caption:has(.im-dot:focus-visible) .im-caption-text,
.im-caption-text.is-visible {
  opacity: 1;
  transform: translateY(0);
}
.im-caption-text strong {
  display: block;
  font: 400 13px/1.4 var(--im-serif);
  letter-spacing: 0.14em;
  color: var(--im-accent);
  text-shadow: var(--im-shadow), 0 0 18px rgba(0, 0, 0, 0.55);
}
.im-caption-text span {
  display: block;
  font: 400 11px/1.4 var(--im-sans);
  letter-spacing: 0.04em;
  color: var(--im-muted);
  text-shadow: var(--im-shadow);
}

.im-scene-dots {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 4px;
  pointer-events: auto;
}
.im-dot {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 24px;
  padding: 0;
  border: 0;
  background: transparent;
  cursor: pointer;
  transition: width 0.26s var(--im-ease);
}
.im-dot::before {
  content: '';
  display: block;
  width: 100%;
  height: 5px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--im-ink) 32%, transparent);
  transition: background-color 0.22s ease, transform 0.22s ease;
}
.im-dot:hover::before, .im-dot:focus-visible::before {
  background: color-mix(in srgb, var(--im-accent) 84%, transparent);
  transform: scaleY(1.28);
}
.im-dot:focus-visible { outline: none; }
.im-dot.is-active { width: 44px; }
.im-dot.is-active::before { background: var(--im-accent); }

/* ===== FRAMELESS FLOATING INDEX GALLERY (ZERO BOXY SIDEBAR) ===== */
.im-gallery {
  position: fixed;
  inset: 0;
  z-index: 35;
  display: grid;
  place-items: center;
  padding: clamp(24px, 5vw, 64px);
  background: color-mix(in srgb, var(--im-panel) 84%, transparent);
  backdrop-filter: blur(24px) saturate(1.1);
  -webkit-backdrop-filter: blur(24px) saturate(1.1);
  opacity: 0;
  visibility: hidden;
  pointer-events: none;
  transition: opacity 0.34s var(--im-ease), visibility 0s linear 0.34s;
}
.im-gallery.is-open {
  opacity: 1;
  visibility: visible;
  pointer-events: auto;
  transition: opacity 0.34s var(--im-ease), visibility 0s linear 0s;
}

.im-gallery-inner {
  width: min(880px, 100%);
  max-height: 86dvh;
  overflow-y: auto;
  padding: 8px 12px 20px;
  transform: translateY(14px) scale(0.98);
  transition: transform 0.42s var(--im-ease);
}
.im-gallery.is-open .im-gallery-inner { transform: translateY(0) scale(1); }

.im-gallery-head {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 28px;
  padding-bottom: 14px;
  border-bottom: 1px solid color-mix(in srgb, var(--im-accent-line) 55%, transparent);
}
.im-gallery-head h2 {
  margin: 0;
  font: 400 clamp(22px, 2.4vw, 30px)/1.2 var(--im-serif);
  letter-spacing: 0.16em;
  color: var(--im-accent);
}
.im-gallery-head p { margin: 6px 0 0; font-size: 12px; letter-spacing: 0.06em; color: var(--im-muted); }

.im-gallery-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px 32px;
}

.im-gal-item {
  display: grid;
  grid-template-columns: 44px minmax(0, 1fr) auto;
  align-items: center;
  gap: 14px;
  padding: 10px 14px 10px 6px;
  border-radius: 999px;
  color: var(--im-ink);
  text-decoration: none;
  opacity: 0;
  transform: translateY(10px);
  transition:
    opacity 0.35s var(--im-ease) var(--stagger),
    transform 0.36s var(--im-ease) var(--stagger),
    background-color 0.24s ease;
}
.im-gallery.is-open .im-gal-item { opacity: 1; transform: translateY(0); }

.im-gal-item:hover, .im-gal-item:focus-visible {
  background: color-mix(in srgb, var(--im-accent-soft) 72%, transparent);
  transform: translateX(6px);
  outline: none;
}

.im-gal-orb {
  width: 44px;
  height: 44px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  border: 1px solid color-mix(in srgb, var(--im-accent-line) 68%, transparent);
  background: color-mix(in srgb, var(--im-panel) 65%, transparent);
  overflow: hidden;
  font: 400 11px/1 var(--im-mono);
  letter-spacing: 0.08em;
  color: var(--im-accent);
  transition: transform 0.32s var(--im-spring), border-color 0.22s ease, box-shadow 0.26s ease;
}
.im-gal-item:hover .im-gal-orb {
  transform: scale(1.1);
  border-color: var(--im-accent);
  box-shadow: 0 0 18px var(--im-accent-soft);
}
.im-gal-orb img { width: 100%; height: 100%; object-fit: cover; object-position: top center; }
.im-gal-orb.is-pixel img { width: 24px; height: 24px; object-fit: contain; image-rendering: pixelated; }

.im-gal-copy { min-width: 0; }
.im-gal-copy strong { display: block; font: 400 15px/1.35 var(--im-serif); letter-spacing: 0.05em; color: var(--im-ink); }
.im-gal-item:hover .im-gal-copy strong { color: var(--im-accent); }
.im-gal-copy small { display: block; font-size: 11.5px; line-height: 1.45; color: var(--im-muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.im-gal-arrow { color: var(--im-accent); opacity: 0.45; font-size: 13px; transition: transform 0.24s var(--im-ease), opacity 0.22s ease; }
.im-gal-item:hover .im-gal-arrow { opacity: 1; transform: translate(2px, -2px); }

/* ===== PIGMENT: PURE FLAT COLOUR FIELD ===== */
.immersive-stage[data-style='pigment'] {
  --im-ink: var(--pg-on);
  --im-muted: var(--pg-on-muted);
  --im-accent: var(--pg-on);
  --im-accent-soft: color-mix(in oklab, var(--pg-on) 14%, transparent);
  --im-accent-line: color-mix(in oklab, var(--pg-on) 48%, transparent);
  --im-panel: var(--pg-bg);
  --im-panel-edge: var(--pg-divider);
  --im-shadow: none;
  background: var(--pg-bg);
  cursor: pointer;
}
.immersive-stage[data-style='pigment'][data-tone='dark'] {
  --im-ink: var(--pg-text-1);
  --im-muted: var(--pg-text-2);
  --im-accent: var(--pg-ink);
  --im-accent-soft: var(--pg-wash);
  --im-accent-line: var(--pg-divider);
  --im-panel: var(--pg-bg-alt);
  --im-panel-edge: var(--pg-divider);
}
.immersive-stage[data-style='pigment'] .im-scrim { display: none; }
.im-pigment-field {
  position: absolute;
  inset: 0;
  z-index: 0;
  background: var(--pg-base);
  transition: inset 360ms var(--im-ease);
}
.immersive-stage[data-style='pigment'][data-tone='dark'] .im-pigment-field {
  inset: 9% 7% 15% 46%;
  box-shadow: inset 0 0 0 1px var(--pg-field-edge);
}
.immersive-stage[data-style='pigment'] :is(.im-wordmark, .im-motto, .im-action-code, .im-action-hint, .im-caption-text strong, .im-caption-text span) {
  text-shadow: none;
}
.immersive-stage[data-style='pigment'] .im-caption-text strong {
  color: var(--im-ink);
  font-size: 14px;
  letter-spacing: 0.06em;
}
.immersive-stage[data-style='pigment'] .im-caption-text span {
  font-family: var(--im-mono);
}
.immersive-stage[data-style='pigment'] .im-orb-btn {
  border-radius: 2px;
  background: transparent;
  backdrop-filter: none;
  -webkit-backdrop-filter: none;
  box-shadow: none;
  border: 1px solid color-mix(in oklab, var(--im-ink) 42%, transparent);
  color: var(--im-ink);
}
.immersive-stage[data-style='pigment'] .im-orb-btn:hover {
  background: color-mix(in oklab, var(--im-ink) 12%, transparent);
}
.immersive-stage[data-style='pigment'] .im-trigger-preview {
  border-radius: 1px;
}
.immersive-stage[data-style='pigment'] .im-trigger-orbit { display: none; }
.immersive-stage[data-style='pigment'] .im-sigil {
  width: 7px;
  height: 7px;
  border-radius: 0;
  transform: none;
  border: 1px solid currentColor;
  background: transparent;
}
.immersive-stage[data-style='pigment'] .im-action.is-primary .im-sigil,
.immersive-stage[data-style='pigment'] .im-action:hover .im-sigil,
.immersive-stage[data-style='pigment'] .im-action:focus-visible .im-sigil {
  background: currentColor;
  transform: none;
}
.immersive-stage[data-style='pigment'] .im-action::before {
  border-radius: 0;
  background: color-mix(in oklab, var(--im-ink) 10%, transparent);
  border-color: transparent;
}
.im-pigment-specimen {
  position: fixed;
  left: clamp(24px, 6vw, 88px);
  bottom: clamp(18px, 2.8vh, 28px);
  z-index: 20;
  display: flex;
  gap: 18px;
  margin: 0;
  font: 500 11px/1.4 var(--im-mono);
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--im-muted);
  pointer-events: none;
}
.immersive-stage[data-style='pigment'] .im-scene-dots { gap: 4px; padding: 0; }
.immersive-stage[data-style='pigment'] .im-dot { width: 30px; height: 24px; }
.immersive-stage[data-style='pigment'] .im-dot::before {
  left: 0;
  right: 0;
  top: 9px;
  height: 6px;
  border-radius: 0;
  background: var(--dot);
  box-shadow: 0 0 0 1px color-mix(in oklab, var(--im-ink) 38%, transparent);
}
.immersive-stage[data-style='pigment'] .im-dot.is-active { width: 44px; }
.immersive-stage[data-style='pigment'] .im-dot.is-active::before {
  top: 7px;
  height: 10px;
  background: var(--dot);
  box-shadow: 0 0 0 1.5px var(--im-ink);
}
.immersive-stage[data-style='pigment'] .im-gallery-inner {
  --im-ink: var(--pg-text-1);
  --im-muted: var(--pg-text-2);
  --im-accent: var(--pg-ink);
  --im-accent-soft: var(--pg-wash);
  --im-accent-line: var(--pg-divider);
  background: var(--pg-bg);
  border: 1px solid var(--pg-divider);
  border-top: 4px solid var(--pg-base);
  border-radius: 2px;
  backdrop-filter: none;
  -webkit-backdrop-filter: none;
}
.immersive-stage[data-style='pigment'] .im-gal-item { border-radius: 2px; }
.immersive-stage[data-style='pigment'] .im-gal-orb { border-radius: 2px; }

/* ===== RESPONSIVE & REDUCED MOTION ===== */
@media (max-width: 720px) {
  .im-compass { --orbit-r: 108px; }
  .im-style-orb { width: 46px; height: 46px; margin: -23px 0 0 -23px; }
  .im-scrim {
    background:
      linear-gradient(0deg, rgba(10, 12, 10, 0.80) 0%, rgba(10, 12, 10, 0.42) 34%, transparent 60%, rgba(10, 12, 10, 0.18) 100%);
  }
  .immersive-stage[data-tone='light'] .im-scrim {
    background:
      linear-gradient(0deg, rgba(248, 245, 236, 0.86) 0%, rgba(248, 245, 236, 0.44) 34%, transparent 58%, rgba(248, 245, 236, 0.12) 100%);
  }
  .immersive-stage[data-style='pixel-voyage'] .im-scrim {
    background:
      linear-gradient(0deg, rgba(12, 10, 14, 0.82) 0%, rgba(12, 10, 14, 0.44) 34%, transparent 60%, rgba(10, 10, 14, 0.20) 100%);
  }
  .im-foreground { align-items: flex-end; padding: 16px 20px 68px; }
  .immersive-stage[data-style='paper-coast'] .im-foreground { padding-bottom: 86px; }
  .immersive-stage[data-style='pigment'] .im-foreground { align-items: flex-start; padding-top: 88px; }
  .immersive-stage[data-style='pigment'][data-tone='dark'] .im-pigment-field { inset: 58% 6% 14% 6%; }
  .im-pigment-specimen { display: none; }
  .immersive-stage[data-style='pigment'] .im-caption-text { display: block; }
  .im-fractal-hud { font-size: 11px; }
  .im-entry-cluster { max-width: 100%; }
  .im-title { font-size: clamp(38px, 11vw, 52px); }
  .im-tagline { margin-top: 8px; font-size: 13px; }
  .im-rule { margin: 12px 0 10px; }
  .im-action { padding: 8px 6px 8px 0; }
  .im-brand span { display: none; }
  .im-caption { right: 50%; transform: translateX(50%); bottom: 8px; align-items: center; gap: 2px; max-width: calc(100vw - 24px); }
  .im-scene-dots { gap: 8px; padding: 4px 6px; }
  .im-dot { width: 34px; height: 40px; touch-action: manipulation; -webkit-tap-highlight-color: transparent; }
  .im-dot.is-active { width: 46px; }
  .im-caption-text { text-align: center; display: none; }
  .im-caption-text strong { font-size: 11.5px; letter-spacing: 0.1em; white-space: nowrap; }
  .im-caption-text span { display: none; }
  .im-gallery-grid { grid-template-columns: 1fr; gap: 8px; }
}

@media (prefers-reduced-motion: reduce) {
  .im-entry-cluster, .im-action, .im-action::before, .im-sigil, .im-style-orb, .im-orbit-arc, .im-gallery, .im-gal-item {
    animation: none !important;
    transition: none !important;
  }
}
</style>
